/**
 * 页宽不变量 `page-width`(依赖 `installKit` + `installPageWidthKit` + `installPageWidthPages` + `installPageWidthChecks`)。
 * 产品规则:**页面占满工作区**,可读行宽交给等宽列表单栅格与内容块,不靠给整页或卡片盒限宽。
 *
 * 量法:
 * 1. 基准 = 每个可见的工作区 `main.easy-workspace` 的内容盒(去掉左右内边距与滚动条)。「页」= `main` 下第一个含页头 / 模板根的
 *    在流子节点(顶部横幅、提示条不会让整页被跳过;都不含时取第一个在流子节点,跳过页脚);页的「顶层盒」= 页头(`data-part="page-header"`),没有页头时取页面模板根(`data-template`);两者都没有的页
 *    (整页出错 / 无权限 / 空状态,内容本来就居中)不量。顶层盒以及它到 `main` 之间的每一层包裹,左右边都要 = 基准(±1px);
 *    只报最里面那一层限宽的盒子;往上走到某一层同一行有兄弟盒(分栏页:页头在其中一栏)就停,不报。宽幅模板(`width="full"`,抵消 `<main>` 留白)比内容盒宽,不算限宽。
 * 2. 显式窄档:页里标了 `data-page-width="narrow"` 的盒子(`FormPageTemplate width="sm|md|lg"`、`SettingsPageTemplate maxWidth="md|lg"`、
 *    `EnterpriseSettingsPageFrame width="readable"`)一律报 —— 包括 `constrain="body"` 这种页头满宽、只有表单栏变窄的写法;第 1 条已报的页不重复报。
 * 3. 吸底条:页级吸底动作条(`FormFooter` `placement="page"`、`SaveBar` 非 `card`,含 FormPageTemplate 的 footer、FormLayout 的 footer 槽)
 *    左右边要与顶层盒一致 —— 白底带阴影的条不能停在半屏处。卡片里的条(贴卡片边)、浮层里的条不量。
 * 4. 卡片 / 分区盒:页里最外层的卡片表面(`card` / `panel` / `form-section`)右边要到顶层盒右边 —— 页头满宽、卡片停在 64rem、
 *    右边一大块空白,读起来像被截断。多栏不量:从卡片到页之间任何一层同一行还有兄弟盒(左右都算:详情侧栏、
 *    并排卡片、换行的 flex 行),或父级是多轨网格(CardGrid 最后一行只剩一张),或父级是换行的 flex 且兄弟不在同一竖列(换行后落单的最后一张)。
 *    已被第 1 / 2 条报出的限宽盒 / 窄档里的卡片不再重复报。
 *
 * 豁免:`data-align-ignore~="page-width"`(或 `*`)写在顶层盒 / 条 / 卡片的祖先上;或模板的 `narrowReason`(落成 `data-width-reason`,
 * 理由写给评审看)。只在桌面视口(≥ `PAGE_WIDTH_MIN_VIEWPORT_PX`)量:更窄时页面本来就占满,`collectAlignmentViolations` 据视口宽度决定是否跑。
 * 取代 `settings-width`(只量设置模板的组列上限,看不见被外层容器限宽的页,且与「占满工作区」相反)。
 */

/** 桌面视口才量页宽。 */
export const PAGE_WIDTH_MIN_VIEWPORT_PX = 1024;

/* ---------- 以下函数经 `page.evaluate` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

/** 页宽基础工具(`window.__easyPageWidthKit`):在流判断、豁免、描述、同行兄弟。 */
export function installPageWidthKit(tolerance = 1) {
  const align = window.__easyAlignKit;
  if (!align) throw new Error("alignment kit not installed");
  const OVERLAY = '[role="dialog"],[role="alertdialog"],[aria-modal="true"],.ant-modal-root,.ant-drawer,.ant-popover';
  const inFlow = (el) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return box.width > 0 && box.height > 0 && style.visibility !== "hidden" && style.position !== "fixed" && style.position !== "absolute";
  };
  /** 有理由的窄档:任一祖先带非空 `data-width-reason`。 */
  const reasoned = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) if ((n.getAttribute("data-width-reason") ?? "").trim()) return true;
    return false;
  };
  const exempt = (el) => align.ignored(el, "page-width") || reasoned(el);
  const describe = (el) => {
    const template = el.getAttribute("data-template");
    const part = el.getAttribute("data-part") ?? (template ? `template=${template}` : null);
    return `${el.tagName.toLowerCase()}${part ? `[${part}]` : ""}`;
  };
  const px = (n) => n.toFixed(1);
  const siblingsOf = (node) => Array.from(node.parentElement?.children ?? []).filter((sib) => sib !== node && inFlow(sib));
  /** 父级是多轨网格,或换行的 flex 且兄弟不全在同一竖列(换行后落单的最后一张卡片)。 */
  const multiTrackParent = (node) => {
    const parent = node.parentElement;
    if (!parent) return false;
    const style = getComputedStyle(parent);
    if (String(style.display ?? "").includes("grid") && String(style.gridTemplateColumns ?? "none").trim().split(/\s+/).length > 1) return true;
    if (!String(style.flexWrap ?? "").startsWith("wrap")) return false;
    const left = node.getBoundingClientRect().left;
    return siblingsOf(node).some((sib) => Math.abs(sib.getBoundingClientRect().left - left) > tolerance);
  };
  /** 同一行还有兄弟盒(左右都算),或父级是多栏容器(见上)。 */
  const besideSibling = (node) => {
    if (multiTrackParent(node)) return true;
    const box = node.getBoundingClientRect();
    return siblingsOf(node).some((sib) => {
      const r = sib.getBoundingClientRect();
      const sameRow = r.top < box.bottom - tolerance && r.bottom > box.top + tolerance;
      return sameRow && (r.left >= box.right - tolerance || r.right <= box.left + tolerance);
    });
  };
  window.__easyPageWidthKit = { OVERLAY, tolerance, inFlow, exempt, describe, px, besideSibling };
}

/** 找页与限宽层(并入 `window.__easyPageWidthKit`):`pages()`、`cappedBox(page)`、`inColumns(el, root)`;依赖 `installPageWidthKit`。 */
export function installPageWidthPages() {
  const align = window.__easyAlignKit;
  const kit = window.__easyPageWidthKit;
  if (!align || !kit) throw new Error("page-width kit not installed");
  const { OVERLAY, tolerance, inFlow, exempt, besideSibling } = kit;
  const TOP = '[data-part="page-header"],[data-template]';
  const inColumns = (el, root) => {
    for (let node = el; node && node !== root; node = node.parentElement) if (node.getBoundingClientRect().width > 0 && besideSibling(node)) return true;
    return false;
  };
  /** 页里第一个在文档流里、不在浮层里的匹配节点(含页根自己)。 */
  const first = (root, selector) => {
    if (root.matches(selector)) return root;
    return Array.from(root.querySelectorAll(selector)).find((el) => inFlow(el) && !el.closest(OVERLAY)) ?? null;
  };
  const contentBox = (main) => {
    const box = main.getBoundingClientRect();
    const style = getComputedStyle(main);
    const left = box.left + main.clientLeft + Number.parseFloat(style.paddingLeft);
    return { left, right: box.left + main.clientLeft + main.clientWidth - Number.parseFloat(style.paddingRight) };
  };
  /** 页根:第一个含页头 / 模板根的在流子节点;都不含时第一个在流子节点(跳过页脚)。 */
  const rootOf = (main) => {
    const children = Array.from(main.children).filter((el) => inFlow(el) && !el.matches('[data-test-id$="footer"], footer'));
    return children.find((el) => first(el, TOP)) ?? children[0] ?? null;
  };
  /** 每个工作区的页:`{ main, root, anchor, left, right }`;没有顶层盒或顶层盒豁免的页跳过。 */
  const pages = () =>
    Array.from(document.querySelectorAll("main.easy-workspace")).flatMap((main) => {
      if (!align.visible(main)) return [];
      const root = rootOf(main);
      const anchor = root ? (first(root, '[data-part="page-header"]') ?? first(root, "[data-template]")) : null;
      if (!anchor || exempt(anchor)) return [];
      return [{ main, root, anchor, ...contentBox(main) }];
    });
  /** 顶层盒到 `main` 之间最里面那一层偏离内容盒的盒子;走到分栏(同行有兄弟)就停。`{ node, box, dLeft, dRight, delta }` 或 null。 */
  const cappedBox = (page) => {
    if (inColumns(page.anchor, page.main)) return null; // 分栏页:页头在其中一栏,不是限宽
    for (let node = page.anchor; node && node !== page.main; node = node.parentElement) {
      const box = node.getBoundingClientRect();
      if (box.width === 0) continue; // display: contents 的包裹层不生成盒子
      const dLeft = box.left - page.left;
      const dRight = page.right - box.right;
      const delta = Math.max(Math.abs(dLeft), Math.abs(dRight));
      const bleed = node.matches('[data-template][data-width="full"]') && dLeft <= tolerance && dRight <= tolerance;
      if (delta > tolerance && !bleed) return { node, box, dLeft, dRight, delta };
    }
    return null;
  };
  Object.assign(kit, { pages, cappedBox, inColumns });
}

/** 页宽的四项检查(`window.__easyPageWidthChecks`),每项 `(out, page, …)`;依赖 `installPageWidthPages`。 */
export function installPageWidthChecks() {
  const align = window.__easyAlignKit;
  const kit = window.__easyPageWidthKit;
  if (!align || !kit?.pages) throw new Error("page-width kit not installed");
  const RULE = "page-width";
  const { OVERLAY, tolerance, describe, px } = kit;
  const CARD = '[data-part="card"],[data-part="panel"]';
  const BOXES = '[data-part="card"],[data-part="panel"],[data-part="form-section"]';
  const BARS = '[data-part="form-footer"][data-placement="page"],[data-part="save-bar"]:not([data-placement="card"])';
  /** 限宽层;报了就返回它(卡片检查据此去重),否则 null。 */
  const top = (out, page) => {
    const hit = kit.cappedBox(page);
    if (!hit) return null;
    const where = `spans ${px(hit.box.left)}–${px(hit.box.right)}px, workspace content is ${px(page.left)}–${px(page.right)}px (left ${px(hit.dLeft)}, right ${px(hit.dRight)})`;
    align.report(out, { rule: RULE, el: hit.node, delta: hit.delta, detail: `${describe(hit.node)} ${where}; pages fill the workspace — cap the content block, not the page` });
    // 去重范围 = 与限宽层同一左右边的最外一层(页头限宽时是整个模板根),其中的卡片同一个原因,不再报。
    let scope = hit.node;
    for (let up = scope.parentElement; up && up !== page.main; up = up.parentElement) {
      const r = up.getBoundingClientRect();
      if (r.width === 0) continue;
      if (Math.abs(r.left - hit.box.left) > tolerance || Math.abs(r.right - hit.box.right) > tolerance) break;
      scope = up;
    }
    return scope;
  };
  /** 显式窄档;返回报出的盒子。 */
  const narrow = (out, page) => {
    const boxes = [...(page.root.matches('[data-page-width="narrow"]') ? [page.root] : []), ...Array.from(page.root.querySelectorAll('[data-page-width="narrow"]'))];
    return boxes.filter((el) => {
      if (!align.visible(el) || el.closest(OVERLAY) || kit.exempt(el)) return false;
      const delta = Math.max(0, page.right - page.left - el.getBoundingClientRect().width);
      align.report(out, { rule: RULE, el, delta, detail: `${describe(el)} uses an explicit narrow width (data-page-width="narrow") without narrowReason; use the default full width, or pass narrowReason` });
      return true;
    });
  };
  const bars = (out, page) => {
    const ref = page.anchor.getBoundingClientRect();
    for (const bar of Array.from(page.root.querySelectorAll(BARS))) {
      if (!align.visible(bar) || bar.closest(OVERLAY) || bar.parentElement?.closest(CARD) || kit.exempt(bar)) continue;
      const box = bar.getBoundingClientRect();
      const dLeft = box.left - ref.left;
      const dRight = ref.right - box.right;
      const delta = Math.max(Math.abs(dLeft), Math.abs(dRight));
      if (delta <= tolerance) continue;
      const where = `spans ${px(box.left)}–${px(box.right)}px, page header is ${px(ref.left)}–${px(ref.right)}px (left ${px(dLeft)}, right ${px(dRight)})`;
      align.report(out, { rule: RULE, el: bar, delta, detail: `${describe(bar)} ${where}; a page-level sticky bar spans the page — use the template footer slot` });
    }
  };
  /** 最外层卡片 / 分区盒;`reported` 里的限宽盒 / 窄档内的卡片不再报。 */
  const cards = (out, page, reported) => {
    const ref = page.anchor.getBoundingClientRect();
    for (const card of Array.from(page.root.querySelectorAll(BOXES))) {
      if (!kit.inFlow(card) || card.parentElement?.closest(BOXES) || card.closest(OVERLAY) || kit.exempt(card)) continue;
      if (reported.some((box) => box.contains(card))) continue;
      const box = card.getBoundingClientRect();
      const dRight = ref.right - box.right;
      if (dRight <= tolerance || kit.inColumns(card, page.root)) continue;
      const where = `ends at ${px(box.right)}px, page header ends at ${px(ref.right)}px (short by ${px(dRight)})`;
      align.report(out, { rule: RULE, el: card, delta: dRight, detail: `${describe(card)} ${where}; card / section boxes span the page column — cap long text, not the box` });
    }
  };
  window.__easyPageWidthChecks = { top, narrow, bars, cards };
}

/** `page-width` 违规(桌面视口调用;先装 `installKit`、`installPageWidthKit`、`installPageWidthPages`、`installPageWidthChecks`)。 */
export function auditPageWidthInPage() {
  const kit = window.__easyPageWidthKit;
  const checks = window.__easyPageWidthChecks;
  if (!kit?.pages || !checks) throw new Error("page-width kit not installed");
  const out = [];
  for (const page of kit.pages()) {
    const capped = checks.top(out, page);
    const reported = capped ? [capped] : checks.narrow(out, page);
    checks.bars(out, page);
    checks.cards(out, page, reported);
  }
  return out;
}
