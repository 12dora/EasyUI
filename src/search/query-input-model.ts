/**
 * QueryInput 的纯数据部分:着色分段、光标处的字段前缀、字段建议与回填。无 React,单测可直接导入。
 * 检索语法本身留在宿主:宿主给 `tokenize(text)`,库只按区间着色,不解析。
 */
import { fold } from "./chinese-query";

/** 着色类别。只换颜色 / 下划线,不换字重字号(覆盖层与输入框逐字对齐)。 */
export type QueryTokenKind = "field" | "operator" | "phrase" | "paren" | "range" | "wildcard" | "term" | "invalid";

/** 半开区间 `[start, end)`,按 UTF-16 下标(与 `String.prototype.slice` / `selectionStart` 一致)。 */
export interface QueryRange {
  start: number;
  end: number;
}

export interface QueryToken extends QueryRange {
  kind: QueryTokenKind;
}

/** 检索式错误:`message` 写原因与改法;`range` 给了就在覆盖层里标出出错的那一段。 */
export interface QueryError {
  message: string;
  range?: QueryRange | null;
}

/** 可用的字段前缀,如 `{ key: "TTL", label: "标题", aliases: ["title"] }`。 */
export interface QueryField {
  key: string;
  label: string;
  aliases?: readonly string[];
  /** 建议项右侧的一句说明,如「标题 + 摘要 + 权利要求」。 */
  description?: string;
}

export interface QuerySegment {
  start: number;
  text: string;
  kind?: QueryTokenKind;
  error: boolean;
}

function clampRange(range: QueryRange, length: number): QueryRange | null {
  const start = Math.max(0, Math.min(length, range.start));
  const end = Math.max(start, Math.min(length, range.end));
  return end > start ? { start, end } : null;
}

function covers(range: QueryRange | null | undefined, start: number, end: number): boolean {
  return Boolean(range) && range!.start <= start && range!.end >= end;
}

/** 按词元与错误区间切段:每段至多一个类别、一个错误标记;区间越界会被夹进文本,重叠时先给的词元优先。 */
export function querySegments(text: string, tokens: readonly QueryToken[], errorRange?: QueryRange | null): QuerySegment[] {
  const ranges = tokens.map((token) => ({ token, range: clampRange(token, text.length) })).filter((entry) => entry.range !== null);
  const error = errorRange ? clampRange(errorRange, text.length) : null;
  const cuts = new Set<number>([0, text.length]);
  for (const { range } of ranges) {
    cuts.add(range!.start);
    cuts.add(range!.end);
  }
  if (error) {
    cuts.add(error.start);
    cuts.add(error.end);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const segments: QuerySegment[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index]!;
    const end = points[index + 1]!;
    const kind = ranges.find((entry) => covers(entry.range, start, end))?.token.kind;
    segments.push({ start, text: text.slice(start, end), kind, error: covers(error, start, end) });
  }
  return segments;
}

/** 光标所在、正在输入的字段前缀候选(还没有冒号的一个词)。 */
export interface FieldWord extends QueryRange {
  word: string;
}

const WORD_BREAK = /[\s()（）"“”:：[\]]/;

function insideQuotes(text: string, at: number): boolean {
  return (text.slice(0, at).match(/["“”]/g)?.length ?? 0) % 2 === 1;
}

const FIELD_COLON = /[:：]/;

function wordStartBefore(text: string, at: number): number {
  let start = at;
  while (start > 0 && !WORD_BREAK.test(text[start - 1]!)) start -= 1;
  return start;
}

function wordEndAfter(text: string, at: number): number {
  let end = at;
  while (end < text.length && !WORD_BREAK.test(text[end]!)) end += 1;
  return end;
}

/**
 * 光标前的词:向前到空白 / 括号 / 引号 / 冒号为止,向后延到词尾。词前紧挨冒号(已经在写字段值)、
 * 在引号短语里、或词为空时返回 null。
 */
export function fieldWordAt(text: string, caret: number): FieldWord | null {
  const at = Math.max(0, Math.min(text.length, caret));
  const start = wordStartBefore(text, at);
  if (start === at || insideQuotes(text, start)) return null;
  if (start > 0 && FIELD_COLON.test(text[start - 1]!)) return null;
  const end = wordEndAfter(text, at);
  if (FIELD_COLON.test(text[end] ?? "")) return null;
  return { start, end, word: text.slice(start, end) };
}

export interface FieldSuggestion {
  field: QueryField;
  /** 回填的前缀(不含冒号):按中文名命中回填中文名,按代码 / 别名命中回填代码。 */
  insert: string;
}

/** 前缀匹配(NFKC + 小写):名称 → 代码 → 别名;同一字段只出一项,最多 `limit` 项,保持字段顺序。 */
export function matchQueryFields(fields: readonly QueryField[], word: string, limit = 8): FieldSuggestion[] {
  const needle = fold(word);
  if (!needle) return [];
  const out: FieldSuggestion[] = [];
  for (const field of fields) {
    if (out.length >= limit) break;
    if (fold(field.label).startsWith(needle)) out.push({ field, insert: field.label });
    else if ([field.key, ...(field.aliases ?? [])].some((name) => fold(name).startsWith(needle))) out.push({ field, insert: field.key });
  }
  return out;
}

/** 用建议替换光标处的词并补冒号,返回新文本与新光标位置。 */
export function applyFieldSuggestion(text: string, word: QueryRange, insert: string): { text: string; caret: number } {
  const head = `${text.slice(0, word.start)}${insert}:`;
  return { text: `${head}${text.slice(word.end)}`, caret: head.length };
}

/** 单行模式不接受换行(粘贴进来的换行换成空格)。 */
export function singleLine(text: string): string {
  return text.replace(/\r\n|[\r\n]/g, " ");
}
