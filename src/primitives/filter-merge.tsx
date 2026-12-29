"use client";

/**
 * 一个列表表面只有一个「筛选」开关。
 *
 * 手机上紧凑 FilterBar 有「筛选」开关(收起的筛选行控件),DataTable 卡片工具条也有一个(收起的列筛选)。两者在同一个
 * 列表表面(`FilterMergeScope`)里时:列筛选面板渲染进 FilterBar 的折叠区(portal),
 * 卡片工具条不再画第二个开关,开关徽标 = 两边生效条件之和;排序下拉与列检索框照旧留在卡片工具条上。
 * `ListPageTemplate` 的表面已内置;卡片配方的列表页(Card flush + TabList inset + FilterBar + DataTable)由宿主
 * 在卡片里包一层 `FilterMergeScope`。表面外或表面里没有紧凑 FilterBar 时,卡片工具条保留自己的开关。
 *
 * 并入的列筛选与筛选行是同一组控件:承接方登记自己的尺寸档(缺省 sm),卡片一侧在落点里按它重挂尺寸
 * (portal 沿用的是卡片工具条的 React 上下文,不会自动拿到 FilterBar 的尺寸)。
 *
 * 表面里有多个紧凑 FilterBar 时,最早登记的那个承接(落点与尺寸档都用它的);它卸载后由下一个接手,列筛选不会丢。
 * 浮层(`LayerBoundary`:Dialog / SlideOver / Portal)切断表面:浮层里的表格与 FilterBar 不并入触发处的列表。
 *
 * 登记都在 layout 阶段完成,首次绘制前就是合并后的形态,不会先画两个开关再收成一个。
 * 之后才登记的卡片(如切换视图页签换了一张表)带着生效列筛选进来时,用户还没动过开关就自动展开。
 */

import { createContext, useCallback, useContext, useId, useLayoutEffect, useMemo, useState, type ReactNode } from "react";

import type { ControlSize } from "../control-size";
import { useCompactLayoutState } from "./use-compact-layout";

type Registry<V> = Readonly<Record<string, V>>;

interface FilterMergeValue {
  /** 承接列筛选的紧凑 FilterBar(按登记 id、登记先后)→ 它的控件尺寸档。 */
  readonly hosts: Registry<ControlSize>;
  /** 各 FilterBar 折叠区里的落点(按登记 id)。 */
  readonly panels: Registry<HTMLElement>;
  /** 各卡片工具条登记的生效列筛选数(按登记 id)。 */
  readonly guests: Registry<number>;
  /** 紧凑与否已知、首轮登记已完成(用来定「有生效条件则缺省展开」的初值)。 */
  readonly settled: boolean;
  /** 首轮之后带着生效列筛选新登记的卡片数(只增不减),承接方据此自动展开。 */
  readonly arrivals: number;
  readonly setHost: (id: string, size: ControlSize | null) => void;
  readonly setPanel: (id: string, node: HTMLElement | null) => void;
  readonly setGuest: (id: string, count: number | null) => void;
}

const FilterMergeContext = createContext<FilterMergeValue | null>(null);

function nextEntries<V>(previous: Registry<V>, id: string, value: V | null): Registry<V> {
  if (value === null) {
    if (!(id in previous)) return previous;
    const rest = { ...previous };
    delete rest[id];
    return rest;
  }
  return previous[id] === value ? previous : { ...previous, [id]: value };
}

/** 承接方 = 最早登记的那个 FilterBar;还没有登记时为 undefined。 */
function primaryHost(hosts: Registry<ControlSize>): string | undefined {
  return Object.keys(hosts)[0];
}

interface GuestSnapshot {
  readonly guests: Registry<number>;
  readonly settled: boolean;
}

/** 首轮之后新登记、且带着生效列筛选的卡片计数(渲染期派生:登记变了就与上一份比)。 */
function useGuestArrivals(guests: Registry<number>, settled: boolean): number {
  const [seen, setSeen] = useState<GuestSnapshot>({ guests, settled });
  const [arrivals, setArrivals] = useState(0);
  if (seen.guests !== guests || seen.settled !== settled) {
    setSeen({ guests, settled });
    const arrived = seen.settled && Object.entries(guests).some(([id, count]) => count > 0 && !(id in seen.guests));
    if (arrived) setArrivals(arrivals + 1);
  }
  return arrivals;
}

/**
 * 列表表面:里面的紧凑 FilterBar 与卡片工具条共用一个「筛选」开关。`ListPageTemplate` 已内置;
 * 不用模板的卡片列表页包住同一张卡片里的 FilterBar 与表格(一个列表一个 scope,不要包整页)。
 */
export function FilterMergeScope({ children }: { children: ReactNode }) {
  const [hosts, setHosts] = useState<Registry<ControlSize>>({});
  const [panels, setPanels] = useState<Registry<HTMLElement>>({});
  const [guests, setGuests] = useState<Registry<number>>({});
  const [settled, setSettled] = useState(false);
  const compact = useCompactLayoutState();
  // 父级的 layout effect 在子级之后:子级(FilterBar、卡片工具条)本轮的登记都已排队。
  useLayoutEffect(() => {
    if (compact !== null) setSettled(true);
  }, [compact]);
  const arrivals = useGuestArrivals(guests, settled);
  const setHost = useCallback((id: string, size: ControlSize | null) => setHosts((previous) => nextEntries(previous, id, size)), []);
  const setPanel = useCallback((id: string, node: HTMLElement | null) => setPanels((previous) => nextEntries(previous, id, node)), []);
  const setGuest = useCallback((id: string, count: number | null) => setGuests((previous) => nextEntries(previous, id, count)), []);
  const value = useMemo(
    () => ({ hosts, panels, guests, settled, arrivals, setHost, setPanel, setGuest }),
    [hosts, panels, guests, settled, arrivals, setHost, setPanel, setGuest],
  );
  return <FilterMergeContext.Provider value={value}>{children}</FilterMergeContext.Provider>;
}

/** 浮层边界(`LayerBoundary` 已内置):子树不属于触发处的列表表面,里面的卡片表格保留自己的「筛选」开关。 */
export function FilterMergeBoundary({ children }: { children: ReactNode }) {
  return <FilterMergeContext.Provider value={null}>{children}</FilterMergeContext.Provider>;
}

/** FilterBar 一侧看到的并入列筛选。 */
export interface MergedFilters {
  /** 有列筛选要并入(FilterBar 只有一格时也要出「筛选」开关)。 */
  readonly present: boolean;
  /** 并入的生效列筛选数,加到开关徽标上。 */
  readonly count: number;
  /** 收起状态的初值可以定了(无表面时恒为 true)。 */
  readonly settled: boolean;
  /** 新登记的卡片带着生效列筛选进来的次数;变了且用户没动过开关时展开。 */
  readonly arrivals: number;
  /** 放进折叠区末尾的落点;没有并入时为 null。 */
  readonly slot: ReactNode;
}

const NO_MERGE: MergedFilters = { present: false, count: 0, settled: true, arrivals: 0, slot: null };

/**
 * FilterBar:紧凑版式下(`active`)登记为承接方(带控件行的尺寸档),返回要并入折叠区的列筛选。
 * 只有承接方(最早登记的)画落点;首轮登记前人人都按可能承接推导,免得初值按「没有并入」定死。
 */
export function useFilterMergeHost(active: boolean, size: ControlSize): MergedFilters {
  const merge = useContext(FilterMergeContext);
  const id = useId();
  const setHost = merge?.setHost;
  const setPanel = merge?.setPanel;
  useLayoutEffect(() => {
    if (!setHost || !active) return undefined;
    setHost(id, size);
    return () => setHost(id, null);
  }, [setHost, id, active, size]);
  const panelRef = useCallback((node: HTMLDivElement | null) => setPanel?.(id, node), [setPanel, id]);
  if (!merge || !active) return NO_MERGE;
  const primary = primaryHost(merge.hosts);
  if (primary !== undefined && primary !== id) return { ...NO_MERGE, settled: merge.settled };
  const counts = Object.values(merge.guests);
  const present = counts.length > 0;
  return {
    present,
    count: counts.reduce((sum, count) => sum + count, 0),
    settled: merge.settled,
    arrivals: merge.arrivals,
    slot: present ? <div ref={panelRef} className="flex flex-col gap-2" data-part="filter-merged" /> : null,
  };
}

/** 卡片工具条看到的承接方:落点(还没挂上时为 null)与要沿用的控件尺寸档。 */
export interface FilterMergeTarget {
  readonly panel: HTMLElement | null;
  readonly size: ControlSize;
}

/**
 * 卡片工具条的列筛选面板:在列表表面里登记生效数;表面里有紧凑 FilterBar 承接时返回落点与尺寸档,
 * 否则返回 undefined —— 照旧画自己的开关。
 */
export function useFilterMergeGuest(activeCount: number): FilterMergeTarget | undefined {
  const merge = useContext(FilterMergeContext);
  const id = useId();
  const setGuest = merge?.setGuest;
  useLayoutEffect(() => {
    setGuest?.(id, activeCount);
  }, [setGuest, id, activeCount]);
  useLayoutEffect(() => (setGuest ? () => setGuest(id, null) : undefined), [setGuest, id]);
  const primary = merge ? primaryHost(merge.hosts) : undefined;
  const size = primary === undefined ? undefined : merge?.hosts[primary];
  return merge && primary !== undefined && size ? { panel: merge.panels[primary] ?? null, size } : undefined;
}
