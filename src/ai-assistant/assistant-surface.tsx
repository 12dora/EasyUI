"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { BREAKPOINTS_REM, remToPx } from "../breakpoints";
import { resolveUiLocale, type UiLocale } from "../label-locale";
import { AppErrorState } from "../primitives/app-error-state";
import { Card } from "../primitives/card";
import { EmptyState } from "../primitives/empty-state";
import { LoadMore } from "../primitives/load-more";
import { PageHeader } from "../primitives/page-header";
import { SearchInput } from "../primitives/search-input";
import { SegmentedToggle } from "../primitives/segmented-toggle";
import { Skeleton } from "../primitives/skeleton";
import { splitPaneHeight } from "../primitives/split-pane";
import { useAttachmentDrop } from "../primitives/use-attachment-drop";
import { useElementSize } from "../primitives/use-element-size";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { AI_ASSISTANT_LABEL_CATALOG, type AiAssistantLabels } from "./ai-labels";
import { AiConnectPanel } from "./connect-panel";
import { DetailPane, type AiLayout } from "./detail-pane";
import { InboxList } from "./inbox-list";
import { IntakeZone, useIntake } from "./intake";
import type { AiAssistantSurfaceProps, AiLimit, AiSegment } from "./types";
import { DraftStoreContext } from "./use-proposal-draft";

const SEGMENTS: readonly AiSegment[] = ["mail", "pending", "handled"];
/** 并排时整块占满视口剩余高度,三栏各自滚动。 */
const PANES_STYLE = { height: splitPaneHeight("var(--easy-shell-chrome, 12rem)", "34rem", "80rem") } as CSSProperties;

function layoutOf(width: number): AiLayout {
  // 还没量到(隐藏、无布局的测试环境):按桌面版式。
  if (width <= 0) return "columns";
  if (width >= remToPx(BREAKPOINTS_REM.aiAssistant.columns)) return "columns";
  return width >= remToPx(BREAKPOINTS_REM.aiAssistant.split) ? "split" : "stacked";
}

const selectLayout = ({ width }: { width: number }): AiLayout => layoutOf(width);

/**
 * 智能识别整页:左栏邮件 / 待确认 / 已处理与文件、文字入口;右边原文与识别结果。
 * 按自身宽度分三档:三栏并排;列表 + 两个页签;单栏(先列表,打开后看内容)。不取数、不判权限。
 */
export function AiAssistantSurface(props: AiAssistantSurfaceProps) {
  const { selectedId, onSelect, limit, testId = "ai-assistant" } = props;
  const locale = resolveUiLocale(props.locale, useUiLocale());
  const labels = useDefaultLabels(AI_ASSISTANT_LABEL_CATALOG, props.labels, locale);
  const root = useRef<HTMLDivElement>(null);
  const layout = useElementSize<AiLayout>(root, { axis: "width", select: selectLayout }) ?? "columns";
  const [drafts] = useState(() => new Map());
  const stacked = layout === "stacked";
  useStackedFocus(root, stacked, selectedId);
  const { blocked, usage } = limitText(limit, labels);
  const list = <InboxPane {...props} labels={labels} locale={locale} blocked={blocked} stacked={stacked} testId={testId} />;
  const content = <Content {...props} labels={labels} layout={layout} blocked={blocked} onBack={() => onSelect(null)} testId={testId} />;
  return (
    <DraftStoreContext.Provider value={drafts}>
      <div className="ui-stack-lg" data-part="ai-assistant" data-layout={layout} data-test-id={testId}>
        <PageHeader title={props.title ?? labels.title} titleExtra={usage} actions={props.actions} />
        <div ref={root} className="min-w-0">
          <Panes stacked={stacked} opened={selectedId !== null} list={list} content={content} />
        </div>
      </div>
    </DraftStoreContext.Provider>
  );
}

/** `blocked`:不能识别的原因;`usage`:标题后的用量,用完时改写原因。 */
function limitText(limit: AiLimit | undefined, labels: AiAssistantLabels): { blocked?: string; usage?: string } {
  if (!limit) return {};
  const blocked = limit.reason ? labels.limitReasons[limit.reason] : undefined;
  return { blocked, usage: blocked ?? labels.limit(limit.used, limit.total) };
}

/** 单栏一次只放一样;否则列表在左、内容在右。 */
function Panes({ stacked, opened, list, content }: { stacked: boolean; opened: boolean; list: ReactNode; content: ReactNode }): ReactNode {
  if (stacked) return opened ? content : list;
  return (
    <div className="grid min-w-0 grid-cols-[clamp(20rem,24%,22.5rem)_minmax(0,1fr)] gap-[var(--ui-gap-lg,8px)]" style={PANES_STYLE}>
      {list}
      {content}
    </div>
  );
}

/** 单栏时列表与内容互相替换:焦点跟到新内容的标题,返回时回到原来那一行。 */
function useStackedFocus(root: { current: HTMLElement | null }, stacked: boolean, selectedId: string | null): void {
  const previous = useRef(selectedId);
  useEffect(() => {
    const before = previous.current;
    previous.current = selectedId;
    if (!stacked || before === selectedId) return;
    const selector = selectedId === null ? "[data-part='ai-inbox-row'][data-row-id]" : "[data-part='ai-detail-title']";
    const targets = Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? []);
    (selectedId === null ? targets.find((row) => row.dataset.rowId === before) : targets[0])?.focus();
  }, [root, stacked, selectedId]);
}

interface PaneContext {
  labels: AiAssistantLabels;
  blocked: string | undefined;
  testId: string;
}

type InboxPaneProps = Omit<AiAssistantSurfaceProps, "labels" | "locale" | "testId"> & PaneContext & { locale: UiLocale; stacked: boolean };

function InboxPane(props: InboxPaneProps) {
  const { segment, onSegmentChange, pendingCount, query, onQueryChange, labels, locale, stacked, testId } = props;
  const intake = useIntake(props);
  const drop = useAttachmentDrop(Boolean(props.onSubmitFiles) && !props.blocked, (files) => void intake.submit(files));
  const intakeZone = <IntakeZone {...props} intake={intake} over={drop.over} above={stacked} testId={`${testId}-intake`} />;
  return (
    <div className="flex min-h-0 min-w-0 flex-col" data-part="ai-inbox" {...drop.handlers}>
      {/* 头部与列表都贴边:不要卡片自带的上下内边距。 */}
      <Card flush className={`gap-0! py-0! ${stacked ? "" : "min-h-0 flex-1"}`.trim()}>
        <div className="flex shrink-0 flex-col gap-2 border-b border-hairline p-3">
          <SegmentedToggle
            block
            aria-label={labels.segmentsLabel}
            value={segment}
            onChange={onSegmentChange}
            options={SEGMENTS.map((value) => ({ value, label: labels.segments[value], count: value === "pending" && pendingCount ? pendingCount : undefined }))}
            testId={`${testId}-segments`}
          />
          <SearchInput value={query} onChange={onQueryChange} placeholder={labels.search} width="full" locale={locale} testId={`${testId}-search`} />
        </div>
        {stacked ? intakeZone : null}
        <div className={stacked ? "min-h-40" : "min-h-0 flex-1 overflow-y-auto"} data-part="ai-inbox-scroll">
          <InboxBody {...props} />
        </div>
        {stacked ? null : intakeZone}
      </Card>
    </div>
  );
}

function InboxBody(props: InboxPaneProps): ReactNode {
  const { segment, connection = "ready", connectHref = "#", items, listLoading, listFailed, onListRetry, labels, testId } = props;
  if (segment === "mail" && connection !== "ready") return <AiConnectPanel state={connection} href={connectHref} size="compact" labels={labels} testId={`${testId}-connect`} />;
  if (listFailed) return <LoadFailed size="compact" labels={labels} onRetry={onListRetry} busy={listLoading} testId={`${testId}-list-failed`} />;
  return items.length === 0 ? <NoItems {...props} /> : <Items {...props} />;
}

function LoadFailed({ size, labels, onRetry, busy, testId }: { size: "compact" | "section"; labels: AiAssistantLabels; onRetry?: () => void; busy?: boolean; testId: string }) {
  return <AppErrorState kind="unexpected" hideCode size={size} title={labels.loadFailed} retry={onRetry ? { label: labels.retry, onRetry, busy } : undefined} testId={testId} />;
}

function NoItems({ listLoading, query, segment, labels, testId }: InboxPaneProps) {
  if (listLoading) {
    return (
      <div className="p-3">
        <Skeleton lines={6} />
      </div>
    );
  }
  return <EmptyState size="compact" kind={query ? "noResults" : "empty"} title={query ? labels.listNoResults : labels.listEmpty[segment]} testId={`${testId}-list-empty`} />;
}

function Items({ items, selectedId, onSelect, hasMore = false, listLoading, onLoadMore, labels, locale, testId }: InboxPaneProps) {
  return (
    <>
      <InboxList items={items} selectedId={selectedId} onSelect={onSelect} labels={labels} locale={locale} testId={`${testId}-list`} />
      {onLoadMore ? <LoadMore hasMore={hasMore} loading={listLoading} loaded={items.length} onLoadMore={onLoadMore} locale={locale} testId={`${testId}-more`} /> : null}
    </>
  );
}

type ContentProps = Omit<AiAssistantSurfaceProps, "labels" | "testId"> & PaneContext & { layout: AiLayout; onBack: () => void };

function Content(props: ContentProps): ReactNode {
  const { selectedId, detail, detailFailed, onDetailRetry, labels, testId } = props;
  const id = `${testId}-detail`;
  if (selectedId === null) {
    return (
      <Card className="min-h-0">
        <div className="flex h-full items-center justify-center">
          <EmptyState size="section" title={labels.selectHint} testId={`${testId}-none`} />
        </div>
      </Card>
    );
  }
  if (detailFailed) return <LoadFailed size="section" labels={labels} onRetry={onDetailRetry} testId={`${id}-failed`} />;
  if (!detail || detail.id !== selectedId) return <Skeleton lines={8} testId={`${id}-loading`} />;
  return <DetailPane key={detail.id} {...props} detail={detail} testId={id} />;
}
