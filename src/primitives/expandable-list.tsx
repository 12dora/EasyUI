"use client";

import {
  cloneElement,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useState,
  type AnimationEvent,
  type CSSProperties,
  type Key,
  type ReactElement,
  type ReactNode,
} from "react";

import type { UiLocale } from "../label-locale";
import { motionStyle, useEntryOnce, useMotion, type MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { Button } from "./button";
import { CollapseReveal } from "./collapse-reveal";
import { useDisclosure, type DisclosureTriggerProps } from "./disclosure";
import { DisclosureChevron } from "./disclosure-chevron";
import { EXPANDABLE_LIST_LABEL_CATALOG, type ExpandableListLabels } from "./expandable-list-labels";
import { partId } from "./test-id";
import { useExitPresence } from "./use-overlay-motion";
import { staggerEnterProps, type StaggerEnterProps } from "./use-presence-list";

export type { ExpandableListLabels } from "./expandable-list-labels";
export { EXPANDABLE_LIST_LABEL_CATALOG } from "./expandable-list-labels";

export type ExpandableListTag = "div" | "ul" | "ol";
export type ExpandableListAlign = "start" | "center" | "end";

export interface UseExpandableListOptions<T> {
  items: readonly T[];
  /** 常显的前 N 项;小于等于 0 或不小于总数时不折叠。 */
  limit: number;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 面板 id;省略时自动生成。 */
  tailId?: string;
}

export interface UseExpandableListResult<T> {
  head: readonly T[];
  tail: readonly T[];
  visible: readonly T[];
  open: boolean;
  setOpen: (next: boolean) => void;
  toggle: () => void;
  hasTail: boolean;
  hiddenCount: number;
  total: number;
  tailId: string;
  triggerProps: DisclosureTriggerProps;
}

/**
 * 切分常显头部与可折叠尾部,并给出标准无障碍属性;适用于自定义列表或原生 `<table>` 的 `<tbody>` 截断展开。
 */
export function useExpandableList<T>({
  items,
  limit,
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  tailId: givenId,
}: UseExpandableListOptions<T>): UseExpandableListResult<T> {
  const autoId = useId();
  const tailId = givenId ?? autoId;
  const disclosure = useDisclosure({ open: controlled, defaultOpen, onOpenChange, panelId: tailId });
  const safeLimit = limit > 0 ? limit : items.length;
  const hasTail = items.length > safeLimit;
  const head = hasTail ? items.slice(0, safeLimit) : items;
  const tail = hasTail ? items.slice(safeLimit) : [];
  const visible = disclosure.open ? items : head;
  return {
    head,
    tail,
    visible,
    open: disclosure.open,
    setOpen: disclosure.setOpen,
    toggle: disclosure.toggle,
    hasTail,
    hiddenCount: tail.length,
    total: items.length,
    tailId,
    triggerProps: disclosure.triggerProps,
  };
}

export interface ExpandableListControlArgs {
  open: boolean;
  total: number;
  hidden: number;
  toggle: () => void;
  triggerProps: DisclosureTriggerProps;
}

export interface ExpandableListToggleProps {
  open: boolean;
  total: number;
  hidden: number;
  triggerProps: DisclosureTriggerProps;
  labels?: Partial<ExpandableListLabels>;
  locale?: UiLocale;
  motion?: MotionProp;
  className?: string;
  testId?: string;
}

/** 标准「查看全部 N 项 / 收起」切换按钮(带旋转箭头与 `aria-expanded` / `aria-controls`)。 */
export function ExpandableListToggle({
  open,
  total,
  hidden,
  triggerProps,
  labels: labelsProp,
  locale,
  motion,
  className,
  testId,
}: ExpandableListToggleProps) {
  const text = useDefaultLabels(EXPANDABLE_LIST_LABEL_CATALOG, labelsProp, locale);
  return (
    <Button
      {...triggerProps}
      variant="ghost"
      size="xs"
      className={`tabular-nums ${className ?? ""}`.trim()}
      data-part="expandable-list-toggle"
      testId={testId}
    >
      <span>{open ? text.collapse : text.expand(total, hidden)}</span>
      <DisclosureChevron open={open} glyph="chevronDown" size={14} motion={motion} />
    </Button>
  );
}

export interface AppendedListProps<T> {
  items: readonly T[];
  renderItem: (item: T, index: number) => ReactNode;
  getKey?: (item: T, index: number) => Key;
  as?: ExpandableListTag;
  listClassName?: string;
  motion?: MotionProp;
  testId?: string;
}

interface RowElementProps {
  className?: string;
  style?: CSSProperties;
  onAnimationEnd?: (event: AnimationEvent<Element>) => void;
}

function itemKeyOf<T>(
  item: T,
  index: number,
  rendered: ReactNode,
  getKey?: (item: T, index: number) => Key,
): Key {
  if (getKey) return getKey(item, index);
  if (isValidElement(rendered) && rendered.key !== null) return rendered.key;
  return index;
}

function resolveRowEnter(animate: boolean, staggerIndex: number, motion: MotionProp | undefined, ownEntry: boolean): StaggerEnterProps | null {
  const spec = useMotion("enter", motion);
  if (!animate || !ownEntry || !spec || spec.duration <= 0) return null;
  return staggerEnterProps({ spec, parentEntry: true, index: staggerIndex });
}

function AppendedRow({
  animate,
  staggerIndex,
  motion,
  listTag,
  children,
}: {
  animate: boolean;
  staggerIndex: number;
  motion?: MotionProp;
  listTag: ExpandableListTag;
  children: ReactNode;
}) {
  const ownEntry = useEntryOnce();
  const initialEnter = resolveRowEnter(animate, staggerIndex, motion, ownEntry);
  const [enter, setEnter] = useState<StaggerEnterProps | null>(() => initialEnter);

  const handleAnimationEnd = (event: AnimationEvent<Element>) => {
    if (event.target === event.currentTarget) setEnter(null);
  };

  if (isValidElement<RowElementProps>(children) && children.type !== Fragment) {
    if (!enter) return children;
    const orig = children.props;
    const nextClass = `${enter.className} ${orig.className ?? ""}`.trim();
    const nextStyle: CSSProperties = { ...enter.style, ...orig.style };
    const onAnimationEnd = (event: AnimationEvent<Element>) => {
      handleAnimationEnd(event);
      orig.onAnimationEnd?.(event);
    };
    return cloneElement(children as ReactElement<RowElementProps>, { className: nextClass, style: nextStyle, onAnimationEnd });
  }

  const Wrapper = listTag === "div" ? "div" : "li";
  return (
    <Wrapper className={enter?.className} style={enter?.style} onAnimationEnd={enter ? handleAnimationEnd : undefined}>
      {children}
    </Wrapper>
  );
}

/**
 * 扁平分页追加列表:所有行按给定顺序直接渲染在同一容器内(有序列表自然连续编号,不拆分页容器);
 * 已有列表再次加载追加的新 key 行按 `Reveal` / `Stagger` 规则播一次入场动画,删除或重排不重挂载存活行。
 */
export function AppendedList<T>({
  items,
  renderItem,
  getKey,
  as: Tag = "div",
  listClassName,
  motion,
  testId,
}: AppendedListProps<T>) {
  const entries = items.map((item, index): { key: Key; rendered: ReactNode } => {
    const rendered = renderItem(item, index);
    return { key: itemKeyOf(item, index, rendered, getKey), rendered };
  });
  const [seen, setSeen] = useState<ReadonlySet<Key>>(() => new Set<Key>(entries.map((e) => e.key)));

  const hasBaseline = seen.size > 0;
  let newBatchIndex = 0;
  const rows = entries.map((entry) => {
    const isAppended = hasBaseline && !seen.has(entry.key);
    const staggerIndex = isAppended ? newBatchIndex++ : 0;
    return (
      <AppendedRow key={entry.key} animate={isAppended} staggerIndex={staggerIndex} motion={motion} listTag={Tag}>
        {entry.rendered}
      </AppendedRow>
    );
  });

  const missingKeys = entries.filter((entry) => !seen.has(entry.key)).map((entry) => entry.key);
  useEffect(() => {
    if (missingKeys.length === 0) return;
    setSeen((prev) => {
      const next = new Set<Key>(prev);
      for (const k of missingKeys) next.add(k);
      return next;
    });
  });

  return (
    <Tag className={listClassName} data-part="appended-list" data-test-id={partId(testId, "list")}>
      {rows}
    </Tag>
  );
}

function ListContainer({
  as: Tag,
  start,
  className,
  part,
  testId,
  children,
}: {
  as: ExpandableListTag;
  start?: number;
  className?: string;
  part: string;
  testId?: string;
  children: ReactNode;
}) {
  if (Tag === "ol") {
    return (
      <ol start={start} className={className} data-part={part} data-test-id={testId}>
        {children}
      </ol>
    );
  }
  return (
    <Tag className={className} data-part={part} data-test-id={testId}>
      {children}
    </Tag>
  );
}

function renderSlice<T>(
  items: readonly T[],
  start: number,
  end: number,
  renderItem: (item: T, index: number) => ReactNode,
  getKey?: (item: T, index: number) => Key,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  for (let i = start; i < end; i += 1) {
    const item = items[i]!;
    const rendered = renderItem(item, i);
    nodes.push(getKey ? <Fragment key={getKey(item, i)}>{rendered}</Fragment> : rendered);
  }
  return nodes;
}

const ALIGN_CLASS: Record<ExpandableListAlign, string> = {
  start: "justify-start",
  center: "justify-center",
  end: "justify-end",
};

export interface ExpandableListProps<T> {
  items: readonly T[];
  /** 常显的前 N 项;超过部分放进动画折叠尾部。 */
  limit: number;
  renderItem: (item: T, index: number) => ReactNode;
  getKey?: (item: T, index: number) => Key;
  /** 列表容器标签;缺省 `div`。传 `ul` / `ol` 时头尾各渲染合法列表容器(`ol` 自动续接 `start` 编号)。 */
  as?: ExpandableListTag;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 收起时是否保持尾部挂载;缺省 `false`。 */
  keepMounted?: boolean;
  /** 切换按钮对齐方式;缺省 `start`。 */
  controlAlign?: ExpandableListAlign;
  /** 自定义展开 / 收起控制条;省略时渲染标准「查看全部 N 项 / 收起」按钮。 */
  renderControl?: (args: ExpandableListControlArgs) => ReactNode;
  labels?: Partial<ExpandableListLabels>;
  locale?: UiLocale;
  motion?: MotionProp;
  className?: string;
  listClassName?: string;
  testId?: string;
}

/**
 * 截断列表:始终显示前 `limit` 项,其余放进 `CollapseReveal` 动画尾部,并附标准「查看全部 N 项 / 收起」控制。
 * 通过 `renderItem` 适配任意行结构;原生 `<table>` 表格尾部请用 `useExpandableList` + `useExpandableTableTail` + `ExpandableListToggle`。
 */
export function ExpandableList<T>({
  items,
  limit,
  renderItem,
  getKey,
  as = "div",
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  keepMounted = false,
  controlAlign = "start",
  renderControl,
  labels,
  locale,
  motion,
  className,
  listClassName,
  testId,
}: ExpandableListProps<T>) {
  const state = useExpandableList({ items, limit, open: controlled, defaultOpen, onOpenChange });
  const headNodes = renderSlice(state.head, 0, state.head.length, renderItem, getKey);
  const tailNodes = state.hasTail ? renderSlice(items, state.head.length, items.length, renderItem, getKey) : null;

  return (
    <div className={`flex min-w-0 flex-col ${className ?? ""}`.trim()} data-part="expandable-list" data-open={String(state.open)} data-test-id={testId}>
      <ListContainer as={as} start={1} className={listClassName} part="expandable-list-head">
        {headNodes}
      </ListContainer>
      {state.hasTail ? (
        <div id={state.tailId}>
          <CollapseReveal open={state.open} keepMounted={keepMounted} motion={motion} className="easy-collapse-overflow-open" testId={partId(testId, "tail")}>
            <ListContainer as={as} start={state.head.length + 1} className={listClassName} part="expandable-list-tail">
              {tailNodes}
            </ListContainer>
          </CollapseReveal>
        </div>
      ) : null}
      {state.hasTail ? (
        <div className={`mt-1.5 flex ${ALIGN_CLASS[controlAlign]}`} data-part="expandable-list-control">
          {renderControl ? (
            renderControl({
              open: state.open,
              total: state.total,
              hidden: state.hiddenCount,
              toggle: state.toggle,
              triggerProps: state.triggerProps,
            })
          ) : (
            <ExpandableListToggle
              open={state.open}
              total={state.total}
              hidden={state.hiddenCount}
              triggerProps={state.triggerProps}
              labels={labels}
              locale={locale}
              motion={motion}
              testId={partId(testId, "toggle")}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

export interface ExpandableTableRowProps {
  className?: string;
  style?: CSSProperties;
  "aria-hidden"?: true;
  inert?: true;
}

export interface ExpandableTableTailResult {
  /** 是否应渲染尾部 `<tr>`(展开中或退场动画中)。 */
  present: boolean;
  /** 挂在每个尾部 `<tr>` 上的状态类名(遵守 `MotionPolicy` 与减少动态)。 */
  rowClassName: string;
  /** 展开与退场期间挂在尾部 `<tr>` 上的完整属性(含 `style` 及退场时的 `inert` / `aria-hidden`)。 */
  rowProps: ExpandableTableRowProps;
}

function openTableRowProps(enter: ReturnType<typeof useMotion>): { rowClassName: string; rowProps: ExpandableTableRowProps } {
  if (!enter || enter.duration <= 0) return { rowClassName: "", rowProps: {} };
  return { rowClassName: "easy-motion-enter", rowProps: { className: "easy-motion-enter", style: motionStyle(enter) } };
}

function closingTableRowProps(exit: ReturnType<typeof useMotion>, exitMs: number | null): { rowClassName: string; rowProps: ExpandableTableRowProps } {
  if (exitMs === null || !exit) return { rowClassName: "", rowProps: { "aria-hidden": true, inert: true } };
  const rowClassName = "opacity-0 transition-opacity motion-reduce:transition-none";
  const style: CSSProperties = { transitionDuration: `${exit.duration}s`, transitionTimingFunction: `cubic-bezier(${exit.ease.join(",")})` };
  return { rowClassName, rowProps: { className: rowClassName, style, "aria-hidden": true, inert: true } };
}

/**
 * 原生 `<tbody>` 无法把多个 `<tr>` 包进 `CollapseReveal` 盒子里:
 * 本 hook 配合 `useExpandableList` 与 `ExpandableListToggle`,让尾部 `<tr>` 在展开时入场、收起时退场再卸载,
 * 退场期间自动附加 `inert` 与 `aria-hidden="true"`,并与同一份解析后的动效规格保持 CSS 与计时一致。
 */
export function useExpandableTableTail(open: boolean, motion?: MotionProp): ExpandableTableTailResult {
  const enter = useMotion("enter", motion);
  const exit = useMotion("exit", motion);
  const exitMs = exit && exit.duration > 0 ? Math.round(exit.duration * 1000) : null;
  const presence = useExitPresence(open, exitMs);
  const resolved = open ? openTableRowProps(enter) : closingTableRowProps(exit, exitMs);
  return { present: presence.present, ...resolved };
}
