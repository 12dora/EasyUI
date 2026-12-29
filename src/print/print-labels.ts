/**
 * 打印工具栏 / 打印文档的双语默认文案(纯数据,服务端也可 import)。
 * `pageCounter` 是 `@page` 页脚模板,必须含 `{page}` 与 `{pages}`。
 */
import type { BilingualLabels } from "../label-locale";

export interface PrintLabels {
  /** 工具栏的 aria-label。 */
  toolbarLabel: string;
  print: string;
  close: string;
  back: string;
  /** 页脚页码模板,含 `{page}` `{pages}`。 */
  pageCounter: string;
  /** 工具栏提示:已到常规超时,仍在等必需内容(如水印),就绪后打印。 */
  printPending: string;
  /** 工具栏提示:必需内容加载失败或超时,本次未打印。 */
  printBlocked: string;
}

const zhCN = {
  toolbarLabel: "打印工具栏",
  print: "打印",
  close: "关闭",
  back: "返回",
  pageCounter: "第 {page} 页，共 {pages} 页",
  printPending: "正在加载，就绪后打印",
  printBlocked: "部分内容未就绪，暂不能打印",
} satisfies PrintLabels;

const en = {
  toolbarLabel: "Print toolbar",
  print: "Print",
  close: "Close",
  back: "Back",
  pageCounter: "Page {page} of {pages}",
  printPending: "Loading content. Printing when ready.",
  printBlocked: "Some content is not ready. Printing is unavailable.",
} satisfies PrintLabels;

export const PRINT_LABEL_CATALOG: BilingualLabels<PrintLabels> = { name: "print", "zh-CN": zhCN, en };
