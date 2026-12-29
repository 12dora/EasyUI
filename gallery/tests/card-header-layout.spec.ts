import { expect, test, type Page } from "@playwright/test";

import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

/**
 * CardHeader 与 Dialog 真实几何回归:
 * 1. 长标题 + filters 与无 filters:宽时同行省略且动作露出,320px 筛选换行、动作全部折叠且不溢出;
 * 2. toolbar(搜索)与 actions 跨行时均贴右缘(actions 不掉到左侧);
 * 3. Dialog 窄 / 宽面板在展开长正文出现纵向滚动条前后,以及面板等宽时 `scrollbar-width` 切换前后,正文右缘与页脚对齐。
 */

interface Box {
  top: number;
  left: number;
  right: number;
  width: number;
}

interface HeaderMetrics {
  rowWidth: number;
  rowOverflow: number;
  rowRight: number;
  headingWidth: number;
  headingTop: number;
  titleNaturalWidth: number;
  titleTruncated: boolean;
  filters: Box | null;
  toolbar: Box | null;
  actions: Box | null;
  visibleActions: number;
}

async function measureHeader(page: Page, frameId: string, cardId: string, width: number): Promise<HeaderMetrics> {
  await page.locator(`[data-test-id="${frameId}"]`).evaluate((frame, px) => {
    const el = frame as HTMLElement;
    el.style.width = `${px}px`;
    el.style.maxWidth = "none";
  }, width);
  await settle(page);
  return page.locator(`[data-test-id="${cardId}"] [data-part="card-row"]`).evaluate((row) => {
    const pick = (selector: string): Box | null => {
      const el = row.querySelector<HTMLElement>(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, left: r.left, right: r.right, width: r.width };
    };
    const rowBox = row.getBoundingClientRect();
    const heading = pick('[data-part="card-heading"]')!;
    const titleText = row.querySelector<HTMLElement>('[data-part="card-title-link"] > span, [data-part="card-title"] span')!;
    const headerActions = row.querySelector<HTMLElement>('[data-part="header-actions"]');
    return {
      rowWidth: rowBox.width,
      rowOverflow: row.scrollWidth - row.clientWidth,
      rowRight: rowBox.right,
      headingWidth: heading.width,
      headingTop: heading.top,
      titleNaturalWidth: titleText.scrollWidth,
      titleTruncated: titleText.scrollWidth > titleText.clientWidth + 1,
      filters: pick('[data-part="card-filters"]'),
      toolbar: pick('[data-part="card-toolbar"]'),
      actions: pick('[data-part="card-action"]'),
      visibleActions: Number(headerActions?.getAttribute("data-visible") ?? 0),
    };
  });
}

function requireBox(box: Box | null, name: string): Box {
  expect(box, `缺少槽位 ${name}`).not.toBeNull();
  return box!;
}

test.describe("CardHeader 真实几何(长标题省略 / filters / 右侧折行) @ desktop-1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("长标题 + filters 与无 filters:同行省略且动作露出,320px 筛选换行并折叠动作不溢出", async ({ page }) => {
    await openStable(page, "card");
    const withFiltersWide = await measureHeader(page, "card-header-long-filters-frame", "card-header-long-filters", 640);
    const wideFilters = requireBox(withFiltersWide.filters, "filters");
    const wideActions = requireBox(withFiltersWide.actions, "actions");
    expect(withFiltersWide.rowOverflow, "640px 不横向溢出").toBeLessThanOrEqual(1);
    expect(withFiltersWide.headingWidth, "带 filters 的长标题按 16rem(256px)封顶").toBeLessThanOrEqual(257);
    expect(withFiltersWide.titleTruncated, "长标题应单行省略").toBe(true);
    expect(Math.abs(wideFilters.top - withFiltersWide.headingTop), "filters 与标题同行").toBeLessThanOrEqual(6);
    expect(Math.abs(wideActions.top - withFiltersWide.headingTop), "actions 与标题同行").toBeLessThanOrEqual(6);
    expect(withFiltersWide.visibleActions, "预算充足时动作露出").toBe(2);

    // 按实测标题自然宽度与非标题开销计算无 filters 卡片宽度:保证标题宽 > 300px(不受 16rem 封顶)且仍发生省略。
    const plainProbe = await measureHeader(page, "card-header-long-plain-frame", "card-header-long-plain", 640);
    const plainChrome = 640 - plainProbe.headingWidth;
    const desiredHeading = Math.min(Math.floor(plainProbe.titleNaturalWidth - 32), Math.max(320, Math.floor(plainProbe.titleNaturalWidth * 0.9)));
    const plainWidth = Math.round(plainChrome + desiredHeading);
    const plainWide = await measureHeader(page, "card-header-long-plain-frame", "card-header-long-plain", plainWidth);
    expect(plainWide.rowOverflow).toBeLessThanOrEqual(1);
    expect(plainWide.titleTruncated, "无 filters 时压缩到自然宽以下仍应单行省略").toBe(true);
    expect(plainWide.headingWidth, "无 filters 时标题占满剩余宽度(> 256px)").toBeGreaterThan(300);
    expect(plainWide.visibleActions).toBe(2);

    const narrow = await measureHeader(page, "card-header-long-filters-frame", "card-header-long-filters", 320);
    const narrowFilters = requireBox(narrow.filters, "narrow filters");
    const narrowActions = requireBox(narrow.actions, "narrow actions");
    expect(narrow.rowOverflow, "320px 窄宽不横向溢出").toBeLessThanOrEqual(1);
    expect(narrowFilters.top - narrow.headingTop, "320px 下筛选换行到标题下方").toBeGreaterThan(8);
    expect(narrow.visibleActions, "320px 下动作全部折叠").toBe(0);
    expect(Math.abs(narrowActions.right - narrow.rowRight), "窄宽动作仍贴右缘").toBeLessThanOrEqual(2);
  });

  test("toolbar(搜索)与 actions 跨行时均贴右缘,动作不掉到左侧", async ({ page }) => {
    await openStable(page, "card");
    // 先在 240px 量出卡片边框开销、搜索框与折叠后动作按钮的实测宽度,再取介于 toolbar 宽与两者同行之和之间的宽度迫使跨行。
    const probe = await measureHeader(page, "card-header-filters-frame", "card-header-filters", 240);
    const frameOverhead = 240 - probe.rowWidth;
    const toolbarWidth = requireBox(probe.toolbar, "probe toolbar").width;
    const actionsWidth = requireBox(probe.actions, "probe actions").width;
    const targetRowWidth = Math.max(Math.ceil(toolbarWidth) + 4, Math.floor(toolbarWidth + 8 + actionsWidth - 12));
    const splitWidth = Math.floor(frameOverhead + targetRowWidth);
    const split = await measureHeader(page, "card-header-filters-frame", "card-header-filters", splitWidth);
    const splitToolbar = requireBox(split.toolbar, "split toolbar");
    const splitActions = requireBox(split.actions, "split actions");
    expect(split.rowOverflow, "跨行窄宽不横向溢出").toBeLessThanOrEqual(1);
    expect(splitActions.top - splitToolbar.top, "搜索与动作已跨行").toBeGreaterThan(8);
    expect(Math.abs(splitToolbar.right - split.rowRight), "搜索右缘贴齐行右缘").toBeLessThanOrEqual(2);
    expect(Math.abs(splitActions.right - split.rowRight), "跨行后动作仍贴齐行右缘").toBeLessThanOrEqual(2);
  });

  test("卡片说明换行时，标题保持自然高度，图标按钮与标题居中对齐", async ({ page }) => {
    await openStable(page, "card");
    const frame = page.locator('[data-test-id="card-header-desc-icon-frame"]');
    const heights = [];
    for (const width of [720, 284]) {
      await frame.evaluate((node, px) => { node.style.width = `${px}px`; }, width);
      await settle(page);
      const metrics = await frame.evaluate((node) => {
        const box = (selector: string) => node.querySelector(selector)!.getBoundingClientRect();
        const title = box('[data-part="card-title"]');
        const desc = box('[data-part="card-description"]');
        const button = box('[data-test-id="card-header-desc-icon-btn"]');
        const centerDelta = Math.abs(title.top + title.height / 2 - button.top - button.height / 2);
        return { centerDelta, gap: desc.top - title.bottom, height: desc.height, size: button.height, overlap: button.bottom - desc.top };
      });
      expect(metrics.centerDelta).toBeLessThanOrEqual(1);
      expect(metrics.size).toBeGreaterThanOrEqual(31);
      expect(metrics.gap).toBeCloseTo(4, 0);
      expect(metrics.overlap).toBeLessThanOrEqual(1);
      heights.push(metrics.height);
    }
    expect(heights[1]).toBeGreaterThan(heights[0]);
  });
});

test.describe("Dialog 滚动条槽宽稳定与页脚右缘对齐 @ desktop-1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const kind of ["sm", "lg"] as const) {
    test(`Dialog ${kind}:展开前后正文宽不抖动,满宽内容右缘与页脚对齐`, async ({ page }) => {
      await openStable(page, "dialog");
      await page.locator(`[data-test-id="gallery-dialog-expand-${kind}"]`).click();
      await settle(page);
      const readBoxes = () =>
        page.evaluate(() => {
          const probe = document.querySelector<HTMLElement>('[data-test-id="gallery-dialog-expand-probe"]')!.getBoundingClientRect();
          const ok = document.querySelector<HTMLElement>('[data-test-id="gallery-dialog-expand-ok"]')!.getBoundingClientRect();
          return { probeWidth: probe.width, probeRight: probe.right, footerRight: ok.right };
        });
      const before = await readBoxes();
      expect(Math.abs(before.probeRight - before.footerRight), "展开前正文右缘对齐页脚").toBeLessThanOrEqual(2);
      await page.locator('[data-test-id="gallery-dialog-expand-toggle"]').click();
      await settle(page);
      const after = await readBoxes();
      expect(Math.abs(after.probeWidth - before.probeWidth), "展开出现滚动条后正文宽不抖动").toBeLessThanOrEqual(1);
      expect(Math.abs(after.probeRight - after.footerRight), "展开后正文右缘仍对齐页脚").toBeLessThanOrEqual(2);

      // 面板等宽时切换正文 scrollbar-width: none → auto,槽宽补偿随之重算,正文右缘始终与页脚对齐。
      await page.evaluate(() => {
        const body = document.querySelector<HTMLElement>('[data-part="dialog-body"]')!;
        body.style.scrollbarWidth = "none";
      });
      await settle(page);
      const hiddenBar = await readBoxes();
      expect(Math.abs(hiddenBar.probeRight - hiddenBar.footerRight), "隐藏滚动条槽后正文右缘仍对齐页脚").toBeLessThanOrEqual(2);
      await page.evaluate(() => {
        const body = document.querySelector<HTMLElement>('[data-part="dialog-body"]')!;
        body.style.scrollbarWidth = "auto";
      });
      await settle(page);
      const restoredBar = await readBoxes();
      expect(Math.abs(restoredBar.probeRight - restoredBar.footerRight), "恢复滚动条槽后正文右缘仍对齐页脚").toBeLessThanOrEqual(2);
    });
  }
});
