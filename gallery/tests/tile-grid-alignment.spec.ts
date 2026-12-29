import { expect, test } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 小块网格(`TileGrid`)的版式:同一行的各块,标题 / 状态 / 动作三格各自在同一水平线上(含标题折成两行的那一组),
 * 动作为空的块动作格也在同一条线上(留高)。几何审计只比块高;这里量三格的顶边。认 subgrid 的浏览器才断言折行那组。
 */
test.use({ viewport: { width: 1440, height: 900 } });

async function tops(page: import("@playwright/test").Page, gridId: string, part: string): Promise<number[]> {
  return page.evaluate(
    ([grid, name]) =>
      Array.from(document.querySelectorAll(`[data-test-id="${grid}"] [data-part="${name}"]`)).map((el) => Math.round(el.getBoundingClientRect().top * 10) / 10),
    [gridId, part],
  );
}

const spread = (values: number[]) => Math.max(...values) - Math.min(...values);

test("a row of four tiles: title / status / action slots line up across the row, also for the tile without an action", async ({ page }) => {
  await openStable(page, "tile-grid");
  for (const part of ["tile-title", "tile-status", "tile-action"]) {
    const values = await tops(page, "tile-grid-demo", part);
    expect(values, part).toHaveLength(4);
    expect(spread(values), `${part} tops ${values.join(", ")}`).toBeLessThanOrEqual(1);
  }
});

test("a wrapped long title keeps the status and action slots of the other tiles on the same line (subgrid)", async ({ page }) => {
  await openStable(page, "tile-grid");
  const subgrid = await page.evaluate(() => CSS.supports("grid-template-rows", "subgrid"));
  test.skip(!subgrid, "browser without subgrid: slots fall back to per-tile flex");
  for (const part of ["tile-status", "tile-action"]) {
    const values = await tops(page, "tile-grid-long-grid", part);
    expect(values, part).toHaveLength(3);
    expect(spread(values), `${part} tops ${values.join(", ")}`).toBeLessThanOrEqual(1);
  }
});
