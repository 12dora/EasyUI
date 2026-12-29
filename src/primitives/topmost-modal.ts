/**
 * 「最上层模态」的唯一判断:焦点陷阱(Tab)与 Esc 层栈共用,两边对「上面是否又开了一层」的结论一致。
 * 最上层 = 文档顺序最后、正显示着的 `aria-modal="true"`(库自己的 Dialog / SlideOver / 抽屉,以及 antd Modal / Drawer 等别家模态);
 * 别家模态打开时才挂到 body 末尾,文档顺序就是它与库的层之间的上下关系。
 * 不看焦点:antd Drawer 打开后焦点落在外层 `.ant-drawer` 容器上,带 aria-modal 的面板在它里面,按焦点判断会漏。
 */

/**
 * 真正显示着的层:antd Modal / Drawer 关闭后面板仍挂在 DOM 上(role=dialog + aria-modal + display:none),
 * 不能算作「上面还开着一层」。沿祖先查 hidden / inert / display:none / visibility:hidden。
 */
export function isShowing(el: Element): boolean {
  if (el.closest("[hidden],[inert]") !== null) return false;
  if (getComputedStyle(el).visibility === "hidden") return false;
  for (let node: Element | null = el; node; node = node.parentElement) {
    if (getComputedStyle(node).display === "none") return false;
  }
  return true;
}

/** 两个节点互相包含(或相同):同一层。 */
function related(a: Element, b: Element): boolean {
  return a.contains(b) || b.contains(a);
}

/** 最上层模态(文档顺序最后、正显示着);`counts` 返回 false 的不参与比较。一层都没开时 null。 */
export function topmostModal(counts?: (modal: Element) => boolean): Element | null {
  const modals = Array.from(document.querySelectorAll('[aria-modal="true"]')).filter((modal) => isShowing(modal) && (counts?.(modal) ?? true));
  return modals[modals.length - 1] ?? null;
}

/**
 * 本层(以 `root` 为根)上面是否盖着别的模态:文档顺序最后、正显示着的 aria-modal 既不在 `root` 里、也不包着 `root`。
 * 两个方向都要认:SlideOver 的 aria-modal 在面板上、面板在根里;DesignerWorkspace 之类则是根本身带 aria-modal。
 *
 * `ignore`:不参与比较的模态。Esc 层栈用它排除库自己登记过的其他模态层 —— 它们之间的上下由栈序决定;
 * 同一次提交里一起打开的嵌套层,React 先插入子层的 portal,文档顺序与上下关系相反,不能拿来比。
 */
export function isCoveredByModal(root: Element, ignore?: (modal: Element) => boolean): boolean {
  const top = topmostModal((modal) => related(root, modal) || !ignore?.(modal));
  return top !== null && !related(root, top);
}
