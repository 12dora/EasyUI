"use client";

import { useMemo, type CSSProperties, type ReactNode } from "react";

import { useCardLayout } from "./card-context";
import { FieldErrorDisplayProvider, FieldLabelPlacementProvider } from "./field-context";
import { FormFooter, type FormFooterProps } from "./form-footer";
import { FormGridFrame, type FormGridGap } from "./form-grid-frame";
import { FormLayoutContext, type FieldLabelPlacement } from "./form-layout-context";
import { hasContent } from "./has-content";

export { useFormLayout, type FieldLabelPlacement } from "./form-layout-context";

export type FormLabelWidth = "sm" | "md" | "lg";

export interface FormLayoutProps {
  children: ReactNode;
  /** 区内 Field 的默认标签位置,默认 `top`;单个 Field 可用自身 prop 覆盖。 */
  labelPlacement?: FieldLabelPlacement;
  /** `start` 标签列宽:sm 6rem / md 8rem / lg 10rem,默认 md(8rem:6 个汉字 + 必填星号 + ?)。标签右对齐,单行截断。 */
  labelWidth?: FormLabelWidth;
  /** 行距与列距(同 FormGrid),缺省 `md`。 */
  gap?: FormGridGap;
  testId?: string;
  /** 追加到根节点。 */
  className?: string;
  /** 合并到根节点 style(在标签列宽变量之后,可覆盖 `--easy-form-label-width`)。 */
  style?: CSSProperties;
  /**
   * 表单操作(保存 / 取消按钮),排在字段栅格之后,装进 `FormFooter`(缺省吸底)。
   * 在 Card 内缺省 `placement="card"`(贴卡片边缘),否则 `page`。紧凑外壳(`CompactAppFrame`)里底栏在文档流中,
   * 吸底条自然停在底栏上方,不需要 `offsetBottom`。testId 为 `${testId}-footer`。
   * 没有可渲染内容(`false` / `null` / 空串 / 空数组)时整条不渲染,可直接写 `footer={canEdit && <Button/>}`。
   */
  footer?: ReactNode;
  /** 传给 `FormFooter` 的其余属性(`sticky` / `placement` / `align` / `offsetBottom` / `className`)。 */
  footerProps?: Omit<FormFooterProps, "children" | "testId">;
}

/** 标签列宽走 CSS 变量:Field 只读变量,不需要知道档位;宿主也能在局部改写。 */
export const FORM_LABEL_WIDTH: Record<FormLabelWidth, string> = {
  sm: "6rem",
  md: "8rem",
  lg: "10rem",
};

/** 字段栅格与操作条之间留一档 lg 间距(走「行距」偏好变量)。 */
const FOOTER_GAP = "mt-[var(--ui-gap-lg,20px)]";

function FormLayoutFooter({ footer, footerProps, testId }: Pick<FormLayoutProps, "footer" | "footerProps" | "testId">) {
  const card = useCardLayout();
  const { className, placement, ...rest } = footerProps ?? {};
  return (
    <FormFooter
      placement={placement ?? (card.inCard ? "card" : "page")}
      className={`${FOOTER_GAP} ${className ?? ""}`.trim()}
      testId={testId ? `${testId}-footer` : undefined}
      {...rest}
    >
      {footer}
    </FormFooter>
  );
}

/**
 * 表单骨架:字段栅格(与 FormGrid 同一套等宽列,见 `form-grid-frame.tsx`)+ 区内标签位置 + 可选吸底操作条。
 * 没有列数:列数由宽度决定,字段宽度只由各自的跨度(`span`)决定。`labelPlacement="start"` 的字段一律整行(字段宽包含标签列)。
 */
export function FormLayout({
  children,
  labelPlacement = "top",
  labelWidth = "md",
  gap = "md",
  testId,
  className,
  style: styleProp,
  footer,
  footerProps,
}: FormLayoutProps) {
  const style = { "--easy-form-label-width": FORM_LABEL_WIDTH[labelWidth], ...styleProp } as CSSProperties;
  const layout = useMemo(() => ({ labelPlacement }), [labelPlacement]);
  return (
    <FormLayoutContext.Provider value={layout}>
      {/* 就近生效:外层容器的标签位置覆盖(如 EditableTable 单元格的 hidden)与错误显示覆盖(RepeatableRows 行内)不穿过本表单。 */}
      <FieldLabelPlacementProvider value={null}>
        <FieldErrorDisplayProvider value={null}>
          <FormGridFrame
            part="form-layout"
            gap={gap}
            className={className}
            style={style}
            testId={testId}
            rootProps={{ "data-label-placement": labelPlacement, "data-label-width": labelWidth }}
            after={!hasContent(footer) ? null : <FormLayoutFooter footer={footer} footerProps={footerProps} testId={testId} />}
          >
            {children}
          </FormGridFrame>
        </FieldErrorDisplayProvider>
      </FieldLabelPlacementProvider>
    </FormLayoutContext.Provider>
  );
}
