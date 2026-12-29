import { expect, test } from "@playwright/test";

import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

import { TOLERANCE_PX, zoomToPercent, countVisibleInserts } from "./flow-tree-geometry";

/**
 * 用户风险:定位把整页一起滚动、标题区与正文混在一起、结束标记偏离连线、按钮互相遮挡,
 * 或只读与高亮路径时仍能误编辑。
 */
test.describe("flow-tree desktop 1440 outline & cards", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("大纲选择末步骤时画布将其滚入视野且页面未滚动", async ({ page }) => {
    await openStable(page, "flow-tree");
    await page.locator('[data-test-id="flow-tree-designer-open"]').click();
    await settle(page);

    const beforeScroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
    await page.locator('[data-test-id="flow-tree-outline-step-feedback"]').click();
    await settle(page);

    expect(await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }))).toEqual(beforeScroll);
    const visibility = await page.evaluate(() => {
      const vp = document.querySelector('[data-test-id="flow-tree-workspace-canvas-viewport"]');
      const card = document.querySelector('[data-test-id="flow-tree-workspace-canvas-card-step-feedback"]');
      if (!vp || !card) return null;
      const vr = vp.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      return {
        topInside: cr.top >= vr.top - 1,
        bottomInside: cr.bottom <= vr.bottom + 1,
        leftInside: cr.left >= vr.left - 1,
        rightInside: cr.right <= vr.right + 1,
      };
    });
    expect(visibility).toEqual({ topInside: true, bottomInside: true, leftInside: true, rightInside: true });
  });

  test("卡片具备标题区且正文位于其下方", async ({ page }) => {
    await openStable(page, "flow-tree");
    await zoomToPercent(page, "flow-tree-editable-zoom", 100);

    const violations = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('[data-test-id="flow-tree-editable"] [data-part="flow-tree-card"]'));
      const typeLabels = ["提交", "复核", "处理", "通知"];
      const checkCard = (card: Element): string | null => {
        const id = card.getAttribute("data-item-id") || "unknown";
        const label = card.getAttribute("aria-label") || "";
        const areas = Array.from(card.children).filter(
          (el) => !el.classList.contains("sr-only") && el.getAttribute("data-part") !== "flow-tree-issue",
        );
        const title = areas[0];
        if (!title) return `${id}: missing title area`;
        const text = title.textContent || "";
        if (!title.querySelector("svg") || !text.includes(label) || !typeLabels.some((t) => text.includes(t))) {
          return `${id}: invalid title area`;
        }
        const body = areas[1];
        if (body && body.getBoundingClientRect().top < title.getBoundingClientRect().bottom - 1) {
          return `${id}: body overlaps title`;
        }
        return null;
      };
      return cards.length === 0 ? ["missing cards"] : cards.map(checkCard).filter((msg): msg is string => msg !== null);
    });
    expect(violations).toEqual([]);
  });
});

test.describe("flow-tree desktop 1440 end marks & controls", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("结束标记居中于主干与终结卡片下方", async ({ page }) => {
    await openStable(page, "flow-tree");
    await zoomToPercent(page, "flow-tree-editable-zoom", 100);

    const result = await page.evaluate(() => {
      const root = document.querySelector('[data-test-id="flow-tree-editable"]');
      const lastCard = document.querySelector('[data-test-id="flow-tree-editable-card-step-feedback"]');
      const terminalCard = document.querySelector('[data-test-id="flow-tree-editable-card-step-vendor-end"]');
      if (!root || !lastCard || !terminalCard) return null;
      const tree = root.querySelector('[role="tree"]');
      const rootEnd = Array.from(root.querySelectorAll('[data-part="flow-tree-end"]')).find(
        (el) => el.closest('[data-part="flow-tree-branch"]') === null,
      );
      const terminalBranch = terminalCard.closest('[data-part="flow-tree-branch"]');
      const terminalEnd = terminalBranch ? terminalBranch.querySelector('[data-part="flow-tree-end"]') : null;
      if (!tree || !rootEnd || !terminalEnd) return null;
      const midX = (el: Element) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
      return {
        rootText: (rootEnd.textContent || "").trim(),
        rootDelta: Math.abs(midX(rootEnd) - midX(tree)),
        rootBelow: rootEnd.getBoundingClientRect().top > lastCard.getBoundingClientRect().bottom,
        termText: (terminalEnd.textContent || "").trim(),
        termDelta: Math.abs(midX(terminalEnd) - midX(terminalCard)),
        termBelow: terminalEnd.getBoundingClientRect().top > terminalCard.getBoundingClientRect().bottom,
      };
    });

    expect(result).not.toBeNull();
    expect(result!.rootText).toBe("结束");
    expect(result!.rootDelta).toBeLessThanOrEqual(TOLERANCE_PX);
    expect(result!.rootBelow).toBe(true);
    expect(result!.termText).toBe("结束");
    expect(result!.termDelta).toBeLessThanOrEqual(TOLERANCE_PX);
    expect(result!.termBelow).toBe(true);
  });

  test("50% 缩放下不显示任何插入按钮", async ({ page }) => {
    await openStable(page, "flow-tree");
    await zoomToPercent(page, "flow-tree-editable-zoom", 100);
    expect(await countVisibleInserts(page, "flow-tree-editable")).toBeGreaterThan(0);

    await zoomToPercent(page, "flow-tree-editable-zoom", 50);
    expect(await countVisibleInserts(page, "flow-tree-editable")).toBe(0);
  });

  test("「+ 分支」不与相邻分支或角标删除按钮重叠", async ({ page }) => {
    await openStable(page, "flow-tree");
    await zoomToPercent(page, "flow-tree-editable-zoom", 100);
    await page.locator('[data-test-id="flow-tree-editable-fork-fork-mode"]').click();
    await settle(page);

    const overlaps = await page.evaluate(() => {
      const root = document.querySelector('[data-test-id="flow-tree-editable"]');
      if (!root) return ["missing root"];
      const hit = (a: DOMRect, b: DOMRect) =>
        a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
      const overlapsSibling = (fork: Element, addRect: DOMRect) => {
        const ownerBranch = fork.closest('[data-part="flow-tree-branch"]');
        const parentFork = ownerBranch?.parentElement?.closest('[data-part="flow-tree-fork"]');
        if (!ownerBranch || !parentFork) return false;
        return Array.from(parentFork.querySelectorAll('[data-part="flow-tree-branch"]')).some(
          (el) => el !== ownerBranch && el.parentElement?.closest('[data-part="flow-tree-fork"]') === parentFork && hit(addRect, el.getBoundingClientRect()),
        );
      };
      const checkFork = (fork: Element): string[] => {
        const forkId = fork.getAttribute("data-fork-id") ?? "unknown";
        const addBtn = root.querySelector(`[data-control-owner="${forkId}"][data-control-name="add-branch"]`);
        if (!addBtn) return [];
        const addRect = addBtn.getBoundingClientRect();
        const found: string[] = [];
        const removeBtn = root.querySelector(`[data-control-owner="${forkId}"][data-control-name="remove"]`);
        if (removeBtn && hit(addRect, removeBtn.getBoundingClientRect())) found.push(`${forkId}: remove`);
        if (overlapsSibling(fork, addRect)) found.push(`${forkId}: sibling`);
        return found;
      };
      return Array.from(root.querySelectorAll('[data-part="flow-tree-fork"]')).flatMap(checkFork);
    });
    expect(overlaps).toEqual([]);
  });
});

test.describe("flow-tree desktop 1440 terminal gap & modes", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("100% 下终结分支成为最长列时与汇合轨之间保留 ≥ 16px 未绘制留白", async ({ page }) => {
    await openStable(page, "flow-tree");
    await zoomToPercent(page, "flow-tree-editable-zoom", 100);
    await page.locator('[data-test-id="flow-tree-editable-collapse-br-internal"]').click();
    await settle(page);

    const gap = await page.evaluate(() => {
      const fork = document.querySelector('[data-test-id="flow-tree-editable"] [data-part="flow-tree-fork"][data-fork-id="fork-mode"]');
      const card = document.querySelector('[data-test-id="flow-tree-editable-card-step-vendor-end"]');
      if (!fork || !card) return null;
      const joinRail = Array.from(fork.querySelectorAll('[data-part="flow-tree-join-rail"]')).find(
        (el) => el.closest('[data-part="flow-tree-fork"]') === fork,
      );
      if (!joinRail) return null;
      const end = card.closest('[data-part="flow-tree-branch"]')?.querySelector('[data-part="flow-tree-end"]');
      const bottoms = [card.getBoundingClientRect().bottom];
      if (end) bottoms.push(end.getBoundingClientRect().bottom);
      return joinRail.getBoundingClientRect().top - Math.max(...bottoms);
    });

    expect(gap).not.toBeNull();
    expect(gap!).toBeGreaterThanOrEqual(16 - TOLERANCE_PX);
  });

  test("已挂载示例切换只读与高亮路径保持画布并隐藏全部编辑控件", async ({ page }) => {
    await openStable(page, "flow-tree");
    await zoomToPercent(page, "flow-tree-editable-zoom", 100);
    const editable = page.locator('[data-test-id="flow-tree-editable"]');
    const expectNoEditingControls = async () => {
      await expect(editable).toBeVisible();
      await expect(editable.locator('[data-test-id="flow-tree-editable-card-step-register"]')).toBeVisible();
      await expect(editable.locator('[data-part="flow-tree-insert"]')).toHaveCount(0);
      await expect(editable.locator('[data-test-id^="flow-tree-editable-add-branch-"]')).toHaveCount(0);
      await expect(editable.locator('[data-test-id^="flow-tree-editable-remove-"]')).toHaveCount(0);
      await expect(editable.locator('[data-test-id^="flow-tree-editable-move-left-"]')).toHaveCount(0);
      await expect(editable.locator('[data-test-id^="flow-tree-editable-move-right-"]')).toHaveCount(0);
    };

    expect(await editable.locator('[data-part="flow-tree-insert"]').count()).toBeGreaterThan(0);
    await page.locator('[data-test-id="flow-tree-toggle-readonly"]').click();
    await settle(page);
    await expectNoEditingControls();
    await page.locator('[data-test-id="flow-tree-toggle-readonly"]').click();
    await settle(page);
    expect(await editable.locator('[data-part="flow-tree-insert"]').count()).toBeGreaterThan(0);

    await page.locator('[data-test-id="flow-tree-toggle-highlight"]').click();
    await settle(page);
    await expectNoEditingControls();
    expect(await editable.locator('[data-highlighted="true"]').count()).toBeGreaterThan(0);
    await page.locator('[data-test-id="flow-tree-toggle-highlight"]').click();
    await settle(page);
    expect(await editable.locator('[data-part="flow-tree-insert"]').count()).toBeGreaterThan(0);
  });
});

test.describe("flow-tree zoom 25% clearance & phone 390 read-only", () => {
  test("25% 缩放滚到最底时缩放条不遮挡末张卡片", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 280 });
    await openStable(page, "flow-tree");
    await page.locator('[data-test-id="flow-tree-designer-open"]').click();
    await settle(page);
    await zoomToPercent(page, "flow-tree-workspace-canvas-zoom", 25);

    const clearance = await page.evaluate(() => {
      const vp = document.querySelector<HTMLElement>('[data-test-id="flow-tree-workspace-canvas-viewport"]');
      const bar = document.querySelector('[data-test-id="flow-tree-workspace-canvas-zoom"]');
      const lastCard = document.querySelector('[data-test-id="flow-tree-workspace-canvas-card-step-feedback"]');
      if (!vp || !bar || !lastCard) return null;
      vp.scrollTop = vp.scrollHeight;
      return { scrolled: vp.scrollTop > 0, verticalClearance: bar.getBoundingClientRect().top - lastCard.getBoundingClientRect().bottom };
    });

    expect(clearance).not.toBeNull();
    expect(clearance!.scrolled).toBe(true);
    expect(clearance!.verticalClearance).toBeGreaterThanOrEqual(-TOLERANCE_PX);
  });

  test("390 宽视口不显示任何编辑控件", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openStable(page, "flow-tree");
    const editable = page.locator('[data-test-id="flow-tree-editable"]');
    await expect(editable.locator('[data-part="flow-tree-insert"]')).toHaveCount(0);
    await expect(editable.locator('[data-test-id^="flow-tree-editable-add-branch-"]')).toHaveCount(0);
    await expect(editable.locator('[data-test-id^="flow-tree-editable-remove-"]')).toHaveCount(0);
    await expect(editable.locator('[data-test-id^="flow-tree-editable-move-left-"]')).toHaveCount(0);
    await expect(editable.locator('[data-test-id^="flow-tree-editable-move-right-"]')).toHaveCount(0);
  });
});
