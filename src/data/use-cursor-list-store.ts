/**
 * 游标分页列表的状态机(不依赖 React):`useCursorList` 与顶栏通知数据源共用这一份。
 *
 * - `refresh()` 回到第一页(旧条目保留到新页落地);`loadMore()` 按 `nextCursor` 接下一页,按 key 去重。
 * - 每次刷新 / 作废换一代:之前在途的答复(含「加载更多」)一律丢弃,其 `AbortSignal` 中止。
 * - 调用方的乐观变更走 `update()` / `invalidate()`;落进列表前经 `accept` 过滤(如已乐观移除的墓碑)。
 */

/** 一页答复;`total` 可省略(服务端不给总数时不显示「共 M 条」)。 */
export interface CursorPage<T, C = string> {
  items: readonly T[];
  nextCursor: C | null;
  total?: number;
}

export interface CursorListState<T, C = string> {
  items: T[];
  nextCursor: C | null;
  /** 服务端总条数;没给为 undefined。 */
  total: number | undefined;
  /** 第一页 / 刷新进行中。 */
  loading: boolean;
  /**
   * 「加载更多」不可用:下一页在途,或第一页正在刷新(刷新期间旧游标接不上新第一页,`loadMore()` 不发请求)。
   * `LoadMore` 的 `loading` 直接接它;刷新落定即回到 false,自动加载随之重新观察。
   */
  loadingMore: boolean;
  /**
   * 自上次刷新 / `reset()` 起已完成的「加载更多」轮数(成功即算,哪怕那一页没有新条目)。
   * `LoadMore` 的 `pagesLoaded` 直接接它:翻过页的列表到末页才出「没有更多了」,单页列表不出。
   */
  pagesLoaded: number;
  /** 第一页 / 刷新失败(`refresh()` 失败时已有条目保留;`reset()` 之后失败则为空列表)。 */
  error: boolean;
  /** 「加载更多」失败(已有条目保留)。 */
  loadMoreFailed: boolean;
}

export interface CursorListSource<T, C, P extends CursorPage<T, C>> {
  /** 取一页;`cursor` 为 null 即第一页。被作废时 `signal` 中止。 */
  load: (cursor: C | null, signal: AbortSignal) => Promise<P>;
  /** 去重键。 */
  getKey: (item: T) => string;
  /** 落进列表前的过滤;缺省全收。 */
  accept?: (item: T) => boolean;
}

/** 一次请求的结局:`stale` = 已被更新的请求 / 作废取代(调用方不该再报告成败)。 */
export type CursorListOutcome<P> =
  | { status: "ok"; page: P }
  | { status: "failed"; cause: unknown }
  | { status: "stale" };

const STALE = { status: "stale" } as const;

export function initialCursorListState<T, C>(): CursorListState<T, C> {
  return { items: [], nextCursor: null, total: undefined, pagesLoaded: 0, loading: false, loadingMore: false, error: false, loadMoreFailed: false };
}

export class CursorListStore<T, C = string, P extends CursorPage<T, C> = CursorPage<T, C>> {
  private state: CursorListState<T, C> = initialCursorListState();
  private readonly listeners = new Set<() => void>();
  private disposed = false;
  private listGen = 0;
  private moreGen = 0;
  private listAbort: AbortController | null = null;
  private moreAbort: AbortController | null = null;
  private readonly source: CursorListSource<T, C, P>;

  /** `initial`:起始状态覆盖(如挂载即拉第一页时 `{ loading: true }`,首帧 / SSR 画骨架而不是空态)。 */
  constructor(source: CursorListSource<T, C, P>, initial?: Partial<CursorListState<T, C>>) {
    this.source = source;
    if (initial) this.state = { ...this.state, ...initial };
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  readonly getState = (): CursorListState<T, C> => this.state;

  /** 列表代数:每次刷新 / 作废加一(调用方据此判断某一刻之后有没有重新拉过列表)。 */
  get generation(): number {
    return this.listGen;
  }

  async refresh(): Promise<CursorListOutcome<P>> {
    if (this.disposed) return STALE;
    this.abortMore();
    this.listAbort?.abort();
    const controller = (this.listAbort = new AbortController());
    const gen = (this.listGen += 1);
    // 刷新期间「加载更多」同样忙:按钮转圈、自动加载停观察,落定后重新挂上。
    this.patch({ loading: true, error: false, loadingMore: true, loadMoreFailed: false, pagesLoaded: 0 });
    const fresh = () => !this.disposed && gen === this.listGen;
    try {
      const page = await this.source.load(null, controller.signal);
      if (!fresh()) return STALE;
      this.commitFirstPage(page, { loading: false, loadingMore: false });
      return { status: "ok", page };
    } catch (cause) {
      if (!fresh()) return STALE;
      this.patch({ error: true, loading: false, loadingMore: false });
      return { status: "failed", cause };
    }
  }

  /**
   * 接下一页;`loadingMore` 时(下一页在途,或第一页正在刷新)或没有下一页时什么也不做(返回 `stale`)——
   * 刷新期间的游标属于旧列表,接到新第一页后面会漏掉 / 重复被挤到第二页的条目。
   */
  async loadMore(): Promise<CursorListOutcome<P>> {
    const cursor = this.state.nextCursor;
    if (this.disposed || cursor === null || this.state.loadingMore) return STALE;
    const listAtStart = this.listGen;
    const controller = (this.moreAbort = new AbortController());
    const gen = (this.moreGen += 1);
    this.patch({ loadingMore: true, loadMoreFailed: false });
    const fresh = () => !this.disposed && gen === this.moreGen && listAtStart === this.listGen;
    try {
      const page = await this.source.load(cursor, controller.signal);
      if (!fresh()) return STALE;
      const total = page.total ?? this.state.total;
      this.patch({ items: this.dedupe(this.state.items, page.items), nextCursor: page.nextCursor, total, pagesLoaded: this.state.pagesLoaded + 1, loadingMore: false });
      return { status: "ok", page };
    } catch (cause) {
      if (!fresh()) return STALE;
      this.patch({ loadingMore: false, loadMoreFailed: true });
      return { status: "failed", cause };
    }
  }

  /**
   * 把缓存的第一页铺进列表(挂载 / 换键命中缓存):与网络答复同一条提交规则(按 key 去重、`accept` 过滤、
   * 清掉 error / loadMoreFailed / pagesLoaded),不动在途请求与加载态——调用方随后通常紧跟 `refresh()`。
   */
  restoreFirstPage(page: CursorPage<T, C>): void {
    this.commitFirstPage(page, {});
  }

  /** 外部写穿的第一页:先作废在途请求(含「加载更多」),再按同一条提交规则替换整个列表,收起两种加载态。 */
  replaceFirstPage(page: CursorPage<T, C>): void {
    this.invalidate();
    this.commitFirstPage(page, { loading: false, loadingMore: false });
  }

  /** 作废全部在途请求(含「加载更多」),收起两种加载态;条目不动。 */
  invalidate(): void {
    this.listGen += 1;
    this.abortMore();
    this.listAbort?.abort();
    this.listAbort = null;
    this.patch({ loading: false, loadingMore: false });
  }

  /** 作废在途请求并清空回初始状态(不自动重拉)。 */
  reset(): void {
    this.invalidate();
    this.patch(initialCursorListState());
  }

  /** 乐观变更:改条目或游标(不作废在途请求;需要时先调 `invalidate()`)。 */
  update(next: Partial<Pick<CursorListState<T, C>, "items" | "nextCursor" | "total">>): void {
    this.patch(next);
  }

  dispose(): void {
    this.invalidate();
    this.disposed = true;
    this.listeners.clear();
  }

  /** 第一页的唯一提交点:网络答复 / 缓存恢复 / 写穿都走这里。 */
  private commitFirstPage(page: CursorPage<T, C>, extra: Partial<CursorListState<T, C>>): void {
    this.patch({
      items: this.dedupe([], page.items),
      nextCursor: page.nextCursor,
      total: page.total,
      pagesLoaded: 0,
      error: false,
      loadMoreFailed: false,
      ...extra,
    });
  }

  private abortMore(): void {
    this.moreGen += 1;
    this.moreAbort?.abort();
    this.moreAbort = null;
  }

  private dedupe(existing: readonly T[], incoming: readonly T[]): T[] {
    const { getKey, accept } = this.source;
    const seen = new Set(existing.map(getKey));
    const out = [...existing];
    for (const item of incoming) {
      const key = getKey(item);
      if (seen.has(key) || (accept && !accept(item))) continue;
      seen.add(key);
      out.push(item);
    }
    return out;
  }

  private patch(next: Partial<CursorListState<T, C>>): void {
    if (this.disposed) return;
    this.state = { ...this.state, ...next };
    for (const listener of [...this.listeners]) listener();
  }
}
