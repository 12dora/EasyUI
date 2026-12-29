import { UNIT_SEPARATOR } from "../decimal-round";
import { formatMoney, formatNumber } from "../format";
import type { AiAssistantLabels } from "./ai-labels";
import type { AiCellValue, AiEntityValue, AiEvidence, AiField, AiFieldColumn, AiIssue, AiMatch, AiMatchCandidate, AiRow, AiValue, AiValues } from "./types";

/** 登记内容的纯规则:空值、是否改过、缺项、提交内容、行号换算、匹配状态。不含 React。 */

/** 取消勾选的行:字段 key → 原始行号。 */
export type ExcludedRows = Readonly<Record<string, readonly number[]>>;

export function isEntity(value: AiValue | undefined): value is AiEntityValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function rowsOf(value: AiValue | undefined): readonly AiRow[] {
  return Array.isArray(value) ? (value as readonly AiRow[]) : [];
}

export function isEmptyValue(value: AiValue | undefined): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return isEntity(value) && !value.id && value.label.trim() === "";
}

/** 数字类控件能显示的值;`2,500` 这类带千分位的文字也认。 */
export function numberOf(value: AiValue | undefined): number | null {
  if (typeof value === "number") return value;
  const parsed = typeof value === "string" && value.trim() ? Number(value.replace(/,/g, "")) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

/** 数字类字段:右对齐、按数字解析。 */
export const isNumeric = (kind: AiField["kind"]): boolean => kind === "number" || kind === "money";

/** 控件显示不出来的识别值(「约 2500」填进数字、「下周」填进日期):画面上是空的,不能照原样写入。 */
function isUnreadable(kind: AiField["kind"], value: AiValue | undefined): boolean {
  if (isEmptyValue(value)) return false;
  if (isNumeric(kind)) return numberOf(value) === null;
  return kind === "date" && !(typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value));
}

const needsValue = (field: AiField | AiFieldColumn, value: AiValue | undefined): boolean =>
  field.readOnly !== true && ((field.required === true && isEmptyValue(value)) || isUnreadable(field.kind, value));

function sameCell(a: AiValue | undefined, b: AiValue | undefined): boolean {
  if (isEntity(a) && isEntity(b)) return a.id === b.id && (a.id !== null || a.label === b.label);
  return Object.is(a, b);
}

/** 画面上看是否同一个值:空值不分写法,数字按数值比(`"0.8545"` 与 `0.8545`),表格只比声明的列。 */
export function sameShown(field: Pick<AiField, "kind" | "columns">, a: AiValue | undefined, b: AiValue | undefined): boolean {
  if (isEmptyValue(a) && isEmptyValue(b)) return true;
  if (field.kind === "table") {
    const [left, right] = [rowsOf(a), rowsOf(b)];
    return left.length === right.length && left.every((row, index) => (field.columns ?? []).every((column) => sameShown(column, row[column.key], right[index]?.[column.key])));
  }
  const number = isNumeric(field.kind) ? numberOf(a) : null;
  return number === null ? sameCell(a, b) : number === numberOf(b);
}

export const cellPath = (field: string, row: number, column: string): string => `${field}.${row}.${column}`;

/** 路径对应的识别依据:单元格 → 整行 → 整个字段,取最具体的一条。 */
export function evidenceAt(evidence: Readonly<Record<string, AiEvidence>> | undefined, path: string): AiEvidence | null {
  let current = path;
  while (evidence && current) {
    const found = evidence[current];
    if (found) return found;
    current = current.slice(0, Math.max(0, current.lastIndexOf(".")));
  }
  return null;
}

/** 给人看的值(原值、现有值);表格不在此显示。 */
export function displayValue(field: Pick<AiField | AiFieldColumn, "kind" | "options" | "unit" | "decimals">, value: AiValue | undefined, labels: AiAssistantLabels): string {
  if (isEmptyValue(value) || Array.isArray(value)) return labels.empty;
  if (isEntity(value)) return value.label;
  if (typeof value === "boolean") return value ? labels.yes : labels.no;
  if (isNumeric(field.kind)) return numberText(field, value);
  return field.options?.find((option) => option.value === value)?.label ?? String(value);
}

/** 写了 `decimals` 的数字:四舍五入到这个位数,末尾的 0 不写;金额至少两位。 */
export function decimalText({ kind, decimals }: { kind: AiField["kind"]; decimals: number }, value: number): string {
  const kept = formatNumber(value, { maxDecimals: decimals }).split(".")[1]?.length ?? 0;
  const min = kind === "money" ? Math.min(2, decimals) : 0;
  return formatNumber(value, { decimals: Math.max(min, kept) });
}

function numberText({ kind, unit, decimals }: Pick<AiField, "kind" | "unit" | "decimals">, raw: AiValue | undefined): string {
  const value = numberOf(raw);
  if (value === null) return String(raw);
  const plain = kind === "money" ? formatMoney(value) : formatNumber(value, { maxDecimals: 10 });
  const text = decimals === undefined ? plain : decimalText({ kind, decimals }, value);
  return unit ? `${text}${UNIT_SEPARATOR}${unit}` : text;
}

// ── 缺项与问题 ────────────────────────────────────────────────────────────────

const CHOICE_KINDS: ReadonlySet<string> = new Set(["select", "entity", "date"]);

function missingIssue(field: AiField | AiFieldColumn, path: string, labels: AiAssistantLabels): AiIssue {
  return { level: "error", field: path, message: CHOICE_KINDS.has(field.kind) ? labels.missingChoice : labels.missing };
}

function tableIssues(field: AiField, value: AiValue | undefined, excluded: readonly number[], labels: AiAssistantLabels): AiIssue[] {
  const rows = rowsOf(value);
  const kept = rows.map((row, index) => ({ row, index })).filter(({ index }) => !excluded.includes(index));
  if (kept.length === 0) return field.required ? [{ level: "error", field: field.key, message: labels.keepOneRow }] : [];
  return kept.flatMap(({ row, index }) =>
    (field.columns ?? []).filter((column) => needsValue(column, row[column.key])).map((column) => missingIssue(column, cellPath(field.key, index, column.key), labels)),
  );
}

/** 必填未填、或识别值无法显示;取消勾选的行不查。 */
export function missingIssues(fields: readonly AiField[], values: AiValues, excluded: ExcludedRows, labels: AiAssistantLabels): AiIssue[] {
  return fields.flatMap((field) => {
    const value = values[field.key];
    if (field.kind === "table") return tableIssues(field, value, excluded[field.key] ?? [], labels);
    return needsValue(field, value) ? [missingIssue(field, field.key, labels)] : [];
  });
}

/** 路径里的行号;不是表格行时 `null`。 */
function splitRow(path: string): { field: string; row: number; rest: string } | null {
  const match = /^([^.]+)\.(\d+)(\..+)?$/.exec(path);
  return match ? { field: match[1] ?? "", row: Number(match[2]), rest: match[3] ?? "" } : null;
}

function isExcludedPath(path: string | undefined, excluded: ExcludedRows): boolean {
  const at = path ? splitRow(path) : null;
  return at !== null && (excluded[at.field] ?? []).includes(at.row);
}

/** 服务端的问题 + 本地缺项:同一字段已有服务端错误时不重复报缺;取消勾选的行不报。 */
export function mergeIssues(server: readonly AiIssue[], missing: readonly AiIssue[], excluded: ExcludedRows): AiIssue[] {
  const active = server.filter((issue) => !isExcludedPath(issue.field, excluded));
  const covered = new Set(active.filter((issue) => issue.level === "error").map((issue) => issue.field));
  return [...active, ...missing.filter((issue) => !covered.has(issue.field))];
}

/** 改动某处后,这一处原来的问题不再成立(等下一次检查给结论)。 */
export function dropIssuesAt(issues: readonly AiIssue[], paths: readonly string[]): AiIssue[] {
  return issues.filter((issue) => issue.field === undefined || !paths.includes(issue.field));
}

export function issueAt(issues: readonly AiIssue[], path: string, level: AiIssue["level"]): AiIssue | undefined {
  return issues.find((issue) => issue.field === path && issue.level === level);
}

/** 表格的问题写成「第 2 行 40HQ：……」;错误在前。 */
export function tableIssueLines(issues: readonly AiIssue[], field: AiField, labels: AiAssistantLabels): { issue: AiIssue; text: string }[] {
  const lines = issues.flatMap((issue) => {
    if (issue.field === field.key) return [{ issue, text: issue.message }];
    const at = issue.field ? splitRow(issue.field) : null;
    if (at?.field !== field.key) return [];
    const column = field.columns?.find((item) => `.${item.key}` === at.rest)?.label;
    return [{ issue, text: labels.rowIssue(at.row + 1, column, issue.message) }];
  });
  return [...lines.filter((line) => line.issue.level === "error"), ...lines.filter((line) => line.issue.level === "warning")];
}

// ── 提交内容 ──────────────────────────────────────────────────────────────────

/** 勾选的行号。 */
export const keptRows = (value: AiValue | undefined, dropped: readonly number[] = []): readonly number[] =>
  rowsOf(value).map((_, index) => index).filter((index) => !dropped.includes(index));

/** 提交给宿主的值:去掉取消勾选的行。 */
export function payloadOf(values: AiValues, excluded: ExcludedRows): AiValues {
  const payload: Record<string, AiValue | undefined> = { ...values };
  for (const [key, rows] of Object.entries(excluded)) {
    if (rows.length > 0) payload[key] = rowsOf(values[key]).filter((_, index) => !rows.includes(index));
  }
  return payload;
}

/** 宿主按收到的行号报问题,换算回界面上的原始行号。 */
export function restoreRowPaths(issues: readonly AiIssue[], values: AiValues, excluded: ExcludedRows): AiIssue[] {
  return issues.map((issue) => {
    const at = issue.field ? splitRow(issue.field) : null;
    const dropped = at ? (excluded[at.field] ?? []) : [];
    if (!at || dropped.length === 0) return issue;
    const kept = keptRows(values[at.field], dropped);
    return { ...issue, field: `${at.field}.${kept[at.row] ?? at.row}${at.rest}` };
  });
}

/** 相对修改前的值改过的位置(表格到单元格)。 */
export function changedPaths(fields: readonly AiField[], original: AiValues, values: AiValues): Set<string> {
  const changed = new Set<string>();
  for (const field of fields) {
    if (sameShown(field, original[field.key], values[field.key])) continue;
    changed.add(field.key);
    const before = rowsOf(original[field.key]);
    rowsOf(values[field.key]).forEach((row, index) => {
      for (const column of field.columns ?? []) {
        if (!sameShown(column, before[index]?.[column.key], row[column.key])) changed.add(cellPath(field.key, index, column.key));
      }
    });
  }
  return changed;
}

// ── 匹配 ─────────────────────────────────────────────────────────────────────

export type MatchView = { state: "matched"; record: AiMatchCandidate & { href?: string } } | { state: "new"; label?: string } | { state: "ambiguous"; count: number };

function chosenView(match: AiMatch, { id, label }: AiEntityValue): MatchView {
  if (id === null) return { state: "new", label };
  return { state: "matched", record: [match.record, ...(match.candidates ?? [])].find((record) => record?.id === id) ?? { id, label } };
}

/** 按字段当前值判断匹配状态:选了记录 = 已匹配,选了新建 = 新建;候选未选 = 待选择。 */
export function matchView(match: AiMatch, value: AiValue | undefined): MatchView {
  if (isEntity(value) && !isEmptyValue(value)) return chosenView(match, value);
  if (match.state === "ambiguous") return { state: "ambiguous", count: match.candidates?.length ?? 0 };
  return match.state === "matched" && match.record ? { state: "matched", record: match.record } : { state: "new" };
}

/** 有候选却没选:不能确认(字段本身不一定必填)。 */
export function matchIssues(matches: readonly AiMatch[], values: AiValues, labels: AiAssistantLabels): AiIssue[] {
  return matches
    .filter((match) => matchView(match, values[match.field]).state === "ambiguous")
    .map((match): AiIssue => ({ level: "error", field: match.field, message: labels.missingChoice }));
}

/** 单元格写入一行的新值。 */
export function withCell(value: AiValue | undefined, row: number, column: string, next: AiCellValue): readonly AiRow[] {
  return rowsOf(value).map((current, index) => (index === row ? { ...current, [column]: next } : current));
}
