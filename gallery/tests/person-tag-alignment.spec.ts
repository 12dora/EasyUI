import { expect, test } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 用户风险:姓名较长时状态被压得认不出,或标签撑出容器。
 * 空间不足时先截断姓名,状态保持完整;标签右沿不超出所在容器。
 */
const tid = (id: string) => `[data-test-id="${id}"]`;

for (const width of [1440, 390]) {
  test(`长姓名先截断、状态完整、不超出容器 @ ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openStable(page, "person-tag");
    const box = await page.locator(tid("person-tag-long-name")).evaluate((tag) => {
      const status = tag.querySelector('[data-part="status-badge"]')!;
      const text = [...status.querySelectorAll("*")].pop() ?? status;
      const name = tag.querySelector('[data-part="person-tag-name"]')!;
      return {
        tagRight: tag.getBoundingClientRect().right,
        parentRight: tag.parentElement!.getBoundingClientRect().right,
        statusRight: status.getBoundingClientRect().right,
        statusCut: text.scrollWidth - text.clientWidth,
        nameCut: name.scrollWidth - name.clientWidth,
      };
    });
    expect(box.statusCut).toBeLessThanOrEqual(0);
    expect(box.nameCut).toBeGreaterThan(0);
    expect(box.statusRight).toBeLessThanOrEqual(box.tagRight + 0.5);
    expect(box.tagRight).toBeLessThanOrEqual(box.parentRight + 0.5);
  });
}
