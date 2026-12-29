/**
 * PdfPreview 查找的纯函数:把一页的文字项拼成页文本、做中日韩友好的空白压缩、找命中并映射回文字项。
 *
 * 匹配与 `search/highlight-ranges.ts` 同一折叠口径(NFKC:全角 / 半角,不区分大小写),但每处命中单独计数
 * (高亮算法会把相邻命中并成一段,「散热片散热片」只算一处,查找计数不能这样)。PDF 抽出的中文常在字间、行尾
 * 夹空格或换行(排版换行、两端对齐),所以挨着中日韩字符的空白一律不计,其余连续空白(含换行)算一个空格;
 * 查询词做同样的压缩。命中跨文字项(跨行、跨字体)时拆成多段,每段落在一个文字项里,文本层逐段标出。
 */
import type { PdfjsTextContent } from "./pdfjs-like";

/** 一页的文字:第 i 项就是文本层的第 i 个 `<span>`。 */
export interface PdfPageText {
  items: readonly string[];
  /** 第 i 项后是否换行。 */
  eol: readonly boolean[];
}

/** 命中在某个文字项里的一段:`items[item].slice(start, end)`。 */
export interface PdfHitSegment {
  item: number;
  start: number;
  end: number;
}

export interface PdfFindHit {
  /** 页码(从 1 起)。 */
  page: number;
  segments: readonly PdfHitSegment[];
}

const CJK = /[⺀-〿぀-ヿ㐀-䶿一-鿿豈-﫿＀-￯]/u;
const SPACE = /\s/u;

/** 文字项 → 页文本(换行项之间放 `\n`,不属于任何项)。没有 `str` 的标记内容项不计。 */
export function pageTextOf(content: PdfjsTextContent): PdfPageText {
  const items: string[] = [];
  const eol: boolean[] = [];
  for (const item of content.items) {
    if (!("str" in item)) continue;
    items.push(item.str);
    eol.push(item.hasEOL === true);
  }
  return { items, eol };
}

/** 页文本 + 每项在页文本里的起点。 */
function joinItems(page: PdfPageText): { text: string; starts: number[] } {
  let text = "";
  const starts: number[] = [];
  page.items.forEach((item, index) => {
    starts.push(text.length);
    text += item;
    if (page.eol[index]) text += "\n";
  });
  return { text, starts };
}

function nextVisible(text: string, from: number): string {
  for (let i = from; i < text.length; i += 1) {
    const char = text.charAt(i);
    if (!SPACE.test(char)) return char;
  }
  return "";
}

/** 空白压缩:挨着中日韩字符的空白去掉,其余连续空白记为一个空格(首尾去掉)。`origin[k]` = 压缩后第 k 个字符在原文的下标。 */
export function compactText(text: string): { text: string; origin: number[] } {
  let out = "";
  const origin: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const char = text.charAt(i);
    if (!SPACE.test(char)) {
      out += char;
      origin.push(i);
      continue;
    }
    const before = out.charAt(out.length - 1);
    const after = nextVisible(text, i + 1);
    if (before === "" || before === " " || after === "" || CJK.test(before) || CJK.test(after)) continue;
    out += " ";
    origin.push(i);
  }
  return { text: out, origin };
}

/** 逐码点折叠(NFKC + 小写),`spans[k]` = 折叠后第 k 个字符来自原文的 `[start, end)`。 */
function foldText(text: string): { folded: string; spans: { start: number; end: number }[] } {
  let folded = "";
  const spans: { start: number; end: number }[] = [];
  let index = 0;
  for (const char of text) {
    const piece = char.normalize("NFKC").toLowerCase();
    folded += piece;
    for (let k = 0; k < piece.length; k += 1) spans.push({ start: index, end: index + char.length });
    index += char.length;
  }
  return { folded, spans };
}

/** 折叠后不重叠地逐处查找,返回原文区间。 */
export function matchRanges(text: string, query: string): { start: number; end: number }[] {
  const needle = query.normalize("NFKC").toLowerCase();
  if (!needle) return [];
  const { folded, spans } = foldText(text);
  const out: { start: number; end: number }[] = [];
  for (let at = folded.indexOf(needle); at >= 0; at = folded.indexOf(needle, at + needle.length)) {
    const first = spans[at];
    const last = spans[at + needle.length - 1];
    if (first && last) out.push({ start: first.start, end: last.end });
  }
  return out;
}

/** 页文本区间 → 各文字项里的段。 */
function segmentsOf(starts: readonly number[], items: readonly string[], start: number, end: number): PdfHitSegment[] {
  const segments: PdfHitSegment[] = [];
  starts.forEach((itemStart, item) => {
    const itemEnd = itemStart + (items[item]?.length ?? 0);
    const from = Math.max(start, itemStart);
    const to = Math.min(end, itemEnd);
    if (to > from) segments.push({ item, start: from - itemStart, end: to - itemStart });
  });
  return segments;
}

/** 一页里的全部命中(按出现顺序)。 */
export function findInPage(page: PdfPageText, pageNumber: number, query: string): PdfFindHit[] {
  const needle = compactText(query).text;
  if (!needle) return [];
  const { text, starts } = joinItems(page);
  const compact = compactText(text);
  const hits: PdfFindHit[] = [];
  for (const range of matchRanges(compact.text, needle)) {
    const start = compact.origin[range.start] ?? 0;
    const end = (compact.origin[range.end - 1] ?? start) + 1;
    const segments = segmentsOf(starts, page.items, start, end);
    if (segments.length > 0) hits.push({ page: pageNumber, segments });
  }
  return hits;
}

/** 已抽出文字的各页(`pages[i]` = 第 i+1 页,未抽出为 undefined)里的全部命中。 */
export function findInDocument(pages: readonly (PdfPageText | undefined)[], query: string): PdfFindHit[] {
  if (!compactText(query).text) return [];
  return pages.flatMap((page, index) => (page ? findInPage(page, index + 1, query) : []));
}

/** 下一处 / 上一处(循环)。`revealed=false` 时下一处落在第 1 处、上一处落在最后一处。 */
export function stepMatch(index: number, total: number, direction: 1 | -1, revealed: boolean): number {
  if (total <= 0) return 0;
  if (!revealed) return direction === 1 ? 0 : total - 1;
  return (index + direction + total) % total;
}
