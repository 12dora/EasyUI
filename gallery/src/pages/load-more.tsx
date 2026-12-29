"use client";

import { Button, Card, List, ListRow, LoadMore } from "@easy-enterprise/ui";
import { invalidateAsyncData, useCursorList, type CursorPage } from "@easy-enterprise/ui/data";
import { useRef, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * 加载更多:useCursorList 管游标、两种加载态与失败,按 key 去重;LoadMore 是列表底部的真按钮,
 * 失败就地重试、末页「没有更多了」,`auto` 滚到底自动加载(按钮仍在)。
 * `cacheKey` 让第一页进 useAsyncData 的缓存:离开再回来先画缓存再复查,`invalidateAsyncData(前缀)` 刷新而不闪空。
 */

interface Order {
  id: string;
  title: string;
  meta: string;
}

const TOTAL = 23;
const PAGE = 8;
const ORDERS: readonly Order[] = Array.from({ length: TOTAL }, (_, index) => ({
  id: `SO-${String(1001 + index)}`,
  title: `销售订单 SO-${String(1001 + index)}`,
  meta: index % 3 === 0 ? "张三 · 待审批" : "王小明 · 已发货",
}));

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = window.setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { window.clearTimeout(timer); reject(signal.reason); }, { once: true });
});

/** 演示服务端:游标 = 起始下标;`failNext` 让下一次「加载更多」失败一次。 */
function useOrderSource() {
  const failNext = useRef(false);
  const load = async (cursor: string | null, { signal }: { signal: AbortSignal }): Promise<CursorPage<Order>> => {
    await wait(600, signal);
    if (cursor !== null && failNext.current) {
      failNext.current = false;
      throw new Error("demo failure");
    }
    const start = cursor === null ? 0 : Number(cursor);
    const end = Math.min(TOTAL, start + PAGE);
    return { items: ORDERS.slice(start, end), nextCursor: end < TOTAL ? String(end) : null, total: TOTAL };
  };
  return { load, failNext };
}

function OrderRows({ items }: { items: readonly Order[] }) {
  return (
    <List divided>
      {items.map((order) => <ListRow key={order.id} title={order.title} meta={order.meta} />)}
    </List>
  );
}

function ButtonDemo() {
  const source = useOrderSource();
  const list = useCursorList({ load: source.load, getKey: (order: Order) => order.id });
  return (
    <Demo title="按钮加载" description="每页 8 条,共 23 条;先点「下一次失败」再加载,看就地重试。" testId="load-more-demo-button">
      <div className="flex gap-2">
        <Button size="sm" onClick={() => { source.failNext.current = true; }}>下一次失败</Button>
        <Button size="sm" variant="ghost" busy={list.loading} onClick={() => void list.reset()}>重新开始</Button>
      </div>
      <Card flush>
        <OrderRows items={list.items} />
        <LoadMore hasMore={list.hasMore} loading={list.loadingMore} failed={list.loadMoreFailed} loaded={list.items.length} pagesLoaded={list.pagesLoaded} total={list.total} onLoadMore={list.loadMore} testId="load-more-demo-button-list" />
      </Card>
    </Demo>
  );
}

/** 每次取第一页递增:缓存命中 / 失效刷新后,标题里的修订号能看出是不是重新取过。 */
let firstPageRevision = 0;

const CACHE_KEY = "/demo/orders?status=all";

function CachedList() {
  const list = useCursorList({
    cacheKey: CACHE_KEY,
    getKey: (order: Order) => order.id,
    load: async (cursor, { signal }): Promise<CursorPage<Order>> => {
      await wait(600, signal);
      const start = cursor === null ? 0 : Number(cursor);
      const end = Math.min(TOTAL, start + PAGE);
      if (cursor === null) firstPageRevision += 1;
      const items = ORDERS.slice(start, end).map((order, index) => (cursor === null && index === 0 ? { ...order, meta: `第一页修订 ${firstPageRevision}` } : order));
      return { items, nextCursor: end < TOTAL ? String(end) : null, total: TOTAL };
    },
  });
  return (
    <>
      <p className="text-caption text-ink-soft" data-test-id="load-more-demo-cache-status">{list.loading ? (list.items.length ? "复查中(旧条目仍在)" : "首次加载") : `已加载 ${list.items.length} 条`}</p>
      <Card flush>
        <OrderRows items={list.items} />
        <LoadMore hasMore={list.hasMore} loading={list.loadingMore} failed={list.loadMoreFailed} loaded={list.items.length} pagesLoaded={list.pagesLoaded} total={list.total} onLoadMore={list.loadMore} testId="load-more-demo-cache-list" />
      </Card>
    </>
  );
}

function CacheDemo() {
  const [shown, setShown] = useState(true);
  return (
    <Demo title="第一页缓存(cacheKey)" description="「离开 / 回来」卸载再挂载列表:有缓存先画第一页再后台复查;「使失效」= invalidateAsyncData 前缀,刷新时旧条目不闪空。" testId="load-more-demo-cache">
      <div className="flex gap-2">
        <Button size="sm" onClick={() => setShown((value) => !value)}>{shown ? "离开" : "回来"}</Button>
        <Button size="sm" variant="ghost" onClick={() => invalidateAsyncData("/demo/orders")}>使失效</Button>
      </div>
      {shown ? <CachedList /> : null}
    </Demo>
  );
}

function AutoDemo() {
  const source = useOrderSource();
  const list = useCursorList({ load: source.load, getKey: (order: Order) => order.id });
  return (
    <Demo title="滚到底自动加载" description="auto:滚动区底部的哨兵进入视野时自动拉下一页;按钮保留给键盘与读屏。" testId="load-more-demo-auto">
      <Card flush>
        <div className="max-h-72 overflow-y-auto" data-scroll-root>
          <OrderRows items={list.items} />
          <LoadMore auto hasMore={list.hasMore} loading={list.loadingMore} failed={list.loadMoreFailed} loaded={list.items.length} pagesLoaded={list.pagesLoaded} onLoadMore={list.loadMore} testId="load-more-demo-auto-list" />
        </div>
      </Card>
    </Demo>
  );
}

/** 点一次翻到末页:`pagesLoaded` 大于 0 才出结尾文字;`empty` 时最后一页没有新条目(游标接口到下一次请求才报告结束)。 */
function EndStateDemo({ empty = false, testId }: { empty?: boolean; testId: string }) {
  const [pagesLoaded, setPagesLoaded] = useState(0);
  const loaded = pagesLoaded > 0 && !empty ? 56 : 20;
  return <LoadMore hasMore={pagesLoaded === 0} loaded={loaded} pagesLoaded={pagesLoaded} onLoadMore={() => setPagesLoaded(1)} testId={testId} />;
}

function StatesDemo() {
  const [clicks, setClicks] = useState(0);
  const onLoadMore = () => setClicks((count) => count + 1);
  return (
    <Demo title="状态" description={`静态展示各状态(点击次数:${clicks})。`}>
      <StateGrid columns={3}>
        <Variant label="可加载 · 已知总数"><LoadMore hasMore loaded={20} total={56} onLoadMore={onLoadMore} testId="load-more-state-idle" /></Variant>
        <Variant label="加载中"><LoadMore hasMore loading loaded={20} total={56} onLoadMore={onLoadMore} testId="load-more-state-busy" /></Variant>
        <Variant label="失败"><LoadMore hasMore failed loaded={20} onLoadMore={onLoadMore} testId="load-more-state-failed" /></Variant>
        <Variant label="末页(翻过页才出结尾文字)"><EndStateDemo testId="load-more-state-end" /></Variant>
        <Variant label="末页 · 最后一页没有新条目"><EndStateDemo empty testId="load-more-state-end-empty" /></Variant>
        <Variant label="单页列表(不渲染)"><LoadMore hasMore={false} loaded={12} pagesLoaded={0} onLoadMore={onLoadMore} testId="load-more-state-single" /></Variant>
        <Variant label="English"><LoadMore hasMore loaded={20} total={56} locale="en" onLoadMore={onLoadMore} testId="load-more-state-en" /></Variant>
      </StateGrid>
    </Demo>
  );
}

export default function LoadMorePage() {
  return (
    <div className="flex flex-col gap-10">
      <ButtonDemo />
      <AutoDemo />
      <CacheDemo />
      <StatesDemo />
    </div>
  );
}
