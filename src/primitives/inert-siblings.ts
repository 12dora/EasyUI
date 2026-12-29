/**
 * 全屏层(挂在 `body` 下的工作区、编辑器)打开期间,把同一父节点下的其余子节点设为 `inert`:
 * Tab、读屏与点击都到不了被盖住的外壳。返回的还原函数只摘掉本次设过的标记。
 *
 * 不动的节点:全屏层自己、`SCRIPT` / `STYLE` / `LINK` / `NOSCRIPT` / `TEMPLATE`、
 * 宿主自己设成 inert 的节点,以及 `keep` 选中的节点(缺省 `[data-toaster]`:提示条里的「撤销」必须仍可点)。
 * 之后才挂到 `body` 的弹层(对话框、下拉)不受影响,并记作「层的弹层」:层重挂(先卸后挂,如切换版本)时
 * 不会被新层冻住;所有层都关掉后这份记录才清空。
 *
 * 打开期间持续跟踪背后的 DOM:新插到全屏层之前的节点(外壳重渲染、替换节点)补上 inert,
 * 追加到全屏层之后的节点算层的弹层;被别处摘掉的 inert 重新设上。
 *
 * 嵌套安全:库设的标记按节点计数。两层全屏叠开时,外层先关只减计数,
 * 内层仍在时外壳保持 inert;最后一层关掉才真正摘除。还原函数重复调用无害。
 * 纯 DOM,不依赖 React。
 */

const SKIPPED_TAGS = new Set(["SCRIPT", "STYLE", "LINK", "NOSCRIPT", "TEMPLATE"]);

export const INERT_KEEP_SELECTOR = "[data-toaster]";

export interface MarkSiblingsInertOptions {
  /** 保持可交互的兄弟节点选择器;缺省 `INERT_KEEP_SELECTOR`。 */
  keep?: string;
}

/** 库设下的 inert 计数;宿主自己设的 inert 不在表里,永远不被摘。 */
const marks = new WeakMap<Element, number>();

function shouldSkip(child: Element, host: Element, keep: string): boolean {
  if (child === host || SKIPPED_TAGS.has(child.tagName)) return true;
  if (child.matches(keep)) return true;
  return child.hasAttribute("inert") && !marks.has(child);
}

function mark(element: Element): void {
  const count = marks.get(element) ?? 0;
  if (count === 0) element.setAttribute("inert", "");
  marks.set(element, count + 1);
}

function unmark(element: Element): void {
  const count = marks.get(element) ?? 0;
  if (count <= 1) {
    marks.delete(element);
    element.removeAttribute("inert");
    return;
  }
  marks.set(element, count - 1);
}

/** 某层打开期间新挂到同一父节点下的节点(多半是层里打开的弹层);之后重挂的层也不冻它们。 */
const layerOwned = new Set<Element>();
/** 当前打开的层数;归零后到下一个微任务才清空 `layerOwned`,同一次提交里「卸旧挂新」的重挂仍认得旧层的弹层。 */
let openLayers = 0;
let generation = 0;

function releaseLayer(): void {
  openLayers -= 1;
  if (openLayers > 0) return;
  const scheduled = generation;
  queueMicrotask(() => {
    if (openLayers === 0 && scheduled === generation) layerOwned.clear();
  });
}

interface LayerWatch {
  host: Element;
  keep: string;
  /** 本层设过 inert 的节点。 */
  marked: Set<Element>;
  observer: MutationObserver | null;
}

function freeze(watch: LayerWatch, element: Element): void {
  mark(element);
  watch.marked.add(element);
  watch.observer?.observe(element, { attributes: true, attributeFilter: ["inert"] });
}

/**
 * 一条 childList 记录里新挂上的节点:排在本层之前的是背景(外壳重渲染 / 替换节点),补上 inert;
 * 排在本层之后的是层里打开的弹层(Portal 追加到末尾),保持可交互并记作层的弹层。
 */
function handleAdded(watch: LayerWatch, record: MutationRecord): void {
  for (const node of Array.from(record.addedNodes)) {
    // 已冻节点被挪动位置(先移除、后插入)不算新节点。
    if (!(node instanceof Element) || node === watch.host || marks.has(node) || !node.isConnected) continue;
    const behind = Boolean(node.compareDocumentPosition(watch.host) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (!behind) layerOwned.add(node);
    else if (!shouldSkip(node, watch.host, watch.keep)) freeze(watch, node);
  }
}

/** 被别处摘掉 inert 的已冻节点:重新设上(只认本层设的)。 */
function handleAttribute(watch: LayerWatch, record: MutationRecord): void {
  const target = record.target;
  if (target instanceof Element && watch.marked.has(target) && !target.hasAttribute("inert")) target.setAttribute("inert", "");
}

function handleRecords(watch: LayerWatch, records: readonly MutationRecord[]): void {
  for (const record of records) {
    if (record.type === "childList") handleAdded(watch, record);
    else handleAttribute(watch, record);
  }
}

export function markSiblingsInert(host: Element, options: MarkSiblingsInertOptions = {}): () => void {
  const keep = options.keep ?? INERT_KEEP_SELECTOR;
  const parent = host.parentElement;
  if (!parent) return () => undefined;
  const watch: LayerWatch = { host, keep, marked: new Set(), observer: null };
  if (typeof MutationObserver !== "undefined") {
    watch.observer = new MutationObserver((records) => handleRecords(watch, records));
    watch.observer.observe(parent, { childList: true });
  }
  for (const child of Array.from(parent.children)) {
    if (!shouldSkip(child, host, keep) && !layerOwned.has(child)) freeze(watch, child);
  }
  openLayers += 1;
  generation += 1;
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    // 还没送达的变更先处理完(关闭前刚挂上的弹层也要记作层的弹层),再停止跟踪。
    if (watch.observer) handleRecords(watch, watch.observer.takeRecords());
    watch.observer?.disconnect();
    for (const element of watch.marked) unmark(element);
    releaseLayer();
  };
}
