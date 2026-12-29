/** 字节数的显示写法(1024 进制,一位小数,整数省略「.0」):文件管理、附件与智能识别共用。 */
const SIZE_UNITS = ["KB", "MB", "GB", "TB", "PB"] as const;

/** 512 B · 1.5 KB · 12.4 MB;缺值、负数与非有限值返回 `fallback`。 */
export function formatFileSize(bytes: number | null | undefined, fallback = "—"): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return fallback;
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1).replace(/\.0$/, "")} ${SIZE_UNITS[unit]}`;
}
