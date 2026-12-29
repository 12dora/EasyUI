/**
 * 打印前的「版面已就绪」判定:字体就绪 + 纸面内图片全部加载完或失败;兜底超时后照样放行。
 * 自动打印与工具栏「打印」共用同一判定。
 * 例外:「必须印上」的部件拦着时不放行(打印框印的是整页,`printWhenReady` 查整页里的每份纸面)(`PrintBlockedError`)——部件标 `data-print-blocked`(已失败,
 * 如水印分包取不到)立即拦下;标 `data-print-required` 且 `aria-busy` 的部件不受常规兜底超时约束,
 * 一直等到它落定或到 `REQUIRED_PART_TIMEOUT_MS`(覆盖部件自己的重试周期,如明水印分包的退避重试),
 * 仍未落定才拦下,不出缺了它的纸。
 * 部件的失败提示与重试由部件自己给;等待 / 拦下的状态写进 `print-status.ts`,工具栏据此提示。
 */
import { PRINT_STATUS_IDLE, PRINT_STATUS_PENDING, getPrintStatus, setPrintStatus, type PrintStatus } from "./print-status";

export const AUTO_PRINT_TIMEOUT_MS = 10_000;
/** 必需部件(`data-print-required`)的等待上限:须长于部件的整轮重试(明水印分包首次加载 + 退避 2 / 5 / 10 秒后的末次加载)。 */
export const REQUIRED_PART_TIMEOUT_MS = 45_000;
const POLL_MS = 100;

/** 部件已失败、纸面不能打印(值为原因,如 `watermark`)。 */
const PRINT_BLOCKED_ATTRIBUTE = "data-print-blocked";
/** 部件必须印上:超时仍未落定(`aria-busy`)时不放行。 */
const PRINT_REQUIRED_ATTRIBUTE = "data-print-required";

/** 纸面被必须印上的部件拦下:不弹打印框。 */
export class PrintBlockedError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`print blocked: ${reason}`);
    this.reason = reason;
    this.name = "PrintBlockedError";
  }
}

/** 打印时隐藏的区域(`print.css`):里面的部件不进纸,不拦打印。 */
const PRINT_HIDE_SELECTOR = "[data-print-hide]";

/** 范围内第一个会进纸(不在 `data-print-hide` 区域里)的匹配元素。 */
function printedMatch(scope: HTMLElement | null, selector: string): Element | null {
  if (!scope) return null;
  return Array.from(scope.querySelectorAll(selector)).find((element) => !element.closest(PRINT_HIDE_SELECTOR)) ?? null;
}

/** 拦着打印的原因;没有返回 null。`timedOut` 后仍在加载的必需部件也算。打印时隐藏的区域不算。 */
export function printBlocker(sheet: HTMLElement | null, timedOut = false): string | null {
  const blocked = printedMatch(sheet, `[${PRINT_BLOCKED_ATTRIBUTE}]`);
  if (blocked) return blocked.getAttribute(PRINT_BLOCKED_ATTRIBUTE) || "blocked";
  if (timedOut && requiredPending(sheet)) return "pending";
  return null;
}

/** 是否还有在加载、会进纸的必需部件。 */
function requiredPending(sheet: HTMLElement | null): boolean {
  return printedMatch(sheet, `[${PRINT_REQUIRED_ATTRIBUTE}][aria-busy="true"]`) !== null;
}

function blockedError(sheet: HTMLElement | null, timedOut: boolean): PrintBlockedError | undefined {
  const reason = printBlocker(sheet, timedOut);
  return reason === null ? undefined : new PrintBlockedError(reason);
}

function currentSearch(): string {
  return typeof window === "undefined" ? "" : window.location.search;
}

/** URL 带 `autoprint=0` 时不自动弹打印框(调试版面、只想预览)。 */
export function autoPrintEnabled(search: string = currentSearch()): boolean {
  return new URLSearchParams(search).get("autoprint") !== "0";
}

/**
 * 纸面是否已落定:没有 `aria-busy="true"` 的占位(受保护图片取 blob 期间的占位),
 * 且全部 `<img>` 已 complete(失败的图同样算落定)。没有纸面时视为已落定。
 */
export function sheetSettled(sheet: HTMLElement | null): boolean {
  if (!sheet) return true;
  if (sheet.querySelector('[aria-busy="true"]')) return false;
  return Array.from(sheet.querySelectorAll("img")).every((image) => image.complete);
}

function fontsReady(): Promise<void> {
  const fonts = typeof document === "undefined" ? undefined : (document as { fonts?: { ready?: Promise<unknown> } }).fonts;
  if (!fonts?.ready) return Promise.resolve();
  // 字体加载失败不阻塞打印,按回落字体输出。
  return fonts.ready.then(
    () => undefined,
    () => undefined,
  );
}

export interface WaitForPrintableOptions {
  /** 兜底超时(毫秒),默认 `AUTO_PRINT_TIMEOUT_MS`;到时只剩普通占位就放行。 */
  timeoutMs?: number;
  /** 必需部件的等待上限(毫秒),默认 `REQUIRED_PART_TIMEOUT_MS`;不短于 `timeoutMs`。 */
  requiredTimeoutMs?: number;
  /** 兜底超时已到、仍在等必需部件时调一次。 */
  onRequiredPending?: () => void;
  /** 中止后立即停止轮询、清掉定时器,Promise 以 `signal.reason` 拒绝。 */
  signal?: AbortSignal;
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException("Aborted", "AbortError");
}

/**
 * 等字体与图片落定;最多等 `timeoutMs`(某张图一直挂着也照样能打印)。
 * 必需部件仍在加载时继续等到 `requiredTimeoutMs`;已失败 / 到上限仍在加载时以 `PrintBlockedError` 拒绝(见文件头)。
 * 无论放行、超时、拦下还是中止,轮询与超时定时器都会清掉。
 */
export function waitForPrintable(sheet: HTMLElement | null, options: WaitForPrintableOptions = {}): Promise<void> {
  return waitInScope(sheet, sheet, options);
}

/**
 * 打印框印的是整页:必需部件按整页查(页里每份纸面都要过),页里没挂上的纸面(测试 / 预渲染)只查它自己。
 * 普通占位与图片只等要打印的那份纸面。
 */
export function printScope(sheet: HTMLElement | null): HTMLElement | null {
  if (sheet && !sheet.isConnected) return sheet;
  return liveDocument() ?? sheet;
}

/** 打印框真正要印的整页;服务端为 null。 */
function liveDocument(): HTMLElement | null {
  return typeof document === "undefined" ? null : document.body;
}

/**
 * 弹框前最后一道:按此刻的整页(以及没挂上的纸面自己)再查一次必需部件。落定判定与弹框之间
 * 隔着微任务,期间新挂上 / 刚失败的必需部件,以及传入的纸面不在页里时页上的必需部件,都在这里拦下。
 */
function finalBlocker(sheet: HTMLElement | null): PrintBlockedError | undefined {
  return blockedError(liveDocument(), true) ?? blockedError(printScope(sheet), true);
}

/** `waitForPrintable` 的实体:普通落定看 `sheet`,必需部件看 `scope`。 */
function waitInScope(sheet: HTMLElement | null, scope: HTMLElement | null, options: WaitForPrintableOptions): Promise<void> {
  const { timeoutMs = AUTO_PRINT_TIMEOUT_MS, requiredTimeoutMs = REQUIRED_PART_TIMEOUT_MS, signal, onRequiredPending } = options;
  if (signal?.aborted) return Promise.reject(abortReason(signal));
  return new Promise<void>((resolve, reject) => {
    let poll: ReturnType<typeof setTimeout> | undefined;
    let done = false;
    // 常规兜底已到:只剩普通占位就放行,必需部件仍要等
    let softExpired = false;
    const finish = (error?: unknown) => {
      if (done) return;
      done = true;
      clearTimeout(poll);
      clearTimeout(soft);
      clearTimeout(hard);
      signal?.removeEventListener("abort", onAbort);
      if (error === undefined) resolve();
      else reject(error);
    };
    const onAbort = () => finish(abortReason(signal as AbortSignal));
    // 字体就绪后才查图片;之后每 100ms 复查一次,直到落定 / 拦下 / 超时 / 中止。
    const check = () => {
      if (done) return;
      clearTimeout(poll);
      const blocked = blockedError(scope, false);
      const settled = !requiredPending(scope) && (softExpired || sheetSettled(sheet));
      if (blocked || settled) finish(blocked);
      else poll = setTimeout(check, POLL_MS);
    };
    const soft = setTimeout(() => {
      softExpired = true;
      check();
      if (!done) onRequiredPending?.();
    }, timeoutMs);
    const hard = setTimeout(() => finish(blockedError(scope, true)), Math.max(timeoutMs, requiredTimeoutMs));
    signal?.addEventListener("abort", onAbort, { once: true });
    void fontsReady().then(check);
  });
}

/**
 * 纸面不再被必需部件拦着(没有 `data-print-blocked`,必需部件也都落定)时放行:部件重试成功后据此恢复打印。
 * 观察纸面的 DOM 变动,不轮询;中止时以 `signal.reason` 拒绝。
 */
export function waitForUnblocked(sheet: HTMLElement | null, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortReason(signal));
  if (!sheet || printBlocker(sheet, true) === null) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const finish = (error?: unknown) => {
      observer.disconnect();
      signal?.removeEventListener("abort", onAbort);
      if (error === undefined) resolve();
      else reject(error);
    };
    const onAbort = () => finish(abortReason(signal as AbortSignal));
    const observer = new MutationObserver(() => {
      if (printBlocker(sheet, true) === null) finish();
    });
    observer.observe(sheet, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-busy", "data-print-hide", PRINT_BLOCKED_ATTRIBUTE, PRINT_REQUIRED_ATTRIBUTE] });
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** 各纸面「被拦下」后的恢复观察;按纸面记,一份纸面的打印不动另一份的提示。 */
const unblockWatchers = new Map<HTMLElement | null, AbortController>();

/** 记下某纸面的打印状态;拦下时观察整页,部件恢复后回到 `idle`。 */
function publishStatus(next: PrintStatus, sheet: HTMLElement | null): void {
  unblockWatchers.get(sheet)?.abort();
  unblockWatchers.delete(sheet);
  setPrintStatus(next, sheet);
  if (next.kind !== "blocked") return;
  const controller = new AbortController();
  unblockWatchers.set(sheet, controller);
  waitForUnblocked(printScope(sheet), controller.signal).then(
    () => {
      if (unblockWatchers.get(sheet) === controller) unblockWatchers.delete(sheet);
      if (getPrintStatus(sheet) === next) setPrintStatus(PRINT_STATUS_IDLE, sheet);
    },
    () => undefined,
  );
}

/** 打印页卸载时清掉该纸面的状态(不把「未就绪」带到下一个打印页);别的纸面不动。 */
export function resetPrintStatus(sheet: HTMLElement | null = null): void {
  publishStatus(PRINT_STATUS_IDLE, sheet);
}

/** 各纸面状态的持有者数(自动打印、发起过打印的工具栏);归零才清掉该纸面的提示。 */
const statusOwners = new Map<HTMLElement | null, number>();

/**
 * 登记为某纸面打印状态的持有者;返回释放函数(只生效一次)。最后一个持有者释放时清掉该纸面的状态,
 * 同一纸面的另一个工具栏 / 自动打印还在时提示保留。
 */
export function claimPrintStatus(sheet: HTMLElement | null): () => void {
  statusOwners.set(sheet, (statusOwners.get(sheet) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (statusOwners.get(sheet) ?? 1) - 1;
    if (left > 0) {
      statusOwners.set(sheet, left);
      return;
    }
    statusOwners.delete(sheet);
    resetPrintStatus(sheet);
  };
}

function settleStatus(error: unknown, sheet: HTMLElement | null): void {
  if (error instanceof PrintBlockedError) publishStatus({ kind: "blocked", reason: error.reason }, sheet);
  else publishStatus(PRINT_STATUS_IDLE, sheet);
}

/** 一张纸面上在途的那次等待:调用方共享它,全部调用方中止后才停止等待。 */
interface SharedPrint {
  promise: Promise<void>;
  controller: AbortController;
  waiters: number;
}

const pendingPrints = new Map<HTMLElement | null, SharedPrint>();

function startSharedPrint(sheet: HTMLElement | null): SharedPrint {
  publishStatus(PRINT_STATUS_IDLE, sheet);
  const controller = new AbortController();
  const onRequiredPending = () => publishStatus(PRINT_STATUS_PENDING, sheet);
  const promise = waitInScope(sheet, printScope(sheet), { signal: controller.signal, onRequiredPending }).then(
    () => {
      const blocked = finalBlocker(sheet);
      settleStatus(blocked, sheet);
      if (blocked) throw blocked;
      // 落定与这里之间隔着一个微任务:调用方可能已全部中止,此时不能再弹打印框
      if (controller.signal.aborted) throw abortReason(controller.signal);
      window.print();
    },
    (error: unknown) => {
      settleStatus(error, sheet);
      throw error;
    },
  );
  const shared: SharedPrint = { promise, controller, waiters: 0 };
  const release = () => {
    if (pendingPrints.get(sheet) === shared) pendingPrints.delete(sheet);
  };
  promise.then(release, release);
  pendingPrints.set(sheet, shared);
  return shared;
}

/** 调用方离开;最后一个离开时立即让出并停止等待(不打印)。 */
function leaveSharedPrint(sheet: HTMLElement | null, shared: SharedPrint, reason: unknown): void {
  shared.waiters -= 1;
  if (shared.waiters > 0) return;
  if (pendingPrints.get(sheet) === shared) pendingPrints.delete(sheet);
  shared.controller.abort(reason);
}

function joinSharedPrint(sheet: HTMLElement | null, shared: SharedPrint, signal?: AbortSignal): Promise<void> {
  shared.waiters += 1;
  if (!signal) return shared.promise;
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      const reason = abortReason(signal);
      leaveSharedPrint(sheet, shared, reason);
      reject(reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    shared.promise.then(
      () => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

/**
 * 等纸面落定后弹打印框。同一纸面同一时刻只有一次在等:等待期间再调用(连点「打印」、
 * 自动打印与手动打印撞在一起)并入在途的那次,只弹一个打印框;不同纸面各等各的。
 * 某个调用方中止只让它自己退出(Promise 以 `signal.reason` 拒绝),其余调用方照常等到打印;
 * 全部中止才停止等待、不打印,随后的调用重新开始等待。等待与拦下的状态见 `print-status.ts`。
 */
export function printWhenReady(sheet: HTMLElement | null, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortReason(signal));
  const shared = pendingPrints.get(sheet) ?? startSharedPrint(sheet);
  return joinSharedPrint(sheet, shared, signal);
}

export interface ClosePrintPageOptions {
  /** 关不掉窗口、也没有可后退的历史时(如部分 WebView 直接打开的页面)跳转到这里。 */
  fallbackHref?: string;
}

/**
 * 「关闭」:打印页通常由 `window.open` 打开,能关就关;关不掉就后退;
 * 没有可后退的历史(WebView 里两者都是空操作)时跳到 `fallbackHref`。
 * WebView 有自己的关页接口(如钉钉 `dd.closePage`)时,宿主给 PrintToolbar 传 `onClose` 替换整套行为。
 */
export function closePrintPage({ fallbackHref }: ClosePrintPageOptions = {}): void {
  window.close();
  if (window.closed) return;
  if (window.history.length > 1) window.history.back();
  else if (fallbackHref) window.location.assign(fallbackHref);
}
