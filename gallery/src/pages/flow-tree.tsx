"use client";

import { useCallback, useMemo, useReducer, useState } from "react";

import {
  FlowTreeCanvas,
  type FlowTreeBranch,
  type FlowTreeItemState,
  type FlowTreeSlot,
  type FlowTreeStep,
} from "@easy-enterprise/ui/flow-tree";
import { Icon } from "@easy-enterprise/ui/icons";
import type { ActionMenuItem } from "@easy-enterprise/ui/primitives/action-menu";
import { Button } from "@easy-enterprise/ui/primitives/button";
import { DesignerWorkspace } from "@easy-enterprise/ui/primitives/designer-workspace";
import { InspectorSection } from "@easy-enterprise/ui/primitives/inspector-section";
import { PersonTagGroup } from "@easy-enterprise/ui/primitives/person-tag";

import { Demo } from "../demo";
import {
  buildLargeFlow,
  findItemSummary,
  flattenOutline,
  flowTreeReducer,
  INITIAL_REPAIR_STATE,
  INSERT_MENU_SPECS,
  PARALLEL_FLOW_META,
  PARALLEL_FLOW_STEPS,
  REPAIR_HIGHLIGHT_IDS,
  REPAIR_ISSUES,
  type FlowTreeDemoAction,
  type OutlineEntry,
  type StepMeta,
} from "./flow-tree-parts";

const KIND_LABELS: Record<OutlineEntry["kind"], string> = {
  step: "步骤",
  fork: "条件",
  branch: "分支",
};

function renderStepBody(
  step: FlowTreeStep,
  _state: FlowTreeItemState,
  metaMap: Readonly<Record<string, StepMeta>>,
) {
  const info = metaMap[step.id];
  const hasPeople = Boolean(info?.people && info.people.length > 0);
  const hasRules = Boolean(info?.rules && info.rules.length > 0);
  if (!hasPeople && !hasRules) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {hasPeople ? <PersonTagGroup people={info!.people!} max={2} overflow="text" /> : null}
      {hasRules ? (
        <div className="flex flex-col gap-0.5 text-caption text-ink-soft">
          {info!.rules!.map((line) => (
            <p key={line} className="truncate">
              {line}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function renderRepairBranch(branch: FlowTreeBranch) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="truncate text-label font-medium text-ink">{branch.label}</span>
      {branch.pinned ? <span className="shrink-0 text-caption text-ink-faint">固定</span> : null}
    </div>
  );
}

function buildInsertMenu(
  slot: FlowTreeSlot,
  dispatch: (action: FlowTreeDemoAction) => void,
): readonly ActionMenuItem[] {
  // 第一步固定为「提交报修」,之前不可添加。
  if (slot.branchId === null && slot.index === 0) return [];
  return INSERT_MENU_SPECS.map((item) => ({
    key: item.kind,
    label: item.label,
    icon: <Icon glyph={item.glyph} size={14} />,
    onSelect: () => dispatch({ type: "insert", slot, kind: item.kind }),
  }));
}

function EditableRepairDemo() {
  const [state, dispatch] = useReducer(flowTreeReducer, INITIAL_REPAIR_STATE);
  const [selectedId, setSelectedId] = useState<string | null>("step-register");
  const [showIssues, setShowIssues] = useState(false);
  const [showHighlight, setShowHighlight] = useState(false);
  const [readOnly, setReadOnly] = useState(false);

  const insertItems = useCallback(
    (slot: FlowTreeSlot) => buildInsertMenu(slot, dispatch),
    [],
  );

  const renderStep = useCallback(
    (step: FlowTreeStep, itemState: FlowTreeItemState) => renderStepBody(step, itemState, state.meta),
    [state.meta],
  );

  return (
    <Demo
      title="报修处理流程"
      description="点选步骤，用加号添加步骤或分支。"
      testId="flow-tree-editable-demo"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={showIssues ? "primary" : "outline"}
            size="sm"
            aria-pressed={showIssues}
            onClick={() => setShowIssues((prev) => !prev)}
            testId="flow-tree-toggle-issues"
          >
            显示问题
          </Button>
          <Button
            variant={showHighlight ? "primary" : "outline"}
            size="sm"
            aria-pressed={showHighlight}
            onClick={() => setShowHighlight((prev) => !prev)}
            testId="flow-tree-toggle-highlight"
          >
            高亮路径
          </Button>
          <Button
            variant={readOnly ? "primary" : "outline"}
            size="sm"
            aria-pressed={readOnly}
            onClick={() => setReadOnly((prev) => !prev)}
            testId="flow-tree-toggle-readonly"
          >
            只读
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              dispatch({ type: "reset" });
              setSelectedId("step-register");
            }}
            testId="flow-tree-reset"
          >
            重置示例
          </Button>
        </div>

        <div className="h-[560px] w-full overflow-hidden rounded-lg border border-hairline">
          <FlowTreeCanvas
            steps={state.steps}
            aria-label="报修处理流程"
            renderStep={renderStep}
            renderBranch={renderRepairBranch}
            endLabel="结束"
            selectedId={selectedId}
            onSelect={setSelectedId}
            issues={showIssues ? REPAIR_ISSUES : undefined}
            highlightedIds={showHighlight ? REPAIR_HIGHLIGHT_IDS : null}
            readOnly={readOnly}
            insertItems={insertItems}
            onAddBranch={(forkId) => dispatch({ type: "addBranch", forkId })}
            onMoveBranch={(branchId, delta) => dispatch({ type: "moveBranch", branchId, delta })}
            onRemove={(id) => {
              dispatch({ type: "remove", id });
              setSelectedId((prev) => (prev === id ? null : prev));
            }}
            testId="flow-tree-editable"
          />
        </div>
      </div>
    </Demo>
  );
}

function LargeFlowDemo() {
  const large = useMemo(() => buildLargeFlow(), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const renderStep = useCallback(
    (step: FlowTreeStep, itemState: FlowTreeItemState) => renderStepBody(step, itemState, large.meta),
    [large.meta],
  );

  return (
    <Demo
      title="多分支流程"
      description="分支较多时可缩放或滚动查看。"
      testId="flow-tree-large-demo"
    >
      <div className="h-[480px] w-full overflow-hidden rounded-lg border border-hairline">
        <FlowTreeCanvas
          steps={large.steps}
          aria-label="多片区报修分流流程"
          renderStep={renderStep}
          renderBranch={renderRepairBranch}
          endLabel="结束"
          selectedId={selectedId}
          onSelect={setSelectedId}
          readOnly
          testId="flow-tree-large"
        />
      </div>
    </Demo>
  );
}

function ParallelFlowDemo() {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const renderStep = useCallback(
    (step: FlowTreeStep, itemState: FlowTreeItemState) => renderStepBody(step, itemState, PARALLEL_FLOW_META),
    [],
  );

  return (
    <Demo
      title="并行分支"
      description="多条分支同时办理，完成后汇合。"
      testId="flow-tree-parallel-demo"
    >
      <div className="h-[380px] w-full overflow-hidden rounded-lg border border-hairline">
        <FlowTreeCanvas
          steps={PARALLEL_FLOW_STEPS}
          aria-label="设备领用并行流程"
          renderStep={renderStep}
          endLabel="结束"
          selectedId={selectedId}
          onSelect={setSelectedId}
          readOnly
          testId="flow-tree-parallel"
        />
      </div>
    </Demo>
  );
}

interface OutlinePanelProps {
  entries: readonly OutlineEntry[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function OutlinePanel({ entries, selectedId, onSelect }: OutlinePanelProps) {
  return (
    <div className="flex flex-col gap-1 p-3" data-test-id="flow-tree-outline">
      <h2 className="px-2 pb-1 text-caption font-medium text-ink-soft">流程大纲</h2>
      {entries.map((entry) => {
        const active = selectedId === entry.id;
        return (
          <button
            key={entry.id}
            type="button"
            onClick={() => onSelect(entry.id)}
            data-test-id={`flow-tree-outline-${entry.id}`}
            aria-current={active ? "true" : undefined}
            style={{ paddingLeft: 8 + entry.depth * 14 }}
            className={`flex items-center justify-between gap-2 rounded-[var(--radius-control)] py-1.5 pr-2 text-left text-body ${
              active ? "bg-paper-deep font-medium text-ink" : "text-ink-soft hover:bg-paper-subtle hover:text-ink"
            }`}
          >
            <span className="truncate">{entry.label}</span>
            <span className="shrink-0 text-caption text-ink-faint">{KIND_LABELS[entry.kind]}</span>
          </button>
        );
      })}
    </div>
  );
}

interface InspectorPanelProps {
  steps: readonly FlowTreeStep[];
  meta: Readonly<Record<string, StepMeta>>;
  selectedId: string | null;
}

function SummaryRow({ label, value, tabular }: { label: string; value: string | number; tabular?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-caption text-ink-soft">{label}</dt>
      <dd className={tabular ? "tabular-nums text-ink" : "text-ink"}>{value}</dd>
    </div>
  );
}

function InspectorStepMeta({ stepMeta }: { stepMeta: StepMeta | undefined }) {
  if (!stepMeta) return null;
  return (
    <>
      {stepMeta.people && stepMeta.people.length > 0 ? (
        <div className="flex flex-col gap-1.5 pt-2">
          <span className="text-caption text-ink-soft">指定人员</span>
          <PersonTagGroup people={stepMeta.people} max={3} />
        </div>
      ) : null}
      {stepMeta.rules && stepMeta.rules.length > 0 ? (
        <div className="flex flex-col gap-1 pt-2">
          <span className="text-caption text-ink-soft">处理规则</span>
          {stepMeta.rules.map((line) => (
            <p key={line} className="text-caption text-ink">
              {line}
            </p>
          ))}
        </div>
      ) : null}
    </>
  );
}

function InspectorPanel({ steps, meta, selectedId }: InspectorPanelProps) {
  const summary = useMemo(() => findItemSummary(steps, selectedId), [steps, selectedId]);
  if (!summary) {
    return (
      <InspectorSection title="流程概览" testId="flow-tree-inspector-overview">
        <p className="text-body text-ink">报修处理流程</p>
        <p className="text-caption text-ink-soft">选择步骤或分支查看属性。</p>
      </InspectorSection>
    );
  }
  const stepMeta = summary.kind === "step" ? meta[summary.id] : undefined;
  const childLabel = summary.kind === "fork" ? "分支数" : "步骤数";

  return (
    <InspectorSection title={`${KIND_LABELS[summary.kind]}属性`} testId="flow-tree-inspector-item">
      <dl className="flex flex-col gap-2 text-body">
        <SummaryRow label="名称" value={summary.label} />
        <SummaryRow label="类型" value={KIND_LABELS[summary.kind]} />
        {summary.pinned ? <SummaryRow label="固定" value="不可删除" /> : null}
        {summary.terminal ? <SummaryRow label="后续" value="结束" /> : null}
        {summary.kind !== "step" ? <SummaryRow label={childLabel} value={summary.childCount} tabular /> : null}
      </dl>
      <InspectorStepMeta stepMeta={stepMeta} />
    </InspectorSection>
  );
}

function FlowTreeWorkspaceOverlay({ onClose }: { onClose: () => void }) {
  const [state, dispatch] = useReducer(flowTreeReducer, INITIAL_REPAIR_STATE);
  const [selectedId, setSelectedId] = useState<string | null>("step-submit");
  const outline = useMemo(() => flattenOutline(state.steps), [state.steps]);

  const insertItems = useCallback((slot: FlowTreeSlot) => buildInsertMenu(slot, dispatch), []);
  const renderStep = useCallback(
    (step: FlowTreeStep, itemState: FlowTreeItemState) => renderStepBody(step, itemState, state.meta),
    [state.meta],
  );

  const bar = (
    <div className="flex h-12 shrink-0 items-center justify-between border-b border-hairline bg-paper px-4">
      <span className="text-body font-medium text-ink">流程设计 · 报修处理</span>
      <Button variant="outline" size="sm" onClick={onClose} testId="flow-tree-workspace-close">
        返回
      </Button>
    </div>
  );

  return (
    <DesignerWorkspace
      testId="flow-tree-workspace"
      aria-label="流程设计 · 报修处理"
      bar={bar}
      palette={<OutlinePanel entries={outline} selectedId={selectedId} onSelect={setSelectedId} />}
      canvas={
        <FlowTreeCanvas
          steps={state.steps}
          aria-label="报修处理流程画布"
          renderStep={renderStep}
          renderBranch={renderRepairBranch}
          endLabel="结束"
          selectedId={selectedId}
          onSelect={setSelectedId}
          issues={REPAIR_ISSUES}
          insertItems={insertItems}
          onAddBranch={(forkId) => dispatch({ type: "addBranch", forkId })}
          onMoveBranch={(branchId, delta) => dispatch({ type: "moveBranch", branchId, delta })}
          onRemove={(id) => {
            dispatch({ type: "remove", id });
            setSelectedId((prev) => (prev === id ? null : prev));
          }}
          testId="flow-tree-workspace-canvas"
        />
      }
      inspector={<InspectorPanel steps={state.steps} meta={state.meta} selectedId={selectedId} />}
    />
  );
}

export default function FlowTreePage() {
  const [workspaceOpen, setWorkspaceOpen] = useState(false);

  return (
    <div data-gallery-page="flow-tree" className="flex flex-col gap-8">
      <EditableRepairDemo />
      <LargeFlowDemo />
      <ParallelFlowDemo />
      <Demo
        title="全屏设计"
        description="从左侧大纲可直接定位到步骤。"
        testId="flow-tree-designer-demo"
      >
        <div className="flex items-center gap-2">
          <Button onClick={() => setWorkspaceOpen(true)} testId="flow-tree-designer-open">
            打开流程设计器
          </Button>
        </div>
        {workspaceOpen ? <FlowTreeWorkspaceOverlay onClose={() => setWorkspaceOpen(false)} /> : null}
      </Demo>
    </div>
  );
}
