import { toast } from "../toast";
import type { BrowserDownloadResult } from "./download";
import type { DownloadResultLabels } from "./download-result-labels";

/** 下载没有交给浏览器时提示原因;图片预览与授权清单导出共用。 */
export function reportDownloadResult(result: BrowserDownloadResult, labels: Readonly<DownloadResultLabels>): void {
  if (result === "unsupported") toast.error(labels.downloadUnsupported);
  else if (result === "failed") toast.error(labels.downloadFailed);
}
