import { isEmptyValue, isNumeric, keptRows, rowsOf, sameShown, type ExcludedRows } from "./ai-model";
import type { AiCheckResult, AiField, AiRow, AiTableEdits, AiValue, AiValues } from "./types";

/**
 * 一张卡片的底稿规则:显示的值 = 基准 ← 本人的修改。不含 React。
 * 基准 = 当前目标下没有本人修改时的值(先是识别值,宿主检查后是重算的值)。
 * 与基准不同的字段、单元格就是本人改过的,不另外记;换了目标只换基准。
 */
export interface Draft {
  /** 这份底稿依据的识别值;宿主给了新的即重新开始检查。 */
  source: AiValues;
  /** 各字段的基准。行数对不上重算结果的表格保留它的行所依据的那一份。 */
  base: AiValues;
  /** 与基准不同的字段;表格存整张表的行,取消勾选过行的也在内。 */
  edits: AiValues;
  excluded: ExcludedRows;
  /** 行数对不上重算结果的表格 → 已提示本人核对的标记。 */
  acknowledged: Readonly<Record<string, string>>;
}

export const newDraft = (source: AiValues): Draft => ({ source, base: source, edits: {}, excluded: {}, acknowledged: {} });

export const shownValues = (draft: Draft): AiValues => ({ ...draft.base, ...draft.edits });

export const editedKeys = (draft: Draft): readonly string[] => Object.keys(draft.edits);

export const isReloadField = (fields: readonly AiField[], key: string): boolean => fields.some((field) => field.key === key && field.reload === true);

const omit = (values: AiValues, key: string): AiValues => Object.fromEntries(Object.entries(values).filter(([other]) => other !== key));

const identical = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const fieldAt = (fields: readonly AiField[], key: string): AiField | undefined => fields.find((field) => field.key === key);

/** 一行里本人改过的列。 */
const ownColumns = (field: AiField | undefined, before: AiRow | undefined, row: AiRow): readonly string[] =>
  (field?.columns ?? []).filter((column) => !column.readOnly && !sameShown(column, before?.[column.key], row[column.key])).map((column) => column.key);

/** 随 `editedKeys` 一起交给宿主:改过的表格里哪些行保留、哪些格是本人改的。 */
export function tableEdits(fields: readonly AiField[], draft: Draft): AiTableEdits {
  const tables = Object.entries(draft.edits).filter(([, value]) => Array.isArray(value));
  return Object.fromEntries(
    tables.map(([key, value]) => {
      const before = rowsOf(draft.base[key]);
      const cells = rowsOf(value).flatMap((row, index) => ownColumns(fieldAt(fields, key), before[index], row).map((column) => ({ row: index, column })));
      const acknowledged = draft.acknowledged[key];
      return [key, { total: rowsOf(value).length, kept: keptRows(value, draft.excluded[key]), cells, ...(acknowledged === undefined ? {} : { acknowledged }) }];
    }),
  );
}

/** 改一个字段;改回基准即取消这项修改。 */
export function withEdit(fields: readonly AiField[], draft: Draft, key: string, value: AiValue): Draft {
  const field = fieldAt(fields, key);
  const undone = field !== undefined && !draft.excluded[key]?.length && sameShown(field, draft.base[key], value);
  return { ...draft, edits: undone ? omit(draft.edits, key) : { ...draft.edits, [key]: value } };
}

/** 表格只留勾选的行。 */
export function withSelectedRows(fields: readonly AiField[], draft: Draft, key: string, selected: readonly number[]): Draft {
  const rows = rowsOf(shownValues(draft)[key]);
  const dropped = rows.map((_, index) => index).filter((index) => !selected.includes(index));
  return withEdit(fields, { ...draft, excluded: { ...draft.excluded, [key]: dropped } }, key, rows);
}

/** 换基准:本人改过的字段与单元格保留,其余取新基准。行数变了认不出是哪一行,整张表连同原基准保留。 */
function rebased(fields: readonly AiField[], draft: Draft, base: AiValues): Draft {
  let next: Draft = { ...draft, base };
  for (const [key, own] of Object.entries(draft.edits)) {
    if (!Array.isArray(own)) {
      next = withEdit(fields, next, key, own ?? null);
      continue;
    }
    const [rows, before, after] = [rowsOf(own), rowsOf(draft.base[key]), rowsOf(base[key])];
    if (rows.length !== after.length) {
      next = { ...next, base: { ...next.base, [key]: draft.base[key] } };
      continue;
    }
    const merged = rows.map((row, index): AiRow => ({ ...after[index], ...Object.fromEntries(ownColumns(fieldAt(fields, key), before[index], row).map((column) => [column, row[column]])) }));
    next = withEdit(fields, next, key, merged);
  }
  return next;
}

/** 识别值换了(宿主刷新):从新的识别值重新开始,本人的修改保留。 */
export function onSource(fields: readonly AiField[], draft: Draft, source: AiValues): Draft {
  if (draft.source === source || identical(draft.source, source)) return draft;
  return { ...rebased(fields, draft, source), source, acknowledged: {} };
}

/** 本人填的数字照宿主取整后的显示,只读列一律照宿主给的;清空后宿主又补上的(取自前一项登记内容的客户等)不再算修改。 */
function settledEdits(fields: readonly AiField[], draft: Draft, values: AiValues): AiValues {
  const settle = (field: Pick<AiField, "kind" | "readOnly"> | undefined, own: AiValue | undefined, given: AiValue | undefined) => {
    const rounded = field !== undefined && isNumeric(field.kind) && !isEmptyValue(own) && !isEmptyValue(given);
    return rounded || field?.readOnly ? given : own;
  };
  const settled = Object.entries(draft.edits).map(([key, own]): [string, AiValue | undefined] => {
    const field = fieldAt(fields, key);
    if (!Array.isArray(own)) return [key, settle(field, own, values[key])];
    const kept = keptRows(own, draft.excluded[key]);
    const given = rowsOf(values[key]);
    const rows = rowsOf(own).map((row, index): AiRow => {
      const cells = (field?.columns ?? []).map((column) => [column.key, settle(column, row[column.key], given[kept.indexOf(index)]?.[column.key])]);
      return { ...row, ...Object.fromEntries(cells) };
    });
    return [key, given.length === kept.length ? rows : own];
  });
  return Object.fromEntries(settled.filter(([key, own]) => !isEmptyValue(own) || isEmptyValue(values[key])));
}

export interface CheckedDraft {
  draft: Draft;
  /** 画面上因此变了的字段:值不同,或有值的字段、列换了定义(新出现、换了单位等)。 */
  updated: readonly AiField[];
  /** 有表格的行数新近对不上:保留了本人的行,须请本人核对。 */
  review: boolean;
}

/** `baseline` 没给时,改过的字段沿用原基准。 */
function checkedBase(fields: readonly AiField[], draft: Draft, values: AiValues, baseline: AiValues | undefined): AiValues {
  const keys = [...new Set([...fields.map((field) => field.key), ...Object.keys(values)])];
  const known = baseline ?? { ...values, ...Object.fromEntries(editedKeys(draft).map((key) => [key, draft.base[key]])) };
  return Object.fromEntries(keys.map((key) => [key, known[key] ?? null]));
}

function accepted(before: readonly AiField[], draft: Draft, { fields = before, values, baseline, unaligned = {} }: AiCheckResult): Draft {
  if (!values) return draft;
  const settled = { ...draft, edits: settledEdits(before, draft, values) };
  return { ...rebased(before, settled, checkedBase(fields, settled, values, baseline)), acknowledged: unaligned };
}

/** 收下宿主检查的结果。`before` = 检查前显示的字段;`fields` 里有而没给值的 = 空。 */
export function withChecked(before: readonly AiField[], draft: Draft, answer: AiCheckResult): CheckedDraft {
  const next = accepted(before, draft, answer);
  const [old, now] = [shownValues(draft), shownValues(next)];
  const isNew = (field: AiField) => !isEmptyValue(now[field.key]) && !identical(fieldAt(before, field.key), field);
  return {
    draft: next,
    updated: (answer.fields ?? before).filter((field) => isNew(field) || !sameShown(field, old[field.key], now[field.key])),
    review: Object.entries(answer.unaligned ?? {}).some(([key, mark]) => draft.acknowledged[key] !== mark),
  };
}
