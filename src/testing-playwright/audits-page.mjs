/**
 * 页面级不变量(0.34.0;依赖 `installKit`):
 * 1. `page-save-buttons`:同一页面(主内容区)里可见的「保存 / Save」按钮(名字以它开头)多于一个 —— 整页一个 SaveBar 或一个表单页脚;
 * 2. `card-in-card`:卡片 / 面板表面(`data-part="card"` / `"panel"`,去外观的 `data-surface="plain"` 除外)套在另一个卡片里;
 * 3. `settings-width`:SettingsPageTemplate 的设置分组栏(`data-template="settings"` 里的 `data-part="template-body"`)宽于上限(默认 64rem)。
 *    量分组栏而不是模板根:左侧导航不占设置宽度,`constrain="body"` 时页头(页签)本来就满宽。
 *    声明不限宽的模板(`maxWidth="full"`,分组栏带 `data-max-width="full"`)不量。
 * 浮层(对话框 / 抽屉 / 侧滑面板 / 菜单)里的内容不算页面主内容。
 * 「页面」= 最近的 `[data-align-scope="page"]`(陈列站每个演示区块、宿主同屏多页面时标注)→ `main` / `[role="main"]` → 整个文档。
 */

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

export function auditSaveButtonsInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const OVERLAY =
    '[role="dialog"],[role="alertdialog"],[aria-modal="true"],[role="menu"],[role="listbox"],.ant-modal-root,.ant-drawer,.ant-popover';
  // 「保存的视图」「Saved views」之类不是保存动作。
  const SAVE = /^(?:保存(?!的)|save\b)/i;
  const nameOf = (el) => (el.getAttribute("aria-label") ?? (el.matches("input") ? el.value : el.textContent) ?? "").replace(/\s+/g, " ").trim();
  const scopeOf = (el) => el.closest('[data-align-scope="page"]') ?? el.closest('main,[role="main"]') ?? document.body;
  const scopes = new Map();
  const buttons = document.querySelectorAll('button,[role="button"],input[type="submit"],input[type="button"]');
  for (const button of Array.from(buttons)) {
    if (!kit.visible(button) || button.closest(`${OVERLAY},[aria-hidden="true"],[inert]`) || !SAVE.test(nameOf(button))) continue;
    const scope = scopeOf(button);
    scopes.set(scope, [...(scopes.get(scope) ?? []), button]);
  }
  scopes.forEach((list) => {
    if (list.length < 2) return;
    const names = list.map(nameOf).join(" / ");
    for (const button of list.slice(1)) {
      kit.report(out, { rule: "page-save-buttons", el: button, delta: list.length - 1, detail: `${list.length} save buttons on one page (${names}); use one SaveBar / form footer` });
    }
  });
  return out;
}

export function auditCardNestingInPage() {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const CARD = '[data-part="card"]:not([data-surface="plain"]),[data-part="panel"]';
  const OVERLAY = '[role="dialog"],[role="alertdialog"],[aria-modal="true"],.ant-modal-root,.ant-drawer,.ant-popover';
  for (const card of Array.from(document.querySelectorAll(CARD))) {
    const outer = card.parentElement?.closest(CARD);
    if (!outer || !kit.visible(card) || !kit.visible(outer)) continue;
    const overlay = card.closest(OVERLAY);
    if (overlay && outer.contains(overlay)) continue; // 卡片里打开的(未传送的)浮层,浮层自成一层
    kit.report(out, { rule: "card-in-card", el: card, delta: 1, detail: `card surface nested in ${kit.label(outer)}; use CardInset / a section inside one card` });
  }
  return out;
}

/** `opts.maxRem`:设置页上限(rem),默认 64。 */
export function auditSettingsWidthInPage(opts = {}) {
  const kit = window.__easyAlignKit;
  if (!kit) throw new Error("alignment kit not installed");
  const out = [];
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const cap = (opts.maxRem ?? 64) * rem;
  for (const body of Array.from(document.querySelectorAll('[data-template="settings"] [data-part="template-body"]'))) {
    if (!kit.visible(body) || body.getAttribute("data-max-width") === "full") continue;
    const width = body.getBoundingClientRect().width;
    if (width > cap) kit.push(out, { rule: "settings-width", el: body, delta: width - cap, detail: `settings body ${width.toFixed(1)}px > max ${cap.toFixed(1)}px (${opts.maxRem ?? 64}rem)` });
  }
  return out;
}
