"use client";

import dayjs from "dayjs";
import type { ComponentProps, ReactNode } from "react";

import { FieldDatePicker } from "../antd/field-adapter-date";
import { FieldInput, FieldTextArea } from "../antd/field-adapter-input";
import { FieldInputNumber } from "../antd/field-adapter-number";
import { groupDigits } from "../antd/field-number-kind";
import { FieldSelect } from "../antd/field-adapter-select";
import { FieldSwitch } from "../antd/field-adapters-choice";
import { MINUS_SIGN } from "../format";
import { ControlText } from "../primitives/control-text";
import type { AiAssistantLabels } from "./ai-labels";
import { decimalText, displayValue, isEntity, isNumeric, numberOf } from "./ai-model";
import type { AiCellValue, AiEntityValue, AiField, AiFieldColumn, AiRenderEntity } from "./types";

export interface FieldControlProps {
  field: AiField | AiFieldColumn;
  value: AiCellValue | undefined;
  onChange: (value: AiCellValue) => void;
  renderEntity?: AiRenderEntity;
  labels: AiAssistantLabels;
  /** 表格单元格用小号。 */
  compact?: boolean;
  testId?: string;
}

const textOf = (value: AiCellValue | undefined): string => (typeof value === "string" || typeof value === "number" ? String(value) : "");

function dateOf(value: AiCellValue | undefined) {
  const parsed = typeof value === "string" && value ? dayjs(value) : null;
  return parsed?.isValid() ? parsed : null;
}

type FieldInputNumberProps = ComponentProps<typeof FieldInputNumber>;
type Renderer = (props: FieldControlProps & { size: "sm" | undefined }) => ReactNode;

/** 写了 `decimals` 时:按这个位数录入,显示不补 0;键入过程中保留原样。 */
function decimalProps({ kind, decimals }: AiField | AiFieldColumn): Partial<FieldInputNumberProps> {
  if (decimals === undefined) return {};
  return {
    precision: decimals,
    formatter: (value, { userTyping }) => {
      if (value === undefined || value === "") return "";
      // 输入框里的文字要能原样解析回数字:负号用连字符。
      return userTyping ? groupDigits(String(value)) : decimalText({ kind, decimals }, Number(value)).replace(MINUS_SIGN, "-");
    },
  };
}

const NUMBER: Renderer = ({ field, value, onChange, compact, size, testId }) => (
  <FieldInputNumber
    value={numberOf(value)}
    onChange={(next) => onChange(typeof next === "number" ? next : null)}
    kind={field.kind === "money" ? "money" : "quantity"}
    // 表格里单位写在表头,格内不重复。
    {...(compact ? { suffix: "" } : field.kind === "money" ? { currency: field.unit } : { unit: field.unit })}
    {...decimalProps(field)}
    controls={compact ? false : undefined}
    size={size}
    testId={testId}
  />
);

/** 各种类的控件;值一律受控,空值回 `null`。 */
const CONTROLS: Record<Exclude<AiField["kind"], "table">, Renderer> = {
  text: ({ value, onChange, size, testId }) => <FieldInput value={textOf(value)} onChange={(event) => onChange(event.target.value)} size={size} testId={testId} />,
  textarea: ({ value, onChange, size, testId }) => (
    <FieldTextArea value={textOf(value)} onChange={(event) => onChange(event.target.value)} autoSize={{ minRows: 2, maxRows: 6 }} size={size} testId={testId} />
  ),
  number: NUMBER,
  money: NUMBER,
  date: ({ value, onChange, size, testId }) => (
    <FieldDatePicker value={dateOf(value)} onChange={(next) => onChange(next ? next.format("YYYY-MM-DD") : null)} size={size} testId={testId} />
  ),
  select: ({ field, value, onChange, size, testId }) => (
    <FieldSelect
      value={textOf(value) || undefined}
      onChange={(next: string | undefined) => onChange(next ?? null)}
      options={(field.options ?? []).map((option) => ({ value: option.value, label: option.label }))}
      allowClear={!field.required}
      size={size}
      testId={testId}
    />
  ),
  entity: ({ field, value, onChange, renderEntity, size, testId }) => {
    const current: AiEntityValue | null = isEntity(value) ? value : null;
    if (renderEntity) return renderEntity(field, current, onChange, { label: field.label, size, testId });
    return <FieldInput value={current?.label ?? ""} readOnly size={size} testId={testId} />;
  },
  bool: ({ value, onChange, testId }) => <FieldSwitch checked={value === true} onChange={(next: boolean) => onChange(next)} testId={testId} />,
};

/** 只读:普通文字,可选中,长文字换行,与同行控件对齐。单位在表格里写在表头。 */
function ReadOnlyText({ field, value, labels, compact, testId }: FieldControlProps) {
  const shown = compact ? { ...field, unit: undefined } : field;
  return (
    <ControlText testId={testId} className={compact && isNumeric(field.kind) ? "justify-end" : ""}>
      <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{displayValue(shown, value, labels)}</span>
    </ControlText>
  );
}

/** 按字段种类取控件;放在 `Field` 里,标签、错误与读屏连线由 `Field` 提供。 */
export function FieldControl(props: FieldControlProps) {
  if (props.field.kind === "table") return null;
  if (props.field.readOnly) return <ReadOnlyText {...props} />;
  return CONTROLS[props.field.kind]({ ...props, size: props.compact ? "sm" : undefined });
}
