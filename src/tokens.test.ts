/**
 * 用户风险:antd 的 JS 主题读不到 CSS 变量,只能拿 tokens.ts 里的解析值。只要其中一个值
 * 和 theme.css 的 `:root` 默认值对不上,antd 表格 / 输入框就会和原生 EasyUI 页面差一个色号、
 * 一档阴影或一个圆角 —— 肉眼难查,所以逐项比对样式表文本。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { ANTD_NAVY_BUTTON_TOKEN, CONTROL as CONTROL_FROM_CONTROL_TOKENS, CONTROL_STATE } from "./control-tokens";
import {
  EASY_ANTD_COMPONENTS,
  EASY_ANTD_THEME_TOKEN,
  EASY_FORM_ITEM_GAP,
  EASY_FORM_LABEL_GAP,
  easyAntdMotionToken,
  easyRadiusCssVars,
} from "./antd/theme";
import { DURATION, DURATION_CSS_VAR, EASE_OUT_PAPER, EASE_PRESS } from "./motion";
import {
  appearanceTokens,
  COLOR,
  COLOR_CSS_VAR,
  CONTROL,
  DENSITY_CSS_VAR,
  DENSITY_SCALE,
  DURATION,
  EASING,
  FONT,
  hexToRgb,
  LABEL_FONT_WEIGHT,
  NAVY_ACTION,
  RADIUS,
  SHADOW,
  STATUS_COLOR,
  STATUS_CSS_VAR,
  TYPE_SCALE,
  toCssChannels,
  toCubicBezier,
  withAlpha,
} from "./tokens";

const css = readFileSync(new URL("./theme.css", import.meta.url), "utf8");

/** 只看裸 `:root { … }` 块(不含 `:root[data-ui-density=…]` 的密度覆盖)。 */
const rootBlocks = Array.from(css.matchAll(/(^|\n):root\s*\{([^}]*)\}/g), (m) => m[2]).join("\n");

function rootVar(name: string): string | undefined {
  const escaped = name.replace(/[-]/g, "\\-");
  return rootBlocks.match(new RegExp(`(?:^|[\\s;])${escaped}:\\s*([^;]+);`))?.[1].trim();
}

/** `226 232 240 / 1` → `226 232 240`:发丝色带了显式 alpha,通道比较时去掉。 */
function channelsOf(name: string): string | undefined {
  return rootVar(name)?.replace(/\s*\/\s*1$/, "");
}

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

describe("tokens.ts ↔ theme.css :root", () => {
  it("每个有 CSS 变量的基础色与 :root 通道一致", () => {
    for (const [key, cssVar] of Object.entries(COLOR_CSS_VAR)) {
      if (cssVar === null) continue;
      expect(channelsOf(cssVar), `${key} → ${cssVar}`).toBe(toCssChannels(COLOR[key as keyof typeof COLOR]));
    }
  });

  it("变量名与键名一一对应(驼峰 ↔ 连字符),没有纯 JS 值", () => {
    const jsOnly = Object.entries(COLOR_CSS_VAR).filter(([, cssVar]) => cssVar === null).map(([key]) => key);
    expect(jsOnly).toEqual([]);
    expect(channelsOf("--amber-active")).toBe(toCssChannels(COLOR.amberActive));
    for (const [key, cssVar] of Object.entries(COLOR_CSS_VAR)) {
      if (cssVar !== null) expect(cssVar).toBe(`--${kebab(key)}`);
    }
  });

  it("状态色与 --status-* 一致", () => {
    for (const [key, cssVar] of Object.entries(STATUS_CSS_VAR)) {
      expect(cssVar).toBe(`--status-${kebab(key)}`);
      expect(channelsOf(cssVar), cssVar).toBe(toCssChannels(STATUS_COLOR[key as keyof typeof STATUS_COLOR]));
    }
  });

  it("图表色系(分类面积档 / 线条档 / 浅底 / 顺序 / 发散)与 :root 的 --chart-* 一致,形状固定", () => {
    const { series, seriesStrong, seriesSoft, sequential, diverging } = appearanceTokens("navy", "light", null).chart;
    expect([series.length, seriesStrong.length, seriesSoft.length, sequential.length, diverging.negative.length, diverging.positive.length]).toEqual([10, 10, 10, 7, 3, 3]);
    series.forEach((hex, i) => expect(channelsOf(`--chart-${i + 1}`), `--chart-${i + 1}`).toBe(toCssChannels(hex)));
    seriesStrong.forEach((hex, i) => expect(channelsOf(`--chart-${i + 1}-strong`), `--chart-${i + 1}-strong`).toBe(toCssChannels(hex)));
    seriesSoft.forEach((hex, i) => expect(channelsOf(`--chart-${i + 1}-soft`), `--chart-${i + 1}-soft`).toBe(toCssChannels(hex)));
    sequential.forEach((hex, i) => expect(channelsOf(`--chart-seq-${i + 1}`), `--chart-seq-${i + 1}`).toBe(toCssChannels(hex)));
    // negative / positive 由弱到强:下标 0 ↔ `-1`。
    diverging.negative.forEach((hex, i) => expect(channelsOf(`--chart-div-neg-${i + 1}`)).toBe(toCssChannels(hex)));
    diverging.positive.forEach((hex, i) => expect(channelsOf(`--chart-div-pos-${i + 1}`)).toBe(toCssChannels(hex)));
    expect(channelsOf("--chart-div-mid")).toBe(toCssChannels(diverging.mid));
    expect(seriesStrong[0]).toBe(COLOR.amber);
  });

  it("导航选中令牌:--nav-active = 链接档 --amber", () => {
    expect(COLOR.navActive).toBe(COLOR.amber);
    expect(channelsOf("--nav-active")).toBe(channelsOf("--amber"));
  });

  it("圆角:CSS 字符串与 --radius-* 一致,且与 CONTROL 的 px 数值一致", () => {
    expect(RADIUS.control).toBe(rootVar("--radius-control"));
    expect(RADIUS.surface).toBe(rootVar("--radius-surface"));
    expect(RADIUS.dialog).toBe(rootVar("--radius-dialog"));
    expect([RADIUS.control, RADIUS.surface, RADIUS.dialog]).toEqual(["6px", "8px", "12px"]);
    expect(RADIUS.control).toBe(`${CONTROL.radius}px`);
    expect(RADIUS.surface).toBe(`${CONTROL.surfaceRadius}px`);
    expect(RADIUS.dialog).toBe(`${CONTROL.dialogRadius}px`);
  });

  it("三档阴影由 --shadow-ink 构成,代入默认墨色后与 SHADOW 逐字一致", () => {
    const ink = rootVar("--shadow-ink")!;
    expect(ink).toBe("31 35 41");
    for (const name of ["card", "raised", "overlay"] as const) {
      const declared = rootVar(`--shadow-${name}`)!;
      expect(declared, name).toContain("rgb(var(--shadow-ink) /");
      expect(declared.replaceAll("var(--shadow-ink)", ink), name).toBe(SHADOW[name]);
    }
  });

});

describe("tokens.ts ↔ theme.css :root(动作色 / 动效 / 字号)", () => {
  it("主按钮基色 / 悬停 / 按下 = --action / --action-hover / --ink-active;--ink-hover 是 --action-hover 的别名", () => {
    expect(channelsOf("--action")).toBe(toCssChannels(NAVY_ACTION.base));
    expect(channelsOf("--action-hover")).toBe(toCssChannels(NAVY_ACTION.hover));
    expect(channelsOf("--ink-hover")).toBe(toCssChannels(NAVY_ACTION.hover));
    expect(channelsOf("--ink-active")).toBe(toCssChannels(NAVY_ACTION.active));
  });

  it("遮罩与阴影墨色默认 = --ink", () => {
    expect(channelsOf("--overlay-scrim")).toBe(toCssChannels(COLOR.ink));
    expect(channelsOf("--shadow-ink")).toBe(toCssChannels(COLOR.ink));
  });

  it("动效时长与曲线与 --duration-* / --ease-* 一致", () => {
    for (const [key, cssVar] of Object.entries(DURATION_CSS_VAR)) {
      expect(rootVar(cssVar), cssVar).toBe(`${DURATION[key as keyof typeof DURATION]}s`);
    }
    expect(EASING.outPaper).toBe(rootVar("--ease-out-paper"));
    expect(EASING.press).toBe(rootVar("--ease-press"));
    expect(EASING.pop).toBe(rootVar("--ease-pop"));
  });

  it("字号档与 --text-size-* 一致", () => {
    for (const [key, step] of Object.entries(TYPE_SCALE)) {
      const name = `--text-size-${kebab(key)}`;
      expect(rootVar(name), name).toBe(`${step.size}px`);
      expect(rootVar(`${name}-lh`), `${name}-lh`).toBe(`${step.lineHeight}px`);
    }
  });

  it("字号档:正文 14/22、说明 12/18、字段标签 13/20 medium、卡片 / 区块标题 16/24、页标题 22", () => {
    expect(TYPE_SCALE.body).toEqual({ size: 14, lineHeight: 22 });
    expect(TYPE_SCALE.caption).toEqual({ size: 12, lineHeight: 18 });
    expect(TYPE_SCALE.label).toEqual({ size: 13, lineHeight: 20 });
    expect(TYPE_SCALE.cardTitle).toEqual(TYPE_SCALE.sectionTitle);
    expect(TYPE_SCALE.sectionTitle).toEqual({ size: 16, lineHeight: 24 });
    expect(TYPE_SCALE.pageTitle).toEqual({ size: 22, lineHeight: 28 });
    expect(rootVar("--text-size-label-weight")).toBe(String(LABEL_FONT_WEIGHT));
    expect(LABEL_FONT_WEIGHT).toBe(500);
  });

  it("半高档:控件 16px = md 的一半,文字 micro 12/14 的行盒 + 上下边框正好 16;xs / sm 仍是 24", () => {
    expect(CONTROL.height2XS).toBe(16);
    expect(CONTROL.height2XS * 2).toBe(CONTROL.height);
    expect(TYPE_SCALE.micro).toEqual({ size: 12, lineHeight: 14 });
    expect(TYPE_SCALE.micro.lineHeight + 2).toBe(CONTROL.height2XS);
    expect(CONTROL).toMatchObject({ heightXS: 24, heightSM: 24 });
    expect(css).toContain("--text-micro: var(--text-size-micro);");
    expect(css).toContain("--text-micro--line-height: var(--text-size-micro-lh);");
  });

  it("@theme 把 text-label 连同行高与字重一起注册(标签不必再写 font-medium)", () => {
    expect(css).toContain("--text-label: var(--text-size-label);");
    expect(css).toContain("--text-label--line-height: var(--text-size-label-lh);");
    expect(css).toContain("--text-label--font-weight: var(--text-size-label-weight);");
  });

  it("字体只引用 :root 里确实声明过的变量", () => {
    for (const ref of Object.values(FONT)) {
      const name = ref.match(/^var\((--[a-z-]+)\)$/)?.[1];
      expect(name, ref).toBeTruthy();
      expect(rootVar(name!), name).toBeTruthy();
    }
  });
});

describe("appearanceTokens", () => {
  it("默认预设 navy + 浅色 + 预设主色 = COLOR / STATUS_COLOR / NAVY_ACTION / SHADOW", () => {
    const tokens = appearanceTokens("navy", "light", null);
    expect(tokens.color).toEqual(COLOR);
    expect(tokens.status).toEqual(STATUS_COLOR);
    expect(tokens.navyAction).toEqual(NAVY_ACTION);
    expect(tokens.shadow).toEqual(SHADOW);
  });

  it("主色只换链接 / 操作色族,中性色不动;晴空蓝的操作色恰好是海军蓝", () => {
    const base = appearanceTokens("navy", "light", null);
    const rouge = appearanceTokens("navy", "light", "rouge");
    expect(rouge.color.amber).not.toBe(base.color.amber);
    expect(rouge.color.action).not.toBe(base.color.action);
    expect(rouge.color.ink).toBe(base.color.ink);
    expect(base.color.action).toBe("#0F172A");
    expect(appearanceTokens("gray", "light", null).color.action).toBe("#18181B");
  });

  it("深色:纯黑遮罩 / 阴影墨色,卡片一档极弱纯黑投影,操作色填充上写深色字;云白卡片无阴影", () => {
    const dark = appearanceTokens("navy", "dark", null);
    expect(dark.shadow.overlay).toContain("rgb(0 0 0 /");
    expect(dark.shadow.card).toBe("0 1px 2px rgb(0 0 0 / 0.40)");
    expect(dark.overlayScrim).toBe("#000000");
    expect(dark.color.onAction).toBe("#141518");
    expect(appearanceTokens("cloud", "light", null).shadow.card).toBe("none");
  });
});

describe("派生值不再重复字面量", () => {
  it("control-tokens 的 CONTROL 就是 tokens.ts 的同一个对象", () => {
    expect(CONTROL_FROM_CONTROL_TOKENS).toBe(CONTROL);
  });

  it("CONTROL_STATE 由基础色派生,字符串形态与改动前逐字相同", () => {
    expect(CONTROL_STATE).toMatchObject({
      background: "#FFFFFF",
      border: "rgba(31, 35, 41, 0.15)",
      borderSecondary: "rgba(31, 35, 41, 0.10)",
      hoverBorder: "rgba(31, 35, 41, 0.30)",
      focusBorder: COLOR.amber,
      activeBorder: COLOR.amber,
      primaryActionActive: COLOR.amberActive,
    });
    expect(CONTROL_STATE.primaryActionActive).toBe("#1740AA");
  });

  it("navy 按钮 token 取自 NAVY_ACTION,基色就是 --action", () => {
    expect(ANTD_NAVY_BUTTON_TOKEN).toMatchObject({
      colorPrimary: NAVY_ACTION.base,
      colorPrimaryHover: NAVY_ACTION.hover,
      colorPrimaryActive: NAVY_ACTION.active,
    });
    expect(NAVY_ACTION.base).toBe(COLOR.action);
  });
});

describe("颜色辅助函数", () => {
  it("hex → 通道 / rgba,保留调用方写的透明度位数", () => {
    expect(hexToRgb("#0F172A")).toEqual([15, 23, 42]);
    expect(hexToRgb("#e2e8f0")).toEqual([226, 232, 240]);
    expect(toCssChannels("#FFFFFF")).toBe("255 255 255");
    expect(withAlpha("#0F172A", "0.10")).toBe("rgba(15, 23, 42, 0.10)");
  });

  it("非 6 位 hex 直接报错,不悄悄产出错误颜色", () => {
    expect(() => hexToRgb("#FFF")).toThrow();
    expect(() => hexToRgb("rgb(0 0 0)")).toThrow();
  });

  it("曲线格式与 theme.css 写法一致", () => {
    expect(toCubicBezier([0.4, 0, 0.2, 1])).toBe("cubic-bezier(0.4, 0, 0.2, 1)");
  });
});

describe("antd 主题与原生 EasyUI 对齐", () => {
  it("正文 14px / 小字 12px / 行高 22px(= TYPE_SCALE.body / caption)", () => {
    expect(EASY_ANTD_THEME_TOKEN.fontSize).toBe(14);
    expect(EASY_ANTD_THEME_TOKEN.fontSizeSM).toBe(12);
    expect(EASY_ANTD_THEME_TOKEN.fontSize * EASY_ANTD_THEME_TOKEN.lineHeight).toBeCloseTo(22);
  });

  it("Form 项间距 = theme.css 的 --ui-gap-md(紧凑 4),标签 13px,标签下距 = --ui-field-gap(紧凑 4)", () => {
    const gap = /--ui-gap-md:\s*(\d+)px/.exec(css)?.[1];
    const fieldGap = /--ui-field-gap:\s*(\d+)px/.exec(css)?.[1];
    expect(Number(gap)).toBe(EASY_FORM_ITEM_GAP);
    expect(Number(fieldGap)).toBe(EASY_FORM_LABEL_GAP);
    expect(EASY_ANTD_COMPONENTS.Form).toEqual({ itemMarginBottom: 4, labelFontSize: 13, verticalLabelPadding: "0 0 4px" });
  });

  it("行距三档取值:紧凑 4 / 4 / 8 / 4 / 12,适中 4 / 8 / 12 / 4 / 16,宽松 8 / 16 / 16 / 8 / 24;控件 md 32、sm 24、lg 40", () => {
    expect(DENSITY_SCALE.compact).toMatchObject({
      gapSm: 4, gapMd: 4, gapLg: 8, fieldGap: 4, sectionGap: 12, cardPad: 8, cardHeaderPb: 4, listRowPy: 4, descRowGap: 4, descColGap: 12,
      pageHeaderPb: 4, pageHeaderFactsMt: 4, shellPb: 12, shellPx: 12, shellPxXl: 16, dialogPx: 16, dialogPy: 12,
    });
    expect(DENSITY_SCALE.cozy).toEqual({
      gapSm: 4, gapMd: 8, gapLg: 12, fieldGap: 4, sectionGap: 16, cardPad: 12, cardHeaderPb: 8, listRowPy: 6, descRowGap: 6, descColGap: 16,
      pageHeaderPb: 8, pageHeaderFactsMt: 8, shellPb: 16, shellPx: 16, shellPxXl: 24, dialogPx: 20, dialogPy: 16,
    });
    expect(DENSITY_SCALE.comfortable).toMatchObject({ gapSm: 8, gapMd: 16, gapLg: 16, fieldGap: 8, sectionGap: 24, cardPad: 16, pageHeaderPb: 16, shellPb: 24 });
    expect(CONTROL).toMatchObject({ height: 32, heightSM: 24, heightLG: 40 });
    expect(EASY_ANTD_COMPONENTS.Table).toMatchObject({ cellPaddingBlockSM: 4, cellPaddingBlockMD: 8 });
  });

  it("DENSITY_SCALE 三档 = theme.css 的 :root[data-ui-density=…] 块逐项相等;缺省 :root = compact", () => {
    const names = DENSITY_CSS_VAR;
    expect(Object.keys(names).sort()).toEqual(Object.keys(DENSITY_SCALE.compact).sort());
    for (const [step, values] of Object.entries(DENSITY_SCALE)) {
      const start = css.indexOf(`:root[data-ui-density="${step}"] {`);
      expect(start, step).toBeGreaterThan(0);
      const block = css.slice(start, css.indexOf("}", start));
      for (const [key, name] of Object.entries(names)) {
        expect(new RegExp(`${name}:\\s*(\\d+)px`).exec(block)?.[1], `${step} ${name}`).toBe(String(values[key as keyof typeof values]));
        if (step === "compact") expect(rootVar(name), `:root ${name}`).toBe(`${values[key as keyof typeof values]}px`);
      }
    }
  });
});

describe("antd 主题与原生 EasyUI 对齐(动效 / 圆角 / 触屏)", () => {
  it("动效时长 / 曲线取自 motion.ts", () => {
    expect(EASY_ANTD_THEME_TOKEN).toMatchObject({
      motionDurationFast: `${DURATION.fast}s`,
      motionDurationMid: `${DURATION.base}s`,
      motionDurationSlow: `${DURATION.slow}s`,
      motionEaseOut: toCubicBezier(EASE_OUT_PAPER),
      motionEaseInOut: toCubicBezier(EASE_PRESS),
    });
  });

  it("动效级别:none 关闭、subtle 时长 ×0.6、default 不改", () => {
    // 关闭时三档时长一并归零:主题固定了 motionDuration*,只写 motion:false 会从 CSS 变量漏出原时长。
    expect(easyAntdMotionToken("none")).toEqual({ motion: false, motionDurationFast: "0s", motionDurationMid: "0s", motionDurationSlow: "0s" });
    expect(easyAntdMotionToken("default")).toEqual({});
    expect(easyAntdMotionToken("subtle").motionDurationMid).toBe(`${Math.round(DURATION.base * 600) / 1000}s`);
  });

  it("圆角写成 CSS 变量", () => {
    expect(easyRadiusCssVars({ control: 6, surface: 12 })).toEqual({ "--radius-control": "6px", "--radius-surface": "12px" });
    expect(easyRadiusCssVars({})).toEqual({});
  });

  it("触屏下原生与 antd 输入框 16px,防 iOS 聚焦放大", () => {
    const block = /@media \(pointer: coarse\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    expect(block).toContain(".ant-input");
    expect(block).toContain("font-size: 16px");
  });

  it("触屏下 antd 单行输入框行高 22px(= 正文行高),盒高仍是 32px;不写 height,textarea 不受影响", () => {
    const block = /@media \(pointer: coarse\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    const rule = /([^{}]*)\{\s*line-height: 22px;\s*\}/.exec(block);
    expect(rule).not.toBeNull();
    const selectors = rule![1].split(",").map((s) => s.trim());
    expect(selectors).toEqual(expect.arrayContaining(["input.ant-input", ".ant-input-number-input", ".ant-picker-input > input"]));
    expect(selectors).not.toContain(".ant-input");
    expect(block).not.toMatch(/(^|[^-])height:/);
  });

  it("触屏下 antd large 输入框行高 24px(lineHeightLG),盒高仍是 40px;Select 用 antd 6 的 .ant-select-input", () => {
    const block = /@media \(pointer: coarse\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    const rule = /([^{}]*)\{\s*line-height: 24px;\s*\}/.exec(block);
    expect(rule).not.toBeNull();
    const selectors = rule![1].split(",").map((s) => s.trim());
    expect(selectors).toEqual(["input.ant-input-lg", ".ant-input-number-lg .ant-input-number-input", ".ant-picker-large .ant-picker-input > input"]);
    expect(block).toContain(".ant-select-input");
    expect(block).not.toContain(".ant-select-selection-search-input");
  });
});
