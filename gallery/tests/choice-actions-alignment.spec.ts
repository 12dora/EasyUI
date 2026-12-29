import { expect, test, type Locator, type Page } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 单选行带行操作的几何:448px 与 320px 两组(后者操作换行)里,有无操作的行外宽相同,
 * 操作都在行框内靠右;点框内空白选中,点操作不选中。
 */

const VALUES = ["weekly", "blank", "long", "locked"] as const;
const FRAMED = ["weekly", "long", "locked"] as const;
/** 行框右内边距 12px + 边框 1px。 */
const RIGHT_INSET = 13;
/** 紧凑行右内边距 8px,无边框。 */
const COMPACT_INSET = 8;

function byId(page: Page, testId: string) {
  return page.locator(`[data-test-id="${testId}"]`);
}

async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  expect(rect).not.toBeNull();
  return { ...rect!, right: rect!.x + rect!.width, bottom: rect!.y + rect!.height, middle: rect!.y + rect!.height / 2 };
}

for (const { testId, wraps } of [
  { testId: "demo-row-actions", wraps: false },
  { testId: "demo-row-actions-narrow", wraps: true },
]) {
  test(`单选行行操作几何 ${testId}`, async ({ page }) => {
    await openStable(page, "fields");
    const rows = await Promise.all(VALUES.map((value) => box(byId(page, `${testId}-${value}-row`))));
    for (const row of rows) expect(Math.abs(row.width - rows[0].width)).toBeLessThan(0.5);
    for (const value of FRAMED) {
      const row = byId(page, `${testId}-${value}-row`);
      const frame = await box(row);
      const actions = await box(row.locator('[data-part="actions"]'));
      const label = await box(row.locator("label"));
      expect(actions.x).toBeGreaterThanOrEqual(frame.x);
      expect(actions.y).toBeGreaterThanOrEqual(frame.y);
      expect(actions.bottom).toBeLessThanOrEqual(frame.bottom);
      expect(Math.abs(frame.right - actions.right - RIGHT_INSET)).toBeLessThan(1);
      if (wraps) expect(actions.y).toBeGreaterThanOrEqual(label.bottom);
      else {
        expect(actions.x).toBeGreaterThanOrEqual(label.right);
        expect(Math.abs(actions.middle - frame.middle)).toBeLessThanOrEqual(1);
      }
    }
  });
}

for (const testId of ["demo-row-compact", "demo-row-compact-narrow"]) {
  test(`单选紧凑行几何 ${testId}`, async ({ page }) => {
    await openStable(page, "fields");
    const values = ["weekly", "daily", "long", "locked", "blank"];
    const rows = await Promise.all(values.map((value) => box(byId(page, `${testId}-${value}-row`))));
    // 单行等高、行间无缝、等宽;手机视口行高为触控尺寸。
    const height = (page.viewportSize()?.width ?? 1440) < 768 ? 44 : 36;
    for (const [index, row] of rows.entries()) {
      expect(Math.abs(row.height - height)).toBeLessThan(0.5);
      expect(Math.abs(row.width - rows[0].width)).toBeLessThan(0.5);
      if (index > 0) expect(Math.abs(row.y - rows[index - 1].bottom)).toBeLessThan(0.5);
    }
    for (const value of ["weekly", "long", "locked"]) {
      const frame = await box(byId(page, `${testId}-${value}-row`));
      const actions = await box(byId(page, `${testId}-${value}-row`).locator('[data-part="actions"]'));
      expect(Math.abs(frame.right - actions.right - COMPACT_INSET)).toBeLessThan(1);
      expect(Math.abs(actions.middle - frame.middle)).toBeLessThanOrEqual(1);
    }
    const title = byId(page, `${testId}-long-row`).locator('[data-part="title"]');
    expect(await title.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
    // 选中前后行高不变。
    await byId(page, `${testId}-blank-row`).click();
    expect((await box(byId(page, `${testId}-blank-row`))).height).toBe(rows[4].height);
  });
}

test("点行框空白处选中;点操作不选中", async ({ page }) => {
  await openStable(page, "fields");
  const row = byId(page, "demo-row-actions-long-row");
  await row.getByRole("button", { name: "重命名" }).click();
  await expect(byId(page, "demo-row-actions-long")).not.toBeChecked();
  await row.click({ position: { x: 4, y: 4 } });
  await expect(byId(page, "demo-row-actions-long")).toBeChecked();
});
