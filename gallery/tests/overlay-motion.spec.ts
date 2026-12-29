import { expect, test, type Locator, type Page } from "@playwright/test";

import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

/**
 * 浮层动效档位巡检(#/motion-policy 的「浮层」与「antd 与外壳档位」演示):
 * 1. 档位「关闭」:打开 / 关闭对话框、弹层、提示的整个过程中 document.getAnimations() 恒为空,关闭即卸载;
 * 2. 档位「轻量」:CSS 时长 = 标准 × 0.6(对话框 / 弹层 / 提示);
 * 3. 档位「标准」:时长等于 token(防止上一条空转通过)。
 */

const PAGE = "motion-policy";

test.describe.configure({ mode: "parallel" });
test.use({ viewport: { width: 1440, height: 900 } });

function tid(page: Page, id: string): Locator {
  return page.locator(`[data-test-id="${id}"]`);
}

async function openAtLevel(page: Page, level: "default" | "subtle" | "none"): Promise<void> {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openStable(page, PAGE);
  if (level !== "default") await tid(page, "motion-level").locator(`[data-level="${level}"]`).click();
  await expect(tid(page, "motion-demos")).toHaveAttribute("data-level", level);
  await expect(page.locator("html")).toHaveAttribute("data-easy-motion", level);
  await settle(page);
}

/** 当前所有动画(CSS 动画 + 过渡 + WAAPI),带目标描述,失败时直接能看到是谁在动。 */
async function liveAnimations(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    document.getAnimations().map((animation) => {
      const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
      const name = "animationName" in animation ? String(animation.animationName) : animation.constructor.name;
      const where = target instanceof Element ? (target.closest("[data-test-id]")?.getAttribute("data-test-id") ?? target.tagName) : "?";
      return `${name} @ ${where}`;
    }),
  );
}

/** 某节点上第一个 CSS 动画的时长(秒,取计算样式)。 */
async function animationSeconds(locator: Locator): Promise<number> {
  const value = await locator.evaluate((el) => getComputedStyle(el).animationDuration.split(",")[0] ?? "0s");
  return Number.parseFloat(value);
}

const dialogPanel = (page: Page) => page.locator("[role='dialog'][aria-modal='true']").filter({ hasText: "合同详情" });

test.describe("overlay motion levels", () => {
  test("level none: no animation while opening / closing overlays, unmount at once", async ({ page }) => {
    await openAtLevel(page, "none");

    await tid(page, "motion-dialog-open").click();
    await expect(dialogPanel(page)).toBeVisible();
    expect(await liveAnimations(page)).toEqual([]);
    await page.locator("[data-test-id='motion-dialog-close']").click();
    await expect(dialogPanel(page)).toHaveCount(0);
    expect(await liveAnimations(page)).toEqual([]);

    await tid(page, "motion-popover-toggle").click();
    await expect(tid(page, "motion-popover")).toBeVisible();
    expect(await liveAnimations(page)).toEqual([]);
    await tid(page, "motion-popover-toggle").click();
    await expect(tid(page, "motion-popover")).toHaveCount(0);
    await expect(page.locator("[data-popover-exit]")).toHaveCount(0);
    expect(await liveAnimations(page)).toEqual([]);

    await tid(page, "motion-toast").click();
    const card = page.locator("[data-test-toast]").first();
    await expect(card).toBeVisible();
    expect(await liveAnimations(page)).toEqual([]);
    await card.locator("button[aria-label='关闭']").click();
    await expect(page.locator("[data-test-toast]")).toHaveCount(0);
    expect(await liveAnimations(page)).toEqual([]);
  });

  test("level subtle: overlay durations are 0.6x the tokens", async ({ page }) => {
    await openAtLevel(page, "subtle");

    await tid(page, "motion-dialog-open").click();
    expect(await animationSeconds(dialogPanel(page))).toBeCloseTo(0.28 * 0.6, 3);
    await page.locator("[data-test-id='motion-dialog-close']").click();
    await expect(dialogPanel(page)).toHaveCount(0);

    await tid(page, "motion-popover-toggle").click();
    expect(await animationSeconds(tid(page, "motion-popover"))).toBeCloseTo(0.16 * 0.6, 3);

    await tid(page, "motion-toast").click();
    expect(await animationSeconds(page.locator("[data-test-toast]").first())).toBeCloseTo(0.2 * 0.6, 3);
  });

  test("level default: overlay durations equal the tokens", async ({ page }) => {
    await openAtLevel(page, "default");

    await tid(page, "motion-dialog-open").click();
    expect(await animationSeconds(dialogPanel(page))).toBeCloseTo(0.28, 3);
    await page.locator("[data-test-id='motion-dialog-close']").click();
    await expect(dialogPanel(page)).toHaveCount(0);

    await tid(page, "motion-popover-toggle").click();
    expect(await animationSeconds(tid(page, "motion-popover"))).toBeCloseTo(0.16, 3);
  });
});

test.describe("antd under a none-level shell (motion)", () => {
  test("antd Modal and Select popup close without waiting for animationend", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openStable(page, PAGE);
    await tid(page, "motion-antd-shell-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-easy-motion", "none");
    const shell = tid(page, "motion-antd-shell");

    await shell.locator("[data-test-id='motion-antd-modal-open']").click();
    const modal = page.locator(".motion-antd-modal .ant-modal");
    await expect(modal).toBeVisible();
    await modal.locator(".ant-modal-footer .ant-btn").first().click();
    await expect(page.locator(".motion-antd-modal")).toHaveCount(0, { timeout: 2000 });
    await expect(page.locator(".motion-antd-modal .ant-modal-mask")).toHaveCount(0);

    await shell.locator(".ant-select").click();
    const popup = page.locator(".motion-antd-select-popup");
    await expect(popup).toBeVisible();
    await popup.getByText("华东").click();
    await expect(popup).toBeHidden({ timeout: 2000 });
    await expect(shell.locator(".ant-select")).toContainText("华东");
  });
});
