"use client";

/**
 * `EditableTable` 的表格式编辑接线(`variant="sheet"`)与合计行:根节点的键盘 / 粘贴处理、交给 `ClientTable` 的行(含合计行)、
 * 吸顶表头与紧凑行高、合计行不可拖。都没开时返回原样的行与空处理,缺省表格不受影响。
 */
import type { FormInstance, FormListOperation } from "antd";
import { useMemo, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { useControlSize } from "../control-size";
import { CONTROL_TEXT_INSET_PX } from "../control-class-tokens";

import { PasteErrorJanitor, useSheetPaste } from "./editable-table-grid-paste";
import { useSheetKeys } from "./editable-table-grid-keys";
import type { EditableTableLabels } from "./editable-table-labels";
import type { FieldPath } from "./editable-table-model";
import { useSheetContext, useSummaryRows, type SheetContextValue, type TableRow } from "./editable-table-summary";
import type { EditableColumn, EditableRow, EditableSummary, EditableTableVariant } from "./editable-table-types";
import type { TableDensity } from "./table-density";

export interface GridInput<T extends object> {
  rootRef: RefObject<HTMLElement | null>;
  form: FormInstance;
  ops: FormListOperation;
  listPath: FieldPath;
  rows: readonly EditableRow[];
  columns: ReadonlyArray<EditableColumn<T>>;
  variant: EditableTableVariant | undefined;
  summary: EditableSummary<T> | undefined;
  cards: boolean;
  /** 粘贴时最多填到几行(含已有行):`max`,不限为 `Infinity`;目录模式传 0(不加行)。 */
  limit: number;
  newRow: (() => object) | undefined;
  labels: EditableTableLabels;
  density: TableDensity | undefined;
}

export interface GridHandlers {
  onKeyDownCapture?: (event: KeyboardEvent<HTMLElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  onPaste?: (event: ClipboardEvent<HTMLElement>) => void;
}

export interface Grid {
  handlers: GridHandlers;
  tableRows: readonly TableRow[];
  sheetContext: SheetContextValue;
  /** 表格式:表头吸顶、缺省紧凑行高。 */
  sticky: true | undefined;
  density: TableDensity | undefined;
  /** 拒收粘贴的错误清理(有错误时才挂)。 */
  janitor: ReactNode;
  /** 格内 antd 控件外观(交给 `EditorHost`)。 */
  controlVariant: "borderless" | "outlined" | null;
  /** 根节点样式:表格式的只读文字内边距(`--eui-sheet-text-inset`,与 `ControlText` 同取 `CONTROL_TEXT_INSET_PX`)。 */
  style: CSSProperties | undefined;
}

/** 表格式:无边框;缺省外观嵌在表格式表格的格里:还原有边框;否则跟随上层。 */
function controlVariantOf(variant: EditableTableVariant, outer: EditableTableVariant): Grid["controlVariant"] {
  if (variant === "sheet") return "borderless";
  return outer === "sheet" ? "outlined" : null;
}

export function useGrid<T extends object>(input: GridInput<T>): Grid {
  const { rootRef, form, listPath, rows, summary, cards } = input;
  const variant = input.variant ?? "default";
  const sheet = variant === "sheet" && !cards;
  const outer = useSheetContext().variant;
  const inset = CONTROL_TEXT_INSET_PX[useControlSize()];
  const style = useMemo(() => (variant === "sheet" ? ({ "--eui-sheet-text-inset": `${inset}px` } as CSSProperties) : undefined), [variant, inset]);
  const keys = useSheetKeys({ rootRef, rows, enabled: sheet });
  const paste = useSheetPaste({ ...input, enabled: sheet });
  const tableRows = useSummaryRows(form, listPath, rows, summary, cards);
  const sheetContext = useMemo<SheetContextValue>(() => ({ variant, summary: summary as EditableSummary<object> | undefined, listPath }), [variant, summary, listPath]);
  const janitor =
    paste.marks.length > 0 ? <PasteErrorJanitor form={form} listPath={listPath} rows={rows} marks={paste.marks} onSettled={paste.settleMarks} /> : null;
  return {
    handlers: { ...keys, onPaste: paste.onPaste },
    tableRows,
    sheetContext,
    sticky: sheet ? true : undefined,
    density: input.density ?? (variant === "sheet" ? "compact" : undefined),
    janitor,
    controlVariant: controlVariantOf(variant, outer),
    style,
  };
}
