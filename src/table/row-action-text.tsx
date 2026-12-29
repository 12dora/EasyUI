import type { ReactNode } from "react";

import { BUTTON_LABEL_CLASS, BUTTON_XS_BOX_CLASS, BUTTON_XS_INLINE_CLASS } from "../primitives/button-classes";

export interface RowActionTextProps {
  children: ReactNode;
  /** `default`(缺省)= 正文色半粗,如「当前选用」;`muted` = 次要灰,如「已停用」。 */
  tone?: "default" | "muted";
  testId?: string;
  /**
   * 允许换成多行(缺省单行省略):窄操作列里放一句原因说明时用。盒改为最小高 24px + 上下 2px,水平几何不变(`px-2` + 1px 透明描边),
   * 文字居中(与居中的操作列里的按钮标签同一条中线)。
   */
  wrap?: boolean;
}

const TONE_CLASS = { default: "font-medium text-ink", muted: "text-ink-soft" } as const;

/** 根节点不带 `whitespace-nowrap`:`table.css` 的 `.whitespace-nowrap` 裁剪规则按它匹配,换行文字不能命中。 */
const SINGLE_LINE_CLASS = `whitespace-nowrap ${BUTTON_XS_BOX_CLASS}`;
const WRAP_CLASS = `h-auto min-h-[var(--ui-compact-row-h,1.5rem)] max-w-full py-0.5 ${BUTTON_XS_INLINE_CLASS}`;
const WRAP_LABEL_CLASS = "min-w-0 whitespace-normal break-words text-center";

/**
 * 操作列里代替按钮的非交互文字(状态说明):盒与 xs `Button` 完全一致(高 24px、`px-2`、1px 透明描边),
 * 同一列里它的文字与其它行按钮的标签左右对齐,而不是贴着单元格内容边。不可聚焦、无角色;文字过长时与按钮标签一样单行省略(`wrap` 时换行)。
 */
export function RowActionText({ children, tone = "default", testId, wrap = false }: RowActionTextProps) {
  return (
    <span
      data-part="row-action-text"
      data-test-id={testId}
      className={`relative inline-flex min-w-0 items-center border border-transparent ${wrap ? WRAP_CLASS : SINGLE_LINE_CLASS} ${TONE_CLASS[tone]}`}
    >
      <span className={wrap ? WRAP_LABEL_CLASS : BUTTON_LABEL_CLASS}>{children}</span>
    </span>
  );
}
