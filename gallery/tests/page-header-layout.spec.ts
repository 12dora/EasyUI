import { expect, test, type Page } from "@playwright/test";

import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

/**
 * PageHeader 真实排版:长标题 + 返回 + 状态 + 视图切换 + 3 个动作(陈列页 `#/page-header` 的「长标题 + 多动作」)。
 *
 * 用户风险:动作列按单行宽度先占位,长标题被挤成几个字(旧 `minmax(12rem,1fr)_auto`,700px 下只剩 4 个汉字);
 * 动作折成两行时副标题被推离标题。把演示工作区调到 480 / 700 / 1024,量:
 * - h1 宽度 ≥ 160px(约 7 个 22px 汉字);
 * - 页头不横向溢出,动作区右缘不越过页头;
 * - < 640 竖排(动作区在标题行之下),≥ 640 并排(动作区与标题行同一行起);
 * - 副标题紧贴标题行(间距 ≤ 8px)。
 */

const FRAME = '[data-test-id="gallery-page-header-long-frame"]';
const HEADER = '[data-test-id="gallery-page-header-long"]';
const MIN_TITLE_PX = 160;

interface Measure {
  h1: number;
  overflow: number;
  asideRightOver: number;
  asideTop: number;
  titleTop: number;
  titleBottom: number;
  subtitleGap: number;
}

async function measureAt(page: Page, width: number): Promise<Measure> {
  await page.locator(FRAME).evaluate((frame, px) => {
    (frame as HTMLElement).style.width = `${px}px`;
    (frame as HTMLElement).style.maxWidth = "none";
  }, width);
  await settle(page);
  return page.locator(HEADER).evaluate((header) => {
    const rect = (selector: string) => (header.querySelector(selector) as HTMLElement).getBoundingClientRect();
    const box = header.getBoundingClientRect();
    const title = rect('[data-part="page-header-title-row"]');
    const aside = rect('[data-part="page-header-aside"]');
    const subtitle = rect('[data-part="page-header-details"] p');
    return {
      h1: rect("h1").width,
      overflow: header.scrollWidth - header.clientWidth,
      asideRightOver: aside.right - box.right,
      asideTop: aside.top,
      titleTop: title.top,
      titleBottom: title.bottom,
      subtitleGap: subtitle.top - title.bottom,
    };
  });
}

test.describe("PageHeader 长标题 + 多动作 @ desktop-1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const width of [480, 700, 1024]) {
    test(`工作区 ${width}px:标题优先、不溢出、副标题贴着标题`, async ({ page }) => {
      await openStable(page, "page-header");
      const m = await measureAt(page, width);
      expect(m.h1, `h1 宽 ${m.h1.toFixed(1)}px`).toBeGreaterThanOrEqual(MIN_TITLE_PX);
      expect(m.overflow, "页头横向溢出").toBeLessThanOrEqual(1);
      expect(m.asideRightOver, "动作区越过页头右缘").toBeLessThanOrEqual(1);
      expect(m.subtitleGap, `副标题离标题 ${m.subtitleGap.toFixed(1)}px`).toBeLessThanOrEqual(8);
      if (width < 640) expect(m.asideTop, "窄工作区应竖排").toBeGreaterThanOrEqual(m.titleBottom - 1);
      else expect(Math.abs(m.asideTop - m.titleTop), "并排时动作区与标题行同一行起").toBeLessThanOrEqual(1);
    });
  }
});
