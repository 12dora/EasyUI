import type { BilingualLabels } from "../label-locale";

/** 下载没有交给浏览器时的提示;图片预览与授权清单导出共用。 */
export interface DownloadResultLabels {
  /** 当前环境不支持直接下载(如移动端内置 WebView)时的提示。 */
  downloadUnsupported: string;
  /** 下载失败(拉取失败或浏览器拒绝下载)时的提示。 */
  downloadFailed: string;
}

export const DOWNLOAD_RESULT_LABEL_CATALOG: BilingualLabels<DownloadResultLabels> = {
  name: "DownloadResult",
  "zh-CN": { downloadUnsupported: "当前环境不支持下载", downloadFailed: "下载失败" },
  en: { downloadUnsupported: "Download is not supported in this environment", downloadFailed: "Download failed" },
};
