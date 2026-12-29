/**
 * 导出组件的双语默认文案(纯数据,服务端也可 import)。宿主用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface ExportChooserLabels {
  /** 触发按钮文字。 */
  trigger: string;
  /** 服务端导出进行中的按钮文字。 */
  busy: string;
  exportPage: string;
  exportAll: string;
  /** 条数提示,含 `{count}`。 */
  rowCount: string;
}

const chooserZh = {
  trigger: "导出",
  busy: "正在导出",
  exportPage: "导出当前页",
  exportAll: "导出全部",
  rowCount: "{count} 条",
} satisfies ExportChooserLabels;

const chooserEn = {
  trigger: "Export",
  busy: "Exporting",
  exportPage: "Export this page",
  exportAll: "Export all",
  rowCount: "{count} rows",
} satisfies ExportChooserLabels;

export const EXPORT_CHOOSER_LABEL_CATALOG: BilingualLabels<ExportChooserLabels> = { name: "export-chooser", "zh-CN": chooserZh, en: chooserEn };

export interface DownloadLinkLabels {
  title: string;
  /** 正文说明:当前环境不能直接下载。 */
  hint: string;
  /** 链接文本框的读屏名称。 */
  linkLabel: string;
  copyLink: string;
  /** 注入了外部打开接口时的按钮。 */
  openExternal: string;
  /** 未注入时的普通链接。 */
  openLink: string;
}

const linkZh = {
  title: "下载文件",
  hint: "当前环境无法直接下载，请复制链接或在系统浏览器中打开。",
  linkLabel: "下载链接",
  copyLink: "复制链接",
  openExternal: "在浏览器中打开",
  openLink: "打开链接",
} satisfies DownloadLinkLabels;

const linkEn = {
  title: "Download file",
  hint: "Downloads are not available here. Copy the link or open it in your browser.",
  linkLabel: "Download link",
  copyLink: "Copy link",
  openExternal: "Open in browser",
  openLink: "Open link",
} satisfies DownloadLinkLabels;

export const DOWNLOAD_LINK_LABEL_CATALOG: BilingualLabels<DownloadLinkLabels> = { name: "download-link", "zh-CN": linkZh, en: linkEn };
