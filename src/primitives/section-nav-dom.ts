/**
 * SectionNav 写回 DOM 的几件小事:粘性目录的 `top`、列尾空白、胶囊条把当前项滚进视野。
 */

/** 粘性目录的 `top`(sticky 口径,px)。读者:目录自己的粘性顶距,或 `SplitPane` 的 `sideStickyTop`。 */
export const SECTION_NAV_TOP_VAR = "--easy-section-nav-top";

/** 列尾空白的高度(px),写在最后一个分区的父节点上;读者:`SectionNav.Tail`。 */
export const SECTION_NAV_TAIL_VAR = "--easy-section-tail";

/**
 * 写目录的 `top`:在 `SplitPane` 侧栏里时写在分栏根上 —— 分栏根算 `--easy-split-top` 时就要读到它;
 * 否则写在目录自己身上。`null` = 页眉量不到,删掉变量让兜底值接着用。
 */
export function writeNavTop(nav: HTMLElement | null, top: number | null): () => void {
  if (!nav) return noop;
  const target = (inSplitSide(nav) ? nav.closest<HTMLElement>('[data-part="split-pane"]') : null) ?? nav;
  if (top === null) {
    target.style.removeProperty(SECTION_NAV_TOP_VAR);
    return noop;
  }
  target.style.setProperty(SECTION_NAV_TOP_VAR, `${Math.round(top)}px`);
  // 写在别人的节点上:目录卸载 / 重写前摘掉,不留下过期的 `top`。
  return () => target.style.removeProperty(SECTION_NAV_TOP_VAR);
}

/** 目录是否放在 `SplitPane` 侧栏里(侧栏自己吸顶,目录不再叠一层 sticky)。 */
export function inSplitSide(nav: Element): boolean {
  return nav.closest('[data-part="split-pane-side"]') !== null;
}

/** 列尾空白写到最后一个分区的父节点上(`SectionNav.Tail` 与它是兄弟,变量往下继承);返回摘除函数。 */
export function writeTail(lastId: string | undefined, height: number): () => void {
  if (lastId === undefined || typeof document === "undefined") return noop;
  const column = document.getElementById(lastId)?.parentElement;
  if (!column) return noop;
  column.style.setProperty(SECTION_NAV_TAIL_VAR, `${Math.max(0, Math.round(height))}px`);
  return () => column.style.removeProperty(SECTION_NAV_TAIL_VAR);
}

function noop(): void {}

/** 胶囊条只横向滚:把当前项滚进条内视野(不碰纵向滚动区,`scrollIntoView` 会连页面一起滚)。 */
export function revealActivePill(nav: HTMLElement | null, id: string | null): void {
  const list = nav?.querySelector<HTMLElement>('[data-part="section-nav-list"]');
  // 条还没布局 / 被隐藏(宽 0)时不动,免得按 0 宽把滚动位置推乱。
  if (!list || id === null || list.clientWidth <= 0) return;
  const pill = [...list.querySelectorAll<HTMLElement>("[data-section-id]")].find((node) => node.dataset.sectionId === id);
  if (!pill) return;
  const left = pill.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
  const right = left + pill.getBoundingClientRect().width;
  if (left < list.scrollLeft) list.scrollLeft = Math.max(0, left - 8);
  else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth + 8;
}
