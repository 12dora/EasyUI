import { expect, test, type Locator, type Page } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 级联层在真实浏览器里的效果(探针页 `#/layers-probe`):
 * 1. 实际层序是 theme, base, antd, components, utilities,且 antd 由宿主 CSS 先占位;
 * 2. 工具类不加 `!` 就能盖过 antd;
 * 3. antd 输入框保留自己的底色与字号,EasyUI 原生输入框吃到 reset(透明底);
 * 4. 键盘焦点环(2px 蓝)只出现在 EasyUI 原生控件上,antd 控件用自己的聚焦样式;
 * 5. antd 的运行时样式注入在 `@layer antd` 里。
 */

const LAYER_ORDER = ["theme", "base", "antd", "components", "utilities"];
const AMBER = "rgb(27, 76, 202)";

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  await openStable(page, "layers-probe");
});

/**
 * 实际生效的层序 = 各层名在文档样式表中**第一次出现**的顺序(`@layer a, b;` 声明与 `@layer a {…}` 块都算,
 * 递归 @import)。不直接比对第一条声明的原文:生产构建的 CSS 压缩会把 layers.css 那条声明折叠进后面的
 * 层块(只剩 `@layer antd;` 占位),语义不变;Tailwind 还会在最前面放一个只含 @property 兜底的 `properties` 层。
 */
function effectiveLayerOrder(page: Page): Promise<Array<{ name: string; source: string }>> {
  return page.evaluate(() => {
    const seen = new Map<string, string>();
    const note = (name: string, source: string) => {
      if (!seen.has(name)) seen.set(name, source);
    };
    const walk = (rules: CSSRuleList, source: string) => {
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSLayerStatementRule) rule.nameList.forEach((name) => note(name, source));
        else if (rule instanceof CSSLayerBlockRule) note(rule.name, source);
        else if (rule instanceof CSSImportRule && rule.styleSheet) walk(rule.styleSheet.cssRules, source);
      }
    };
    for (const sheet of Array.from(document.styleSheets)) {
      walk(sheet.cssRules, sheet.href ?? `<style> #${Array.from(document.styleSheets).indexOf(sheet)}`);
    }
    return Array.from(seen, ([name, source]) => ({ name, source }));
  });
}

/** 从起点一路按 Tab,直到焦点落在目标上(最多 12 次);得到的是真正的键盘焦点(:focus-visible)。 */
async function tabTo(page: Page, target: Locator): Promise<void> {
  await page.locator('[data-test-id="layers-start"]').focus();
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("Tab 未能到达目标控件");
}

function outlineOfActive(page: Page): Promise<{ style: string; width: string; color: string }> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return { style: "", width: "", color: "" };
    const cs = getComputedStyle(el);
    return { style: cs.outlineStyle, width: cs.outlineWidth, color: cs.outlineColor };
  });
}

function isAmberRing(o: { style: string; width: string; color: string }): boolean {
  return o.style === "solid" && o.width === "2px" && o.color === AMBER;
}

test("cascade layer order is theme, base, antd, components, utilities", async ({ page }) => {
  const order = await effectiveLayerOrder(page);
  const ours = order.filter((entry) => LAYER_ORDER.includes(entry.name));
  const detail = JSON.stringify(order, null, 2);
  expect(ours.map((entry) => entry.name), detail).toEqual(LAYER_ORDER);
  // antd 必须由宿主 CSS(layers.css)先占位,而不是由运行时注入的 <style> 首次引入(那样会排到最前、被 base 压住)。
  expect(ours.find((entry) => entry.name === "antd")?.source, detail).toMatch(/\.css$/);
});

test("utility classes beat antd without !important", async ({ page }) => {
  const button = page.locator('[data-test-id="layers-antd-button"]');
  await expect(button).toHaveCSS("background-color", "rgb(229, 72, 77)");
  await expect(button).toHaveCSS("color", "rgb(255, 255, 255)");
});

test("antd beats Tailwind base (preflight) — primary button keeps its fill", async ({ page }) => {
  // preflight 的 button { background-color: transparent } 在 @layer base;antd 层必须排在它之后。
  await expect(page.locator('[data-test-id="layers-antd-primary"]')).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("antd input keeps its own look; native EasyUI input gets the reset", async ({ page }) => {
  const antdInput = page.locator('[data-test-id="layers-antd-input"]');
  const antdBg = await antdInput.evaluate((el) => getComputedStyle(el).backgroundColor);
  const antdFont = await antdInput.evaluate((el) => getComputedStyle(el).fontSize);
  expect(antdBg).not.toBe("rgba(0, 0, 0, 0)");
  expect(antdFont).not.toBe("16px");
  await expect(page.locator('[data-test-id="layers-native-input"]')).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("keyboard focus ring only on EasyUI native controls", async ({ page }) => {
  await tabTo(page, page.locator('[data-test-id="layers-antd-input"]'));
  expect(isAmberRing(await outlineOfActive(page)), "antd 输入框不应出现 EasyUI 焦点环").toBe(false);

  await tabTo(page, page.locator('[data-gallery-page="layers-probe"] .ant-select input'));
  expect(isAmberRing(await outlineOfActive(page)), "antd 选择器不应出现 EasyUI 焦点环").toBe(false);

  await tabTo(page, page.locator('[data-test-id="layers-easy-button"]'));
  expect(await outlineOfActive(page)).toEqual({ style: "solid", width: "2px", color: AMBER });
});

test("antd runtime styles are injected inside @layer antd", async ({ page }) => {
  const layered = await page.evaluate(() =>
    Array.from(document.querySelectorAll("style")).some((style) => (style.textContent ?? "").includes("@layer antd")),
  );
  expect(layered).toBe(true);
});
