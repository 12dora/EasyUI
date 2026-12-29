import { expect, test, type Page } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 选择类字段与车牌框直接放在块容器里:聚焦前后控件、所在行与后面各行的位置和高度不变,控件铺满所在行、行高 = 控件高。
 * 车牌框聚焦放不下时浮成一层,量它所在的行(占位)与后面各行。
 */

const ROWS = ["block-auto", "block-select", "block-entity", "block-plate"] as const;

async function boxes(page: Page) {
  return page.evaluate(
    (ids) =>
      ids.flatMap((id) => {
        const row = document.querySelector<HTMLElement>(`[data-test-id="${id}"]`)!;
        const control = row.querySelector<HTMLElement>(".ant-select, .ant-input-affix-wrapper")!;
        return [row, control].map((node) => {
          const rect = node.getBoundingClientRect();
          return { id, top: rect.top + window.scrollY, height: rect.height, width: rect.width };
        });
      }),
    ROWS,
  );
}

for (const id of ROWS) {
  test(`聚焦 ${id}:位置与行高不变`, async ({ page }) => {
    await openStable(page, "fields");
    const before = await boxes(page);
    for (let index = 0; index < before.length; index += 2) {
      expect(Math.abs(before[index].height - before[index + 1].height), before[index].id).toBeLessThan(0.5);
      expect(Math.abs(before[index].width - before[index + 1].width), before[index].id).toBeLessThan(0.5);
    }
    await page.locator(`[data-test-id="${id}"] input`).first().focus();
    const after = await boxes(page);
    after.forEach((box, index) => {
      expect(Math.abs(box.top - before[index].top), box.id).toBeLessThan(0.5);
      expect(Math.abs(box.height - before[index].height), box.id).toBeLessThan(0.5);
    });
  });
}
