/**
 * 用户风险:motion-levels.css 里写死的 subtle 时长和 theme.css / DURATION 脱节 ——
 * 改了某个 --duration-* 以后「轻量」档反而比标准档还慢,或者 none 档漏掉某类节点仍在动。
 * 这些都是纯 CSS 文本契约,回归时没有报错信号,所以在这里逐条钉住。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { DURATION, DURATION_CSS_VAR } from "./motion";
import { MOTION_SUBTLE_FACTOR } from "./motion-policy";

const levels = readFileSync(new URL("./motion-levels.css", import.meta.url), "utf8");
const theme = readFileSync(new URL("./theme.css", import.meta.url), "utf8");

/** 取「选择器 { … }」块正文;选择器按原文匹配(含逗号分组的第一行)。 */
function block(css: string, selectorStart: string): string {
  const at = css.indexOf(selectorStart);
  if (at < 0) throw new Error(`找不到选择器:${selectorStart}`);
  const open = css.indexOf("{", at);
  const close = css.indexOf("}", open);
  return css.slice(open + 1, close);
}

function varIn(body: string, name: string): string | undefined {
  const escaped = name.replace(/[-]/g, "\\-");
  return body.match(new RegExp(`${escaped}:\\s*([^;]+);`))?.[1]?.trim();
}

const seconds = (value: number) => `${Math.round(value * 1000) / 1000}s`;

describe("motion-levels.css", () => {
  it("theme.css 在所有规则之前引入 motion-levels.css", () => {
    const at = theme.indexOf('@import "./motion-levels.css";');
    expect(at).toBeGreaterThan(-1);
    expect(theme.indexOf(":root")).toBeGreaterThan(at);
  });

  it("subtle 档每个 --duration-* = DURATION × 0.6", () => {
    const body = block(levels, 'html[data-easy-motion="subtle"]');
    for (const [key, cssVar] of Object.entries(DURATION_CSS_VAR)) {
      expect(varIn(body, cssVar), cssVar).toBe(seconds(DURATION[key as keyof typeof DURATION] * MOTION_SUBTLE_FACTOR));
    }
  });

  it("subtle 里嵌 default 时恢复 DURATION 原值", () => {
    const body = block(levels, '[data-easy-motion="subtle"] [data-easy-motion="default"]');
    for (const [key, cssVar] of Object.entries(DURATION_CSS_VAR)) {
      expect(varIn(body, cssVar), cssVar).toBe(seconds(DURATION[key as keyof typeof DURATION]));
    }
  });

  it("none 档关掉自身、后代与伪元素的动画和过渡(!important)", () => {
    const body = block(levels, '[data-easy-motion="none"],');
    expect(body).toContain("animation: none !important");
    expect(body).toContain("transition: none !important");
    for (const selector of ['[data-easy-motion="none"] *,', '[data-easy-motion="none"] *::before,', '[data-easy-motion="none"] *::after']) {
      expect(levels).toContain(selector);
    }
  });

  it("none 档给靠关键帧显示终态的类兜底(与减少动态同一组)", () => {
    expect(block(levels, '[data-easy-motion="none"] .easy-success-check-circle')).toContain("stroke-dashoffset: 0 !important");
    expect(block(levels, '[data-easy-motion="none"] .easy-async-state-out')).toContain("opacity: 1 !important");
  });
});

describe("theme.css 入场类 fill-mode", () => {
  const enterClasses = [
    ".easy-dialog-panel-enter",
    ".easy-drawer-panel-enter",
    ".easy-drawer-panel-enter-right",
    ".easy-popover-enter",
    ".easy-toast-enter",
  ];

  it.each(enterClasses)("%s 用 backwards,播完不留 transform", (selector) => {
    const body = block(theme, `${selector} {`);
    expect(body).toMatch(/\bbackwards;/);
    expect(body).not.toMatch(/\bboth;/);
  });

  it("SuccessCheck 描边与导航进度收尾的时长用 --duration-* 令牌,不写死毫秒", () => {
    const uses = theme.match(/animation: (?:easySuccessDraw|easyNavProgressDone) [^;]*;/g) ?? [];
    expect(uses).toHaveLength(3);
    for (const use of uses) {
      expect(use).toContain("var(--duration-");
      expect(use).not.toMatch(/\d+ms/);
    }
  });

  it("已无引用的 .easy-section-enter / .easy-tab-panel-enter / .easy-safe-x 不再出现在样式表里", () => {
    expect(theme).not.toMatch(/easy-section-enter|easy-tab-panel-enter|easy-safe-x|easySectionIn|easyTabPanelIn/);
  });

  it("页头没有入场动画:不再有 .easy-page-header-enter 与 easyPageHeaderIn 关键帧", () => {
    expect(theme).not.toMatch(/easy-page-header-enter|easyPageHeaderIn/);
    expect(levels).not.toMatch(/easy-page-header-enter/);
  });

  it(".animate-fade-up 用 backwards", () => {
    expect(theme).toMatch(/\.animate-fade-up \{ animation: fadeUp [^}]*backwards; \}/);
  });

  it("浮层类先读 --easy-motion-duration(组件 motion={{ duration }})", () => {
    for (const selector of [".easy-dialog-panel-exit", ".easy-popover-exit", ".easy-toast-exit", ".easy-drawer-panel-exit"]) {
      expect(block(theme, `${selector} {`), selector).toContain("var(--easy-motion-duration,");
    }
  });
});
