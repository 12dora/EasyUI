"use client";

/**
 * FlowTreeCanvas 内部渲染上下文:避免把十余个配置项沿序列 → 分叉 → 分支逐层透传。
 */
import { createContext, useContext, type ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import type { ActionMenuItem } from "../primitives/action-menu";
import type { FlowTreeLabels } from "./flow-tree-labels";
import type { FlowTreeBranch, FlowTreeIssue, FlowTreeItemState, FlowTreeSlot, FlowTreeStep } from "./flow-tree-types";

export interface MoveBranchRequest {
  readonly branchId: string;
  readonly branches: readonly FlowTreeBranch[];
  readonly index: number;
  readonly ordered: boolean;
  readonly delta: -1 | 1;
}

export interface FlowTreeViewContextValue {
  readonly stepWidth: number;
  readonly editable: boolean;
  /** 缩放比例低于 60% 时隐藏全部「⊕」并移出 Tab 顺序,不改变布局。 */
  readonly insertsHidden: boolean;
  readonly endLabel: string | undefined;
  readonly selectedId: string | null;
  readonly activeId: string | null;
  readonly highlightedIds: ReadonlySet<string> | null;
  readonly issues: Readonly<Record<string, FlowTreeIssue>> | undefined;
  readonly labels: FlowTreeLabels;
  readonly locale: UiLocale | undefined;
  readonly testId: string | undefined;
  readonly renderStep: ((step: FlowTreeStep, state: FlowTreeItemState) => ReactNode) | undefined;
  readonly renderBranch: ((branch: FlowTreeBranch, state: FlowTreeItemState) => ReactNode) | undefined;
  readonly insertItems: ((slot: FlowTreeSlot) => readonly ActionMenuItem[]) | undefined;
  readonly onSelect: ((id: string | null) => void) | undefined;
  readonly onAddBranch: ((forkId: string) => void) | undefined;
  readonly onMoveBranch: ((req: MoveBranchRequest) => void) | undefined;
  readonly onRemove: ((id: string) => void) | undefined;
  readonly onToggleCollapse: (branchId: string) => void;
  /** 画布内程序化聚焦的唯一出口:`focus({ preventScroll: true })` + `zoom.reveal`。 */
  readonly focusElement: (element: HTMLElement) => void;
}

export const FlowTreeViewContext = createContext<FlowTreeViewContextValue | null>(null);

export function useFlowTreeView(): FlowTreeViewContextValue {
  const ctx = useContext(FlowTreeViewContext);
  if (!ctx) throw new Error("FlowTreeViewContext missing");
  return ctx;
}

/** 构造子部件 `data-test-id`;未传根 `testId` 时一律省略。 */
export function flowTreeTestId(testId: string | undefined, suffix: string): string | undefined {
  return testId ? `${testId}-${suffix}` : undefined;
}

/** 按条目状态计算传给宿主 `renderStep` / `renderBranch` 的只读快照。 */
export function buildItemState(
  ctx: FlowTreeViewContextValue,
  id: string,
  highlighted: boolean,
): FlowTreeItemState {
  return {
    selected: ctx.selectedId === id,
    dimmed: ctx.highlightedIds !== null && !highlighted,
    highlighted,
    issue: ctx.issues?.[id] ?? null,
    readOnly: !ctx.editable,
  };
}
