/**
 * 打印动作的状态,按纸面记(同一纸面的自动打印与工具栏「打印」共用):
 * - `idle`:没有在等,或已打印 / 已中止;
 * - `pending`:过了常规兜底超时,仍在等必需部件(如水印分包在重试),落定后照常打印;
 * - `blocked`:必需部件已失败或到必需超时仍未落定,本次不打印;部件恢复后自动回到 `idle`。
 * 工具栏据此在「打印」旁给出提示(`usePrintStatus`)。纯数据,不依赖 React。
 */
export type PrintStatus = { kind: "idle" } | { kind: "pending" } | { kind: "blocked"; reason: string };

export const PRINT_STATUS_IDLE: PrintStatus = { kind: "idle" };
export const PRINT_STATUS_PENDING: PrintStatus = { kind: "pending" };

/** 按纸面记(`null` = 没有纸面、整页);同页多份纸面各提示各的。缺省为 `idle`。 */
const statuses = new Map<HTMLElement | null, PrintStatus>();
const listeners = new Set<() => void>();

export function getPrintStatus(sheet: HTMLElement | null = null): PrintStatus {
  return statuses.get(sheet) ?? PRINT_STATUS_IDLE;
}

export function setPrintStatus(next: PrintStatus, sheet: HTMLElement | null = null): void {
  if (next === getPrintStatus(sheet)) return;
  if (next.kind === "idle") statuses.delete(sheet);
  else statuses.set(sheet, next);
  for (const listener of listeners) listener();
}

/** 清掉全部纸面的状态(测试之间复位用)。 */
export function clearPrintStatuses(): void {
  if (statuses.size === 0) return;
  statuses.clear();
  for (const listener of listeners) listener();
}

export function subscribePrintStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
