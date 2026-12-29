/**
 * 操作列的按列对齐:同一张表里,从右数第 k 个动作落在同一列(只有一个动作的行落在最右一列,有「⋯」时它就在最右列)。
 *
 * 列宽 = 本页该列最宽的动作,随操作列的列宽一起量(每表一次,见 `table-column-layout.tsx` 的 `measureListFitColumns`:
 * 先统一读、再统一写),写成表格根节点上的变量;排版全在 `table.css`(`[data-actions-grid]`)。没量到(无布局)时各列按内容宽。
 * 无动作时的弱化说明(`note`)靠右占位,不计入列宽(只计入整块宽),长说明不会把动作列撑开。
 */

/** `actionsColumn` 动作条的标记(`EditableTable` 自己的动作条没有,不参与对齐)。 */
export const ACTIONS_GRID_SELECTOR = "[data-actions-grid]";

/** 列数上限:最多露出 3 个动作 + 「⋯」。与 `table.css` 里的变量个数一致。 */
const MAX_TRACKS = 4;
const TRACK_VAR = "--eui-actions-";
const BLOCK_VAR = "--eui-actions-block";

/** 各列宽(px),下标 0 = 最右一列。 */
export type ActionTracks = readonly number[];

const NO_TRACKS: ActionTracks = [];
/** 各表格根节点上正在用的列宽。 */
const applied = new WeakMap<HTMLElement, ActionTracks>();

/** 菜单入口外面包着 `display: contents` 的节点,量里面真正的按钮。 */
function boxOf(item: Element): Element {
  return item.classList.contains("contents") ? (item.firstElementChild ?? item) : item;
}

function widthsOf(bar: Element): number[] {
  if (bar.querySelector("[data-part='row-action-text']")) return [];
  return Array.from(bar.children, (item) => Math.ceil(boxOf(item).getBoundingClientRect().width)).reverse();
}

function widest(rows: readonly ActionTracks[]): number[] {
  const count = Math.min(MAX_TRACKS, Math.max(0, ...rows.map((row) => row.length)));
  return Array.from({ length: count }, (_, index) => Math.max(...rows.map((row) => row[index] ?? 0)));
}

function barsIn(roots: Iterable<Element>): Element[] {
  return Array.from(roots).flatMap((root) => Array.from(root.querySelectorAll(ACTIONS_GRID_SELECTOR)));
}

export function blockWidthOf(tracks: ActionTracks): number {
  return tracks.reduce((sum, width) => sum + width, 0);
}

/** 量这些格里各列最宽的动作(只读)。`keep`:与表格当前的列宽取大(虚拟表滚进来的行只加宽、不收窄)。 */
export function readActionTracks(root: HTMLElement, cells: Iterable<Element>, keep: boolean): ActionTracks {
  const rows: ActionTracks[] = barsIn(cells).map(widthsOf);
  const tracks = widest(keep ? [...rows, applied.get(root) ?? NO_TRACKS] : rows);
  return blockWidthOf(tracks) > 0 ? tracks : NO_TRACKS;
}

/** 把列宽写到表格根节点上(没变不写)。 */
export function applyActionTracks(root: HTMLElement, tracks: ActionTracks): void {
  const current = applied.get(root) ?? NO_TRACKS;
  if (current.length === tracks.length && current.every((width, index) => width === tracks[index])) return;
  applied.set(root, tracks);
  for (let index = 0; index < MAX_TRACKS; index++) writeVar(root, `${TRACK_VAR}${index + 1}`, tracks[index]);
  writeVar(root, BLOCK_VAR, tracks.length > 0 ? blockWidthOf(tracks) : undefined);
}

function writeVar(root: HTMLElement, name: string, width: number | undefined): void {
  if (width === undefined) root.style.removeProperty(name);
  else root.style.setProperty(name, `${width}px`);
}

/** 新渲染的节点里有动作放不进当前的列(动作盒最小为列宽,更宽的会自己撑开)。 */
export function outgrowsTracks(root: HTMLElement, added: Iterable<Element>): boolean {
  const current = applied.get(root) ?? NO_TRACKS;
  return barsIn(added).some((bar) => widthsOf(bar).some((width, index) => index < MAX_TRACKS && width > (current[index] ?? 0)));
}
