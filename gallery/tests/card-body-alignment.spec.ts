import { expect, test } from "@playwright/test";
import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

test("等高网格内的多段正文按内容分配高度，换行后最后一行仍可见", async ({ page }) => {
  await openStable(page, "card");
  const card = page.locator('[data-test-id="card-multiple-bodies"]');
  let previousHeight = 0;
  for (const width of [460, 210]) {
    await card.evaluate((node, px) => { node.parentElement!.style.width = px + "px"; }, width);
    await settle(page);
    const bounds = await card.evaluate((node) => {
      const [short, long] = node.querySelectorAll<HTMLElement>('[data-part="card-body"]');
      return {
        height: long.clientHeight,
        hidden: long.scrollHeight - long.clientHeight,
        blank: short.clientHeight - short.firstElementChild!.getBoundingClientRect().height,
        overflow: long.lastElementChild!.getBoundingClientRect().bottom - node.getBoundingClientRect().bottom,
      };
    });
    expect(bounds.height).toBeGreaterThan(previousHeight);
    expect(bounds.hidden).toBeLessThanOrEqual(1);
    expect(bounds.blank).toBeLessThanOrEqual(1);
    expect(bounds.overflow).toBeLessThanOrEqual(1);
    previousHeight = bounds.height;
  }
});
