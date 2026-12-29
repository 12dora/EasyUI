"use client";

import type { ReactNode } from "react";

import { ControlSizeProvider } from "../control-size";
import { formatNumber } from "../format";
import { Icon } from "../icons/icon";
import { BlockHeader, blockHeaderHasDivider } from "../primitives/block-header";
import { Button } from "../primitives/button";
import { useCardLayout } from "../primitives/card-context";
import { useCardHeaderInset } from "../primitives/card-header-inset";
import { hasContent } from "../primitives/has-content";
import { SegmentedToggle } from "../primitives/segmented-toggle";
import { partId } from "../primitives/test-id";
import type { DocumentReaderLabels } from "./document-reader-labels";
import { formatReaderLabel, type DocumentReaderMode } from "./document-reader-model";
import type { ReaderHitNavigation } from "./use-reader-hits";

export interface ReaderToolbarHeader {
  title: ReactNode;
  titleId: string;
  headingLevel: 2 | 3 | 4;
}

export interface ReaderToolbarProps {
  labels: DocumentReaderLabels;
  testId?: string;
  /** 单分节阅读时把分节标题并入卡片标题带(左侧标题、右侧工具栏控件)。 */
  header?: ReaderToolbarHeader;
  /** 有译文才显示切换。 */
  modeSwitch: boolean;
  mode: DocumentReaderMode;
  onMode: (mode: DocumentReaderMode) => void;
  /** 有关键词 / 区间才显示命中导航。 */
  showHits: boolean;
  nav: ReaderHitNavigation;
  /** 标题行左侧筛选槽(单节并入 BlockHeader filters;多节排在工具栏最左)。 */
  filters?: ReactNode;
  actions?: ReactNode;
}

function stickyHeaderClass(hasDivider: boolean, inset: string): string {
  const pad = hasDivider ? "-mt-1.5 pt-1.5" : "-mt-1.5 py-1.5";
  const base = `sticky top-[var(--easy-section-nav-top,0px)] z-[1] bg-paper ${pad}`;
  return inset ? `${base} ${inset}` : base;
}

function counterText(labels: DocumentReaderLabels, nav: ReaderHitNavigation): string {
  if (nav.total === 0) return labels.noHits;
  const total = formatNumber(nav.total);
  if (!nav.revealed) return formatReaderLabel(labels.hitTotal, { total });
  return formatReaderLabel(labels.hitCounter, { current: formatNumber(nav.index + 1), total });
}

function HitControls({ labels, testId, nav }: Pick<ReaderToolbarProps, "labels" | "testId" | "nav">) {
  const none = nav.total === 0;
  return (
    <div className="flex items-center gap-1" data-part="reader-hit-nav">
      <Button iconOnly variant="ghost" size="sm" aria-label={labels.prevHit} title={labels.prevHitHint} aria-keyshortcuts="Shift+F3" disabled={none} onClick={() => nav.step(-1)} testId={partId(testId, "prev-hit")}>
        <Icon glyph="chevronUp" />
      </Button>
      <span className="min-w-14 text-center text-body tabular-nums text-ink-soft" aria-live="polite" aria-atomic="true" data-test-id={partId(testId, "hit-counter")}>
        {counterText(labels, nav)}
      </span>
      <Button iconOnly variant="ghost" size="sm" aria-label={labels.nextHit} title={labels.nextHitHint} aria-keyshortcuts="F3" disabled={none} onClick={() => nav.step(1)} testId={partId(testId, "next-hit")}>
        <Icon glyph="chevronDown" />
      </Button>
    </div>
  );
}

function ToolbarControls({ labels, testId, modeSwitch, mode, onMode, showHits, nav, actions, hasActions, inHeader }: ReaderToolbarProps & { hasActions: boolean; inHeader: boolean }) {
  const options = [
    { value: "original" as const, label: labels.original },
    { value: "translation" as const, label: labels.translation },
    { value: "parallel" as const, label: labels.parallel },
  ];
  return (
    <>
      {modeSwitch ? (
        <SegmentedToggle value={mode} options={options} onChange={onMode} aria-label={labels.modeLabel} dataOptionAttribute="data-mode" testId={partId(testId, "mode")} />
      ) : null}
      {showHits ? <HitControls labels={labels} testId={testId} nav={nav} /> : null}
      {hasActions ? (
        <div className={`${inHeader ? "" : "ml-auto "}flex items-center gap-1`} data-test-id={partId(testId, "actions")}>
          {actions}
        </div>
      ) : null}
    </>
  );
}

/** 阅读器顶部工具栏:原文 / 译文 / 对照 · 命中「3/27」与上一个 / 下一个 · 宿主动作。吸顶(让开 SectionNav 量到的页眉)。 */
export function ReaderToolbar(props: ReaderToolbarProps) {
  const { labels, testId, header, modeSwitch, showHits, filters, actions } = props;
  const card = useCardLayout();
  const inset = useCardHeaderInset();
  const hasFilters = hasContent(filters);
  const hasActions = hasContent(actions);
  const hasControls = modeSwitch || showHits || hasActions;
  if (header) {
    const hasDivider = blockHeaderHasDivider(card.size);
    const controls = hasControls ? (
      <ControlSizeProvider size="sm">
        <div
          role="toolbar"
          aria-label={labels.toolbarLabel}
          className="flex flex-wrap items-center gap-x-3 gap-y-1"
          data-part="reader-toolbar"
          data-test-id={partId(testId, "toolbar")}
        >
          <ToolbarControls {...props} hasActions={hasActions} inHeader />
        </div>
      </ControlSizeProvider>
    ) : undefined;
    return (
      <BlockHeader
        part="card"
        size={card.size}
        title={header.title}
        titleAs={`h${header.headingLevel}`}
        titleId={header.titleId}
        titleTruncate
        filters={filters}
        actions={controls}
        className={stickyHeaderClass(hasDivider, inset)}
      />
    );
  }
  if (!hasControls && !hasFilters) return null;
  return (
    <div
      role="toolbar"
      aria-label={labels.toolbarLabel}
      className="sticky top-[var(--easy-section-nav-top,0px)] z-[1] flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-hairline bg-paper py-1.5"
      data-part="reader-toolbar"
      data-test-id={partId(testId, "toolbar")}
    >
      {hasFilters ? (
        <ControlSizeProvider size="sm">
          <div className="flex flex-wrap items-center gap-2">{filters}</div>
        </ControlSizeProvider>
      ) : null}
      <ToolbarControls {...props} hasActions={hasActions} inHeader={false} />
    </div>
  );
}
