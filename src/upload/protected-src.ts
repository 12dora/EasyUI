/**
 * 受保护图片 src → 缓存键 / `load` 参数(内部模块, ProtectedImage 与 ImagePreview 共用)。
 * `attachment:<id>` → id; 协议正确但 id 为空 → `""`(直接进入失败态); 其余(接口路径)→ 去首尾空白的 src。
 */
import { attachmentIdOf, ATTACHMENT_SCHEME } from "./display-url-cache";

export function protectedSrcKey(src: string): string {
  const text = src.trim();
  return attachmentIdOf(text) ?? (text.toLowerCase().startsWith(ATTACHMENT_SCHEME) ? "" : text);
}
