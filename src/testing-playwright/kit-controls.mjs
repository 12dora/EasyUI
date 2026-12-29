/**
 * 控件类审计共用的页内度量工具:在 `installKit` 装好的 `window.__easyAlignKit` 上再挂一个 `controls` 子工具箱。
 * 「控件」= 一行里并排的输入 / 选择 / 按钮(原生与 antd 同等对待,antd 只取最外层壳,不重复数内部的 input / selector)。
 * xs 行内动作(Button `data-size="xs"`)与矮于 sm 档(< 24px)的小部件是有意更小的,不参与同行比较;
 * 半高档(`ControlSize "2xs"`:原生 `data-size="2xs"`、antd 根类 `easy-size-2xs`,`FieldStack` 里的控件)也不参与 ——
 * 它们与同一行的 md 兄弟本来就不同高(粗指针下回到 24px 时同样不比)。
 * 开关(`role="switch"` / antd `.ant-switch`)永远不算控件:小 pill 是有意的,与输入框的对齐由字段控件槽保证(`field-row-align`)。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

export function installControlKit() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const BELOW_SM = 23.5;
  const TIERS = { 24: "sm", 32: "md", 40: "lg" };
  // 控件壳:壳里的东西算它的内部。`.ant-transfer` 是复合控件(搜索框 32 + 移动按钮 24 是 antd 自己的版式,不在同一行),整体当一个不透明控件。
  const WRAPPERS = ".ant-select,.ant-picker,.ant-input-affix-wrapper,.ant-input-number,.ant-input-group-wrapper,.ant-transfer";
  const TRACK = '[data-part="segmented-track"]';
  const NATIVE =
    'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="file"]):not([type="range"]):not([type="color"]),select:not([multiple]),button';
  const SELECTOR = `${NATIVE},.ant-select:not(.ant-select-multiple),.ant-picker,.ant-input-affix-wrapper,.ant-input-number,.ant-input-group-wrapper,.ant-input,${TRACK}`;

  /** 最外层控件:不在另一个控件壳(antd 选择 / 日期 / 输入组、分段轨道)里面。 */
  const isOuter = (el) => !el.parentElement?.closest(`${WRAPPERS},${TRACK}`);
  const isSwitch = (el) => el.matches('[role="switch"],.ant-switch');
  const controlsIn = (container) =>
    Array.from(container.querySelectorAll(SELECTOR))
      // 勾选行(`data-part="checkbox"`)里标签后的 ? 说明按钮不是字段控件:量到它会把勾选字段当成一个下沉 4px 的控件。
      .filter((el) => kit.visible(el) && isOuter(el) && !isSwitch(el) && !el.matches('[data-size="xs"],[data-size="2xs"],.easy-size-2xs') && !el.closest('[data-part="checkbox"]'))
      .map((el) => ({ el, height: el.getBoundingClientRect().height }))
      .filter((item) => item.height > BELOW_SM);

  /** 圆角取真正画边框的那层:antd Select 的壳是透明的,边框在 `.ant-select-selector` 上。 */
  const radiusOf = (el) => {
    // 相接的控件组(antd Space.Compact)按位置各自抹掉相邻侧的圆角,逐个比圆角没有意义。
    if (el.closest(".ant-space-compact")) return null;
    const target = el.matches(".ant-select") ? (el.querySelector(".ant-select-selector") ?? el) : el;
    // 拆分按钮(SplitButton)两半相邻侧有意抹成 0:主动作取左上(外侧)、下拉半边取右上(外侧),两者各自的外侧圆角仍与同行控件比。
    const outerRight = el.matches('[data-part="split-button-toggle"]') && el.closest('[data-part="split-button"]')?.querySelector('[data-part="split-button-primary"]');
    const style = getComputedStyle(target);
    const raw = outerRight ? style.borderTopRightRadius : style.borderTopLeftRadius;
    return raw.includes("%") ? null : Number.parseFloat(raw);
  };
  /**
   * 文字字号取真正显示文字的那层(输入框自己 / antd 内部 input 或 textarea / 已选项);按钮与分段轨道不参与字号比较。
   * 带计数的 antd TextArea 外壳是 `span.ant-input-affix-wrapper`,字号在里面的 textarea 上,外壳本身不是输入面。
   */
  const fontOf = (el) => {
    if (el.matches(`button,${TRACK}`)) return null;
    const inner = el.matches("input,select,textarea") ? el : (el.querySelector("input,textarea") ?? el.querySelector(".ant-select-selection-item") ?? el);
    return Number.parseFloat(getComputedStyle(inner).fontSize);
  };
  /** 与 `kit.spread` 同形,但阈值可调(圆角 2 vs 3、字号 13 vs 14 只差 1px,默认容差会放过)。 */
  const spreadStrict = (out, rule, items, opts) => {
    const usable = items.filter((i) => Number.isFinite(i.value));
    if (usable.length < 2) return;
    const base = Math.min(...usable.map((i) => i.value));
    for (const i of usable) {
      if (i.value - base > opts.eps) kit.report(out, { rule, el: i.el, delta: i.value - base, detail: `${opts.what} ${i.value.toFixed(1)} vs ${base.toFixed(1)}` });
    }
  };
  const px = (value) => Number.parseFloat(value) || 0;
  /** 文字按元素的计算字体渲染的宽度(canvas measureText,加字距);拿不到 2d 上下文时返回 0(不报)。 */
  const textWidth = (el, text) => {
    if (!text) return 0;
    kit.canvas ??= document.createElement("canvas");
    const ctx = kit.canvas.getContext?.("2d");
    if (!ctx) return 0;
    const s = getComputedStyle(el);
    ctx.font = s.font || [s.fontStyle, s.fontWeight, s.fontSize, s.fontFamily].filter(Boolean).join(" ");
    return ctx.measureText(text).width + px(s.letterSpacing) * text.length;
  };
  /** 内容盒宽:盒宽减左右边框与内边距(输入框的文字可用宽)。 */
  const contentWidth = (el) => {
    const s = getComputedStyle(el);
    return el.getBoundingClientRect().width - px(s.borderLeftWidth) - px(s.borderRightWidth) - px(s.paddingLeft) - px(s.paddingRight);
  };
  const clean = (text) => (text ?? "").replace(/\s+/g, " ").trim();
  /** 所在字段(`data-part="field"`)的标签文字;不在字段里为空串。 */
  const fieldLabel = (el) => {
    const field = el.closest('[data-part="field"]');
    if (!field) return "";
    return clean((field.querySelector('[data-part="field-label"] label') ?? field.querySelector('[data-part="field-label"]'))?.textContent);
  };
  const escapeId = (id) => globalThis.CSS?.escape?.(id) ?? id;
  /** 输入框自己的名称:aria-label → aria-labelledby → `<label for>` → 占位。 */
  const inputName = (input) => {
    const own = input.getAttribute("aria-label");
    if (own) return clean(own);
    const ids = (input.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean);
    const byIds = clean(ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" "));
    if (byIds) return byIds;
    const forLabel = input.id ? document.querySelector(`label[for="${escapeId(input.id)}"]`) : null;
    return clean(forLabel?.textContent) || clean(input.getAttribute("placeholder"));
  };
  /** 控件的可读名称:所在字段的标签 → 壳上的 aria-label → 输入框的名称;都没有为空串。 */
  const labelOf = (el) => {
    const fromField = fieldLabel(el);
    if (fromField) return fromField;
    if (el.getAttribute("aria-label")) return clean(el.getAttribute("aria-label"));
    const input = el.matches("input") ? el : el.querySelector("input");
    return input ? inputName(input) : "";
  };
  kit.controls = { controlsIn, radiusOf, fontOf, spreadStrict, textWidth, contentWidth, labelOf, tierOf: (height) => TIERS[Math.round(height)] ?? null };
}
