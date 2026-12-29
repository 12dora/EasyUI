import { expect, test, type Page } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 算式行(`FormulaRow`,陈列页 `#/form` 的「算式行」)的几何:
 * - 每个算子的中线 = 各项输入框的中线(±0.5px),各项输入框顶边对齐 —— 包括某一项显示错误时;
 * - 各项输入框等宽、在同一行(手机宽度 375 也一样),算子落在相邻两项之间。
 * 用户风险:算子跟着标签或消息行走(按偏移量调出来的对齐),报错后整行歪掉;窄屏时算式折成几行。
 */

interface Geometry {
  inputs: { top: number; centerY: number; left: number; right: number; width: number }[];
  operators: { centerY: number; left: number; right: number }[];
}

async function measure(page: Page, testId: string): Promise<Geometry> {
  const row = page.locator(`[data-test-id="${testId}"]`);
  await row.scrollIntoViewIfNeeded();
  return row.evaluate((root) => {
    const rect = (el: Element) => el.getBoundingClientRect();
    const inputs = [...root.querySelectorAll<HTMLElement>("[data-part='field-control'] input")].map((input) => {
      const r = rect(input);
      return { top: r.top, centerY: r.top + r.height / 2, left: r.left, right: r.right, width: r.width };
    });
    const operators = [...root.querySelectorAll<HTMLElement>("[data-part='formula-operator']")].map((op) => {
      const r = rect(op);
      return { centerY: r.top + r.height / 2, left: r.left, right: r.right };
    });
    return { inputs, operators };
  });
}

function expectAligned(geometry: Geometry) {
  expect(geometry.inputs).toHaveLength(3);
  expect(geometry.operators).toHaveLength(2);
  const [first] = geometry.inputs;
  for (const input of geometry.inputs) {
    expect(Math.abs(input.top - first!.top)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(input.width - first!.width)).toBeLessThanOrEqual(1);
  }
  geometry.operators.forEach((op, index) => {
    expect(Math.abs(op.centerY - first!.centerY)).toBeLessThanOrEqual(0.5);
    expect(op.left).toBeGreaterThanOrEqual(geometry.inputs[index]!.right - 0.5);
    expect(op.right).toBeLessThanOrEqual(geometry.inputs[index + 1]!.left + 0.5);
  });
}

for (const width of [1280, 375]) {
  test.describe(`FormulaRow @ ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("operators sit on the input track, also when one term shows an error", async ({ page }) => {
      await openStable(page, "form");
      expectAligned(await measure(page, "formula-row"));
      const withError = await measure(page, "formula-row-error");
      expectAligned(withError);
      await expect(page.locator('[data-test-id="formula-row-error"] [data-part="field-error"]')).toBeVisible();
    });
  });
}
