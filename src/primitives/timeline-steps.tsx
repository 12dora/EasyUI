"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { belowWidthQuery, readRootFontPx, VIEWPORT_SM_REM } from "../breakpoint-scalars";
import type { MotionProp } from "../motion-policy";
import { renderRouterLink } from "../router";
import { pickLinkBehavior } from "../router/router";
import { CollapseReveal } from "./collapse-reveal";
import { useDisclosure } from "./disclosure";
import { DisclosureChevron } from "./disclosure-chevron";
import { useElementWidth } from "./element-width-core";
import { useMediaQuery } from "./media-query-store";
import { foldSteps, isActiveStepState, pickStepParts, stepFoldBudget, stepStateWithParts, type StepFoldResult, type StepFoldSegment } from "./step-fold-model";
import { partId } from "./test-id";
import type { TimelineItem, TimelineStepPart } from "./timeline";
import type { TimelineLabels } from "./timeline-labels";
import { dayKey, DEFAULT_TIME_ZONE, StaggerLi, StepNode, toneColor, type TimelineStepState } from "./timeline-parts";

/** 标题链接:缺省 `RouterLink`,`renderLink` 单独覆盖。activity 与 steps 两种变体共用。 */
export function linked(item: TimelineItem): ReactNode {
  if (!item.href) return item.title;
  const behavior = pickLinkBehavior(item);
  if (item.renderLink) return item.renderLink({ ...behavior, href: item.href, children: item.title });
  return renderRouterLink({ ...behavior, href: item.href, className: "hover:underline", children: item.title });
}

/** 折叠配置:`true` = 按容器宽度取可见步数;`{ budget }` = 固定可见步数。 */
export type TimelineFold = boolean | { budget?: number };

export interface StepsTimelineProps {
  items: TimelineItem[];
  labels: TimelineLabels;
  fold?: TimelineFold;
  testId?: string;
  motion?: MotionProp;
  timeZone?: string;
}

/** 手机 / 钉钉:视口窄于 `viewport.sm`(40rem)。其余档量容器宽度。 */
const STEPS_PHONE_QUERY = belowWidthQuery(VIEWPORT_SM_REM);
/** 不需要量的时候订阅一条永不匹配的查询(不为没开 fold 的时间线挂媒体查询监听的结果分叉)。 */
const NEVER_QUERY = "not all";

const TOGGLE_CLASS =
  "easy-hit cursor-pointer rounded-[var(--radius-control)] border-0 bg-transparent p-0 text-left [font:inherit] outline-none " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))]";

interface Entry {
  key: string;
  state: TimelineStepState;
  keep?: boolean;
  item: TimelineItem;
}

function nameOf(item: TimelineItem): string {
  if (item.label !== undefined) return item.label;
  return typeof item.title === "string" ? item.title : "";
}

function dateOf(item: TimelineItem, timeZone: string): string {
  if (typeof item.meta === "string") return item.meta;
  return item.at ? dayKey(item.at, timeZone).slice(5) : "";
}

function foldText(segment: Extract<StepFoldSegment<Entry>, { kind: "fold" }>, labels: TimelineLabels, timeZone: string): string {
  const count = segment.items.length;
  if (segment.group === "done") {
    const latest = segment.items[count - 1]!.item;
    return labels.foldedDone(count, [nameOf(latest), dateOf(latest, timeZone)].filter(Boolean).join(" "));
  }
  if (segment.group === "upcoming") {
    const names = segment.items.slice(0, 3).map((entry) => nameOf(entry.item)).filter(Boolean);
    return labels.foldedUpcoming(count, names.join(labels.nameSeparator));
  }
  return labels.foldedMixed(count);
}

function stepTitleClass(state: TimelineStepState): string {
  const muted = state === "upcoming" || state === "skipped";
  return `min-w-0 flex-1 text-body ${muted ? "text-ink-faint" : "font-medium text-ink"}`;
}

function StepConnector({ filled }: { filled: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-connector={filled ? "done" : "pending"}
      className={`absolute bottom-0 left-3 top-6 w-px ${filled ? "bg-hairline-strong" : "bg-hairline"}`}
    />
  );
}

function StepTitle({ item, state, labels }: { item: TimelineItem; state: TimelineStepState; labels: TimelineLabels }) {
  const sr = state === "current" ? labels.current : state === "blocked" ? labels.blocked : "";
  return (
    <div className="flex items-baseline gap-2">
      <div className={stepTitleClass(state)}>
        {linked(item)}
        {sr ? <span className="sr-only"> {sr}</span> : null}
        {item.actor ? <span className="ml-2 font-normal text-ink-soft">{item.actor}</span> : null}
      </div>
      {item.meta ? <div className="shrink-0 text-caption tabular-nums text-ink-faint">{item.meta}</div> : null}
    </div>
  );
}

/** 子状态行:只在当前 / 受阻步画(子状态短句 + 动作槽)。 */
function StepStatus({ item, state }: { item: TimelineItem; state: TimelineStepState }) {
  if (!isActiveStepState(state) || (!item.status && !item.action)) return null;
  return (
    <div data-part="step-status" className="mt-0.5 flex items-baseline gap-2 text-caption leading-5">
      <div className={`min-w-0 flex-1 ${state === "blocked" ? "text-signal" : "text-ink-soft"}`}>{item.status}</div>
      {item.action ? <div className="shrink-0">{item.action}</div> : null}
    </div>
  );
}

function StepBubble({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <div className="mt-1.5 rounded-[var(--radius-control)] bg-paper-subtle px-3 py-2 text-caption leading-5 text-ink-soft">{children}</div>;
}

const PART_TONE = { done: "success", current: "accent", blocked: "danger", upcoming: "neutral" } as const;

function StepParts({ item, labels, testId, motion }: { item: TimelineItem; labels: TimelineLabels; testId?: string; motion?: MotionProp }) {
  const parts = item.parts ?? [];
  const blocked = parts.some((part) => part.state === "blocked");
  const [open, setOpen] = useState(blocked);
  const disclosure = useDisclosure({ open, onOpenChange: setOpen });
  // 后来才出现受阻的车(数据刷新)也自动展开;受阻消失时不自动收起,尊重用户已展开的状态。
  useEffect(() => {
    if (blocked) setOpen(true);
  }, [blocked]);
  if (parts.length === 0) return null;
  const { shown, hidden } = pickStepParts<TimelineStepPart>(parts);
  return (
    <div data-part="step-parts" className="mt-1">
      <button
        {...disclosure.triggerProps}
        data-test-id={partId(testId, `parts-${item.key}`)}
        className={`${TOGGLE_CLASS} inline-flex items-center gap-1 text-caption text-ink-soft hover:text-ink`}
      >
        <span>{item.partsSummary ?? labels.partsSummary(parts.length)}</span>
        <DisclosureChevron open={disclosure.open} size={14} motion={motion} />
      </button>
      <div {...disclosure.panelProps}>
        <CollapseReveal open={disclosure.open} motion={motion} className="easy-collapse-overflow-open">
          <ul data-part="step-parts-list" className="mt-1 space-y-1 border-l border-hairline pl-3">
            {shown.map((part) => (
              <li key={part.key} data-part="step-part" data-state={part.state ?? "upcoming"} className="flex items-baseline gap-2 text-caption leading-5">
                <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 translate-y-[-1px] rounded-full" style={{ backgroundColor: toneColor(PART_TONE[part.state ?? "upcoming"]) }} />
                <span className="min-w-0 flex-1 text-ink">
                  {part.title}
                  {part.status ? <span className="ml-1 text-ink-soft">· {part.status}</span> : null}
                </span>
                {part.meta ? <span className="shrink-0 tabular-nums text-ink-faint">{part.meta}</span> : null}
              </li>
            ))}
            {hidden > 0 ? (
              <li data-part="step-parts-more" className="flex items-baseline gap-2 text-caption leading-5 text-ink-faint">
                <span>{labels.partsHidden(hidden)}</span>
                {item.partsMore ?? null}
              </li>
            ) : null}
          </ul>
        </CollapseReveal>
      </div>
    </div>
  );
}

interface StepRowProps {
  entry: Entry;
  index: number;
  last: boolean;
  filled: boolean;
  /** 开 `fold` 时全部步骤统一走 `CollapseReveal as="li"`,避免容器宽度变化导致节点重挂载。 */
  foldable: boolean;
  open: boolean;
  labels: TimelineLabels;
  testId?: string;
  motion?: MotionProp;
}

function StepRow({ entry, index, last, filled, foldable, open, labels, testId, motion }: StepRowProps) {
  const { item, state } = entry;
  const content = (
    <>
      {last ? null : <StepConnector filled={filled} />}
      <StepNode state={state} index={index} icon={item.icon} motion={motion} />
      <div className="min-w-0 flex-1 pt-0.5">
        <StepTitle item={item} state={state} labels={labels} />
        <StepStatus item={item} state={state} />
        <StepBubble>{item.description}</StepBubble>
        <StepParts item={item} labels={labels} testId={testId} motion={motion} />
      </div>
    </>
  );
  if (foldable) {
    return (
      <CollapseReveal as="li" open={open} motion={motion} className="easy-collapse-overflow-open" testId={partId(testId, `item-${item.key}`)}>
        <div aria-current={isActiveStepState(state) ? "step" : undefined} className={`relative flex gap-3 ${last ? "" : "pb-5"}`.trim()}>
          {content}
        </div>
      </CollapseReveal>
    );
  }
  return (
    <StaggerLi
      index={index}
      className="relative flex gap-3 pb-5 last:pb-0"
      ariaCurrent={isActiveStepState(state) ? "step" : undefined}
      testId={partId(testId, `item-${item.key}`)}
      motion={motion}
    >
      {content}
    </StaggerLi>
  );
}

function FoldNode({ done }: { done: boolean }) {
  if (done) return <StepNode state="done" index={0} />;
  return (
    <span
      aria-hidden="true"
      data-step-node="folded"
      className="relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed bg-paper text-caption text-ink-faint"
      style={{ borderColor: "rgb(var(--hairline-strong))" }}
    >
      ⋯
    </span>
  );
}

interface FoldRowProps {
  segment: Extract<StepFoldSegment<Entry>, { kind: "fold" }>;
  open: boolean;
  last: boolean;
  onToggle: () => void;
  labels: TimelineLabels;
  timeZone: string;
  /** 步骤列表 `ol` 的 id(`aria-controls`:展开后的步骤出现在这张列表里)。 */
  listId: string;
  testId?: string;
  motion?: MotionProp;
}

function FoldRow({ segment, open, last, onToggle, labels, timeZone, listId, testId, motion }: FoldRowProps) {
  return (
    <li data-part="steps-fold" data-group={segment.group} className="relative flex gap-3 pb-5 last:pb-0" data-test-id={partId(testId, `fold-${segment.items[0]!.key}`)}>
      {last ? null : <StepConnector filled={segment.group === "done"} />}
      <FoldNode done={segment.group === "done"} />
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={onToggle}
        className={`${TOGGLE_CLASS} flex min-w-0 flex-1 items-center gap-1 pt-0.5 text-body text-ink-soft hover:text-ink`}
      >
        <span className="min-w-0 truncate">{foldText(segment, labels, timeZone)}</span>
        <DisclosureChevron open={open} size={14} motion={motion} />
      </button>
    </li>
  );
}

type Row =
  | { kind: "step"; entry: Entry; index: number; open: boolean }
  | { kind: "fold"; segment: Extract<StepFoldSegment<Entry>, { kind: "fold" }>; open: boolean };

function rowsOf(result: StepFoldResult<Entry>, open: ReadonlySet<string>, showAll: boolean): Row[] {
  const rows: Row[] = [];
  for (const segment of result.segments) {
    if (segment.kind === "step") {
      rows.push({ kind: "step", entry: segment.item, index: segment.index, open: true });
      continue;
    }
    const expanded = showAll || open.has(segment.key);
    if (!showAll) rows.push({ kind: "fold", segment, open: expanded });
    segment.items.forEach((entry, i) => rows.push({ kind: "step", entry, index: segment.indexes[i]!, open: expanded }));
  }
  return rows;
}

/** 行的「位置」:步骤 = 自身序号;折叠行 = 段内最后一步的序号(连接线按它判断是否已走过)。 */
function rowIndex(row: Row): number {
  return row.kind === "step" ? row.index : row.segment.indexes[row.segment.indexes.length - 1]!;
}

/** 不折叠时也走同一份结果形状(保留 `skipped`,与以前的 steps 变体一致)。 */
function unfolded(entries: Entry[]): StepFoldResult<Entry> {
  return {
    segments: entries.map((item, index) => ({ kind: "step", item, index })),
    total: entries.length,
    foldedCount: 0,
    activeCount: entries.filter((entry) => isActiveStepState(entry.state)).length,
  };
}

function useFoldBudget(fold: TimelineFold | undefined, root: HTMLDivElement | null): number {
  const fixed = typeof fold === "object" ? fold.budget : undefined;
  const measure = Boolean(fold) && fixed === undefined;
  const phone = useMediaQuery(measure ? STEPS_PHONE_QUERY : NEVER_QUERY);
  // 量到 0(隐藏)时沿用上次判定。
  const measured = useElementWidth<number | undefined>(root, (width, previous) => (width > 0 ? stepFoldBudget(width, { rootFontPx: readRootFontPx() }) : previous), measure);
  if (!fold) return Infinity;
  if (fixed !== undefined) return fixed;
  return phone ? stepFoldBudget(0, { phone: true }) : (measured ?? stepFoldBudget(0));
}

/** 全部步骤(含折叠段里的)最后一个已完成的序号:连接线「走过 / 没走过」的分界,与哪些行可见无关。 */
function lastDoneIndex(result: StepFoldResult<Entry>): number {
  let lastDone = -1;
  for (const segment of result.segments) {
    const pairs = segment.kind === "step" ? [[segment.item, segment.index] as const] : segment.items.map((entry, i) => [entry, segment.indexes[i]!] as const);
    for (const [entry, index] of pairs) if (entry.state === "done") lastDone = Math.max(lastDone, index);
  }
  return lastDone;
}

interface ExpandAllProps {
  showAll: boolean;
  total: number;
  labels: TimelineLabels;
  listId: string;
  testId?: string;
  motion?: MotionProp;
  onToggle: () => void;
}

function ExpandAll({ showAll, total, labels, listId, testId, motion, onToggle }: ExpandAllProps) {
  return (
    <div className="mt-2 flex justify-end">
      <button
        type="button"
        aria-expanded={showAll}
        aria-controls={listId}
        onClick={onToggle}
        data-test-id={partId(testId, "expand-all")}
        data-part="steps-expand-all"
        className={`${TOGGLE_CLASS} inline-flex items-center gap-1 text-caption text-ink-soft hover:text-ink hover:underline`}
      >
        <span>{showAll ? labels.collapseAll : labels.expandAll(total)}</span>
        <DisclosureChevron open={showAll} glyph="chevronDown" size={14} motion={motion} />
      </button>
    </div>
  );
}

/** 折叠状态:「展开全部」开关 + 单独点开的段。「收起」回到初始折叠(单独点开过的段一并收起)。 */
function useFoldState() {
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (key: string) =>
    setOpen((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const toggleAll = () => {
    setOpen(new Set());
    setShowAll((value) => !value);
  };
  return { showAll, open, toggle, toggleAll };
}

interface StepsListProps {
  rows: Row[];
  /** 全部步骤里最后一个已完成的序号(连接线分界)。 */
  lastDone: number;
  /** 开 `fold` 时给 `ol` 的 id;不开时不加,DOM 与以前一致。 */
  listId?: string;
  foldable: boolean;
  folded: boolean;
  labels: TimelineLabels;
  timeZone: string;
  onToggle: (key: string) => void;
  testId?: string;
  motion?: MotionProp;
}

function lastVisibleRowIndex(rows: Row[]): number {
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i]!;
    if (row.kind === "fold" || row.open) return i;
  }
  return -1;
}

function StepsList({ rows, lastDone, listId, foldable, folded, labels, timeZone, onToggle, testId, motion }: StepsListProps) {
  const lastVisible = lastVisibleRowIndex(rows);
  return (
    <ol id={listId} className="easy-timeline" data-test-id={testId} data-variant="steps" data-folded={folded ? "true" : undefined}>
      {rows.map((row, i) => {
        const last = i === lastVisible;
        if (row.kind === "fold") {
          return <FoldRow key={row.segment.key} segment={row.segment} open={row.open} last={last} onToggle={() => onToggle(row.segment.key)} labels={labels} timeZone={timeZone} listId={listId ?? ""} testId={testId} motion={motion} />;
        }
        return <StepRow key={row.entry.key} entry={row.entry} index={row.index} last={last} filled={rowIndex(row) < lastDone} foldable={foldable} open={row.open} labels={labels} testId={testId} motion={motion} />;
      })}
    </ol>
  );
}

/**
 * `Timeline variant="steps"`:竖排步骤。可多个当前步(各占一行;开 `fold` 且 ≥ 2 个在办时顶部提示「当前 N 个环节在办理」)、
 * 受阻步(✕)、当前 / 受阻步的子状态行与动作槽、步骤下的明细(按车 / 按票)。
 * `fold` 打开后按容器宽度折叠(规则只在 `foldSteps`),每段折叠行可单独展开,底部「展开全部 N 步 / 收起」。
 */
export function StepsTimeline({ items, labels, fold, testId, motion, timeZone = DEFAULT_TIME_ZONE }: StepsTimelineProps) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const listId = useId();
  const { showAll, open, toggle, toggleAll } = useFoldState();
  const budget = useFoldBudget(fold, root);
  const entries: Entry[] = items.map((item) => ({ key: item.key, state: stepStateWithParts(item.state, item.parts), keep: item.keep, item }));
  const base = fold ? foldSteps(entries, budget) : unfolded(entries);
  const folded = base.foldedCount > 0;
  const rows = rowsOf(base, open, showAll);
  const list = <StepsList rows={rows} lastDone={lastDoneIndex(base)} listId={fold ? listId : undefined} foldable={Boolean(fold)} folded={folded && !showAll} labels={labels} timeZone={timeZone} onToggle={toggle} testId={testId} motion={motion} />;
  // 不开 fold 时 DOM 与以前完全一致(含多个当前步的审批分支):不包外层、不加提示。
  if (!fold) return list;
  const header = base.activeCount >= 2 ? labels.activeCount(base.activeCount) : "";
  return (
    <div ref={setRoot} data-part="timeline-steps">
      {header ? (
        <p data-part="steps-active" className="mb-2 text-caption text-ink-soft">
          {header}
        </p>
      ) : null}
      {list}
      {folded ? <ExpandAll showAll={showAll} total={base.total} labels={labels} listId={listId} testId={testId} motion={motion} onToggle={toggleAll} /> : null}
    </div>
  );
}
