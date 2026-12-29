/** AttachmentField 用的 16px 线性图标:统一走 Icon(Lucide 字形),保留原组件名供附件部件引用。 */
import { Icon } from "../icons/icon";

export function AttachmentFileIcon({ className = "" }: { className?: string }) {
  return <Icon glyph="file" size={16} className={className} />;
}

export function AttachmentClipIcon({ className = "" }: { className?: string }) {
  return <Icon glyph="paperclip" size={16} className={className} />;
}

export function AttachmentRemoveIcon({ className = "" }: { className?: string }) {
  return <Icon glyph="x" size={16} className={className} />;
}

export function AttachmentRetryIcon({ className = "" }: { className?: string }) {
  return <Icon glyph="refresh" size={16} className={className} />;
}
