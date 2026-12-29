import { expect, test, type Page } from "@playwright/test";

import { GALLERY_PAGES } from "../src/registry";
import { ALIGNMENT_VIEWPORTS, openStable, settle } from "@easy-enterprise/ui/testing/playwright";

/**
 * 截图回归:每个陈列页 × 视口整页截图,与 tests/__screenshots__/<platform>/<id>-<viewport>.png 比对。
 * 不用 fullPage:整页截图会把视口临时撑到页面高度,依赖 vh / dvh 的组件(SplitPane、整页状态框、弹层 max-h)
 * 随之改高,页面高度来回跳,两次截图永远对不上。改为按标准视口量出页面高度,把视口固定成这个高度再截,
 * 结果只取决于标准视口,稳定可复现。
 * 字体随系统而变,只在本机跑;首次或有意改版后用 `pnpm test --project=visual --update-snapshots` 更新基线。
 */

test.describe.configure({ mode: "parallel" });

// Chromium 单张截图的纹理上限约 16384px。
const MAX_SHOT_HEIGHT = 16_000;

/** 以标准视口量页面高度,再把视口定成该高度并重新等稳定。 */
async function pinViewportToPage(page: Page, width: number): Promise<void> {
  const height = await page.evaluate(() => Math.ceil((document.scrollingElement ?? document.documentElement).scrollHeight));
  await page.setViewportSize({ width, height: Math.min(height, MAX_SHOT_HEIGHT) });
  await settle(page);
}

// 截图基线只对应 full 视口(1440 / 390);中间宽度(core)只在 alignment.spec 里做几何巡检,不另存截图基线。
for (const viewport of ALIGNMENT_VIEWPORTS.filter((v) => v.audits === "full")) {
  test.describe(`visual @ ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    for (const galleryPage of GALLERY_PAGES) {
      test(galleryPage.id, async ({ page }) => {
        await openStable(page, galleryPage.id);
        await pinViewportToPage(page, viewport.width);
        await expect(page).toHaveScreenshot(`${galleryPage.id}-${viewport.name}.png`);
      });
    }
  });
}
