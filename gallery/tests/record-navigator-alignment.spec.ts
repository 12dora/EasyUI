import { expect, test, type Page } from "@playwright/test";

import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

/**
 * RecordNavigator 真实排版(陈列页 `#/record-navigator`,业务系统同款中文文案)。
 *
 * 用户风险:所有元素明明和上一条 / 下一条按钮放得下一行,却被硬切成两行(旧版定宽 28rem 放不下「按钮 + 计数 + 第 N 页 · 第 M 条 + 收起」,
 * 计数 / 位置掉到第 2 行);翻到第 10、100 条时计数变宽把按钮推走;副组拆散(计数单独掉行、动作和说明分在两行)。
 * 在 1440 / 720 / 390 三个视口量:
 * - 核对条(紧凑档:上一家 / 下一家 + 计数 + 位置 + 收起):一行,所有可见部件中线同高,不溢出;
 * - 队列条(标准档:长说明 + 队列名 + 定位 + 返回列表):主组 + 收起在第 1 行,副组整组在第 2 行;
 * - 9 → 10、99 → 100:按钮横坐标、导航条宽度与行数都不变;
 * - `layout="single"` 始终一行、`layout="stacked"` 始终两行;
 * - 动作时有时无:同一队列里翻记录行数与宽度只增不减,视口宽度变化、换队列(`resetKey`)后从头排版。
 */

const VIEWPORTS = [1440, 720, 390];

interface Item {
  part: string;
  left: number;
  right: number;
  cy: number;
}

interface Geometry {
  fit: string | null;
  navLeft: number;
  navRight: number;
  navWidth: number;
  overflow: number;
  prevX: number;
  nextX: number;
  primary: Item[];
  secondary: Item[];
  collapse: Item | null;
}

async function geometry(page: Page, testId: string): Promise<Geometry> {
  return page.locator(`[data-test-id="${testId}"]`).evaluate((nav) => {
    // 不参与排版的部件:display:none,或在读屏专用(绝对定位)的祖先里。
    const visible = (node: Element): boolean => {
      for (let at: Element | null = node; at && at !== nav; at = at.parentElement) {
        const style = getComputedStyle(at);
        if (style.display === "none" || style.position === "absolute") return false;
      }
      return node.getBoundingClientRect().width > 0;
    };
    const item = (node: Element, part: string) => {
      const box = node.getBoundingClientRect();
      return { part, left: box.left, right: box.right, cy: box.top + box.height / 2 };
    };
    const collect = (root: Element | null, selectors: Record<string, string>) =>
      root
        ? Object.entries(selectors).flatMap(([part, selector]) =>
            Array.from(root.querySelectorAll(selector))
              .filter(visible)
              .map((node) => item(node, part)),
          )
        : [];
    const surface = nav.querySelector("[data-part='record-navigator-surface']") as HTMLElement;
    const primary = collect(nav.querySelector("[data-part='record-navigator-main']"), {
      button: "[data-part='record-navigator-buttons'] > button",
      counter: "[data-part='record-navigator-counter']",
      position: "[data-part='record-navigator-position']",
    });
    const secondary = collect(nav.querySelector("[data-part='record-navigator-detail']"), {
      caption: "[data-part='record-navigator-caption']",
      label: "[data-part='record-navigator-label']",
      actions: "[data-part='record-navigator-actions']",
      return: "[data-test-id$='-return']",
    });
    const collapseNode = nav.querySelector("[data-part='record-navigator-collapse']");
    const box = nav.getBoundingClientRect();
    const buttons = nav.querySelectorAll("[data-part='record-navigator-buttons'] > button");
    return {
      fit: nav.getAttribute("data-fit"),
      navLeft: box.left,
      navRight: box.right,
      navWidth: box.width,
      overflow: surface.scrollWidth - surface.clientWidth,
      prevX: buttons[0].getBoundingClientRect().left,
      nextX: buttons[1].getBoundingClientRect().left,
      primary,
      secondary,
      collapse: collapseNode && visible(collapseNode) ? item(collapseNode, "collapse") : null,
    };
  });
}

function sameLine(items: Item[]): void {
  const cys = items.map((entry) => entry.cy);
  expect(Math.max(...cys) - Math.min(...cys), JSON.stringify(items)).toBeLessThanOrEqual(1);
}

function inside(g: Geometry): void {
  expect(g.overflow).toBeLessThanOrEqual(0);
  for (const entry of [...g.primary, ...g.secondary, ...(g.collapse ? [g.collapse] : [])]) {
    expect(entry.left, entry.part).toBeGreaterThanOrEqual(g.navLeft);
    expect(entry.right, entry.part).toBeLessThanOrEqual(g.navRight);
  }
}

async function show(page: Page, toggle: string): Promise<void> {
  await page.locator(`[data-test-id="${toggle}"]`).check();
  await settle(page);
}

/** 跳到第 `from` 条、量一次,再点下一条、量一次:按钮横坐标、导航条宽度、行数(`data-fit`)都不变。 */
async function expectStableStep(page: Page, testId: string, from: 9 | 99): Promise<void> {
  await page.locator(`[data-test-id="${testId}-jump-${from}"]`).click();
  await settle(page);
  const before = await geometry(page, testId);
  await expect(page.locator(`[data-test-id="${testId}-counter"]`)).toHaveText(new RegExp(`^${from} / `));
  await page.locator(`[data-test-id="${testId}-next"]`).click();
  await expect(page.locator(`[data-test-id="${testId}-counter"]`)).toHaveText(new RegExp(`^${from + 1} / `));
  await settle(page);
  const after = await geometry(page, testId);
  expect(after.prevX).toBe(before.prevX);
  expect(after.nextX).toBe(before.nextX);
  expect(after.navWidth).toBe(before.navWidth);
  expect(after.fit).toBe(before.fit);
}

for (const width of VIEWPORTS) {
  test.describe(`RecordNavigator @ ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("核对条(紧凑档):按钮 + 计数 + 位置 + 收起一行放下,不溢出;翻到 10 / 100 按钮不动", async ({ page }) => {
      await openStable(page, "record-navigator");
      await show(page, "record-navigator-review-toggle");
      const g = await geometry(page, "record-navigator-review");
      expect(g.fit).toBe("single");
      expect(g.collapse).not.toBeNull();
      expect(g.primary.filter((entry) => entry.part === "button")).toHaveLength(2);
      expect(g.primary.some((entry) => entry.part === "counter")).toBe(true);
      // 桌面 / 平板位置可见;手机放不下时只收进读屏文字(仍在 role=status 里)。
      if (width >= 720) expect(g.primary.some((entry) => entry.part === "position")).toBe(true);
      await expect(page.locator("[data-test-id='record-navigator-review-position']")).toHaveCount(1);
      sameLine([...g.primary, g.collapse!]);
      inside(g);
      // 按钮在最左。
      expect(g.prevX).toBe(Math.min(...g.primary.map((entry) => entry.left)));
      await expectStableStep(page, "record-navigator-review", 9);
      await expectStableStep(page, "record-navigator-review", 99);
    });

    test("队列条(标准档):主组 + 收起在第 1 行,副组整组在第 2 行;翻到 10 / 100 不变", async ({ page }) => {
      await openStable(page, "record-navigator");
      await show(page, "record-navigator-queue-toggle");
      const g = await geometry(page, "record-navigator-queue");
      expect(g.fit).toBe("stacked");
      expect(g.collapse).not.toBeNull();
      sameLine([...g.primary, g.collapse!]);
      sameLine(g.secondary);
      expect(g.secondary.map((entry) => entry.part)).toEqual(expect.arrayContaining(["caption", "actions", "return"]));
      expect(Math.min(...g.secondary.map((entry) => entry.cy))).toBeGreaterThan(Math.max(...g.primary.map((entry) => entry.cy)));
      inside(g);
      await expectStableStep(page, "record-navigator-queue", 9);
      await expectStableStep(page, "record-navigator-queue", 99);
    });

    test("layout=single 始终一行、layout=stacked 始终两行", async ({ page }) => {
      await openStable(page, "record-navigator");
      const single = await geometry(page, "record-navigator-single");
      expect(single.fit).toBe("single");
      sameLine([...single.primary, ...single.secondary]);
      expect(single.secondary.some((entry) => entry.part === "return")).toBe(true);
      inside(single);
      const stacked = await geometry(page, "record-navigator-stacked");
      expect(stacked.fit).toBe("stacked");
      sameLine(stacked.primary);
      sameLine(stacked.secondary);
      expect(Math.min(...stacked.secondary.map((entry) => entry.cy))).toBeGreaterThan(Math.max(...stacked.primary.map((entry) => entry.cy)));
      inside(stacked);
      await expectStableStep(page, "record-navigator-single", 99);
      await expectStableStep(page, "record-navigator-stacked", 99);
    });
  });
}

test.describe("RecordNavigator 单向增长与重置 @ 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("动作时有时无:翻记录行数 / 宽度只增不减;视口变宽度、换队列后从头排版", async ({ page }) => {
    const id = "record-navigator-toggle";
    const step = async () => {
      await page.locator(`[data-test-id="${id}-next"]`).click();
      await settle(page);
      return geometry(page, id);
    };
    await openStable(page, "record-navigator");
    await show(page, `${id}-toggle`);
    const first = await geometry(page, id);
    expect(first.fit).toBe("single");
    // 第 2 条有「定位」:一行放不下,副组整组换行,导航条不变窄。
    const second = await step();
    expect(second.fit).toBe("stacked");
    expect(second.navWidth).toBeGreaterThanOrEqual(first.navWidth);
    expect(second.prevX).toBeLessThanOrEqual(first.prevX);
    // 第 3 条没有「定位」:不变回一行、宽度不缩,按钮不动。
    const third = await step();
    expect(third.fit).toBe("stacked");
    expect(third.navWidth).toBe(second.navWidth);
    expect(third.prevX).toBe(second.prevX);
    // 视口宽度变化:从头排版,按当前这条(没有「定位」)回到一行。
    await page.setViewportSize({ width: 1400, height: 900 });
    await expect.poll(async () => (await geometry(page, id)).fit).toBe("single");
    // 只改视口高度(手机地址栏 / 软键盘):不重置 —— 第 5 条没有「定位」,重置了就会变回一行。
    expect((await step()).fit).toBe("stacked");
    expect((await step()).fit).toBe("stacked");
    await page.setViewportSize({ width: 1400, height: 700 });
    await settle(page);
    expect((await geometry(page, id)).fit).toBe("stacked");
    // 换队列(resetKey 变、回到第 1 条):从头排版。
    await page.locator(`[data-test-id="${id}-switch"]`).click();
    await expect(page.locator(`[data-test-id="${id}-counter"]`)).toHaveText(/^1 \/ /);
    await expect.poll(async () => (await geometry(page, id)).fit).toBe("single");
    inside(await geometry(page, id));
  });
});
