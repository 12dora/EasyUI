/**
 * 表单栅格的排版测量合批:一页上百个栅格同时挂载 / 改尺寸时,逐个「读排版 → 写标记」会让每个栅格都强制一次整页重排。
 * 这里把同一批里所有栅格的读放在一起、写放在一起,整批最多两次重排:
 * 先弹性跨度(`form-grid-flex.ts`,它决定格子落在哪一行),再无标签行(`form-grid-frame.tsx`,按落定的行判断)。
 *
 * - `soon`:微任务里跑,仍在本帧绘制前(挂载、格子增删改);`frame`:下一帧绘制前跑(尺寸变化,不在尺寸回调里改布局)。
 */

/** 一次测量:只读排版,返回写标记的函数;没有要写的返回 `null`。 */
export type GridRead = () => (() => void) | null;

type View = Window & typeof globalThis;

const STAGES = ["span", "row"] as const;
export type GridStage = (typeof STAGES)[number];
type Queue = Record<GridStage, Set<GridRead>>;

const emptyQueue = (): Queue => ({ span: new Set(), row: new Set() });

let soon = emptyQueue();
const frames = new WeakMap<View, { queue: Queue; handle: number }>();

function run(queue: Queue): void {
  for (const stage of STAGES) {
    const writes = Array.from(queue[stage], (read) => read());
    for (const write of writes) write?.();
  }
}

function runSoon(): void {
  const queue = soon;
  soon = emptyQueue();
  run(queue);
}

export function readSoon(stage: GridStage, read: GridRead): void {
  if (STAGES.every((name) => soon[name].size === 0)) queueMicrotask(runSoon);
  soon[stage].add(read);
}

export function readNextFrame(view: View, stage: GridStage, read: GridRead): void {
  let pending = frames.get(view);
  if (!pending) {
    const created = { queue: emptyQueue(), handle: 0 };
    created.handle = view.requestAnimationFrame(() => {
      frames.delete(view);
      run(created.queue);
    });
    frames.set(view, created);
    pending = created;
  }
  pending.queue[stage].add(read);
}

/** 栅格卸载:撤掉还没跑的测量;这一帧没有别的测量时连帧一起撤。 */
export function cancelRead(view: View, stage: GridStage, read: GridRead): void {
  soon[stage].delete(read);
  const pending = frames.get(view);
  if (!pending?.queue[stage].delete(read)) return;
  if (STAGES.some((name) => pending.queue[name].size > 0)) return;
  view.cancelAnimationFrame(pending.handle);
  frames.delete(view);
}

/**
 * 栅格尺寸变化时下一帧重量。观察器挂上后必有一次首报:宽与挂载时量的一样就跳过(刚量过,没有新东西)。
 * `mountedWidth` 取挂载测量时读到的宽(`clientWidth`)。
 */
export function observeGridSize(view: View, body: HTMLElement, mountedWidth: () => number | null, onChange: () => void): (() => void) | null {
  if (typeof view.ResizeObserver !== "function") return null;
  let first = true;
  const observer = new view.ResizeObserver((entries) => {
    const width = entries?.[0]?.contentRect?.width;
    const unchanged = first && width !== undefined && Math.round(width) === mountedWidth();
    first = false;
    if (!unchanged) onChange();
  });
  observer.observe(body);
  return () => observer.disconnect();
}
