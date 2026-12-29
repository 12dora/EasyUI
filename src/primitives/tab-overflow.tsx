"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import type { ClickSelection } from "./leave-confirm-signal";
import type { TabIntentFor } from "./tab-intent";
import { TAB_LIST_LABEL_CATALOG, type TabListLabels } from "./tab-list-labels";
import type { TabDefinition } from "./tabs";
import { lazyPart } from "./lazy-part";
import { TriggerFailure, TriggerPlaceholder } from "./tab-overflow-trigger";
import { measureStamp, tabShapeSignature, useMeasureGate } from "./measure-gate";
import { useElementSize, useElementSizeVersion } from "./use-element-size";

const LazyTabOverflowMenuButton = /* @__PURE__ */ lazyPart(() => import("./tab-overflow-menu").then((module) => module.TabOverflowMenuButton), {
  fallback: (props) => <TriggerPlaceholder name={props.name} short={props.short} retryFocus={props.retryFocus} />,
  failure: (props, retry) => <TriggerFailure name={props.failedName} short={props.short} onRetry={retry} retryFocus={props.retryFocus} />,
});

/**
 * `TabList overflow="menu"`:按条宽量出放得下的页签,其余收进末尾的「+N」菜单(库的 MenuButton,按需加载)。
 * 当前页签总是留在条上(放不下时挤掉它前面能挤的),所以菜单里永远是「未选中」的页签。
 */

/** 「+N」触发器还没渲染、量不到宽度时预留的宽度(px):ghost sm 按钮「+12 ▾」的量级。也是预留宽度的下限。 */
const TRIGGER_RESERVE_PX = 56;

/**
 * 给触发器预留的宽度只增不减:取下限与历次量到的触发器宽度里最大的那个。
 * 触发器的宽度随「+N」的数字变,而且不单调(比例数字的字体里「+11」比「+10」窄):按当前这一次的宽度预留,
 * 收起 11 个时多出的 2px 让第 12 个页签又放得下,放回去后「+10」变宽又放不下 —— 两个状态来回,每次都在 layout effect 里
 * setState,React 判为无限更新(#185)。预留值不回落,同一组宽度下结果只取决于可用宽度,一步收敛。
 */
export function nextTriggerReserve(previous: number, measured: number): number {
  return Math.max(TRIGGER_RESERVE_PX, previous, measured);
}

/**
 * 放不下、要收进菜单的页签下标(按原顺序)。
 * - 宽度未知(`available <= 0`:首帧 / display:none 祖先)或全部放得下 → 空数组。
 * - 否则给触发器留出 `reserve`,从头按顺序装,装不下即停;当前页签(`activeIndex`)先占位,总是留下。
 */
export function overflowTabIndices(widths: readonly number[], available: number, reserve: number, activeIndex: number): number[] {
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (available <= 0 || total <= available) return [];
  const budget = available - reserve;
  let used = widths[activeIndex] ?? 0;
  let open = true;
  const hidden: number[] = [];
  widths.forEach((width, index) => {
    if (index === activeIndex) return;
    open = open && used + width <= budget;
    if (open) used += width;
    else hidden.push(index);
  });
  return hidden;
}

export interface TabOverflowArgs {
  readonly enabled: boolean;
  readonly frame: HTMLElement | null;
  readonly trigger: RefObject<HTMLElement | null>;
  /** TabList 登记的页签触发器(只含当前渲染在条上的)。 */
  readonly nodes: RefObject<Map<string, HTMLElement>>;
  readonly tabs: readonly TabDefinition[];
  readonly activeKey: string;
  /** 同一外框里的 `tab-list-trailing`(菜单模式下它不换行,占掉外框的一部分宽度):页签可用宽度要扣掉它;没有为 null。 */
  readonly trailing?: HTMLElement | null;
  /** 文字之外决定页签宽度的输入(解析后的页签类,含尺寸档 / 变体);变了就重量。 */
  readonly signature?: string;
}

/** 外框的列间距(`gap-x-3`):trailing 与条之间。 */
const TRAILING_GAP_PX = 12;

const NONE: readonly string[] = [];

const NO_NODES: readonly HTMLElement[] = [];

/** 要观察盒子变化的节点:条上已登记的页签 + 「+N」触发器(有的话)。 */
function observedNodes(nodes: Map<string, HTMLElement>, trigger: HTMLElement | null): readonly HTMLElement[] {
  const list = Array.from(nodes.values());
  return trigger ? [...list, trigger] : list;
}

function sameNodes(a: readonly HTMLElement[], b: readonly HTMLElement[]): boolean {
  return a.length === b.length && a.every((node, index) => node === b[index]);
}

/** 把 TabList 已登记(当前在条上)的页签宽度写进缓存。 */
function recordWidths(cache: Map<string, number>, nodes: Map<string, HTMLElement>) {
  nodes.forEach((node, key) => cache.set(key, node.offsetWidth));
}

/**
 * 收进菜单的页签 key(未启用时恒为空,不测量、清空缓存)。几何输入(可用宽度、页签 key 与类名、选中项、收起集合、外框文字)变了才在
 * layout effect 里重算(`useMeasureGate`,绘制前生效,不闪;父级无关的重渲染不读布局);
 * 渲染在条上的页签宽度记进缓存,收起后的页签沿用最后一次量到的宽度。外框内容宽度经 `useElementSize` 跟踪,变化即重渲染重算;
 * 网页字体就绪后清空缓存并把页签全部放回条上重量一次(回退字体与最终字体宽度不同)。结果相同时保留原数组;
 * 触发器预留宽度只增不减(`nextTriggerReserve`),同一可用宽度下一步收敛,不会在两个收起数之间来回。
 */
export function useTabOverflow({ enabled, frame, trigger, nodes, tabs, activeKey, trailing = null, signature = "" }: TabOverflowArgs): readonly string[] {
  const [hidden, setHidden] = useState<readonly string[]>(NONE);
  const widths = useRef(new Map<string, number>());
  const reserved = useRef(TRIGGER_RESERVE_PX);
  const measureRef = useRef<() => void>(() => {});
  // 条上的页签与「+N」触发器:任一个自己变宽(图标加载、字体)而外框不变时也要重算,否则被挤出去的页签既不在条上可见、也不在菜单里。
  const [boxes, setBoxes] = useState<readonly HTMLElement[]>(NO_NODES);
  const boxesVersion = useElementSizeVersion(boxes, { box: "border", shared: true });
  // 内容盒宽度(`bleed="shell"` 在手机上加的内边距不算)。
  const frameWidth = useElementSize(frame, { enabled }).width;
  const trailingWidth = useElementSize(trailing, { enabled: enabled && trailing !== null, box: "border" }).width;
  // 宽度未知(0)保持未知;trailing 占的宽度(含列间距)从条可用宽度里扣掉,否则被 trailing 挤掉的页签不会收进「+N」。
  const available = frameWidth > 0 ? Math.max(1, frameWidth - (trailingWidth > 0 ? trailingWidth + TRAILING_GAP_PX : 0)) : 0;

  const measure = () => {
    if (!enabled || !frame) {
      widths.current.clear();
      reserved.current = TRIGGER_RESERVE_PX;
      setHidden(NONE);
      setBoxes(NO_NODES);
      return;
    }
    recordWidths(widths.current, nodes.current);
    const observed = observedNodes(nodes.current, trigger.current);
    setBoxes((current) => (sameNodes(current, observed) ? current : observed));
    const reserve = (reserved.current = nextTriggerReserve(reserved.current, trigger.current?.offsetWidth ?? 0));
    const indices = overflowTabIndices(tabs.map((tab) => widths.current.get(tab.key) ?? 0), available, reserve, tabs.findIndex((tab) => tab.key === activeKey));
    const next = indices.map((index) => tabs[index]?.key ?? "");
    setHidden((current) => (current.join("\u0000") === next.join("\u0000") ? current : next));
  };
  useLayoutEffect(() => {
    measureRef.current = measure;
  });
  // 收起集合变了也要再量一次:放回 / 收起的页签换了条上的节点,下一次提交才量得到它们的宽度。
  useMeasureGate(frame, measureStamp([enabled, available, tabShapeSignature(tabs), signature, activeKey, hidden.join("\u0000"), boxesVersion]), measure);

  useEffect(() => {
    if (!enabled || !frame) return;
    let alive = true;
    const remeasureAll = () => {
      if (!alive) return;
      // 清空后收起的页签宽度按 0 算 → 全部放回条上 → 下一次渲染量到真实宽度再收。
      widths.current.clear();
      reserved.current = TRIGGER_RESERVE_PX;
      measureRef.current();
    };
    void document.fonts?.ready.then(remeasureAll).catch(() => {});
    return () => {
      alive = false;
    };
  }, [enabled, frame]);

  return hidden;
}

export interface TabOverflowMenuProps {
  readonly tabs: readonly TabDefinition[];
  /** `selection`:链接页签点击的先行选中许可(`linkClickSelection`);非普通点击为 `false`,只回调不先画成选中。 */
  readonly onSelect: (key: string, selection?: ClickSelection) => void;
  /** 菜单项的预取意图(TabList `onTabIntent`);菜单里的页签都未选中。 */
  readonly intentFor: TabIntentFor;
  readonly labels?: Partial<TabListLabels>;
  readonly locale?: UiLocale;
  readonly triggerRef: RefObject<HTMLSpanElement | null>;
  /** 触发器 testId;菜单为 `${testId}-menu`,菜单项为 `${testId}-item-${key}`。 */
  readonly testId?: string;
}

/**
 * 条尾的「+N」菜单:不在 tablist 里(tablist 只能含 tab),紧挨着它。
 * 菜单(MenuButton → ActionMenu → 浮层)按需加载:只有真的出现「+N」才拉取,不用 menu 的页签条不带这段代码。
 */
export function TabOverflowMenu({ tabs, onSelect, intentFor, labels, locale, triggerRef, testId }: TabOverflowMenuProps): ReactNode {
  const text = useDefaultLabels<Required<TabListLabels>>(TAB_LIST_LABEL_CATALOG, labels, locale);
  const short = text.moreTabsShort(tabs.length);
  const retryFocus = useRef(false);
  return (
    <span ref={triggerRef} className="flex shrink-0 items-center self-stretch" data-part="tab-overflow">
      <LazyTabOverflowMenuButton tabs={tabs} onSelect={onSelect} intentFor={intentFor} name={text.moreTabs(tabs.length)} short={short} failedName={text.moreTabsFailed(tabs.length)} retryFocus={retryFocus} testId={testId} />
    </span>
  );
}
