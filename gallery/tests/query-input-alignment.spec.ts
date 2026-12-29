import { expect, test, type Page } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * QueryInput 着色覆盖层与 textarea 逐字重叠(陈列页 `#/query-input` 的每个实例,单行与多行)。
 *
 * 用户风险:两层用了不同的字号 / 行高 / 内边距 / 换行规则,文字重影、光标落不到字上(0.31 首版的回归:
 * theme.css 无层的原生字段重置 `font: inherit; color: inherit` 压过 textarea 上的工具类,textarea 取容器的 16px
 * 且文字不透明,覆盖层却是 13px)。量真实计算样式:
 * - 排版逐项相等:font-family / size / weight / style、line-height、letter-spacing、四边内边距与边框、
 *   white-space / overflow-wrap / word-break / tab-size、box-sizing;
 * - 两层的盒完全重合(位置与尺寸);
 * - textarea 文字透明、光标色可见;占位文字(空框)可见。
 * 触屏(`pointer: coarse`,重置把原生输入框钉到 16px)下再量一遍。
 */

const METRICS = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "fontFeatureSettings",
  "lineHeight",
  "letterSpacing",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "whiteSpace",
  "overflowWrap",
  "wordBreak",
  "tabSize",
  "boxSizing",
] as const;

interface Pair {
  index: number;
  diffs: string[];
  rectDiff: number;
  textColor: string;
  caretColor: string;
  placeholderColor: string | null;
}

async function measurePairs(page: Page): Promise<Pair[]> {
  return page.evaluate((metrics) => {
    const boxes = [...document.querySelectorAll<HTMLElement>('[data-part="query-input-text"]')];
    return boxes.map((box, index) => {
      const textarea = box.querySelector("textarea")!;
      const overlay = box.querySelector<HTMLElement>('[data-part="query-input-overlay"]')!;
      const a = getComputedStyle(textarea);
      const b = getComputedStyle(overlay);
      const diffs = metrics
        .filter((name) => a[name as keyof CSSStyleDeclaration] !== b[name as keyof CSSStyleDeclaration])
        .map((name) => `${name}: textarea ${String(a[name as keyof CSSStyleDeclaration])} ≠ overlay ${String(b[name as keyof CSSStyleDeclaration])}`);
      const ra = textarea.getBoundingClientRect();
      const rb = overlay.getBoundingClientRect();
      const rectDiff = Math.max(Math.abs(ra.left - rb.left), Math.abs(ra.top - rb.top), Math.abs(ra.width - rb.width), Math.abs(ra.height - rb.height));
      const placeholderColor = textarea.value === "" && textarea.placeholder ? getComputedStyle(textarea, "::placeholder").color : null;
      return { index, diffs, rectDiff, textColor: a.color, caretColor: a.caretColor, placeholderColor };
    });
  }, [...METRICS]);
}

const TRANSPARENT = /^rgba\(0, 0, 0, 0\)$|^transparent$/;

async function expectAligned(page: Page, coarse = false) {
  await openStable(page, "query-input");
  expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(coarse);
  const pairs = await measurePairs(page);
  expect(pairs.length).toBeGreaterThanOrEqual(5);
  for (const pair of pairs) {
    expect(pair.diffs, `QueryInput #${pair.index} 排版不一致`).toEqual([]);
    expect(pair.rectDiff, `QueryInput #${pair.index} 两层盒不重合`).toBeLessThanOrEqual(0.5);
    expect(pair.textColor, `QueryInput #${pair.index} textarea 文字未透明`).toMatch(TRANSPARENT);
    expect(pair.caretColor, `QueryInput #${pair.index} 光标不可见`).not.toMatch(TRANSPARENT);
    if (pair.placeholderColor !== null) expect(pair.placeholderColor, `QueryInput #${pair.index} 占位文字不可见`).not.toMatch(TRANSPARENT);
  }
}

test.describe("QueryInput overlay alignment", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("desktop: textarea and overlay share one set of metrics", async ({ page }) => {
    await expectAligned(page);
  });

  test("multi-line after expanding: still aligned", async ({ page }) => {
    await openStable(page, "query-input");
    await page.locator('[data-test-id="query-input-demo-expand"]').click();
    const pairs = await measurePairs(page);
    for (const pair of pairs) expect(pair.diffs, `QueryInput #${pair.index} 排版不一致`).toEqual([]);
  });
});

test.describe("QueryInput overlay alignment (coarse pointer)", () => {
  test.use({ viewport: { width: 1024, height: 900 }, hasTouch: true, isMobile: true });

  test("touch: the 16px input reset applies to both layers", async ({ page }) => {
    await expectAligned(page, true);
  });
});
