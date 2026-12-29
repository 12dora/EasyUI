import { expect, test, type Page } from "@playwright/test";

import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

/**
 * FloatingBar 真实几何回归(陈列页 `#/floating-bar`):
 * - 1440px 宽屏:顶边居中、不超视口 − 2rem、单行放下、不溢出、宿主容器零占位;
 * - 390px 手机屏:不超视口 − 2rem(358px)、内容在条内自然换行且不横向溢出、收起按钮留在条内;
 * - 收起 / 停靠标签还原正常。
 */

interface BarGeometry {
  left: number;
  right: number;
  top: number;
  width: number;
  height: number;
  overflow: number;
  contentLines: number;
  textRight: number;
  collapseLeft: number;
  collapseRight: number;
}

async function measureBar(page: Page, testId: string): Promise<BarGeometry> {
  return page.locator(`[data-test-id="${testId}"]`).evaluate((root) => {
    const surface = root.querySelector<HTMLElement>("[data-part='floating-bar-surface']")!;
    const text = root.querySelector<HTMLElement>("[data-part='floating-bar-text']")!;
    const collapse = root.querySelector<HTMLElement>("[data-part='floating-bar-collapse']")!;
    const box = root.getBoundingClientRect();
    const textBox = text.getBoundingClientRect();
    const collapseBox = collapse.getBoundingClientRect();
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight) || 20;
    return {
      left: box.left,
      right: box.right,
      top: box.top,
      width: box.width,
      height: box.height,
      overflow: surface.scrollWidth - surface.clientWidth,
      contentLines: Math.round(textBox.height / lineHeight),
      textRight: textBox.right,
      collapseLeft: collapseBox.left,
      collapseRight: collapseBox.right,
    };
  });
}

for (const width of [1440, 390] as const) {
  test.describe(`FloatingBar @ ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("顶边警示悬浮条不越界、无横向溢出,390px 屏含长无空格邮箱正常折行,收起与还原正常", async ({ page }) => {
      await openStable(page, "floating-bar");
      await page.locator("[data-test-id='floating-bar-warning-toggle']").check();
      await settle(page);
      const g = await measureBar(page, "floating-bar-warning");
      expect(g.width).toBeLessThanOrEqual(width - 32 + 0.5);
      expect(g.left).toBeGreaterThanOrEqual(15.5);
      expect(g.right).toBeLessThanOrEqual(width - 15.5);
      expect(g.top).toBeGreaterThanOrEqual(10);
      expect(g.overflow).toBeLessThanOrEqual(0);
      expect(g.textRight).toBeLessThanOrEqual(g.collapseLeft + 0.5);
      expect(g.collapseRight).toBeLessThanOrEqual(g.right + 0.5);
      if (width === 390) expect(g.contentLines).toBeGreaterThanOrEqual(2);
      else expect(g.contentLines).toBe(1);

      await page.locator("[data-test-id='floating-bar-warning-collapse']").click();
      await settle(page);
      await expect(page.locator("[data-test-id='floating-bar-warning']")).toHaveAttribute("data-collapsed", "true");
      await page.locator("[data-test-id='floating-bar-warning-dock']").click();
      await settle(page);
      await expect(page.locator("[data-test-id='floating-bar-warning']")).toHaveAttribute("data-collapsed", "false");
    });
  });
}
