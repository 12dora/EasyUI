/**
 * 顶栏通知中心的数据源(一个账号范围一份)。不依赖 React:钩子经 `useSyncExternalStore` 读它,单测直接调用。
 *
 * 列表与游标交给 `CursorListStore`(与 `useCursorList` 同一个状态机):刷新作废在途的「更多」,下一页按 id 去重。
 *
 * 两种接法共用一套乐观更新:
 * - 简单列表(`adapter.load`):整份未读列表,角标退回条数。
 * - 分页(`adapter.loadPage` + 可选 `adapter.unreadCount`):角标是服务端未读总数,列表可「加载更多」。
 *
 * 并发规则:
 * - 已乐观移除的条目记入墓碑,在途响应里再出现也滤掉;标记失败才撤销墓碑并重拉。
 * - 本地变更(忽略 / 已读事件)一开始,之前发出的未读总数一律作废;仍有变更在途时也不收 —— 不猜服务端是变更前还是变更后。
 * - 换范围后旧实例 `dispose()`:它的回调既不改状态也不再发请求(新账号的凭据不能被旧回调用掉),也不再报告成败
 *   (上一个账号迟到的失败不能提示在新账号的屏幕上)。
 */

import { CursorListStore } from "../../data/use-cursor-list-store";
import type { EnterpriseNotification } from "../models";
import type {
  EnterpriseShellNotificationAction,
  EnterpriseShellNotificationPage,
  EnterpriseShellNotificationReadEvent,
  EnterpriseShellNotificationsAdapter,
} from "./types";

/**
 * 请求成败的报告口(钩子据此出 toast、调宿主回调)。只在实例未作废时调用;被更新的请求取代的列表答复不报告。
 * `succeeded` 只报读取类(`page` / `unread`):成功后收起同类的失败提示。
 * `session`(可选)返回会话标记:请求发出时记下,落定时标记变了(登出 / 被踢出 / 换人,早于 React 作废本实例)就不报告。
 */
export interface NotificationFeedReporter {
  failed: (action: EnterpriseShellNotificationAction, cause: unknown) => void;
  succeeded: (action: "page" | "unread") => void;
  session?: () => unknown;
}

export interface NotificationFeedState {
  items: EnterpriseNotification[];
  /** 服务端未读总数;简单列表模式或尚未取到为 undefined。 */
  unreadCount: number | undefined;
  nextCursor: string | null;
  loading: boolean;
  /** 「加载更多」不可用:下一页在途或第一页刷新中(直接接 `LoadMore` 的 `loading`)。 */
  loadingMore: boolean;
  /** 第一页 / 列表加载失败。 */
  error: boolean;
  /** 「加载更多」失败(已有条目保留)。 */
  loadMoreFailed: boolean;
  /** 自上次刷新起已完成的「加载更多」轮数(直接接 `LoadMore` 的 `pagesLoaded`)。 */
  pagesLoaded: number;
}

type FeedPage = Partial<EnterpriseShellNotificationPage> & { items: EnterpriseNotification[]; nextCursor: string | null };

function minus(count: number | undefined, by: number): number | undefined {
  return count === undefined ? undefined : Math.max(0, count - by);
}

function readCount(event: EnterpriseShellNotificationReadEvent): number {
  const count = event.count;
  return typeof count === "number" && Number.isFinite(count) ? Math.max(0, count) : 1;
}

/** 一次乐观清空:清掉的条目,以及清空之后的列表代数(落定时据此判断期间有没有拉过列表)。 */
interface ClearTicket {
  ids: readonly string[];
  listGen: number;
}

export class NotificationFeed {
  private readonly list: CursorListStore<EnterpriseNotification, string, FeedPage>;
  private unreadCount: number | undefined = undefined;
  private state: NotificationFeedState;
  private readonly listeners = new Set<() => void>();
  private disposed = false;
  private mutationGen = 0;
  private pending = 0;
  private readonly pendingIds = new Set<string>();
  /** 顶栏之外发起、已 `start` 未落定的全部已读(按发生顺序配对;会话层把并发的同账号全部已读合并成一次)。 */
  private readonly pendingAll: ClearTicket[] = [];
  private readonly tombstones = new Set<string>();
  private readonly inflight = new Set<Promise<unknown>>();
  /** 实例的存活期:`dispose()` 时中止(角标请求等不经 `CursorListStore` 的请求用它)。 */
  private readonly lifetime = new AbortController();

  private readonly adapter: EnterpriseShellNotificationsAdapter;
  private readonly after: Promise<void>;
  private readonly reporter: NotificationFeedReporter | undefined;

  /**
   * `after`:上一个范围的在途请求;新范围的请求先等它结束,避免跨账号响应交错。
   * `reporter`:请求成败的报告口(可省略)。
   */
  constructor(adapter: EnterpriseShellNotificationsAdapter, after: Promise<void> = Promise.resolve(), reporter?: NotificationFeedReporter) {
    this.adapter = adapter;
    this.after = after;
    this.reporter = reporter;
    this.list = new CursorListStore<EnterpriseNotification, string, FeedPage>({
      load: (cursor, signal) => this.request(() => this.fetchPage(cursor, signal)),
      getKey: (item) => item.id,
      accept: (item) => !this.tombstones.has(item.id),
    });
    this.state = this.compose();
    this.list.subscribe(() => this.publish());
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  readonly getState = (): NotificationFeedState => this.state;

  get paged(): boolean {
    return this.adapter.loadPage !== undefined;
  }

  /** 所有在途请求都已结束(成功失败都算)。 */
  idle(): Promise<void> {
    return Promise.allSettled([...this.inflight]).then(() => undefined);
  }

  dispose(): void {
    this.disposed = true;
    this.lifetime.abort();
    this.list.dispose();
    this.listeners.clear();
  }

  /** 首拉:分页且能单取未读数时只取角标(列表等打开时再拉),否则拉列表。 */
  start(): Promise<void> {
    return this.paged && this.adapter.unreadCount ? this.refreshUnread() : this.refresh();
  }

  async refresh(): Promise<void> {
    if (this.disposed) return;
    const mutationAtStart = this.mutationGen;
    const startedAt = this.stamp();
    const outcome = await this.list.refresh();
    if (outcome.status === "stale") return;
    if (outcome.status === "failed") { this.reportFailure("page", outcome.cause, startedAt); return; }
    const count = outcome.page.unreadCount;
    if (count !== undefined && this.countAcceptable(mutationAtStart)) this.setUnread(count);
    this.succeed("page", startedAt);
  }

  async loadMore(): Promise<void> {
    if (this.disposed || !this.adapter.loadPage) return;
    const startedAt = this.stamp();
    const outcome = await this.list.loadMore();
    if (outcome.status === "ok") this.succeed("page", startedAt);
    else if (outcome.status === "failed") this.reportFailure("page", outcome.cause, startedAt);
  }

  /** 只刷新角标;没有 `unreadCount` 接口时什么也不做。 */
  async refreshUnread(): Promise<void> {
    const load = this.adapter.unreadCount;
    if (this.disposed || !load) return;
    const mutationAtStart = this.mutationGen;
    const startedAt = this.stamp();
    try {
      const count = await this.request(() => this.guarded(this.lifetime.signal, load));
      if (!this.disposed && this.countAcceptable(mutationAtStart)) this.setUnread(count);
      this.succeed("unread", startedAt);
    } catch (cause) {
      // 角标保留上一个值,下次打开铃铛再对齐;是否提示由报告口决定。
      this.reportFailure("unread", cause, startedAt);
    }
  }

  /** 忽略一条(乐观移除);失败撤回并重拉。 */
  dismiss(id: string): Promise<void> {
    return this.mutateOne(id, "dismiss", () => this.adapter.dismiss(id));
  }

  /** 点击深链标为已读(需要 `adapter.markRead`)。 */
  markRead(id: string): Promise<void> {
    const markRead = this.adapter.markRead;
    return markRead ? this.mutateOne(id, "markRead", () => markRead(id)) : Promise.resolve();
  }

  /**
   * 直接调 `adapter.dismissAll` 的全部已读(单测与独立使用);外壳铃铛走 `session.markAllNotificationsRead`,
   * 经 `all` 已读事件走同一套清空 / 落定。
   */
  async dismissAll(): Promise<void> {
    if (this.disposed) return;
    const ticket = this.clearAll();
    const startedAt = this.stamp();
    try {
      await this.request(() => this.adapter.dismissAll());
    } catch (cause) {
      this.settleAll(ticket, false);
      this.reportFailure("dismissAll", cause, startedAt);
      return;
    }
    this.settleAll(ticket, true);
  }

  /** 当前会话标记(请求发出时记下,交回 `reportFailure`)。 */
  stamp(): unknown {
    return this.reporter?.session?.();
  }

  /**
   * 报告一次失败(钩子也用它报告经会话发起的全部已读);实例已作废,或 `startedAt`(发出时的 `stamp()`)
   * 与当前会话标记不符时丢弃。
   */
  reportFailure(action: EnterpriseShellNotificationAction, cause: unknown, startedAt: unknown = this.stamp()): void {
    if (!this.disposed && startedAt === this.stamp()) this.reporter?.failed(action, cause);
  }

  /**
   * 顶栏之外(通知页)标了已读:`start` 乐观移除并减角标;`failure` 撤回并重拉;`success`(缺省)落定 ——
   * 带 `id` 而没见过对应 `start` 时就地补上移除。`all` 事件与 `dismissAll` 同效(清空列表、角标归零);
   * 没见过 `start` 的 `all` 落定事件(如换了账号之后才到)不就地清空,向服务端对齐一次。
   * 不带 `id` 的部分批量事件无从配对:`success` 只重取角标。
   */
  applyReadEvent(event: EnterpriseShellNotificationReadEvent): void {
    if (this.disposed) return;
    const { id } = event;
    const phase = event.phase ?? "success";
    if (event.all === true) { this.applyAllRead(phase); return; }
    const known = id !== undefined && this.pendingIds.has(id);
    if (phase === "start") { if (!known) this.optimisticRead(event, true); return; }
    if (known && id !== undefined) { this.pendingIds.delete(id); this.end(); }
    if (phase === "failure") this.revertRead(id);
    else this.confirmRead(event, known);
  }

  private applyAllRead(phase: "start" | "success" | "failure"): void {
    if (phase === "start") { this.pendingAll.push(this.clearAll()); return; }
    const ticket = this.pendingAll.shift();
    if (ticket !== undefined) { this.settleAll(ticket, phase === "success"); return; }
    // 没见过 start:不知道它属于哪个账号、清的是哪一刻的服务端 —— 不猜,向服务端对齐。
    this.reconcile();
  }

  /** 乐观清空:当前条目记入墓碑,列表清空、角标归零;此前在途的列表与「更多」作废(它们描述清空之前的服务端)。 */
  private clearAll(): ClearTicket {
    const ids = this.state.items.map((item) => item.id);
    for (const id of ids) this.tombstones.add(id);
    this.begin();
    this.list.invalidate();
    this.unreadCount = this.unreadCount === undefined ? undefined : 0;
    this.list.update({ items: [], nextCursor: null });
    return { ids, listGen: this.list.generation };
  }

  /**
   * 全部已读落定:失败撤回墓碑并重拉。成功后以变更之后发出的请求为准(覆盖服务端所有行,包括尚未拉到的页):
   * 清空之后又拉过列表(打开铃铛、单条撤回的重拉、加载更多)时,那些答复可能早于服务端落定,
   * 带回已被全部已读覆盖的条目 —— 墓碑只认清空那一刻已加载的 id,所以这里重拉一次列表。
   */
  private settleAll(ticket: ClearTicket, ok: boolean): void {
    this.end();
    if (!ok) {
      for (const id of ticket.ids) this.tombstones.delete(id);
      this.reconcile();
      return;
    }
    if (this.list.generation !== ticket.listGen || this.state.items.length > 0) void this.refresh();
    if (this.paged && this.pending === 0) void this.refreshUnread();
  }

  private confirmRead(event: EnterpriseShellNotificationReadEvent, known: boolean): void {
    if (!known && event.id !== undefined) this.optimisticRead(event, false);
    if (this.pending === 0) void this.refreshUnread();
  }

  private revertRead(id: string | undefined): void {
    if (id !== undefined) this.tombstones.delete(id);
    this.reconcile();
  }

  private optimisticRead(event: EnterpriseShellNotificationReadEvent, tracked: boolean): void {
    const id = event.id;
    if (id !== undefined) this.tombstones.add(id);
    this.mutationGen += 1;
    if (tracked && id !== undefined) { this.pendingIds.add(id); this.pending += 1; }
    // 事件期间在途的列表与「更多」作废:它们可能描述变更之前的服务端。
    this.unreadCount = minus(this.unreadCount, readCount(event));
    this.list.invalidate();
    if (id !== undefined) this.removeItem(id);
  }

  private async mutateOne(id: string, action: "dismiss" | "markRead", call: () => Promise<unknown>): Promise<void> {
    if (this.disposed || this.pendingIds.has(id)) return;
    this.tombstones.add(id);
    this.pendingIds.add(id);
    this.begin();
    const startedAt = this.stamp();
    this.unreadCount = minus(this.unreadCount, 1);
    this.removeItem(id);
    try {
      await this.request(call);
      this.pendingIds.delete(id);
      this.end();
      if (this.pending === 0) void this.refreshUnread();
    } catch (cause) {
      this.pendingIds.delete(id);
      this.end();
      this.tombstones.delete(id);
      this.reportFailure(action, cause, startedAt);
      this.reconcile();
    }
  }

  private begin(): void {
    this.mutationGen += 1;
    this.pending += 1;
  }

  private end(): void {
    this.pending = Math.max(0, this.pending - 1);
  }

  /** 变更失败:不还原截下的旧值(期间可能有更新的数据),重拉列表与角标。 */
  private reconcile(): void {
    if (this.disposed) return;
    this.mutationGen += 1;
    void this.refresh();
    void this.refreshUnread();
  }

  private succeed(action: "page" | "unread", startedAt: unknown): void {
    if (!this.disposed && startedAt === this.stamp()) this.reporter?.succeeded(action);
  }

  private countAcceptable(mutationAtStart: number): boolean {
    return mutationAtStart === this.mutationGen && this.pending === 0;
  }

  private removeItem(id: string): void {
    const items = this.list.getState().items;
    const next = items.filter((item) => item.id !== id);
    // 条目不在列表里时仍要发布(角标已变)。
    if (next.length === items.length) this.publish();
    else this.list.update({ items: next });
  }

  private setUnread(count: number): void {
    this.unreadCount = Math.max(0, count);
    this.publish();
  }

  /** 列表请求带上作废信号:刷新、`invalidate()`、`dispose()`(换范围)时中止在途的 fetch。 */
  private fetchPage(cursor: string | null, signal: AbortSignal): Promise<FeedPage> {
    const loadPage = this.adapter.loadPage;
    if (loadPage) return this.guarded(signal, (context) => loadPage(cursor, context));
    return this.guarded(signal, async (context) => ({ items: await this.adapter.load(context), nextCursor: null }));
  }

  /** 排队等 `after` 期间已作废(换范围、被新一轮取代)的请求不再发出 —— 连不接 `signal` 的 adapter 也不会为已销毁的范围发请求。 */
  private guarded<T>(signal: AbortSignal, call: (context: { signal: AbortSignal }) => Promise<T>): Promise<T> {
    if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
    return call({ signal });
  }

  private request<T>(run: () => Promise<T>): Promise<T> {
    const promise = this.after.then(run);
    this.inflight.add(promise);
    const forget = () => { this.inflight.delete(promise); };
    promise.then(forget, forget);
    return promise;
  }

  private compose(): NotificationFeedState {
    const { items, nextCursor, loading, loadingMore, error, loadMoreFailed, pagesLoaded } = this.list.getState();
    return { items, unreadCount: this.unreadCount, nextCursor, loading, loadingMore, error, loadMoreFailed, pagesLoaded };
  }

  private publish(): void {
    if (this.disposed) return;
    this.state = this.compose();
    for (const listener of [...this.listeners]) listener();
  }
}
