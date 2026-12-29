import { expect, test, type Page } from "@playwright/test";

import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

/**
 * GuideTour 真实排版与层叠(陈列页 `#/misc-widgets` 的「新手引导」):
 * 1. 短中文标题(「在这里处理」)与带文字的关闭钮同在一行:标题高度 = 一行行高,不逐字折行;关闭钮也是一行;
 * 2. 点目标(「目标按钮」,它会开侧滑):引导结束,侧滑在模态层(z = 1000,与对话框同档),页面上不再留引导的灰罩 / 聚光孔;
 * 3. 高亮孔跟随目标(陈列页「引导跟随目标」):目标在内部滚动容器里、带入场位移,打开后与内部滚动后孔的矩形都贴着目标(差 ≤ 2px);
 * 4. 「不再显示」菜单在面板内展开,选项选中后引导关闭。
 */

test.use({ viewport: { width: 1440, height: 900 } });

function tid(page: Page, id: string) {
  return page.locator(`[data-test-id="${id}"]`);
}

/** 元素高度与它的行高之比(四舍五入):1 = 单行。 */
function lineCount(page: Page, selector: string): Promise<number> {
  return page.locator(selector).first().evaluate((el) => {
    const style = getComputedStyle(el);
    const line = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.5;
    return Math.round(el.getBoundingClientRect().height / line);
  });
}

test.describe("版式与结束", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openStable(page, "misc-widgets");
    await tid(page, "misc-tour-start").click();
    await expect(tid(page, "misc-tour-step-0")).toBeVisible();
    await settle(page);
  });

  test("短中文标题单行,与关闭钮同一行", async ({ page }) => {
    const title = ".easy-guide-tour .ant-tour-title";
    await expect(page.locator(title).first()).toHaveText("在这里处理");
    expect(await lineCount(page, title)).toBe(1);
    expect(await lineCount(page, ".easy-guide-tour .ant-tour-close")).toBe(1);
    const [titleBox, closeBox] = await Promise.all([
      page.locator(title).first().boundingBox(),
      page.locator(".easy-guide-tour .ant-tour-close").first().boundingBox(),
    ]);
    if (!titleBox || !closeBox) throw new Error("标题或关闭钮未渲染");
    // 同一行:纵向区间重叠;关闭钮在标题右侧、不压字。
    expect(closeBox.y).toBeLessThan(titleBox.y + titleBox.height);
    expect(closeBox.y + closeBox.height).toBeGreaterThan(titleBox.y);
    expect(closeBox.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width - 1);
    // 标题没被截断(短标题不该出省略号)。
    const text = page.locator(`${title} > [data-part="guide-tour-title"]`).first();
    expect(await text.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(text).toHaveAttribute("title", "在这里处理");
  });

  test("点目标:引导结束,侧滑在模态层,不留灰罩", async ({ page }) => {
    // 第二步才指向「目标按钮」。
    await page.keyboard.press("ArrowRight");
    await expect(tid(page, "misc-tour-step-1")).toBeVisible();
    await tid(page, "misc-tour-target").click();
    await expect(tid(page, "misc-tour-sheet-panel")).toBeVisible();
    await expect(page.locator(".ant-tour-mask:visible")).toHaveCount(0);
    await expect(page.locator(".easy-guide-tour:visible")).toHaveCount(0);
    expect(await tid(page, "misc-tour-sheet").evaluate((el) => getComputedStyle(el).zIndex)).toBe("1000");
  });
});

test.describe("高亮孔跟随目标", () => {
  /** rc-tour 蒙层里挖孔的 rect(svg `<mask>` 内唯一的黑色 rect)。 */
  const HOLE = ".ant-tour-mask svg mask rect[fill=\"black\"]";
  /** antd Tour 的默认外扩(gap.offset = 6)。 */
  const GAP = 6;

  async function holeVsTarget(page: Page) {
    return page.evaluate(
      ({ hole, id }) => {
        const rect = document.querySelector(hole);
        const target = document.querySelector(`[data-test-id="${id}"]`);
        if (!rect || !target) return null;
        const box = target.getBoundingClientRect();
        const num = (name: string) => Number(rect.getAttribute(name));
        return { dx: num("x") - box.left, dy: num("y") - box.top, dw: num("width") - box.width, dh: num("height") - box.height };
      },
      { hole: HOLE, id: "misc-follow-target" },
    );
  }

  async function expectHoleOnTarget(page: Page) {
    await expect
      .poll(async () => {
        const diff = await holeVsTarget(page);
        if (!diff) return Number.POSITIVE_INFINITY;
        return Math.max(Math.abs(diff.dx + GAP), Math.abs(diff.dy + GAP), Math.abs(diff.dw - GAP * 2), Math.abs(diff.dh - GAP * 2));
      })
      .toBeLessThanOrEqual(2);
  }

  test.beforeEach(async ({ page }) => {
    await openStable(page, "misc-widgets");
    await tid(page, "misc-follow-scroll").scrollIntoViewIfNeeded();
    await tid(page, "misc-follow-start").click();
    await expect(tid(page, "misc-follow-step-0")).toBeVisible();
  });

  test("目标在内部滚动容器折叠线下、带入场位移:打开后孔贴着目标", async ({ page }) => {
    await expectHoleOnTarget(page);
  });

  test("内部容器再滚动后孔仍贴着目标", async ({ page }) => {
    await expectHoleOnTarget(page);
    await tid(page, "misc-follow-scroll").evaluate((el) => {
      el.scrollTop = Math.max(0, el.scrollTop - 40);
    });
    await expectHoleOnTarget(page);
  });
});

test.describe("「不再显示」菜单", () => {
  test.beforeEach(async ({ page }) => {
    await openStable(page, "misc-widgets");
    await tid(page, "misc-tour-start").click();
    await expect(tid(page, "misc-tour-step-0")).toBeVisible();
  });

  test("选项在面板内展开,选中后引导关闭并回调", async ({ page }) => {
    await tid(page, "misc-tour-snooze").click();
    const option = tid(page, "misc-tour-snooze-30d");
    await expect(option).toBeVisible();
    expect(await option.evaluate((el) => el.closest(".ant-tour") !== null)).toBe(true);
    // 在灰罩之上:点得到。
    await option.click();
    await expect(tid(page, "misc-tour-step-0")).toHaveCount(0);
    await expect(tid(page, "misc-tour-snoozed")).toContainText("30d");
  });

  test("手机宽度:页脚不横向溢出", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await tid(page, "misc-tour-snooze").click();
    await expect(tid(page, "misc-tour-snooze-never")).toBeVisible();
    const overflow = await page.locator(".easy-guide-tour .ant-tour-footer").first().evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
