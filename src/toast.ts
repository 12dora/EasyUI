/**
 * 全站统一 Toast 通知 helper.
 *
 * 不依赖第三方库, 模块内维护一个轻量事件 bus, 由 `<Toaster />` 组件订阅渲染.
 * 详见 `src/primitives/toaster.tsx`.
 *
 * 用法:
 * ```ts
 * import { toast } from "@easy-enterprise/ui/toast";
 * toast.success("报价已创建");
 * toast.error("提交失败, 请重试");
 * toast.info("操作已记录");
 * toast.warning("请确认收件人信息");
 * // Stable semantic id — polling / state transitions replace rather than stack:
 * toast.error("上游降级", { id: "upstream-state" });
 * // Permanent until dismissed — cannot be FIFO-evicted by unrelated bursts:
 * toast.error("必须人工确认", { duration: 0 });
 * // 带操作按钮(撤销): 文案由宿主提供, 库不内置任何文案
 * toast.undo("已删除 3 条记录", () => restore(ids), { label: "撤销" });
 * toast.info("已归档", { action: { label: "查看", onClick: openArchive } });
 * ```
 *
 * Toast 类型对应视觉:
 * - success → 绿色 (evergreen)
 * - error   → 红色 (signal)
 * - warning → 琥珀色
 * - info    → 蓝色 (primary action color)
 *
 * ## Stable semantic ids
 *
 * Pass `{ id: "<domain>" }` so repeated updates of the same failure domain
 * replace the existing card instead of stacking. Convention: kebab-case,
 * product-prefixed domain names, e.g.
 * - `upstream-state` — upstream health / degradation transitions
 * - `shell-notifications` — shell notification load failures
 * - `collection-poll` — collection job poll failures
 * - `query-cache:<code>` — query-layer failures (when not using the code gate)
 *
 * Without an id, the bus still dedupes an identical `(variant, message)` pair.
 *
 * ## Conservation invariant
 *
 * **No toast is ever silently discarded.** Every accepted toast that has not
 * been explicitly dismissed or cleared is in exactly one observable state:
 * visible, queued, or represented by a counted overflow summary.
 *
 * This implementation caps the visible stack at {@link MAX_VISIBLE_TOASTS}
 * and deliberately leaves the FIFO queue unbounded, so the summary count is
 * currently always zero. That is an explicit memory-for-delivery trade-off:
 * stable-id / exact-message dedupe limits repeated domains, while every
 * distinct notification keeps its text and eventually paints. If a finite
 * queue is introduced later, entries beyond the bound must increment and
 * render a summary count; removing them is not a valid capacity policy.
 *
 * Replacement preserves the existing visible/queued slot and accepted count,
 * while its duration follows the replacement call's own variant/options.
 * Only explicit `dismiss(id)` / `clear()` calls are terminal removals.
 * Unmounting a `<Toaster />` only unsubscribes that renderer; the bus continues
 * to own all visible and queued items for the next mount.
 *
 * ## 本模块必须留在 package.json 的 `sideEffects` 名单里
 *
 * `toastBus` 是模块级单例:推送方(宿主的 `toast.error(...)`)与渲染方(`<Toaster />`
 * 订阅的同一个 bus)必须落在同一个模块实例上。宿主往往通过再导出的桶文件间接引用本模块
 * (例如 `@/lib/toast` 做 `export * from "@easy-enterprise/ui/toast"`),
 * 一旦包声明本模块「无副作用」,打包器就可以把它分别内联进两个 chunk —— 于是宿主推送的
 * toast 进了一个没人渲染的 bus,页面上什么都不出现,也不报错。
 * 同理适用于任何持有跨模块单例(模块级可变状态、React context)的文件。
 */

export type ToastVariant = "success" | "error" | "info" | "warning";

/** Toast 上的单个操作按钮(典型为「撤销」). 点击后执行一次 onClick 并关闭该 toast. */
export interface ToastAction {
  /** 按钮可见文案, 由宿主提供(库不内置文案). */
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
  /** 自动消失毫秒数, <=0 表示不自动消失 */
  duration: number;
  /** 创建时间戳, 仅用于排序 */
  createdAt: number;
  /** 可选操作按钮; 无操作时字段缺省(不是 undefined 键), 保持旧形状. */
  action?: ToastAction;
}

export interface ToastOptions {
  /**
   * 自动消失毫秒数. 默认 success/info/warning 3000, error 15000.
   * 传 `0`(或负数)表示不自动消失, 只能手动关闭 —— 留给真正必须人工确认的失败.
   *
   * error 的 15s 是"可暂停"的 15s: 指针悬停在 toast 上或键盘焦点进入时倒计时暂停,
   * 移开后继续, 所以读长文案不会被计时器追着跑. 见 primitives/toaster.tsx.
   */
  duration?: number;
  /**
   * Optional stable id. Calling again with the same id replaces the existing
   * toast (preserves slot; resets duration via `createdAt`). Use semantic
   * domain ids (see module doc) so polling updates do not stack.
   */
  id?: string;
  /**
   * 可选操作按钮(如「撤销」). 带操作时默认时长至少 {@link ACTION_TOAST_DURATION_MS},
   * 给用户留出反应时间; 显式 `duration` 优先. 同 id 替换时以新调用为准(不传即去掉按钮).
   * 带操作的 toast 不按文案去重(每次都是新卡片, 各自保留回调), 只有显式 id 才替换.
   */
  action?: ToastAction;
}

/** `toast.undo` 的选项: label 必填(库不内置「撤销」文案), 其余同 ToastOptions. */
export type ToastUndoOptions = { label: string } & Omit<ToastOptions, "action">;

/** Maximum simultaneously visible toasts. Every later distinct toast waits FIFO. */
export const MAX_VISIBLE_TOASTS = 3;

/**
 * Queue bound decision: deliberately unbounded so every distinct toast keeps
 * its full message. A future finite value requires a rendered counted summary.
 */
export const MAX_QUEUED_TOASTS = Number.POSITIVE_INFINITY;

/** error 15 秒(可暂停); 其余 3 秒. 见 ToastOptions.duration. */
const DEFAULT_DURATION_MS: Record<ToastVariant, number> = {
  success: 3000,
  info: 3000,
  warning: 3000,
  error: 15000,
};

/** 带操作按钮的 toast 默认最短停留时长: 3 秒来不及读完再点「撤销」. */
export const ACTION_TOAST_DURATION_MS = 6000;

/** 显式 duration 优先; 否则取 variant 默认值, 有操作按钮时不短于 ACTION_TOAST_DURATION_MS. */
function resolveDuration(variant: ToastVariant, options: ToastOptions): number {
  if (options.duration !== undefined) return options.duration;
  const base = DEFAULT_DURATION_MS[variant];
  return options.action ? Math.max(base, ACTION_TOAST_DURATION_MS) : base;
}

/**
 * 决定一次 push 替换哪张既有 toast: 显式 id 按 id 命中; 否则按 (variant, message) 去重 ——
 * error 不再自动消失, 反复点同一个被阻断的按钮否则会把同一句话堆成一摞, 淹没其它通知.
 * 带操作按钮的 toast 不参与文案去重(双向): 连删两行都是「已删除 1 条记录」, 合并会让
 * 先前那条的撤销回调被静默替换, 用户就再也撤销不了第一行. 只有显式 id 才替换.
 */
function replacementMatcher(
  variant: ToastVariant,
  message: string,
  options: ToastOptions,
): ((it: ToastItem) => boolean) | null {
  if (options.id) return (it) => it.id === options.id;
  if (options.action) return null;
  return (it) => !it.action && it.variant === variant && it.message === message;
}

/** 按 push 参数组装一张 toast(createdAt 取当前时间). */
function buildToastItem(
  id: string,
  variant: ToastVariant,
  message: string,
  options: ToastOptions,
): ToastItem {
  return {
    id,
    variant,
    message,
    duration: resolveDuration(variant, options),
    createdAt: Date.now(),
    ...(options.action ? { action: options.action } : {}),
  };
}

type Listener = (toasts: ToastItem[]) => void;

export interface ToastAccountingSnapshot {
  /** Accepted toasts that have not been explicitly dismissed or cleared. */
  accepted: number;
  visible: number;
  queued: number;
  /** Reserved for a future finite-queue policy; unbounded FIFO keeps this at zero. */
  summarized: number;
}

const EMPTY_ITEMS: ToastItem[] = [];

class ToastBus {
  /** Currently rendered toasts (≤ MAX_VISIBLE_TOASTS). */
  private items: ToastItem[] = [];
  /** Every distinct overflow toast waits here in insertion order. */
  private queue: ToastItem[] = [];
  /** Independent conservation counter; only explicit terminal removals reduce it. */
  private acceptedCount = 0;
  private listeners = new Set<Listener>();
  private seq = 0;

  /** useSyncExternalStore 风格订阅: 仅注册回调, 不立即触发. */
  subscribe = (listener: () => void): (() => void) => {
    const wrapped: Listener = () => listener();
    this.listeners.add(wrapped);
    return () => {
      this.listeners.delete(wrapped);
    };
  };

  /** useSyncExternalStore 风格快照: 客户端取当前可见数组(引用稳定). */
  getSnapshot = (): ToastItem[] => this.items;

  /** SSR 快照: 始终返回稳定空数组, 避免 hydration mismatch. */
  getServerSnapshot = (): ToastItem[] => EMPTY_ITEMS;

  /** Test / debug: queued overflow (not rendered). */
  getQueueSnapshot = (): ToastItem[] => this.queue;

  /** Test / debug: makes the no-silent-discard invariant directly inspectable. */
  getAccountingSnapshot = (): ToastAccountingSnapshot => ({
    accepted: this.acceptedCount,
    visible: this.items.length,
    queued: this.queue.length,
    summarized: 0,
  });

  push(variant: ToastVariant, message: string, options: ToastOptions = {}): string {
    const { visibleIdx, queueIdx } = this.locate(replacementMatcher(variant, message, options));
    const id = options.id ?? this.existingId(visibleIdx, queueIdx) ?? this.nextId();
    const item = buildToastItem(id, variant, message, options);

    // 命中既有 toast 则原地刷新(保留 id/位置, createdAt 变化会重启倒计时)
    if (!this.replaceAt(visibleIdx, queueIdx, item)) {
      this.acceptedCount += 1;
      this.insertNew(item);
    }
    this.emit();
    return id;
  }

  /** 按匹配器找到既有 toast 的位置: 先找可见列表, 没命中再找队列. */
  private locate(match: ((it: ToastItem) => boolean) | null): { visibleIdx: number; queueIdx: number } {
    if (!match) return { visibleIdx: -1, queueIdx: -1 };
    const visibleIdx = this.items.findIndex(match);
    const queueIdx = visibleIdx < 0 ? this.queue.findIndex(match) : -1;
    return { visibleIdx, queueIdx };
  }

  /** 命中位置上既有 toast 的 id(没命中则 undefined). */
  private existingId(visibleIdx: number, queueIdx: number): string | undefined {
    return this.items[visibleIdx]?.id ?? this.queue[queueIdx]?.id;
  }

  private nextId(): string {
    return `t-${Date.now().toString(36)}-${(this.seq++).toString(36)}`;
  }

  /** 原地替换命中的可见 / 排队 toast; 返回是否替换了. */
  private replaceAt(visibleIdx: number, queueIdx: number, item: ToastItem): boolean {
    if (visibleIdx >= 0) {
      this.items = this.items.map((it, idx) => (idx === visibleIdx ? item : it));
      return true;
    }
    if (queueIdx >= 0) {
      this.queue = this.queue.map((it, idx) => (idx === queueIdx ? item : it));
      return true;
    }
    return false;
  }

  dismiss(id: string): void {
    const beforeVisible = this.items.length;
    const beforeQueue = this.queue.length;
    this.items = this.items.filter((it) => it.id !== id);
    this.queue = this.queue.filter((it) => it.id !== id);
    const removed = beforeVisible + beforeQueue - this.items.length - this.queue.length;
    this.acceptedCount -= removed;
    if (this.items.length < beforeVisible) {
      this.promoteFromQueue();
    }
    if (this.items.length !== beforeVisible || this.queue.length !== beforeQueue) {
      this.emit();
    }
  }

  clear(): void {
    // Explicit bulk dismissal is a terminal user/application action, not a
    // capacity path. Reset the accepted side of the conservation equation too.
    if (this.items.length === 0 && this.queue.length === 0) return;
    this.items = [];
    this.queue = [];
    this.acceptedCount = 0;
    this.emit();
  }

  private insertNew(item: ToastItem): void {
    if (this.items.length < MAX_VISIBLE_TOASTS) {
      this.items = [...this.items, item];
      return;
    }

    // Capacity never evicts: transient and permanent overflow use the same FIFO.
    this.enqueue(item);
  }

  private enqueue(item: ToastItem): void {
    this.queue = [...this.queue, item];
  }

  private promoteFromQueue(): void {
    while (this.queue.length > 0 && this.items.length < MAX_VISIBLE_TOASTS) {
      const [head, ...rest] = this.queue;
      this.queue = rest;
      this.items = [...this.items, head];
    }
  }

  private emit(): void {
    for (const l of this.listeners) l(this.items);
  }
}

export const toastBus = new ToastBus();

export const toast = {
  success(message: string, options?: ToastOptions): string {
    return toastBus.push("success", message, options);
  },
  /**
   * 系统级失败(网络中断、后端 4xx/5xx、未预期异常)。
   *
   * 语义:assertive 打断读屏 + 15 秒可暂停倒计时 + 可手动关闭。
   * - 真正必须由人确认的失败,显式传 `{ duration: 0 }` 让它常驻。
   * - **纯前端表单校验不要用它**(必填未填、格式不对、日期越界、两次密码不一致等):
   *   那类提示的判据是"没有任何请求发出去就在提交守卫里早退",应当用 `toast.warning`
   *   —— 3 秒自动消失、礼貌播报,不占用"必须人工确认"的语义位。
   *   `catch` 块里、或用于回显接口错误的调用,才属于本方法。
   */
  error(message: string, options?: ToastOptions): string {
    return toastBus.push("error", message, options);
  },
  info(message: string, options?: ToastOptions): string {
    return toastBus.push("info", message, options);
  },
  warning(message: string, options?: ToastOptions): string {
    return toastBus.push("warning", message, options);
  },
  /**
   * 「撤销」便捷入口: success 样式 + 操作按钮. `label` 必填(如「撤销」).
   * 点击按钮执行一次 onUndo 并关闭; 默认停留 ACTION_TOAST_DURATION_MS(悬停/聚焦暂停).
   */
  undo(message: string, onUndo: () => void, options: ToastUndoOptions): string {
    const { label, ...rest } = options;
    return toastBus.push("success", message, { ...rest, action: { label, onClick: onUndo } });
  },
  dismiss(id: string): void {
    toastBus.dismiss(id);
  },
  clear(): void {
    toastBus.clear();
  },
};
