"use client";

import type { FormulaTermViewProps } from "./form-grid-frame";
import { ControlSlot, LabelExtras, MessageSlot, SrOnlyLabel, TopLabelRow, splitMessages } from "./field-views";

/**
 * 算式项根:单列,行轨道用 subgrid 与同行各项、算子共享。不支持 subgrid 的浏览器回落到同一组显式轨道
 * (标签带 1.5rem = 标签行 `h-6` / `--ui-field-gap` / 控件 / 消息,与 `FormulaRow` 根的轨道同一套):同尺寸控件照样落在同一高度,只有报错时不再共享消息行高。
 */
const FORMULA_TERM_CLASS =
  "grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[1.5rem_var(--ui-field-gap,8px)_auto_auto] supports-[grid-template-rows:subgrid]:grid-rows-subgrid";

/**
 * 算式行(`FormulaRow`)里的一项(Field 经算式项上下文交给它画):根节点占所给的列、跨算式行的 4 条行轨道(标签 / 标签与控件的间距 / 控件 / 消息),
 * 输入框落在同一条控件轨道上,算子在这条轨道里垂直居中;某一项出现错误只撑高消息轨道,不动同行的输入框与算子。
 * 标签一律在上(`hidden` 时只给读屏)。随 `FormulaRow` 的模块走,不进 Field 的首屏。
 */
export function FormulaRowTerm(props: FormulaTermViewProps) {
  const { label, help, info, labels, locale, required, className = "", testId, wiring, hiddenLabel, resolvedSize, formulaColumn } = props;
  const extras = <LabelExtras label={label} help={help} helpId={wiring.helpId} info={info} labels={labels} locale={locale} testId={testId} />;
  const hasExtras = Boolean(help || info);
  const { messages, slot } = splitMessages(props);
  const labelProps = { label, required, requiredText: wiring.requiredText, labelFor: wiring.labelFor, plain: wiring.labelPlain, labelId: wiring.context.labelId };
  return (
    <div
      className={`${FORMULA_TERM_CLASS} ${className}`}
      style={{ gridColumn: formulaColumn, gridRow: "1 / span 4" }}
      data-part="field"
      data-formula-term={formulaColumn}
      data-test-id={testId}
    >
      <div className="row-start-1 min-w-0">
        {hiddenLabel ? (
          <>
            <SrOnlyLabel {...labelProps} />
            {/* 标签只给读屏时,? / info 仍看得见:放在标签带里(同 FieldTop 的 hidden 版式不丢 extras) */}
            {hasExtras ? <span className="inline-flex h-6 items-center gap-1">{extras}</span> : null}
          </>
        ) : (
          <TopLabelRow {...labelProps} extras={extras} hasExtras={hasExtras} />
        )}
      </div>
      <ControlSlot size={resolvedSize} className=" row-start-3" {...slot}>
        {wiring.control}
      </ControlSlot>
      <MessageSlot {...messages} offsetClass="mt-1" slotClassName=" row-start-4" />
    </div>
  );
}
