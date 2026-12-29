import { Children, type ReactNode } from "react";

import { BUTTON_LABEL_CLASS, type ButtonVariant } from "./button-classes";
import type { InlineAction } from "./inline-actions";

/** 转圈的盒子(1em 见方、不收缩):`busy` 按钮的转圈与测宽副本的占位共用,进行中按钮的宽度与实测一致。 */
export const SPINNER_BOX_CLASS = "inline-block size-[1em] shrink-0";

/** 测宽用的转圈占位:与 `busy` 按钮的转圈同一盒子,不动画、不带 `data-part="spinner"`。 */
export function ButtonSpinnerBox() {
  return <span aria-hidden="true" className={SPINNER_BOX_CLASS} data-part="spinner-box" />;
}

/**
 * 文字段(相邻的字符串 / 数字)包进 `data-part="button-label"` 的盒:按钮是 inline-flex,匿名文字节点上省略不生效。
 * 图标等元素原样;纯空白不包(flex 里本来就不渲染)。只有 `Button` 与行内动作的测宽副本(`inline-actions`)用它,
 * 所以不放进到处被引用的 `button-classes`;容器的 12em 封顶对两者同样生效。
 */
export function buttonLabelChildren(children: ReactNode): ReactNode[] {
  const out: ReactNode[] = [];
  let run = "";
  const flush = () => {
    if (run.trim()) {
      out.push(
        <span key={`label-${out.length}`} data-part="button-label" className={BUTTON_LABEL_CLASS}>
          {run}
        </span>,
      );
    } else if (run) out.push(run);
    run = "";
  };
  for (const item of Children.toArray(children)) {
    if (typeof item === "string" || typeof item === "number") run += String(item);
    else {
      flush();
      out.push(item);
    }
  }
  flush();
  return out;
}

/**
 * 动作项 → 按钮变体(唯一规则;行内动作的真按钮、测宽副本与标题带动作槽的占位共用):`danger` 优先 → `ghost-danger`;
 * 标题带的 `outline` → 描边;其余(含全部行动作)→ 文字链接。没有填充主按钮这一档。
 */
export function inlineActionButtonVariant(item: Pick<InlineAction, "danger" | "variant">): ButtonVariant {
  if (item.danger) return "ghost-danger";
  return item.variant === "outline" ? "outline" : "link";
}
