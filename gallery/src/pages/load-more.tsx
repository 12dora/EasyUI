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
    <Demo title="按钮加载" description="点击加载下一页，支持模拟失败后就地重试。" testId="load-more-demo-button">
      <div className="flex gap-2">
        <Button size="sm" onClick={() => { source.failNext.current = true; }}>模拟加载失败</Button>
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
      const items = ORDERS.slice(start, end).map((order, index) => (cursor === null && index === 0 ? { ...order, meta: `第 ${firstPageRevision} 次更新` } : order));
      return { items, nextCursor: end < TOTAL ? String(end) : null, total: TOTAL };
    },
  });
  return (
    <>
      <p className="text-caption text-ink-soft" data-test-id="load-more-demo-cache-status">{list.loading ? (list.items.length ? "更新中…" : "加载中…") : `已加载 ${list.items.length} 条`}</p>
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
    <Demo title="先显示上次内容" description="再次进入时先显示上次内容，再更新。" testId="load-more-demo-cache">
      <div className="flex gap-2">
        <Button size="sm" onClick={() => setShown((value) => !value)}>{shown ? "离开" : "回来"}</Button>
        <Button size="sm" variant="ghost" onClick={() => invalidateAsyncData("/demo/orders")}>刷新数据</Button>
      </div>
      {shown ? <CachedList /> : null}
    </Demo>
  );
}

function AutoDemo() {
  const source = useOrderSource();
  const list = useCursorList({ load: source.load, getKey: (order: Order) => order.id });
  return (
    <Demo title="自动加载" description="滚至底部自动加载下一页，同时保留按钮供键盘使用。" testId="load-more-demo-auto">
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
  const onLoadMore = () => undefined;
  return (
    <Demo title="状态">
      <StateGrid columns={3}>
        <Variant label="可加载"><LoadMore hasMore loaded={20} total={56} onLoadMore={onLoadMore} testId="load-more-state-idle" /></Variant>
        <Variant label="加载中"><LoadMore hasMore loading loaded={20} total={56} onLoadMore={onLoadMore} testId="load-more-state-busy" /></Variant>
        <Variant label="加载失败"><LoadMore hasMore failed loaded={20} onLoadMore={onLoadMore} testId="load-more-state-failed" /></Variant>
        <Variant label="已加载全部"><EndStateDemo testId="load-more-state-end" /></Variant>
        <Variant label="末页无新增"><EndStateDemo empty testId="load-more-state-end-empty" /></Variant>
        <Variant label="单页隐藏"><LoadMore hasMore={false} loaded={12} pagesLoaded={0} onLoadMore={onLoadMore} testId="load-more-state-single" /></Variant>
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
