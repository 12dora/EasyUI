/**
 * 控件类对齐不变量(依赖 `installKit` + `installControlKit`):
 * 1. `control-height` / `control-radius` / `control-font-size`:同一行容器(筛选控件行、页头动作 / 视图、字段控件、工具条)里,
 *    原生与 antd 控件的盒高、圆角、字号一致 —— 高度 24 + 32 混排、antd 圆角 6 对原生 2、antd 14px 对原生 16px 都在这里现形;
 *    粗指针(触屏)下文字控件统一 16px(防 iOS 聚焦放大),`control-font-size` 另报行内低于 16px 的文字控件;
 * 2. `control-size-tier`:原生输入框 / 选择框的实际盒高等于它声明的档位(`data-size` → 24 / 32 / 40,半高 2xs → 16);
 *    antd 半高控件(根类 `easy-size-2xs`,含带前后置标签的 `.ant-input-group-wrapper`)同样核对 16px。半高档只在桌面细指针:粗指针(触屏)下按 sm 核对 24px ——
 *    触屏文字控件 ≥ 16px 字号(`control-font-size`)不放宽,16px 的盒放不下 16px 字,所以半高档在触屏回退到 sm;
 *    半高控件不与同一行的其他档位比高度(见 kit-controls.mjs),粗指针下的 16px 字号另行逐个核对(`control-font-size`)。
 * 3. `field-label-centre`:标签在左的字段(ws-sm 起两列),标签文字与控件垂直居中;`field-control-top`:顶部标签的字段同一行里控件顶边齐;
 * 4. `button-icon-size`:Button 里的图标按档位取 14 / 16 / 20。
 * 词表:filter-controls / page-header-actions / page-header-views / field / field-label / field-control / card-action / card-toolbar / header-actions / segmented-track。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

/**
 * 行容器里的控件一致性,外加全页的档位核对。`opts.rows` 追加宿主自己的行容器选择器(也可给元素标 `data-control-row`)。
 */
export function auditControlRowsInPage(opts = {}) {
  const kit = window.__easyAlignKit;
  const ctl = kit?.controls;
  if (!ctl) throw new Error("control kit not installed");
  const out = [];
  const ROWS = [
    '[data-part="filter-controls"]',
    '[data-part="page-header-actions"]',
    '[data-part="page-header-views"]',
    '[data-part="field-control"]',
    '[data-part="card-action"]',
    '[data-part="card-toolbar"]',
    '[data-part="header-actions"]',
    '[role="toolbar"]',
    "[data-control-row]",
    ...(opts.rows ?? []),
  ].join(",");
  // 触屏:输入 / 选择类控件字号 < 16px 时 iOS 聚焦会整页放大,theme.css 在粗指针下把原生与 antd 一起钉到 16px。
  const TOUCH_FONT_PX = 16;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches === true;
  const auditTouchFont = (items) => {
    for (const i of items) {
      const font = ctl.fontOf(i.el);
      if (font !== null && TOUCH_FONT_PX - font > 0.5) {
        kit.report(out, { rule: "control-font-size", el: i.el, delta: font - TOUCH_FONT_PX, detail: `font-size ${font.toFixed(1)} < ${TOUCH_FONT_PX} on coarse pointer` });
      }
    }
  };
  const auditRow = (container) => {
    const items = ctl.controlsIn(container);
    if (coarse) auditTouchFont(items);
    if (items.length < 2) return;
    kit.spread(out, "control-height", items.map((i) => ({ el: i.el, value: i.height })), "height");
    ctl.spreadStrict(out, "control-radius", items.map((i) => ({ el: i.el, value: ctl.radiusOf(i.el) })), { eps: 0.5, what: "radius" });
    // 字号只在同一档位(同高)的文字控件之间比:sm / md 14、lg 16 本来就不同。
    const byTier = new Map();
    for (const i of items) {
      const tier = ctl.tierOf(i.height);
      if (tier) byTier.set(tier, [...(byTier.get(tier) ?? []), { el: i.el, value: ctl.fontOf(i.el) }]);
    }
    byTier.forEach((group) => ctl.spreadStrict(out, "control-font-size", group, { eps: 0.5, what: "font-size" }));
  };
  document.querySelectorAll(ROWS).forEach((container) => {
    if (kit.visible(container)) auditRow(container);
  });
  // 半高控件不进同行比较(controlsIn 排除),但触屏 16px 字号规则对它们照样成立:粗指针下单独核对(antd 壳取内部输入框的字号)。
  const HALF_ANTD = ".ant-input.easy-size-2xs,.ant-input-affix-wrapper.easy-size-2xs,.ant-input-number.easy-size-2xs,.ant-input-group-wrapper.easy-size-2xs";
  if (coarse) {
    const halves = Array.from(document.querySelectorAll(`input[data-size="2xs"],select[data-size="2xs"],${HALF_ANTD}`)).filter((el) => kit.visible(el) && !el.parentElement?.closest(HALF_ANTD));
    auditTouchFont(halves.map((el) => ({ el })));
  }
  const TIER_PX = { "2xs": coarse ? 24 : 16, sm: 24, md: 32, lg: 40 };
  const checkTier = (el, tier, marker) => {
    const expected = TIER_PX[tier];
    if (!expected || !kit.visible(el)) return;
    const height = el.getBoundingClientRect().height;
    kit.push(out, { rule: "control-size-tier", el, delta: height - expected, detail: `${marker} expects ${expected}px, got ${height.toFixed(1)}px` });
  };
  document.querySelectorAll("input[data-size],select[data-size]").forEach((el) => checkTier(el, el.getAttribute("data-size"), `data-size=${el.getAttribute("data-size")}`));
  document.querySelectorAll(HALF_ANTD).forEach((el) => {
    if (!el.parentElement?.closest(HALF_ANTD)) checkTier(el, "2xs", "easy-size-2xs");
  });
  const seen = new Set();
  return out.filter((v) => {
    const key = `${v.rule}|${v.selector}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}

/** 字段的标签 / 控件对齐:标签在左时垂直居中;顶部标签(固定一行带)时同一行字段的控件顶边相同。 */
export function auditFieldLabelsInPage() {
  const kit = window.__easyAlignKit;
  const ctl = kit?.controls;
  if (!ctl) throw new Error("control kit not installed");
  const out = [];
  const firstControl = (root) => (root ? (ctl.controlsIn(root)[0]?.el ?? null) : null);
  const auditStart = (field) => {
    const label = field.querySelector('[data-part="field-label"] label');
    const control = firstControl(field.querySelector('[data-part="field-control"]'));
    if (!label || !control || !kit.visible(label)) return;
    const l = label.getBoundingClientRect();
    const c = control.getBoundingClientRect();
    const lineHeight = Number.parseFloat(getComputedStyle(label).lineHeight) || 20;
    // 窄工作区回落成纵向(标签在控件上方)与多行标签都不是「同一行居中」的情形。
    if (l.bottom <= c.top + kit.tolerance || l.height > lineHeight * 1.5) return;
    kit.push(out, { rule: "field-label-centre", el: label, delta: l.top + l.height / 2 - (c.top + c.height / 2), detail: "label centre vs control centre" });
  };
  document.querySelectorAll('[data-part="field"][data-label-placement="start"]').forEach(auditStart);
  // 顶部标签:固定标签带(含无标签占位)保证控件在同一水平线;按「同一父级 + 顶边相同」分行。
  // 控件只在控件槽里找:标签带里的说明 / 帮助按钮(24px)不是字段的控件,量到它会把整行的基准抬到标签带上。
  const rows = [];
  document.querySelectorAll('[data-part="field-label"][data-label-band="fixed"],[data-part="field-label-band"]').forEach((band) => {
    const field = band.parentElement;
    const control = field && kit.visible(field) ? firstControl(field.querySelector('[data-part="field-control"]') ?? field) : null;
    if (!field || !control) return;
    const top = field.getBoundingClientRect().top;
    const row = rows.find((r) => r.parent === field.parentElement && Math.abs(r.top - top) <= kit.tolerance);
    if (row) row.items.push({ el: control, value: control.getBoundingClientRect().top });
    else rows.push({ parent: field.parentElement, top, items: [{ el: control, value: control.getBoundingClientRect().top }] });
  });
  rows.forEach((row) => kit.spread(out, "field-control-top", row.items, "top"));
  return out;
}

/** EasyUI Button(`data-part="button"`;宿主自画的图标按钮不量)内的图标按档位:24 高 → 14,32 高 → 16,40 高 → 20(Button 用 `[:where(&)_svg]:size-*` 强制,漏档会在这里现形)。 */
export function auditButtonIconsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const ICON_PX = { 24: 14, 32: 16, 40: 20 };
  const buttons = Array.from(document.querySelectorAll('[data-part="button"]')).filter(kit.visible);
  for (const button of buttons) {
    if (button.getAttribute("aria-busy") === "true") continue;
    const expected = ICON_PX[Math.round(button.getBoundingClientRect().height)];
    const icon = Array.from(button.children).find((c) => c.tagName.toLowerCase() === "svg" && c.getAttribute("data-part") !== "spinner");
    if (!expected || !icon || !kit.visible(icon)) continue;
    const width = icon.getBoundingClientRect().width;
    kit.push(out, { rule: "button-icon-size", el: icon, delta: width - expected, detail: `icon ${width.toFixed(1)}px vs tier ${expected}px` });
  }
  return out;
}
