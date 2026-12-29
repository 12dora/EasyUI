"use client";

import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";

import { FormGridScope, FormulaTermProvider, useFormGridCellProps, type FormulaTerm } from "./form-grid-frame";
import { FormulaRowTerm } from "./formula-row-term";

export interface FormulaRowProps {
  /** 相邻两项之间的算子字形(如 `["−", "="]`),个数 = 项数 − 1;多给的不画,少给的位置留空列。 */
  operators: readonly ReactNode[];
  /** 算式各项:每项一个 `Field` / `FormField`(带自己的标签,一项一个控件)。`hidden` 的 `FormField` 与 `null` / `false` 不占项;条件项写 `{show && …}`。 */
  children: ReactNode;
  /** 整组读屏名(如「毛重 − 皮重 = 净重」);给了才作为 `role="group"` 的名字。 */
  "aria-label"?: string;
  /** 根节点 `data-test-id`;算子为 `${testId}-op-<序号>`(0 起)。 */
  testId?: string;
}

/** 算式行的四条行轨道:标签(24px 标签带)/ 标签与控件的间距(随「行距」偏好)/ 控件 / 消息(提示、错误)。各项与算子共用。 */
const ROWS_CLASS = "grid-rows-[auto_var(--ui-field-gap,8px)_auto_auto]";

/** 每列一份不变的算式项上下文值(Provider 的 value 身份稳定,字段不因父组件重渲染而全部重渲染)。 */
const TERMS = new Map<number, FormulaTerm>();
function termAt(column: number): FormulaTerm {
  let term = TERMS.get(column);
  if (!term) {
    term = { column, Term: FormulaRowTerm };
    TERMS.set(column, term);
  }
  return term;
}

/**
 * 算式项:有效元素,且不是 `hidden` 的 `FormField`(只登记取值、不渲染)。`null` / `false` 本来就不算;
 * 渲染出来什么都没有的宿主组件识别不了 —— 条件项请写 `{show && <FormField …/>}`,不要让组件自己返回 null。
 */
function isTerm(child: ReturnType<typeof Children.toArray>[number]): child is ReactElement {
  return isValidElement<{ hidden?: unknown }>(child) && child.props.hidden !== true;
}

/** 列模板:项等分余宽(`minmax(0,1fr)`,手机宽度也排在一行),算子列按字形取窄宽。 */
function columnsTemplate(count: number): string {
  return Array.from({ length: count }, () => "minmax(0,1fr)").join(" auto ");
}

/**
 * 算式行:把几个字段排成一行,项与项之间画算子(`毛重 − 皮重 = 净重`)。
 * 结构对齐,不靠偏移:整行是一张栅格(列 = 项 / 算子交替,行 = 标签 / 间距 / 控件 / 消息),每个 `Field` 用 subgrid 落进同一组行轨道,
 * 所以各项的输入框在同一条控件轨道上、算子在这条轨道里垂直居中;某项报错只撑高消息轨道,不推动算子与邻项的输入框。
 * 在 `FormGrid` / `FormSection` 里是整行格子(不要给里面的字段写 `span`);里面的字段不再是栅格格子,标签一律在上。
 * 算子 `aria-hidden`,算式含义用 `aria-label` 交给读屏。
 */
export function FormulaRow({ operators, children, "aria-label": ariaLabel, testId }: FormulaRowProps) {
  const terms = Children.toArray(children).filter(isTerm);
  const { className: spanClass, ...cellData } = useFormGridCellProps("full");
  const classes = ["grid min-w-0 gap-x-2", ROWS_CLASS, spanClass].filter(Boolean).join(" ");
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={classes}
      style={{ gridTemplateColumns: columnsTemplate(Math.max(terms.length, 1)) }}
      data-part="formula-row"
      {...cellData}
      data-test-id={testId}
    >
      <FormGridScope value={false}>
        {terms.map((term, index) => (
          <Fragment key={term.key ?? index}>
            {index > 0 ? (
              <span
                aria-hidden="true"
                className="flex min-w-3 items-center justify-center text-body text-ink-soft"
                style={{ gridColumn: index * 2, gridRow: 3 }}
                data-part="formula-operator"
                data-test-id={testId ? `${testId}-op-${index - 1}` : undefined}
              >
                {operators[index - 1] ?? null}
              </span>
            ) : null}
            <FormulaTermProvider value={termAt(index * 2 + 1)}>{term}</FormulaTermProvider>
          </Fragment>
        ))}
      </FormGridScope>
    </div>
  );
}
