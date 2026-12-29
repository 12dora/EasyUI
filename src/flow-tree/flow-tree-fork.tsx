"use client";

/**
 * 流程树分叉块、分支列与递归序列渲染。
 * 分支列与横轨均使用纯模型算出的显式像素宽,不做 DOM 水平测量。
 */
import { Fragment } from "react";

import { FlowTreeBranchHeading, FlowTreeCollapsedBranchButton } from "./flow-tree-branch";
import { useFlowTreeView } from "./flow-tree-context";
import { EMPTY_CANVAS_OWNER_ID } from "./flow-tree-focus";
import { FlowTreeForkTag } from "./flow-tree-fork-tag";
import { FlowTreeCard } from "./flow-tree-item";
import { FlowTreeEndMark, FlowTreeRailBar, FlowTreeSlotConnector, FlowTreeVerticalLine } from "./flow-tree-line";
import {
  BRANCH_GAP,
  isConnectorHighlighted,
  type FlowTreeBranchLayout,
  type FlowTreeForkLayout,
  type FlowTreeSequenceLayout,
  type FlowTreeStepLayout,
} from "./flow-tree-model";
import type { FlowTreeStep } from "./flow-tree-types";

interface BranchColumnProps {
  branchLayout: FlowTreeBranchLayout;
  fork: FlowTreeForkLayout;
  branchIndex: number;
  level: number;
}

function CollapsedBranchBody({ branchLayout }: { branchLayout: FlowTreeBranchLayout }) {
  const ctx = useFlowTreeView();
  const { branch, joins, cardCount, exitHighlighted, endMark, endMarkHighlighted } = branchLayout;
  const topLineHl = joins ? exitHighlighted : endMarkHighlighted;

  return (
    <>
      <FlowTreeVerticalLine highlighted={topLineHl} short />
      <FlowTreeCollapsedBranchButton branchId={branch.id} cardCount={cardCount} />
      {joins ? <FlowTreeVerticalLine highlighted={exitHighlighted} grow /> : null}
      {endMark && ctx.endLabel ? (
        <>
          <FlowTreeVerticalLine highlighted={endMarkHighlighted} short />
          <FlowTreeEndMark label={ctx.endLabel} highlighted={endMarkHighlighted} />
        </>
      ) : null}
    </>
  );
}

/** 单条分支列:顶部进线 → 分支表头 → 步骤序列或折叠按钮 → 汇合分支的弹性补齐纵线。 */
function FlowTreeBranchColumn({ branchLayout, fork, branchIndex, level }: BranchColumnProps) {
  const ctx = useFlowTreeView();
  const { branch, collapsed, width, joins, entryHighlighted, exitHighlighted, sequence } = branchLayout;
  const firstStep = branch.steps[0] ?? null;
  const startLineHl = firstStep ? isConnectorHighlighted(null, firstStep, ctx.highlightedIds) : exitHighlighted;
  // 终结分支在分叉存在汇合轨时保留至少 16px 未绘制留白,避免卡片或终点标记贴到汇合轨上。
  const terminalGap = !joins && fork.joinRail !== null ? "pb-4" : "";

  return (
    <div
      data-part="flow-tree-branch"
      data-branch-id={branch.id}
      style={{ width }}
      className={`flex shrink-0 flex-col items-center ${terminalGap}`.trim()}
    >
      <FlowTreeVerticalLine highlighted={entryHighlighted} />
      <FlowTreeBranchHeading
        branch={branch}
        branches={fork.step.branches}
        branchIndex={branchIndex}
        ordered={Boolean(fork.step.ordered)}
        collapsed={collapsed}
        highlighted={entryHighlighted}
        level={level}
      />
      {collapsed ? (
        <CollapsedBranchBody branchLayout={branchLayout} />
      ) : (
        <>
          <FlowTreeSlotConnector
            slot={{ branchId: branch.id, index: 0 }}
            ownerId={branch.id}
            controlName="insert"
            label={ctx.labels.insertBranchStart(branch.label)}
            highlighted={startLineHl}
            hasNext={branch.steps.length > 0}
            growAfter={branch.steps.length === 0 && joins}
          />
          {branch.steps.length > 0 ? (
            <FlowTreeSequence
              layout={sequence}
              branchId={branch.id}
              level={level + 1}
              branchJoins={joins}
              branchExitHighlighted={exitHighlighted}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

interface ForkBlockProps {
  fork: FlowTreeForkLayout;
  level: number;
  setSize: number;
  posInSet: number;
}

/** 分叉块:分叉标签 → 分叉横轨 → 并排分支列(间距 32px)→ 汇合横轨。 */
function FlowTreeForkBlock({ fork, level, setSize, posInSet }: ForkBlockProps) {
  return (
    <div
      data-part="flow-tree-fork"
      data-fork-id={fork.step.id}
      style={{ width: fork.width }}
      className="flex shrink-0 flex-col items-center"
    >
      <FlowTreeForkTag fork={fork} level={level} setSize={setSize} posInSet={posInSet} />
      {fork.branches.length > 0 ? (
        <>
          <FlowTreeVerticalLine highlighted={fork.splitStemHighlighted} short />
          {fork.splitRail ? (
            <FlowTreeRailBar rail={fork.splitRail} width={fork.width} part="flow-tree-split-rail" />
          ) : null}
          <div className="flex items-stretch" style={{ gap: BRANCH_GAP }}>
            {fork.branches.map((branchLayout, index) => (
              <FlowTreeBranchColumn
                key={branchLayout.branch.id}
                branchLayout={branchLayout}
                fork={fork}
                branchIndex={index}
                level={level + 1}
              />
            ))}
          </div>
          {fork.joinRail ? (
            <FlowTreeRailBar rail={fork.joinRail} width={fork.width} part="flow-tree-join-rail" />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

interface SequenceStepRowProps {
  stepLayout: FlowTreeStepLayout;
  nextStep: FlowTreeStep | null;
  index: number;
  setSize: number;
  branchId: string | null;
  level: number;
  branchJoins: boolean;
  branchExitHighlighted: boolean;
  trailingEndMark: boolean;
  trailingEndHighlighted: boolean;
}

function resolveStepConnectorHighlight(
  step: FlowTreeStep,
  nextStep: FlowTreeStep | null,
  branchId: string | null,
  branchExitHighlighted: boolean,
  highlightedIds: ReadonlySet<string> | null,
): boolean {
  if (nextStep === null && branchId !== null) return branchExitHighlighted;
  return isConnectorHighlighted(step, nextStep, highlightedIds);
}

function TerminalStepEnd({ endMark, highlighted }: { endMark: boolean; highlighted: boolean }) {
  const ctx = useFlowTreeView();
  if (!endMark || !ctx.endLabel) return null;
  return (
    <>
      <FlowTreeVerticalLine highlighted={highlighted} />
      <FlowTreeEndMark label={ctx.endLabel} highlighted={highlighted} />
    </>
  );
}

function resolveTrailingFlags(props: SequenceStepRowProps, endText: string | undefined) {
  const isLast = props.nextStep === null;
  const inBranch = props.branchId !== null;
  return {
    hasNext: !isLast || Boolean(endText),
    growAfter: isLast && inBranch && props.branchJoins,
    omitWhenEmpty: isLast && !inBranch && !endText,
  };
}

function StepTrailingConnector(props: SequenceStepRowProps) {
  const ctx = useFlowTreeView();
  const { stepLayout, nextStep, index, branchId, branchExitHighlighted, trailingEndMark, trailingEndHighlighted } = props;
  if (stepLayout.terminal) return <TerminalStepEnd endMark={stepLayout.endMark} highlighted={stepLayout.highlighted} />;

  const endText = nextStep === null && trailingEndMark ? ctx.endLabel : undefined;
  const lineHl = endText
    ? trailingEndHighlighted
    : resolveStepConnectorHighlight(stepLayout.step, nextStep, branchId, branchExitHighlighted, ctx.highlightedIds);
  const flags = resolveTrailingFlags(props, endText);

  return (
    <>
      <FlowTreeSlotConnector
        slot={{ branchId, index: index + 1 }}
        ownerId={stepLayout.step.id}
        controlName="insert"
        label={ctx.labels.insertAfter(stepLayout.step.label)}
        highlighted={lineHl}
        {...flags}
      />
      {endText ? <FlowTreeEndMark label={endText} highlighted={trailingEndHighlighted} /> : null}
    </>
  );
}

function SequenceStepRow(props: SequenceStepRowProps) {
  const { stepLayout, index, setSize, level } = props;
  const { step, highlighted, fork } = stepLayout;

  return (
    <Fragment>
      {fork ? (
        <FlowTreeForkBlock fork={fork} level={level} setSize={setSize} posInSet={index + 1} />
      ) : (
        <FlowTreeCard step={step} highlighted={highlighted} level={level} setSize={setSize} posInSet={index + 1} />
      )}
      <StepTrailingConnector {...props} />
    </Fragment>
  );
}

export interface FlowTreeSequenceProps {
  layout: FlowTreeSequenceLayout;
  branchId: string | null;
  level: number;
  branchJoins?: boolean;
  branchExitHighlighted?: boolean;
}

/** 渲染主干或分支内的步骤序列与相邻插入槽。 */
export function FlowTreeSequence({
  layout,
  branchId,
  level,
  branchJoins = false,
  branchExitHighlighted = false,
}: FlowTreeSequenceProps) {
  const ctx = useFlowTreeView();
  const { steps } = layout;

  if (steps.length === 0) {
    if (branchId !== null) return null;
    return (
      <div key={EMPTY_CANVAS_OWNER_ID} className="flex flex-col items-center" style={{ width: layout.width }}>
        <FlowTreeSlotConnector
          slot={{ branchId: null, index: 0 }}
          ownerId={EMPTY_CANVAS_OWNER_ID}
          controlName="insert-before"
          label={ctx.labels.insertFirst}
          highlighted={false}
          hasNext={false}
          omitWhenEmpty
          omitLineBefore
        />
      </div>
    );
  }

  const firstStep = steps[0]!;
  return (
    <div
      key="sequence"
      className={`flex flex-col items-center ${branchId !== null && branchJoins ? "flex-1" : ""}`.trim()}
      style={{ width: layout.width }}
    >
      {branchId === null ? (
        <FlowTreeSlotConnector
          slot={{ branchId: null, index: 0 }}
          ownerId={firstStep.step.id}
          controlName="insert-before"
          label={ctx.labels.insertBefore(firstStep.step.label)}
          highlighted={firstStep.highlighted}
          hasNext
          omitWhenEmpty
          omitLineBefore
        />
      ) : null}
      {steps.map((stepLayout, index) => (
        <SequenceStepRow
          key={stepLayout.step.id}
          stepLayout={stepLayout}
          nextStep={steps[index + 1]?.step ?? null}
          index={index}
          setSize={steps.length}
          branchId={branchId}
          level={level}
          branchJoins={branchJoins}
          branchExitHighlighted={branchExitHighlighted}
          trailingEndMark={layout.endMark}
          trailingEndHighlighted={layout.endMarkHighlighted}
        />
      ))}
    </div>
  );
}
