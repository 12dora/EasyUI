"use client";

import { useState, type ReactNode } from "react";

import { formatDateTime } from "../format";
import { AppErrorState } from "../primitives/app-error-state";
import { Button } from "../primitives/button";
import { EmptyState } from "../primitives/empty-state";
import { InlineNotice } from "../primitives/inline-notice";
import { Skeleton } from "../primitives/skeleton";
import { TabList, TabPanel } from "../primitives/tabs";
import type { UiLocale } from "../label-locale";
import type { AiAssistantLabels } from "./ai-labels";
import { AiProposalCard } from "./proposal-card";
import { SourceView } from "./source-view";
import type { AiDetail, AiEvidence, AiProposal, AiProposalActions, AiRun } from "./types";

export type AiLayout = "stacked" | "split" | "columns";

export interface DetailPaneProps extends AiProposalActions {
  detail: AiDetail;
  locale?: UiLocale;
  layout: AiLayout;
  /** 不能识别的原因。 */
  blocked?: string;
  onRecognise: (id: string, again: boolean) => Promise<void>;
  onBack: () => void;
  labels: AiAssistantLabels;
  testId: string;
}

/** 选中一项的内容:标题与「识别」在上,下面是原文与识别结果(并排,或两个页签)。 */
export function DetailPane(props: DetailPaneProps) {
  const { detail, layout, labels, testId } = props;
  const [tab, setTab] = useState<DetailTab>("proposals");
  const [evidence, setEvidence] = useState<AiEvidence | null>(null);
  const tabbed = layout !== "columns" && detail.run !== undefined;
  const source = <SourceView source={detail.source} evidence={evidence} visible={!tabbed || tab === "source"} scroll={layout !== "stacked"} labels={labels} testId={`${testId}-source`} />;
  const results = detail.run ? <ResultPane {...props} onEvidence={setEvidence} evidence={tabbed ? evidence : null} onViewSource={() => setTab("source")} /> : null;
  return (
    <div className={`${PANE_CLASS} gap-[var(--ui-gap-lg,8px)]`} data-part="ai-detail" data-test-id={testId}>
      <DetailHeader {...props} />
      {tabbed ? (
        <TabbedPanes tab={tab} onTab={setTab} title={detail.source.title} source={source} results={results} labels={labels} testId={testId} />
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 gap-[var(--ui-gap-lg,8px)]">
          <div className="flex min-h-0 min-w-0 flex-[2_1_0%] flex-col">{source}</div>
          {results ? <div className="flex min-h-0 min-w-0 flex-[3_1_0%] flex-col">{results}</div> : null}
        </div>
      )}
    </div>
  );
}

type DetailTab = "proposals" | "source";
const PANE_CLASS = "flex min-h-0 min-w-0 flex-1 flex-col";

interface TabbedPanesProps {
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  title: string;
  source: ReactNode;
  results: ReactNode;
  labels: AiAssistantLabels;
  testId: string;
}

/** 两个面板都留在页面里:切去看原文再回来,填了一半的内容还在。 */
function TabbedPanes({ tab, onTab, title, source, results, labels, testId }: TabbedPanesProps) {
  const idBase = `${testId}-view`;
  return (
    <>
      <TabList
        idBase={idBase}
        aria-label={title}
        tabs={[
          { key: "proposals", label: labels.proposals, testId: `${testId}-tab-proposals` },
          { key: "source", label: labels.source, testId: `${testId}-tab-source` },
        ]}
        activeKey={tab}
        onSelect={(key) => onTab(key === "source" ? "source" : "proposals")}
      />
      <TabPanel idBase={idBase} activeKey={tab} className={PANE_CLASS}>
        <div className={tab === "proposals" ? PANE_CLASS : "hidden"}>{results}</div>
        <div className={tab === "source" ? PANE_CLASS : "hidden"}>{source}</div>
      </TabPanel>
    </>
  );
}

function DetailHeader({ detail, layout, blocked, onRecognise, onBack, labels, testId }: DetailPaneProps) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { source, run } = detail;
  const working = run?.state === "queued" || run?.state === "running";
  const recognise = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onRecognise(detail.id, run !== undefined);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex shrink-0 flex-col gap-2" data-part="ai-detail-header">
      {layout === "stacked" ? (
        <div>
          <Button variant="link" inline onClick={onBack} testId={`${testId}-back`}>
            {labels.back}
          </Button>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="m-0 break-words text-section-title font-semibold text-ink" tabIndex={-1} data-part="ai-detail-title">
            {source.title}
          </h2>
          <p className="m-0 break-words text-caption text-ink-soft">{[source.from, source.at ? formatDateTime(source.at) : ""].filter(Boolean).join(" · ")}</p>
        </div>
        {working ? null : (
          <Button variant={run ? "outline" : "primary"} onClick={() => void recognise()} busy={busy} blockedReason={blocked} testId={`${testId}-recognise`}>
            {run ? labels.recogniseAgain : labels.recognise}
          </Button>
        )}
      </div>
      {failed ? <InlineNotice tone="error" message={labels.submitFailed} /> : null}
    </div>
  );
}

interface ResultPaneProps extends DetailPaneProps {
  onEvidence: (evidence: AiEvidence | null) => void;
  /** 页签版式下当前字段的依据;并排时原文里直接标出,不给。 */
  evidence: AiEvidence | null;
  onViewSource: () => void;
}

function ResultPane(props: ResultPaneProps) {
  const { detail, layout, evidence, onViewSource, labels, testId } = props;
  const scroll = layout === "stacked" ? "" : "min-h-0 flex-1 overflow-y-auto";
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-[var(--ui-gap-sm,4px)]" data-part="ai-results" data-test-id={`${testId}-results`}>
      <div className={scroll}>
        <div className="easy-workspace">{detail.run ? <RunResult {...props} run={detail.run} /> : null}</div>
      </div>
      {/* 放在底部:焦点一进字段就出现,放上面会把正在点的卡片往下推。 */}
      {evidence ? (
        <div className="flex min-w-0 shrink-0 items-center gap-3 rounded-md bg-action-soft px-3 py-1.5 sticky bottom-0" data-test-id={`${testId}-quote`}>
          <span className="min-w-0 flex-1 truncate text-caption text-ink" title={evidence.quote}>
            {labels.quote(evidence.quote)}
          </span>
          <Button variant="link" size="sm" onClick={onViewSource} testId={`${testId}-view-source`}>
            {labels.viewSource}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** 识别进行中 / 失败 / 没有结果 / 各条登记内容。 */
function RunResult(props: ResultPaneProps & { run: AiRun }) {
  const { run, detail, labels, testId } = props;
  if (run.state === "queued" || run.state === "running") {
    return (
      <div className="ui-stack" role="status" data-test-id={`${testId}-running`}>
        <p className="m-0 text-body text-ink">
          {run.state === "queued" ? labels.states.queued : labels.running}
          <span className="ml-2 text-caption text-ink-soft">{labels.runningHint}</span>
        </p>
        <Skeleton shape="rect" height="11rem" radius="surface" delayMs={0} />
        <Skeleton shape="rect" height="7rem" radius="surface" delayMs={0} />
      </div>
    );
  }
  if (run.state === "failed") return <AppErrorState kind="unexpected" hideCode size="compact" title={labels.failed} description={run.message ?? labels.failedHint} testId={`${testId}-failed`} />;
  if (detail.proposals.length === 0) return <EmptyState size="compact" title={labels.nothingFound} testId={`${testId}-nothing`} />;
  return <ProposalList {...props} />;
}

function ProposalList({ detail, onApply, onDismiss, onCheck, renderEntity, onEvidence, labels, locale, testId }: ResultPaneProps) {
  // 本页刚处理完的:宿主刷新前先算作已处理,后面依赖它的随即可以确认。
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set());
  const isOpen = (proposal: AiProposal) => proposal.state === "pending" && !settled.has(proposal.id);
  const settle = (id: string) => setSettled((current) => new Set(current).add(id));
  const open = detail.proposals.filter(isOpen).length;
  const actions: AiProposalActions = {
    onCheck,
    renderEntity,
    onApply: async (id, values, edited, tables) => {
      const result = await onApply(id, values, edited, tables);
      if (result.ok) settle(id);
      return result;
    },
    onDismiss: async (id) => {
      await onDismiss(id);
      settle(id);
    },
  };
  return (
    <div className="ui-stack-lg">
      <p className="m-0 text-caption text-ink-soft" role="status" data-test-id={`${testId}-count`}>
        {open > 0 ? labels.openCount(open) : labels.allHandled}
      </p>
      {detail.proposals.map((proposal) => (
        <AiProposalCard
          key={proposal.id}
          proposal={proposal}
          {...actions}
          blockedBy={detail.proposals.find((other) => proposal.dependsOn?.includes(other.id) && isOpen(other))?.title}
          onEvidence={onEvidence}
          labels={labels}
          locale={locale}
          testId={`${testId}-proposal-${proposal.id}`}
        />
      ))}
    </div>
  );
}
