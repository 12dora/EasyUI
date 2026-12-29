/**
 * `@easy-enterprise/ui/reader` — 长文阅读 `DocumentReader`(分节目录 + 原文 / 译文 / 对照 + 命中导航 + 权利要求缩进)。
 * 不牵连 antd / pdf.js;不进根入口。见 docs/READER.md。
 */
export { DocumentReader, type DocumentReaderProps } from "./document-reader";
export { DOCUMENT_READER_LABEL_CATALOG, type DocumentReaderLabels } from "./document-reader-labels";
export {
  claimLayout,
  collectHits,
  DOCUMENT_READER_VIRTUALIZE_AFTER,
  indexTranslation,
  type ClaimInfo,
  type DocumentHitRange,
  type DocumentParagraph,
  type DocumentReaderHighlight,
  type DocumentReaderMode,
  type DocumentSection,
  type DocumentSide,
  type IndexedHit,
  type ReaderHits,
  type ReaderParagraphAction,
  type ReaderParagraphNote,
} from "./document-reader-model";
