import { expect, test } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 可折叠卡片的标题在宽裕的卡片里不被省略:标题格宽 = 披露按钮内容宽(箭头 + 间距 + 文字),
 * 文字盒 scrollWidth 不超过 clientWidth(曾因按钮负外边距少 8px,「审批记录」显示成「审批…」)。
 */

test.use({ viewport: { width: 1440, height: 900 } });

test("collapsible card title is not truncated when there is room", async ({ page }) => {
  await openStable(page, "card");
  const card = page.locator('[data-test-id="card-approval-applied"]');
  await card.scrollIntoViewIfNeeded();
  const geometry = await card.evaluate((el) => {
    const title = el.querySelector<HTMLElement>("[data-part='card-title']");
    const toggle = el.querySelector<HTMLElement>("[data-part='card-collapse-toggle']");
    const text = toggle?.querySelector<HTMLElement>(".truncate");
    if (!title || !toggle || !text) return null;
    return {
      titleWidth: title.getBoundingClientRect().width,
      toggleWidth: toggle.getBoundingClientRect().width,
      toggleContent: toggle.scrollWidth,
      textScroll: text.scrollWidth,
      textClient: text.clientWidth,
    };
  });
  expect(geometry).not.toBeNull();
  expect(geometry!.textScroll).toBeLessThanOrEqual(geometry!.textClient);
  expect(Math.abs(geometry!.titleWidth - geometry!.toggleWidth)).toBeLessThan(1);
  expect(geometry!.toggleContent).toBeLessThanOrEqual(Math.ceil(geometry!.toggleWidth));
});
