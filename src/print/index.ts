/**
 * EasyUI print — A4 打印文档、打印工具栏与「等版面落定再打印」。
 *
 *   import { PrintDocument, PrintToolbar } from "@easy-enterprise/ui/print";
 *
 * 宿主全局样式表另引一次 `@import "@easy-enterprise/ui/print.css";`(具名页 `export-doc` / `export-doc-landscape` /
 * `print-sheet` / `print-sheet-landscape`、A4 竖横纸面)。
 * 外框用 `@easy-enterprise/ui/workspace` 的 `WorkspaceFrame kind="print"`。
 * 本入口不依赖 antd / dayjs / next。
 */
export { PrintDocument, type PrintDocumentProps, type PrintOrientation, type PrintVariant } from "./print-document";
export { PrintToolbar, type PrintToolbarBack, type PrintToolbarProps } from "./print-toolbar";
export { PRINT_LABEL_CATALOG, type PrintLabels } from "./print-labels";
export { cssString, pageCounterCss } from "./print-page-css";
export {
  AUTO_PRINT_TIMEOUT_MS,
  autoPrintEnabled,
  closePrintPage,
  printWhenReady,
  sheetSettled,
  waitForPrintable,
  type ClosePrintPageOptions,
  type WaitForPrintableOptions,
} from "./print-ready";
export { useAutoPrint, usePrintAction, usePrintDocumentChrome } from "./use-print-document";
