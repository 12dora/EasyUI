"use client";

import { createContext, useCallback, useContext, useId, useLayoutEffect, useMemo, useRef, useState } from "react";

import { defaultLabelsOf } from "../label-locale";
import { useUiLocale } from "../ui-locale";
import { BUTTON_LABEL_CAP_CLASS, ROW_ACTIONS_SPACING_CLASS } from "./button-classes";
import { InlineActionButton, OverflowTrigger } from "./inline-action-parts";
import type { OverflowHandoff, RowAction, RowActionSelectEvent } from "./inline-actions";
import { lazyPart } from "./lazy-part";
import { LIST_ROW_ACTIONS_LABEL_CATALOG } from "./list-row-actions-labels";
import { LIST_SIZE_CLASS, type ListSize } from "./list-row-leading";

/**
 * 列表行操作列的静态部分(`./primitives/list-row` 首屏只带这一小块):动作类型、列表级列宽协调、空操作格与占位格。
 * 按钮 / 测宽 / 「⋯」溢出在 `list-row-actions-cell.tsx`,按需分包;分包到达前占位格已画出分隔线与版面(列宽按 0 上报)。
 */

export type { RowAction, RowActionSelectEvent };

/**
 * 列表行右侧操作项(= `RowAction`,与表格操作列同一契约):一律 xs 文字链接,`danger` → `ghost-danger`,支持 `loading`;没有 `variant`。
 */
export type ListRowAction = RowAction;

export interface ListActionsRegistry {
  hasActions: boolean;
  /** 行操作格上报所需列宽(px;占位格报 0);`null` = 本格卸载,撤销上报。登记中的格存在即表示列表「有操作」。 */
  report: (id: string, width: number | null) => void;
}

export const ListActionsContext = createContext<ListActionsRegistry>({ hasActions: false, report: () => undefined });

/**
 * 列表级操作列宽度协调：汇集所有行的动作列实测宽。`widest` = 最大列宽（写入 `--easy-list-actions`；占位格报 0），
 * `-1` = 没有登记中的操作格（列表「无操作」）。
 */
export function useListActionsRegistry(): { registry: ListActionsRegistry; widest: number } {
  const entries = useRef(new Map<string, number>()).current;
  const [widest, setWidest] = useState(-1);
  const report = useCallback(
    (id: string, width: number | null) => {
      if (width === null ? !entries.delete(id) : entries.get(id) === width) return;
      if (width !== null) entries.set(id, width);
      setWidest(entries.size > 0 ? Math.max(...entries.values()) : -1);
    },
    [entries],
  );
  const hasActions = widest >= 0;
  const registry = useMemo<ListActionsRegistry>(() => ({ hasActions, report }), [hasActions, report]);
  return { registry, widest };
}

/** 操作格外壳(成品与占位共用):垂直居中、与行正文同高。 */
export const LIST_ROW_ACTIONS_CELL_CLASS = "relative flex min-w-0 items-center self-stretch";
/**
 * 动作条:左侧 1px 发丝分隔线 + `pl-3`,单行不换行(成品与占位共用,分包到达前分隔线已在原位)。
 * 按钮在共享列宽里水平居中(`justify-center-safe`:放不下时退回起始对齐,不向左溢出被裁):短动作(「办理」)与长动作(「确认出库」)在同一列里都落在列中线上。
 */
export const LIST_ROW_ACTIONS_BAR_CLASS = `flex h-full w-full flex-nowrap items-center justify-center-safe ${ROW_ACTIONS_SPACING_CLASS} whitespace-nowrap border-l border-hairline pl-3`;

export interface ListRowActionsCellProps {
  items: readonly ListRowAction[];
  size: ListSize;
  testId?: string;
}

/** 未测宽时最多露出的动作数(同成品的首帧)。 */
const MAX_VISIBLE_BEFORE_MEASURE = 2;

type CellSlotProps = ListRowActionsCellProps & { handoff: OverflowHandoff };

/**
 * 分包到达前的操作格:同一外壳与分隔线(列宽按 0 上报,列表随即标记「有操作」;列宽在成品到达后定下),里面是**真按钮** ——
 * 前 2 个动作照常可点(`onSelect` / `href` / 禁用 / 进行中 / testId),超出的进「⋯」活占位(点了记下,成品到达后菜单直接展开),
 * 加载期间不丢交互。分包加载失败(`onRetry`)时按钮仍可用,「⋯」换成「重试」小按钮:点了重新加载分包,成功即换成成品。
 */
function PendingRowActions({ items, size, testId, handoff, onRetry }: CellSlotProps & { onRetry?: () => void }) {
  const registry = useContext(ListActionsContext);
  const id = useId();
  const labels = defaultLabelsOf(LIST_ROW_ACTIONS_LABEL_CATALOG, useUiLocale());
  useLayoutEffect(() => {
    registry.report(id, 0);
    return () => registry.report(id, null);
  }, [registry, id]);
  const visible = items.slice(0, MAX_VISIBLE_BEFORE_MEASURE);
  const hasOverflow = items.length > visible.length;
  return (
    <div className={`${LIST_ROW_ACTIONS_CELL_CLASS} ${LIST_SIZE_CLASS[size].row}`} data-part="list-row-actions-cell">
      <div
        className={`${LIST_ROW_ACTIONS_BAR_CLASS} ${BUTTON_LABEL_CAP_CLASS}`}
        data-part="list-row-actions"
        data-visible={visible.length}
        data-pending="true"
        data-test-id={testId ? `${testId}-actions` : undefined}
      >
        {visible.map((item) => (
          <InlineActionButton key={item.key} item={item} />
        ))}
        {hasOverflow && !onRetry ? <OverflowTrigger testId={testId ? `${testId}-actions-more` : undefined} handoff={handoff} /> : null}
        {onRetry ? (
          <button
            type="button"
            className="cursor-pointer border-0 bg-transparent p-0 text-caption text-ink-soft underline"
            onClick={onRetry}
            aria-label={labels.failed}
            title={labels.failed}
            data-part="list-row-actions-retry"
            data-test-id={testId && `${testId}-actions-retry`}
          >
            {labels.retry}
          </button>
        ) : null}
      </div>
    </div>
  );
}

const LazyRowActionsCell = /* @__PURE__ */ lazyPart<CellSlotProps>(
  () => import("./list-row-actions-cell").then((module) => module.ListRowActionsCellView),
  {
    fallback: (props) => <PendingRowActions {...props} />,
    failure: (props, retry) => <PendingRowActions {...props} onRetry={retry} />,
  },
);

/**
 * 列表行右侧操作格(测宽折叠与「⋯」菜单的成品 `list-row-actions-cell.tsx` 按需加载):位于行链接 / 行按钮之外,垂直居中,左侧发丝分隔线配对称留白,
 * 最多露出 2 个 `xs` 按钮,超出或窄宽收进「⋯」。分包到达前就是可点的真按钮(见 `PendingRowActions`);占位与成品共用一份「⋯」交接记录。
 */
export function ListRowActionsCell({ items, size, testId }: ListRowActionsCellProps) {
  const handoff = useRef<OverflowHandoff>({ open: false, focus: false }).current;
  return <LazyRowActionsCell items={items} size={size} testId={testId} handoff={handoff} />;
}

/**
 * 同一列表有其他行带操作时，无操作行保留等宽空操作格，确保各行 trailing 数值纵向对齐。
 * 外壳与分隔线和有操作的行同一份(`LIST_ROW_ACTIONS_CELL_CLASS` + `LIST_ROW_ACTIONS_BAR_CLASS`)：右侧没有按钮时内容与操作列之间的竖线照常连续。
 */
export function ListRowActionsEmpty({ size }: { size: ListSize }) {
  return (
    <div className={`${LIST_ROW_ACTIONS_CELL_CLASS} ${LIST_SIZE_CLASS[size].row}`} aria-hidden="true" data-part="list-row-actions-empty">
      <div className={LIST_ROW_ACTIONS_BAR_CLASS} />
    </div>
  );
}
