/**
 * 工具栏图标:16px,统一走 Icon(Lucide 字形,默认描边 1.75),与 EasyUI 其他图标同一重量。
 * 这里只维护「工具栏按钮 → 字形」映射,组件名与 name 取值保持不变,toolbar.tsx 无需改动。
 */
import { Icon } from "../icons/icon";
import type { IconGlyph } from "../icons/glyphs";

export const TOOLBAR_GLYPHS = {
  undo: "undo",
  redo: "redo",
  heading2: "heading2",
  heading3: "heading3",
  bold: "bold",
  italic: "italic",
  strike: "strikethrough",
  code: "code",
  bulletList: "list",
  orderedList: "listOrdered",
  blockquote: "quote",
  codeBlock: "squareCode",
  link: "link",
  image: "image",
  /* 分隔线沿用一条横线,separator-horizontal 的上下箭头在 16px 下太碎 */
  horizontalRule: "minus",
  table: "table",
  spinner: "loader",
} as const satisfies Record<string, IconGlyph>;

export type ToolbarIconName = keyof typeof TOOLBAR_GLYPHS;

export function ToolbarIcon({ name, className }: { name: ToolbarIconName; className?: string }) {
  return <Icon glyph={TOOLBAR_GLYPHS[name]} size={16} className={className} />;
}
