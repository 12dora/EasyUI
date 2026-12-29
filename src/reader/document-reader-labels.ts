/**
 * DocumentReader 的双语默认文案(纯数据,服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 * `hitCounter` 含 `{current}` `{total}`;`hitTotal` 含 `{total}`;`claimNumber` 含 `{number}`;`paragraphActions` 含 `{section}` `{index}` `{side}`。
 */
import type { BilingualLabels } from "../label-locale";

export interface DocumentReaderLabels {
  /** 外框(region)的读屏名称。 */
  readerLabel: string;
  /** 工具栏的读屏名称。 */
  toolbarLabel: string;
  /** 原文 / 译文 / 对照切换的读屏名称。 */
  modeLabel: string;
  original: string;
  translation: string;
  parallel: string;
  /** 目录标题(SectionNav)。 */
  navTitle: string;
  prevHit: string;
  nextHit: string;
  /** 按钮悬停提示(含快捷键)。 */
  prevHitHint: string;
  nextHitHint: string;
  /** 已定位到某处命中:「3/27」。 */
  hitCounter: string;
  /** 还没定位:「27 处」。 */
  hitTotal: string;
  noHits: string;
  /** 译文缺失、显示原文时的标注。 */
  untranslated: string;
  /** 权利要求号,含 `{number}`。 */
  claimNumber: string;
  /** 对照模式两列的列名(读屏)。 */
  originalColumn: string;
  translationColumn: string;
  /** 段落「⋯」菜单触发器的读屏名称,含 `{section}`(节标题)`{index}`(节内序号,权利要求取号)`{side}`(原文 / 译文)。 */
  paragraphActions: string;
}

const zhCN = {
  readerLabel: "正文",
  toolbarLabel: "正文工具栏",
  modeLabel: "显示方式",
  original: "原文",
  translation: "译文",
  parallel: "对照",
  navTitle: "目录",
  prevHit: "上一个",
  nextHit: "下一个",
  prevHitHint: "上一个（Shift+F3）",
  nextHitHint: "下一个（F3）",
  hitCounter: "{current}/{total}",
  hitTotal: "{total} 处",
  noHits: "无匹配",
  untranslated: "暂无译文",
  claimNumber: "{number}.",
  originalColumn: "原文",
  translationColumn: "译文",
  paragraphActions: "段落操作：{section}第 {index} 段{side}",
} satisfies DocumentReaderLabels;

const en = {
  readerLabel: "Document",
  toolbarLabel: "Document toolbar",
  modeLabel: "Display",
  original: "Original",
  translation: "Translation",
  parallel: "Side by side",
  navTitle: "Contents",
  prevHit: "Previous",
  nextHit: "Next",
  prevHitHint: "Previous (Shift+F3)",
  nextHitHint: "Next (F3)",
  hitCounter: "{current}/{total}",
  hitTotal: "{total} matches",
  noHits: "No matches",
  untranslated: "Not translated",
  claimNumber: "{number}.",
  originalColumn: "Original",
  translationColumn: "Translation",
  paragraphActions: "Paragraph actions: {section} ¶{index}, {side}",
} satisfies DocumentReaderLabels;

export const DOCUMENT_READER_LABEL_CATALOG: BilingualLabels<DocumentReaderLabels> = { name: "documentReader", "zh-CN": zhCN, en };
