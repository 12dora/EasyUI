"use client";

import { Button, Card, DataRegion, List, ListRow } from "@easy-enterprise/ui";
import { clearAsyncDataCache, prefetchAsyncData, readAsyncData, replaceAsyncData, useAsyncData } from "@easy-enterprise/ui/data";
import { useRef, useState } from "react";

import { Demo } from "../demo";

/*
 * 数据预取:悬停 / 聚焦链接时 prefetchAsyncData 把下一页的数据填进缓存;之后挂载同一个 key 的
 * useAsyncData 首帧直接画缓存(无首屏骨架),再后台静默复查。
 */

const ORDERS_KEY = "/gallery/async-data/orders";
const FETCH_MS = 1_200;

interface OrderRow {
  key: string;
  title: string;
  meta: string;
}

let round = 0;

/** 假接口:延迟返回;每次调用轮次加一,便于看出画面是缓存还是复查后的新结果。 */
function loadOrders(signal: AbortSignal): Promise<OrderRow[]> {
  round += 1;
  const current = round;
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      resolve([
        { key: "a", title: "华东区域经销商", meta: `第 ${current} 次请求` },
        { key: "b", title: "华南区域经销商", meta: `第 ${current} 次请求` },
      ]);
    }, FETCH_MS);
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
      reject(signal.reason);
    });
  });
}

type PrefetchStatus = "idle" | "running" | "done";

const STATUS_TEXT: Record<PrefetchStatus, string> = {
  idle: "未预取",
  running: "预取中……",
  done: "预取完成（键已在缓存里时不会再请求）",
};

function phaseText(state: { loading: boolean; refreshing: boolean }): string {
  if (state.loading) return "首屏加载";
  return state.refreshing ? "已画缓存，后台复查中" : "就绪";
}

function OrdersPanel() {
  const orders = useAsyncData(loadOrders, true, { key: ORDERS_KEY });
  const phase = phaseText(orders);
  return (
    <Card>
      <p className="px-4 pt-3 text-caption text-ink-faint" data-test-id="async-data-phase">
        {phase}
      </p>
      <DataRegion state={orders} minHeight={120} testId="async-data-region">
        <List divided>
          {(orders.data ?? []).map((row) => (
            <ListRow key={row.key} title={row.title} meta={row.meta} />
          ))}
        </List>
      </DataRegion>
    </Card>
  );
}

function PrefetchDemo() {
  const [status, setStatus] = useState<PrefetchStatus>("idle");
  const [mounted, setMounted] = useState(false);
  // 清空缓存会中止在途预取;用代号丢掉被中止那一份的「完成」回调。
  const attempt = useRef(0);
  const prefetch = () => {
    const current = ++attempt.current;
    setStatus("running");
    void prefetchAsyncData(ORDERS_KEY, loadOrders).then(() => {
      if (attempt.current === current) setStatus("done");
    });
  };
  const reset = () => {
    attempt.current += 1;
    setMounted(false);
    setStatus("idle");
    clearAsyncDataCache({ refetch: false });
  };
  return (
    <Demo
      title="预取后挂载"
      description="先点「预取」，等完成后再「打开面板」：首帧直接是预取的数据，随后静默复查成新一轮结果；不预取直接打开则先出骨架。"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="xs" variant="outline" testId="async-data-prefetch" onClick={prefetch}>
            预取
          </Button>
          <Button size="xs" variant="ghost" testId="async-data-toggle" onClick={() => setMounted((value) => !value)}>
            {mounted ? "关闭面板" : "打开面板"}
          </Button>
          <Button size="xs" variant="ghost" testId="async-data-reset" onClick={reset}>
            清空缓存
          </Button>
          <span className="text-caption text-ink-faint" data-test-id="async-data-status">
            {STATUS_TEXT[status]}
          </span>
        </div>
        {mounted ? <OrdersPanel /> : null}
      </div>
    </Demo>
  );
}

/** 写接口只回了一行的局部结果:用更新函数把它合并进缓存里现有的列表(prev 是拷贝,未命中为 undefined)。 */
function markFirstPaid(prev: OrderRow[] | undefined): OrderRow[] {
  if (!prev) return [];
  return prev.map((row, index) => (index === 0 ? { ...row, meta: "已付款（写穿合并）" } : row));
}

function ReplaceDemo() {
  const [mounted, setMounted] = useState(false);
  const [cached, setCached] = useState(0);
  const merge = () => {
    replaceAsyncData<OrderRow[]>(ORDERS_KEY, markFirstPaid);
    setCached(readAsyncData<OrderRow[]>(ORDERS_KEY)?.length ?? 0);
  };
  return (
    <Demo
      title="更新函数写穿"
      description="打开面板后点「合并回包」：replaceAsyncData(key, (prev) => next) 把局部回包合并进现有数据，面板立即改画；复查在途时作废它并重读一次（传 { refetch: false } 不重读）。同 key 的多个面板共用一份请求。"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="xs" variant="ghost" testId="async-data-replace-toggle" onClick={() => setMounted((value) => !value)}>
            {mounted ? "关闭面板" : "打开面板"}
          </Button>
          <Button size="xs" variant="outline" testId="async-data-replace" onClick={merge}>
            合并回包
          </Button>
          <span className="text-caption text-ink-faint" data-test-id="async-data-replace-count">
            缓存行数：{cached}
          </span>
        </div>
        {mounted ? <OrdersPanel /> : null}
      </div>
    </Demo>
  );
}

export default function AsyncDataPage() {
  return (
    <div data-gallery-page="async-data" className="flex flex-col gap-8">
      <PrefetchDemo />
      <ReplaceDemo />
    </div>
  );
}
