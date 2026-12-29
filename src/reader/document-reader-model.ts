/**
 * DocumentReader 的数据形状与纯函数:译文按段落 id 对齐、命中区间编号、权利要求号与从属缩进、计数文案。
 * 无 React,服务端也可导入。命中算法沿用 `search/highlight-ranges.ts`(NFKC 折叠、不区分大小写、中文子串),
 * 与表格 / `HighlightText` 标出的位置一致。
 */
import { highlightRanges, type HighlightRange } from "../search/highlight-ranges";

/** 一段正文。`html` 由宿主清洗(上下标、表格等);给了 `html` 时 `text` 必须等于它的纯文本(命中区间按 `text` 计)。 */
export interface DocumentParagraph {
  id: string;
  text: string;
  html?: string;
  /** `claim` = 权利要求:显示权利要求号,从属权利要求按引用层级缩进。缺省普通段落。 */
  kind?: "paragraph" | "claim";
  /** 权利要求号;缺省按本节权利要求的出现顺序 1、2、3…。 */
  claimNumber?: number;
  /** 引用的权利要求号;空或缺省 = 独立权利要求。 */
  dependsOn?: readonly number[];
  /** 段落标注(如机器翻译「待复核」),按侧显示在该侧列的右栏;不进文字流(选中复制不带)。 */
  notes?: { original?: ReaderParagraphNote; translation?: ReaderParagraphNote };
}

/** 段落标注:短标签(≤ 4 个汉字);`warning` = 需要处理(琥珀),缺省 `neutral`(来源等说明);`title` 悬停与读屏补充。 */
export interface ReaderParagraphNote {
  label: string;
  tone?: "neutral" | "warning";
  title?: string;
}

/** 段落动作(⋯ 菜单一项)。`onSelect` 收到原文段落(`sections` 里那一段)与所在侧。 */
export interface ReaderParagraphAction {
  key: string;
  label: string;
  onSelect: (paragraph: DocumentParagraph, side: DocumentSide) => void;
  /** 不可用;给 `reason` 时悬停 / 选中说明原因。没有原因的项更建议不放。 */
  disabled?: boolean;
  reason?: string;
  /** 破坏性动作:红字,建议排在最后(菜单不排序)。 */
  danger?: boolean;
}

export interface DocumentSection {
  key: string;
  title: string;
  paragraphs: readonly DocumentParagraph[];
}

export type DocumentReaderMode = "original" | "translation" | "parallel";
export type DocumentSide = "original" | "translation";

/** 宿主给出的命中区间(如检索引擎返回的高亮偏移),`[start, end)` 按该侧段落 `text` 的 UTF-16 下标;`side` 缺省原文。 */
export interface DocumentHitRange {
  paragraphId: string;
  start: number;
  end: number;
  side?: DocumentSide;
}

/** 关键词(组件自己找命中)或宿主算好的区间。 */
export type DocumentReaderHighlight = readonly string[] | readonly DocumentHitRange[];

/** 一处命中:全文序号 `index`(从 0 起,阅读顺序:段落自上而下,对照模式同一段先原文后译文)。 */
export interface IndexedHit extends HighlightRange {
  index: number;
}

/** 某段某侧显示的文字(未翻译的段落在译文模式下显示原文)。 */
export interface ParagraphSide {
  side: DocumentSide;
  text: string;
  html?: string;
  /** 译文缺失,显示的是原文。 */
  fallback: boolean;
}

/** 超过这么多段落时启用视口外跳过渲染(`content-visibility: auto`)。 */
export const DOCUMENT_READER_VIRTUALIZE_AFTER = 300;
/** 从属权利要求的缩进层级上限。 */
const CLAIM_MAX_DEPTH = 3;

/** 译文按段落 id 建索引(与原文同形,段落顺序不要求一致)。 */
export function indexTranslation(translation: readonly DocumentSection[] | undefined): Map<string, DocumentParagraph> {
  const map = new Map<string, DocumentParagraph>();
  for (const section of translation ?? []) {
    for (const paragraph of section.paragraphs) map.set(paragraph.id, paragraph);
  }
  return map;
}

/** 译文里同 key 分节的标题。 */
export function translatedTitles(translation: readonly DocumentSection[] | undefined): Map<string, string> {
  return new Map((translation ?? []).map((section) => [section.key, section.title]));
}

/** 当前模式下一段要显示的列:原文 / 译文(缺失时回落原文)/ 对照两列。 */
export function sidesOf(paragraph: DocumentParagraph, translated: DocumentParagraph | undefined, mode: DocumentReaderMode): ParagraphSide[] {
  const original: ParagraphSide = { side: "original", text: paragraph.text, html: paragraph.html, fallback: false };
  if (mode === "original") return [original];
  if (translated) {
    const translation: ParagraphSide = { side: "translation", text: translated.text, html: translated.html, fallback: false };
    return mode === "translation" ? [translation] : [original, translation];
  }
  // 译文缺失:译文模式回落显示原文;对照模式右列只标「暂无译文」(不重复原文,也不重复计命中)。
  if (mode === "translation") return [{ side: "translation", text: paragraph.text, html: paragraph.html, fallback: true }];
  return [original, { side: "translation", text: "", fallback: true }];
}

/**
 * 某侧的标注:原文侧读原文段落的 `notes.original`;译文侧先读译文段落的 `notes.translation`,没有再读原文段落的
 * (宿主把标注挂在哪份数据上都行)。译文缺失(回落 / 「暂无译文」)时译文侧不显示标注。
 */
export function noteOf(paragraph: DocumentParagraph, translated: DocumentParagraph | undefined, side: ParagraphSide): ReaderParagraphNote | undefined {
  if (side.side === "original") return paragraph.notes?.original;
  if (side.fallback) return undefined;
  return translated?.notes?.translation ?? paragraph.notes?.translation;
}

function isRangeHighlight(highlight: DocumentReaderHighlight): highlight is readonly DocumentHitRange[] {
  const first = highlight[0];
  return first !== undefined && typeof first !== "string";
}

/** 内容相同的 highlight 得到同一个 key(宿主每次渲染新建数组时不重算、不把当前命中拨回第一处)。 */
export function highlightKey(highlight: DocumentReaderHighlight | undefined): string {
  if (!highlight || highlight.length === 0) return "";
  if (!isRangeHighlight(highlight)) return `w:${highlight.join("\u0000")}`;
  return `r:${highlight.map((range) => `${range.paragraphId}\u0000${range.side ?? "original"}\u0000${range.start}\u0000${range.end}`).join("\u0001")}`;
}

/** 关键词是否非空(全是空白的不算)。 */
export function hasHighlight(highlight: DocumentReaderHighlight | undefined): boolean {
  if (!highlight || highlight.length === 0) return false;
  return isRangeHighlight(highlight) || highlight.some((word) => word.trim() !== "");
}

function sideKey(paragraphId: string, side: DocumentSide): string {
  return `${side}:${paragraphId}`;
}

/** 按起点排序并合并重叠的区间(检索引擎对多个词分别返回偏移时常有重叠;不合并会把一处命中数成两处)。仅首尾相接的不合并。 */
function mergeOverlapping(list: HighlightRange[]): HighlightRange[] {
  const sorted = [...list].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: HighlightRange[] = [];
  for (const range of sorted) {
    const last = out[out.length - 1];
    if (last && range.start < last.end) last.end = Math.max(last.end, range.end);
    else out.push({ ...range });
  }
  return out;
}

/** 宿主区间按段落 + 侧分组(越界的截掉,空区间丢弃,重叠的合并)。 */
function groupRanges(ranges: readonly DocumentHitRange[]): Map<string, HighlightRange[]> {
  const map = new Map<string, HighlightRange[]>();
  for (const range of ranges) {
    if (!(range.end > range.start)) continue;
    const key = sideKey(range.paragraphId, range.side ?? "original");
    const list = map.get(key) ?? [];
    list.push({ start: Math.max(0, range.start), end: range.end });
    map.set(key, list);
  }
  for (const [key, list] of map) map.set(key, mergeOverlapping(list));
  return map;
}

export interface ReaderHits {
  /** `sideKey` → 该段该侧的命中(已编号)。 */
  byParagraph: Map<string, IndexedHit[]>;
  /** 第 i 处命中所在段落 id。 */
  paragraphOf: string[];
  total: number;
}

export interface CollectHitsOptions {
  sections: readonly DocumentSection[];
  translation: Map<string, DocumentParagraph>;
  mode: DocumentReaderMode;
  highlight: DocumentReaderHighlight | undefined;
}

function rangesFor(side: ParagraphSide, paragraphId: string, highlight: DocumentReaderHighlight, grouped: Map<string, HighlightRange[]> | null) {
  // 回落显示的原文按原文侧的区间标。
  const rangeSide: DocumentSide = side.fallback ? "original" : side.side;
  if (grouped) return (grouped.get(sideKey(paragraphId, rangeSide)) ?? []).filter((range) => range.start < side.text.length);
  return highlightRanges(highlight as readonly string[], side.text);
}

/** 全文命中,按阅读顺序编号。 */
export function collectHits({ sections, translation, mode, highlight }: CollectHitsOptions): ReaderHits {
  const hits: ReaderHits = { byParagraph: new Map(), paragraphOf: [], total: 0 };
  if (!highlight || !hasHighlight(highlight)) return hits;
  const grouped = isRangeHighlight(highlight) ? groupRanges(highlight) : null;
  for (const section of sections) {
    for (const paragraph of section.paragraphs) {
      for (const side of sidesOf(paragraph, translation.get(paragraph.id), mode)) {
        const ranges = rangesFor(side, paragraph.id, highlight, grouped);
        if (ranges.length === 0) continue;
        hits.byParagraph.set(
          sideKey(paragraph.id, side.side),
          ranges.map((range) => ({ ...range, end: Math.min(range.end, side.text.length), index: hits.total++ })),
        );
        for (let k = 0; k < ranges.length; k += 1) hits.paragraphOf.push(paragraph.id);
      }
    }
  }
  return hits;
}

/** 某段某侧的命中;没有返回空数组(稳定引用,段落 memo 不失效)。 */
export function hitsOf(hits: ReaderHits, paragraphId: string, side: DocumentSide): readonly IndexedHit[] {
  return hits.byParagraph.get(sideKey(paragraphId, side)) ?? NO_HITS;
}

const NO_HITS: readonly IndexedHit[] = [];

export interface ClaimInfo {
  number: number;
  /** 0 = 独立权利要求;从属权利要求按引用链取层级,上限 `CLAIM_MAX_DEPTH`。 */
  depth: number;
}

/** 一节里各权利要求的号码与缩进层级(按段落 id)。 */
export function claimLayout(paragraphs: readonly DocumentParagraph[]): Map<string, ClaimInfo> {
  const layout = new Map<string, ClaimInfo>();
  const depthByNumber = new Map<number, number>();
  let sequence = 0;
  for (const paragraph of paragraphs) {
    if (paragraph.kind !== "claim") continue;
    sequence += 1;
    const number = paragraph.claimNumber ?? sequence;
    const parents = (paragraph.dependsOn ?? []).map((parent) => depthByNumber.get(parent) ?? 0);
    const depth = parents.length === 0 ? 0 : Math.min(CLAIM_MAX_DEPTH, Math.max(...parents) + 1);
    depthByNumber.set(number, depth);
    layout.set(paragraph.id, { number, depth });
  }
  return layout;
}

/** 总段落数(决定是否启用视口外跳过渲染)。 */
export function paragraphCount(sections: readonly DocumentSection[]): number {
  return sections.reduce((sum, section) => sum + section.paragraphs.length, 0);
}

/** 文字模板替换:`"{current}/{total}"`。 */
export function formatReaderLabel(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}

/** 下一处 / 上一处(循环)。`revealed=false` 时下一处落在当前处(第一次按下先定位到第 1 处)。 */
export function stepHit(index: number, total: number, direction: 1 | -1, revealed: boolean): number {
  if (total <= 0) return 0;
  if (!revealed) return direction === 1 ? Math.min(index, total - 1) : total - 1;
  return (index + direction + total) % total;
}
