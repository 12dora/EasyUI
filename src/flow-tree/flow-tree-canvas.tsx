"use client";

/**
 * FlowTreeCanvas:通用自顶向下流程树画布(步骤、并排分支与汇合)。
 * 布局尺寸全部由纯模型算出,画布自身滚动画布内容,底部留白供右下角缩放条停靠。
 */
import { useCallback, useMemo, useRef, useState, type JSX, type MouseEvent } from "react";

import { CanvasZoomBar, CanvasZoomViewport, useCanvasZoom } from "../primitives/canvas-zoom";
import { useCompactLayout } from "../primitives/use-compact-layout";
import { useDefaultLabels } from "../use-default-labels";
import {
  flowTreeTestId,
  FlowTreeViewContext,
  type FlowTreeViewContextValue,
  type MoveBranchRequest,
} from "./flow-tree-context";
import { focusInCanvas, useFlowTreeFocus, useFlowTreeKeyboard } from "./flow-tree-focus";
import { FlowTreeSequence } from "./flow-tree-fork";
import { FLOW_TREE_LABEL_CATALOG, type FlowTreeLabels } from "./flow-tree-labels";
import {
  branchOrderPosition,
  buildFlowTreeNav,
  computeFlowTreeLayout,
  DEFAULT_STEP_WIDTH,
  type FlowTreeNavIndex,
} from "./flow-tree-model";
import type { FlowTreeCanvasProps } from "./flow-tree-types";

const INITIAL_FIT_WIDTH_MIN = 0.67;
const HIDE_INSERTS_BELOW_SCALE = 0.6;

const INTERACTIVE_CLICK_SELECTOR =
  '[data-item-id], [data-control-owner], [role="toolbar"], [role="menu"], button, a, input, select, textarea';

function toggleInSet(prev: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(prev);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

function nextAnnouncement(previous: string, text: string): string {
  return text === previous.trimEnd() && !previous.endsWith(" ") ? `${text} ` : text;
}

function resolveActiveId(rawActiveId: string | null, selectedId: string | null, nav: FlowTreeNavIndex): string | null {
  if (rawActiveId && nav.nodes.has(rawActiveId)) return rawActiveId;
  if (selectedId && nav.nodes.has(selectedId)) return selectedId;
  return nav.order[0] ?? null;
}

function useBranchMoveAnnouncement(
  onMoveBranch: ((branchId: string, delta: -1 | 1) => void) | undefined,
  labels: FlowTreeLabels,
) {
  const [liveMessage, setLiveMessage] = useState("");
  const moveBranch = useMemo(() => {
    if (!onMoveBranch) return undefined;
    return (req: MoveBranchRequest) => {
      onMoveBranch(req.branchId, req.delta);
      const pos = branchOrderPosition(req.branches, req.index, req.ordered);
      if (!pos) return;
      const text = labels.branchMoved(pos.position + req.delta, pos.total);
      setLiveMessage((prev) => nextAnnouncement(prev, text));
    };
  }, [onMoveBranch, labels]);
  return { liveMessage, moveBranch };
}

export function FlowTreeCanvas(props: FlowTreeCanvasProps): JSX.Element {
  const selectedId = props.selectedId ?? null;
  const highlightedIds = props.highlightedIds ?? null;
  const stepWidth = props.stepWidth ?? DEFAULT_STEP_WIDTH;
  const endLabel = props.endLabel?.trim() || undefined;
  const compact = useCompactLayout();
  const editable = !props.readOnly && !compact && highlightedIds === null;
  const labels = useDefaultLabels(FLOW_TREE_LABEL_CATALOG, props.labels, props.locale);
  const zoom = useCanvasZoom({ initialFitWidthMin: INITIAL_FIT_WIDTH_MIN });
  const insertsHidden = zoom.scale < HIDE_INSERTS_BELOW_SCALE;
  const treeRef = useRef<HTMLDivElement | null>(null);

  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [rawActiveId, setActiveId] = useState<string | null>(() => selectedId);

  const layout = useMemo(
    () => computeFlowTreeLayout(props.steps, { stepWidth, collapsedBranchIds: collapsedIds, highlightedIds }),
    [props.steps, stepWidth, collapsedIds, highlightedIds],
  );
  const nav = useMemo(() => buildFlowTreeNav(props.steps, collapsedIds), [props.steps, collapsedIds]);
  const activeId = resolveActiveId(rawActiveId, selectedId, nav);
  const { liveMessage, moveBranch } = useBranchMoveAnnouncement(props.onMoveBranch, labels);

  const onToggleCollapse = useCallback((branchId: string) => {
    setCollapsedIds((prev) => toggleInSet(prev, branchId));
  }, []);
  const focusElement = useCallback((element: HTMLElement) => focusInCanvas(element, zoom), [zoom]);

  const focusHandlers = useFlowTreeFocus({
    treeRef,
    steps: props.steps,
    nav,
    selectedId,
    editable,
    zoom,
    setActiveId,
    setCollapsedIds,
  });

  const onTreeKeyDown = useFlowTreeKeyboard({
    treeRef,
    nav,
    editable,
    zoom,
    setActiveId,
    onSelect: props.onSelect,
    onRemove: props.onRemove,
    onMoveBranch: moveBranch,
  });

  const onCanvasClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (!target || target.closest(INTERACTIVE_CLICK_SELECTOR)) return;
    focusHandlers.clearLastFocused();
    props.onSelect?.(null);
  };

  const viewContext: FlowTreeViewContextValue = {
    stepWidth,
    editable,
    insertsHidden,
    endLabel,
    selectedId,
    activeId,
    highlightedIds,
    issues: props.issues,
    labels,
    locale: props.locale,
    testId: props.testId,
    renderStep: props.renderStep,
    renderBranch: props.renderBranch,
    insertItems: props.insertItems,
    onSelect: props.onSelect,
    onAddBranch: props.onAddBranch,
    onMoveBranch: moveBranch,
    onRemove: props.onRemove,
    onToggleCollapse,
    focusElement,
  };

  return (
    <div
      data-part="flow-tree"
      data-test-id={props.testId}
      className={`relative h-full min-h-0 min-w-0 bg-paper-deep ${props.className ?? ""}`.trim()}
      onClick={onCanvasClick}
    >
      <CanvasZoomViewport zoom={zoom} className="pb-16" testId={flowTreeTestId(props.testId, "viewport")}>
        <div className="px-10 pt-8 pb-8">
          <FlowTreeViewContext.Provider value={viewContext}>
            <div
              ref={treeRef}
              role="tree"
              aria-label={props["aria-label"]}
              className="flex flex-col items-center"
              onFocusCapture={focusHandlers.onFocusCapture}
              onBlurCapture={focusHandlers.onBlurCapture}
              onKeyDown={onTreeKeyDown}
            >
              <FlowTreeSequence layout={layout} branchId={null} level={1} />
            </div>
          </FlowTreeViewContext.Provider>
        </div>
      </CanvasZoomViewport>
      <CanvasZoomBar
        zoom={zoom}
        locale={props.locale}
        className="absolute right-4 bottom-4"
        testId={flowTreeTestId(props.testId, "zoom")}
      />
      <div role="status" aria-live="polite" aria-atomic="true" data-part="flow-tree-live" className="sr-only">
        {liveMessage}
      </div>
    </div>
  );
}
