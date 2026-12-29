/**
 * `EditableTable` 表格式编辑的粘贴 —— 纯函数:解析 Excel 复制的制表符分隔文字、按列把一格文字换成值、排出写入计划。
 * 写进表单(加行、写值、标错误)在 `editable-table-sheet-paste`。
 */
import type { FormInstance } from "antd";

import { isNumericValueKind, type ValueKind } from "../value-kind";
import type { EditableColumn } from "./editable-table-types";

/** 列的 `paste` 返回它:不收这一格(保留原值,格上显示「无匹配选项」)。 */
export const PASTE_REJECT: unique symbol = Symbol("EditableTable.pasteReject");

const PASTE_RESULT: unique symbol = Symbol("EditableTable.pasteResult");

/**
 * 列的 `paste` 返回它(`pasteResult(value, patch)`):这一格写 `value`,同一行再写 `patch` 里的字段 ——
 * 选项列的联动字段(选了产品要带出类别 / 名称、清掉型号与包装,原本在编辑器 `onChange` 里做)在粘贴时一起写,一行不会半新半旧。
 * 普通对象(如 `labelInValue` 的 `{ value, label }`)照原样当值写,只有经 `pasteResult` 包过的才拆开。
 */
export interface PasteResult<T extends object = object> {
  readonly [PASTE_RESULT]: true;
  value: unknown;
  patch?: Partial<T>;
}

export function pasteResult<T extends object>(value: unknown, patch?: Partial<T>): PasteResult<T> {
  return { [PASTE_RESULT]: true, value, patch };
}

function isPasteResult(value: unknown): value is PasteResult {
  return typeof value === "object" && value !== null && PASTE_RESULT in value;
}

/** 列 `paste` 的第三个参数:行下标(Form.List 里的位置,新加的行也有)与宿主的 antd 表单(读别的字段 / 选项上下文)。 */
export interface PasteContext {
  index: number;
  form: FormInstance;
}

/** 拒收的原因:选项里找不到 / 不是数字。 */
export type PasteRejectReason = "noMatch" | "invalid";

interface TsvState {
  rows: string[][];
  row: string[];
  cell: string;
  quoted: boolean;
}

/** 引号内:`""` 是一个引号,单个引号收尾;返回最后读到的下标。 */
function quotedChar(state: TsvState, text: string, index: number): number {
  const char = text[index] ?? "";
  if (char !== '"') {
    state.cell += char;
    return index;
  }
  if (text[index + 1] === '"') {
    state.cell += '"';
    return index + 1;
  }
  state.quoted = false;
  return index;
}

function plainChar(state: TsvState, text: string, index: number): number {
  const char = text[index] ?? "";
  if (char === '"' && state.cell === "") {
    state.quoted = true;
    return index;
  }
  if (char === "\t") {
    state.row.push(state.cell);
    state.cell = "";
    return index;
  }
  if (char !== "\n" && char !== "\r") {
    state.cell += char;
    return index;
  }
  state.row.push(state.cell);
  state.rows.push(state.row);
  state.row = [];
  state.cell = "";
  return char === "\r" && text[index + 1] === "\n" ? index + 1 : index;
}

/**
 * 制表符分隔文字 → 行 × 格。行以 `\r\n` / `\n` 分,格以 `\t` 分;Excel 给含换行 / 制表符 / 引号的格加双引号(`""` 是一个引号)。
 * 末尾的换行(Excel 复制总带一个)不算一行。
 */
export function parseTsv(text: string): string[][] {
  const state: TsvState = { rows: [], row: [], cell: "", quoted: false };
  for (let index = 0; index < text.length; index += 1) index = state.quoted ? quotedChar(state, text, index) : plainChar(state, text, index);
  if (state.cell !== "" || state.row.length > 0) state.rows.push([...state.row, state.cell]);
  return state.rows;
}

/** 多于一格(有制表符或多行):才按表格粘贴;单格文字交给控件自己(输入框原生粘贴、下拉当检索词)。 */
export function isBlock(grid: readonly (readonly string[])[]): boolean {
  return grid.length > 1 || (grid[0]?.length ?? 0) > 1;
}

const TEXT_KINDS: ReadonlySet<ValueKind> = new Set(["text", "code"]);

/** 粘贴的数字:全角转半角,去掉空白、千分位与 %;空串 = 清空(`null`);不是数字则拒收。 */
export function parsePastedNumber(text: string): number | null | typeof PASTE_REJECT {
  const cleaned = text.normalize("NFKC").replace(/[\s,%]/g, "");
  if (cleaned === "") return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : PASTE_REJECT;
}

/** 一列怎样收一格文字(`paste` > 值类型缺省)与拒收时的原因。 */
export interface PasteAcceptor {
  key: string;
  /** 没有编辑器的列(只读 / 计算列):位置照占,值不写。 */
  editable: boolean;
  accept: (text: string, row: object, context: PasteContext) => unknown;
  reason: PasteRejectReason;
}

const rejectAll = () => PASTE_REJECT;

export function pasteAcceptorOf<T extends object>(column: EditableColumn<T>): PasteAcceptor {
  const editable = column.editor !== undefined;
  if (column.paste) return { key: column.key, editable, accept: column.paste as PasteAcceptor["accept"], reason: "noMatch" };
  const kind = column.kind;
  if (isNumericValueKind(kind)) return { key: column.key, editable, accept: parsePastedNumber, reason: "invalid" };
  if (kind && TEXT_KINDS.has(kind)) return { key: column.key, editable, accept: (text) => text.trim(), reason: "noMatch" };
  return { key: column.key, editable, accept: rejectAll, reason: "noMatch" };
}

export interface PasteCell {
  /** 行下标(Form.List 里的位置,含要新加的行)。 */
  index: number;
  key: string;
}

export interface PastePlan {
  /** 要在末尾新加几行。 */
  addRows: number;
  writes: (PasteCell & { value: unknown })[];
  rejects: (PasteCell & { reason: PasteRejectReason })[];
}

export interface PasteInput {
  grid: readonly (readonly string[])[];
  /** 粘贴落点:行下标与列位置(在 `acceptors` 里的位置)。 */
  startRow: number;
  startColumn: number;
  acceptors: readonly PasteAcceptor[];
  rowCount: number;
  /** 最多几行(含已有行);`Infinity` = 不限,0 或 `rowCount` = 不能加行。 */
  limit: number;
  /** 第 `index` 行粘贴前的值(新加的行为 `newRow()`)。 */
  rowValue: (index: number) => object;
  form: FormInstance;
}

type PastedRow = Record<string, unknown>;

/** 一格:收下的值(拆开 `pasteResult` 的联动字段)记进计划,并写进这一行的工作副本(后面的列看得到前面列的结果与联动)。 */
function acceptCell(plan: PastePlan, acceptor: PasteAcceptor, text: string, cell: { index: number; row: PastedRow; form: FormInstance }): void {
  const { index, row, form } = cell;
  const accepted = acceptor.accept(text, row, { index, form });
  if (accepted === PASTE_REJECT) {
    plan.rejects.push({ index, key: acceptor.key, reason: acceptor.reason });
    return;
  }
  const value = isPasteResult(accepted) ? accepted.value : accepted;
  const patch = isPasteResult(accepted) ? ((accepted.patch ?? {}) as PastedRow) : {};
  plan.writes.push({ index, key: acceptor.key, value });
  for (const [key, patched] of Object.entries(patch)) plan.writes.push({ index, key, value: patched });
  Object.assign(row, patch, { [acceptor.key]: value });
}

/** 从落点向右、向下排出写入:超出列的格丢掉,超出 `limit` 的行丢掉。 */
export function planPaste({ grid, startRow, startColumn, acceptors, rowCount, limit, rowValue, form }: PasteInput): PastePlan {
  const lastRow = Math.min(startRow + grid.length, Math.max(limit, rowCount));
  const plan: PastePlan = { addRows: Math.max(0, lastRow - rowCount), writes: [], rejects: [] };
  for (let index = startRow; index < lastRow; index += 1) {
    const cells = grid[index - startRow] ?? [];
    const row: PastedRow = { ...(rowValue(index) as PastedRow) };
    cells.forEach((text, offset) => {
      const acceptor = acceptors[startColumn + offset];
      if (acceptor?.editable) acceptCell(plan, acceptor, text, { index, row, form });
    });
  }
  return plan;
}
