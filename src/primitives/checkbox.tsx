"use client";

import type { UiLocale } from "../label-locale";
import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

import { useStandardControlSize, type StandardControlSize } from "../control-size";
import { CONTROL_SIZE_MIN_HEIGHT_CLASS } from "../control-size-tokens";
import { joinIds, useHelpId } from "./control-help-id";
import { useFieldContext } from "./field-context";
import { LazyFieldHelp } from "./lazy-field-help";
import type { FieldLabels } from "./field-labels";

interface CheckboxBaseProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  /** 文案逐键覆盖(? 按钮读屏名)。 */
  labels?: Partial<FieldLabels>;
  /** 文案语言,缺省跟随 UiLocaleProvider。 */
  locale?: UiLocale;
  wrapperClassName?: string;
  /** 勾选框为 `data-test-id`;`help` 的 ? 为 `${testId}-help`,浮层为 `${testId}-help-content`。 */
  testId?: string;
}

interface LabelledCheckboxProps {
  /** Visible text rendered beside the box. When set, the input is wrapped in a
   *  <label> so the text becomes the accessible name. Omit it when the control
   *  is captioned elsewhere (e.g. a <Field label htmlFor>) and pass an id instead. */
  label: ReactNode;
  /**
   * 勾选项说明:`label` 后渲染 ?(与 Field `help` 同一浮层与无障碍接线,浮层代码仅在给了 `help` 时按需加载),正文挂到勾选框的
   * aria-describedby;? 的读屏名为「说明：<label>」,不与勾选框同名。只能与 `label` 同给(类型上强制)。
   */
  help?: ReactNode;
  /** 说明正文节点的 id(缺省自动生成 `${id}-check-help`);宿主另有控件要引用同一说明时传入。 */
  descriptionId?: string;
}

interface UnlabelledCheckboxProps {
  label?: undefined;
  /** 没有 `label` 时 ? 无处可放,也无从命名:类型上禁止。 */
  help?: never;
  descriptionId?: never;
}

export type CheckboxProps = CheckboxBaseProps & (LabelledCheckboxProps | UnlabelledCheckboxProps);

const boxClass =
  "easy-hit size-4 shrink-0 justify-self-start rounded-sm accent-[rgb(var(--action))] transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))]/50 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

/** 行外观(高度、字号)可被 `wrapperClassName` 覆盖;有 `help` 时落在外层,`<label>` 只管点击区与禁用态。 */
const ROW_CLASS = "inline-flex items-center justify-self-start text-body text-ink";

/**
 * 行最小高 = 当前控件尺寸(所在 Field 的 `size` → ControlSizeProvider → md:24 / 32 / 40px),与同尺寸输入框同高;
 * `wrapperClassName` 自带 `min-h-*` 时让位(同一属性的两个工具类谁赢取决于生成顺序,不能靠后写覆盖)。
 */
function rowClass(wrapperClassName: string, size: StandardControlSize): string {
  return /(^|\s)min-h-/.test(wrapperClassName) ? ROW_CLASS : `${ROW_CLASS} ${CONTROL_SIZE_MIN_HEIGHT_CLASS[size]}`;
}

/** <label> 只管指针;禁用的淡化只落一次:勾选框自己 `disabled:opacity-50`,文字由 `TEXT_DISABLED` 淡化(不在外层再叠一层透明度)。 */
function stateClass(disabled: boolean | undefined): string {
  return disabled ? "cursor-not-allowed" : "cursor-pointer";
}

const TEXT_DISABLED = "opacity-50";

function CheckboxText({ disabled, children }: { disabled?: boolean; children: ReactNode }) {
  return <span className={disabled ? TEXT_DISABLED : undefined}>{children}</span>;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, help, descriptionId, labels, locale, testId, className = "", wrapperClassName = "", disabled, "aria-describedby": describedBy, ...rest },
  ref,
) {
  const helpId = useHelpId(Boolean(help) && label !== undefined, descriptionId, rest.id, "check-help");
  const size = useStandardControlSize(useFieldContext()?.size);
  // testId 跟在 rest 之后展开:同时给了 `data-test-id` 时 testId 优先(与 Input 等一致)。
  const testIdAttr = testId === undefined ? {} : { "data-test-id": testId };
  const input = (
    <input
      ref={ref}
      type="checkbox"
      disabled={disabled}
      className={`${boxClass} ${className}`}
      aria-describedby={joinIds(helpId, describedBy)}
      {...rest}
      {...testIdAttr}
    />
  );
  if (label === undefined) return input;
  if (!helpId) {
    return (
      <label className={`${rowClass(wrapperClassName, size)} gap-2 ${stateClass(disabled)} ${wrapperClassName}`}>
        {input}
        <CheckboxText disabled={disabled}>{label}</CheckboxText>
      </label>
    );
  }
  // ? 在 <label> 外:点它不切换勾选,它的读屏名也不并进勾选框的名字。
  return (
    <span className={`${rowClass(wrapperClassName, size)} gap-1.5 ${wrapperClassName}`} data-part="checkbox">
      <label className={`inline-flex items-center gap-2 ${stateClass(disabled)}`}>
        {input}
        <CheckboxText disabled={disabled}>{label}</CheckboxText>
      </label>
      <LazyFieldHelp label={label} descriptionId={helpId} labels={labels} locale={locale} testId={testId ? `${testId}-help` : undefined}>
        {help}
      </LazyFieldHelp>
    </span>
  );
});
