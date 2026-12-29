import { expect, test, type Page } from "@playwright/test";

import { collectAlignmentViolations, openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 智能识别的版式:1600 三栏并排、1280 列表 + 页签、390 单栏(先列表后内容);每档不横向溢出,
 * 字段获得焦点后原文里的依据滚进可见区。
 */
const PANES = "[data-part='ai-assistant']";

async function open(page: Page, width: number, route: string): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await openStable(page, route);
  await page.locator(PANES).waitFor();
}

const box = async (page: Page, selector: string) => {
  const found = await page.locator(selector).first().boundingBox();
  if (!found) throw new Error(`no box: ${selector}`);
  return found;
};

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** 依据整段落在原文滚动区之内。 */
const markInside = (page: Page) =>
  page.evaluate(() => {
    const mark = document.querySelector("[data-part='ai-evidence']")?.getBoundingClientRect();
    const pane = document.querySelector("[data-part='ai-source'] [data-part='card-body']")?.getBoundingClientRect();
    return Boolean(mark && pane && mark.height > 0 && mark.top >= pane.top && mark.bottom <= pane.bottom);
  });

test("1600: list, source and results stand side by side with one bottom edge", async ({ page }) => {
  await open(page, 1600, "ai-assistant");
  await expect(page.locator(PANES)).toHaveAttribute("data-layout", "columns");
  const [list, source, results] = [await box(page, "[data-part='ai-inbox']"), await box(page, "[data-part='ai-source']"), await box(page, "[data-part='ai-results']")];
  expect(list.width).toBeGreaterThanOrEqual(320);
  expect(list.width).toBeLessThanOrEqual(360);
  expect(source.x).toBeGreaterThanOrEqual(list.x + list.width);
  expect(results.x).toBeGreaterThanOrEqual(source.x + source.width);
  expect(Math.abs(source.y - results.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(source.y + source.height - (list.y + list.height))).toBeLessThanOrEqual(1);
  expect(Math.abs(source.y + source.height - (results.y + results.height))).toBeLessThanOrEqual(1);
  expect(await overflow(page)).toBe(0);
  await expect(page.getByRole("tab")).toHaveCount(0);
});

test("1600: focusing a field marks the quoted passage and scrolls the source to it", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 700 });
  await openStable(page, "ai-assistant");
  // 把原文撑长:依据一开始在可见区之外,才量得出滚动。
  await page.addStyleTag({ content: "[data-part='ai-source'] p { line-height: 80px !important; }" });
  await page.locator("[data-test-id='ai-demo-detail-proposal-customer-phone']").focus();
  await expect(page.locator("[data-part='ai-evidence']")).toHaveText("我的电话：0512-5550 0136");
  await expect.poll(() => markInside(page)).toBe(true);
  expect(await page.locator("[data-part='ai-source'] [data-part='card-body']").evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
});

test("1600: the eight-row rate table fits its card without a horizontal scrollbar", async ({ page }) => {
  await open(page, 1600, "ai-assistant?state=table");
  const table = page.locator("[data-part='ai-table']");
  await expect(table.locator("tr[data-row-key]")).toHaveCount(8);
  const spill = await table.locator(".ant-table-content, .ant-table-body").first().evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(spill).toBeLessThanOrEqual(1);
});

test("1280: results and source are tabs; the quote bar leads to the marked passage", async ({ page }) => {
  await open(page, 1280, "ai-assistant");
  await expect(page.locator(PANES)).toHaveAttribute("data-layout", "split");
  await expect(page.getByRole("tab")).toHaveCount(2);
  await expect(page.locator("[data-part='ai-source']")).toBeHidden();
  const [list, results] = [await box(page, "[data-part='ai-inbox']"), await box(page, "[data-part='ai-results']")];
  expect(results.x).toBeGreaterThanOrEqual(list.x + list.width);
  // 出现依据条时卡片不挪位。
  const before = await box(page, "[data-part='ai-proposal']");
  await page.locator("[data-test-id='ai-demo-detail-proposal-customer-phone']").focus();
  await expect(page.locator("[data-test-id='ai-demo-detail-quote']")).toBeVisible();
  expect((await box(page, "[data-part='ai-proposal']")).y).toBe(before.y);
  await page.locator("[data-test-id='ai-demo-detail-proposal-customer-phone']").fill("0512-5550 0199");
  await page.locator("[data-test-id='ai-demo-detail-view-source']").click();
  await expect(page.locator("[data-part='ai-evidence']")).toBeVisible();
  await expect.poll(() => markInside(page)).toBe(true);
  // 切回来,填的内容还在。
  await page.locator("[data-test-id='ai-demo-detail-tab-proposals']").click();
  await expect(page.locator("[data-test-id='ai-demo-detail-proposal-customer-phone']")).toHaveValue("0512-5550 0199");
  expect(await overflow(page)).toBe(0);
});

test("390: one column; opening an item replaces the list and Back returns to the same row", async ({ page }) => {
  await open(page, 390, "ai-assistant?state=table");
  await expect(page.locator(PANES)).toHaveAttribute("data-layout", "stacked");
  await expect(page.locator("[data-part='ai-inbox']")).toHaveCount(0);
  expect(await overflow(page)).toBe(0);
  const card = await box(page, "[data-part='ai-proposal']");
  expect(card.x).toBeGreaterThanOrEqual(0);
  expect(card.x + card.width).toBeLessThanOrEqual(390);
  await page.locator("[data-test-id='ai-demo-detail-back']").click();
  await expect(page.locator("[data-test-id='ai-demo-list-rates']")).toBeFocused();
  expect(await overflow(page)).toBe(0);
});

for (const state of ["table", "new", "running", "failed", "handled", "consent", "limit"]) {
  test(`no alignment violations in state ${state} at 1440 and 390`, async ({ page }) => {
    for (const width of [1440, 390]) {
      await open(page, width, `ai-assistant?state=${state}`);
      expect(await collectAlignmentViolations(page), `${state} @ ${width}`).toEqual([]);
    }
  });
}

for (const width of [1440, 390]) {
  test(`${width}: picking another customer replaces the derived values and names them; a refused save asks to review`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openStable(page, "ai-proposal-card");
    // 问题里的链接沿用提醒的字号与颜色。
    const link = page.locator("[data-test-id='ai-card-link'] a");
    expect(await link.evaluate((node) => [getComputedStyle(node).color, getComputedStyle(node).fontSize])).toEqual(
      await link.evaluate((node) => [getComputedStyle(node.parentElement!).color, getComputedStyle(node.parentElement!).fontSize]),
    );
    const order = page.locator("[data-test-id='ai-card-order']");
    await order.getByText("示例制造集团有限公司").first().click();
    await expect(order.locator("[data-test-id='ai-card-order-updated']")).toHaveText("已更新：币种、目的港");
    await expect(order.locator("[data-test-id='ai-card-order-port']")).toHaveValue("汉堡");
    await page.locator("[data-test-id='ai-card-changed-confirm']").click();
    await expect(page.locator("[data-test-id='ai-card-changed-updated']")).toContainText("内容已更新，请核对后再确认");
    await expect(page.locator("[data-test-id='ai-card-changed-phone']")).toHaveValue("0512-5550 0199");
    expect(await overflow(page)).toBe(0);
    expect(await collectAlignmentViolations(page)).toEqual([]);
  });
}
