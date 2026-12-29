import { Button } from "@easy-enterprise/ui";
import { AppClockProvider, createAppClock } from "@easy-enterprise/ui/clock";
import type { CursorPage } from "@easy-enterprise/ui/data";
import { SavedFilterBar, type SavedFilter } from "@easy-enterprise/ui/primitives/saved-filters";
import { SearchHistoryPopover, type SearchHistoryItem } from "@easy-enterprise/ui/search-ui";
import { useRef } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { HISTORY } from "./search-parts";

/*
 * SearchHistoryPopover 陈列页:「检索记录」按钮 + 浮层,每次打开重取第一页;每行 = 条件摘要 + 时间(今天只写时刻),
 * 相邻重复的检索合并为一条;点一行回填并检索;键集分页「加载更多」,第一页失败就地重试。
 * 时钟钉在 2026-10-31 14:00(Asia/Shanghai),时间列稳定。
 */

const CLOCK = createAppClock({ anchor: "2026-10-31T14:00:00+08:00" });
const PAGE = 5;

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = window.setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { window.clearTimeout(timer); reject(signal.reason); }, { once: true });
});

/** 演示服务端:游标 = 起始下标;`failNext` 让下一次第一页失败一次。 */
function useHistorySource(items: readonly SearchHistoryItem[]) {
  const failNext = useRef(false);
  const load = async (cursor: string | null, { signal }: { signal: AbortSignal }): Promise<CursorPage<SearchHistoryItem>> => {
    await wait(400, signal);
    if (cursor === null && failNext.current) {
      failNext.current = false;
      throw new Error("demo failure");
    }
    const start = cursor === null ? 0 : Number(cursor);
    const end = Math.min(items.length, start + PAGE);
    return { items: items.slice(start, end), nextCursor: end < items.length ? String(end) : null };
  };
  return { load, failNext };
}

const SAVED: SavedFilter<string>[] = [
  { id: "s1", label: "均热板方向", query: 'TAC:"热管散热器" AND 均热板' },
  { id: "s2", label: "重点申请人", query: "AN:示例科技有限公司" },
];

function ActionRowDemo() {
  const source = useHistorySource(HISTORY);
  return (
    <Demo title="检索记录" description="查看并回填历史检索，支持模拟失败重试。" testId="search-history-row">
      <div className="flex flex-wrap items-center gap-2">
        <SearchHistoryPopover load={source.load} onPick={() => undefined} testId="search-history-demo" />
        <SavedFilterBar<string> placement="inline" items={SAVED} onApply={() => undefined} />
        <Button size="sm" variant="ghost" onClick={() => { source.failNext.current = true; }} testId="search-history-fail-next">下次失败</Button>
      </div>
    </Demo>
  );
}

function VariantsDemo() {
  const empty = useHistorySource([]);
  const english = useHistorySource(HISTORY.slice(6));
  return (
    <Demo title="变体">
      <StateGrid columns={3}>
        <Variant label="无记录">
          <SearchHistoryPopover load={empty.load} onPick={() => undefined} testId="search-history-empty" />
        </Variant>
        <Variant label="自定义触发">
          <SearchHistoryPopover
            load={empty.load}
            onPick={() => undefined}
            trigger={({ props, toggle, open }) => (
              <Button {...props} size="sm" variant="outline" onClick={toggle} testId="search-history-custom">
                {open ? "收起记录" : "最近检索"}
              </Button>
            )}
            testId="search-history-custom-popover"
          />
        </Variant>
        <Variant label="English">
          <SearchHistoryPopover locale="en" load={english.load} onPick={() => undefined} testId="search-history-en" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function SearchHistoryPage() {
  return (
    <AppClockProvider clock={CLOCK}>
      <div data-gallery-page="search-history" className="flex flex-col gap-8">
        <ActionRowDemo />
        <VariantsDemo />
      </div>
    </AppClockProvider>
  );
}
