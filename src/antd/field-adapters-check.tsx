"use client";

/**
 * 勾选类控件接入 `FormField` / `Field`:单个布尔 `FieldCheckbox`、多选 `FieldCheckboxGroup`。外观就是库的 `Checkbox`(不另造第二套)。
 *
 *   <FormField name="agree" rules={[{ validator: mustBeTrue }]}>
 *     <FieldCheckbox label="我已阅读并同意" />
 *   </FormField>
 *   <FormField name="channels" label="通知渠道">
 *     <FieldCheckboxGroup options={[{ value: "mail", label: "邮件" }, { value: "sms", label: "短信" }]} />
 *   </FormField>
 *
 * - 版式:勾选框自己带 `label` 文字、`FormField` 没有 `label` 时(上例 `agree`),整格就是这一行勾选框(栅格里不占整行时仍留一行空标签带,
 *   勾选框与同行输入框在同一条中线;`span="full"` 的整行确认不留空带,紧贴上一个字段);缺省 1 列(带不带文字都一样);`FieldCheckboxGroup` 缺省 `full`。
 * - 取值:`FieldCheckbox` 的值在 `checked` 上(`onChange(checked: boolean)`),`FormField` 认这个标记自动按 `checked` 注入,
 *   **不要**写 `valuePropName`;直接放进 antd `Form.Item` 时才需要自己写 `valuePropName="checked"`。
 *   `FieldCheckboxGroup` 的值是选中项 `value` 的数组(`onChange(values)`,按选项顺序)。尚未取值时都视为未勾选。
 * - 禁用:自身 `disabled` 优先,否则跟随 antd `Form disabled` / `ConfigProvider componentDisabled`;选项另可单独 `disabled`。
 * - 错误态与连线:Field 的 id / aria-describedby / aria-invalid 落到控件(出错时勾选框描红边)。`FieldCheckbox` 另写 aria-required;
 *   `role="group"` 不允许 aria-required(星号又对读屏隐藏):多选组向 Field 登记 `ariaRequired: false`,必填时 Field 在标签里补一段
 *   读屏可见的「必填」/ "required",组名经 `aria-labelledby` 读到它。
 * - 多选组是真正的分组:`role="group"`,名字取 Field 标签(`aria-labelledby`),没有标签时用 `aria-label` / 文案 `group`。
 *   组根是 div,不是可被 `<label for>` 关联的控件:它向 Field 登记 `labelable: false`,Field 把标签画成纯文字(无 `for`),名字只走 `aria-labelledby`。
 * - 焦点句柄:`form.focusField` / `scrollToField({ focus: true })` 聚焦到第一个已勾选项,没有时第一个可用项。
 */

import { useId, type ReactNode, type Ref } from "react";

import type { UiLocale } from "../label-locale";
import { Checkbox, type CheckboxProps } from "../primitives/checkbox";
import { useFieldControl } from "../primitives/field-context";
import { partId } from "../primitives/test-id";
import { useDefaultLabels } from "../use-default-labels";
import { useAntdFieldProps } from "./field-adapters";
import { useFormDisabled } from "./form-disabled";
import { FIELD_CHECKBOX_GROUP_LABEL_CATALOG, type FieldCheckboxGroupLabels } from "./field-adapters-check-labels";
import { FocusHandleScope, type FieldFocusHandle } from "./field-focus-handle";
import { withFormFieldDefaultSpan, withFormFieldValueProp } from "./form-field-traits";

/** 出错时勾选框的描边(与 Field 错误文字同一信号色);聚焦环仍压过它。 */
const INVALID_BOX_CLASS = "outline outline-2 outline-offset-2 outline-[rgb(var(--signal))]";

function boxClass(extra: string | undefined, invalid: boolean): string | undefined {
  const joined = [extra, invalid ? INVALID_BOX_CLASS : ""].filter(Boolean).join(" ");
  return joined || undefined;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export type FieldCheckboxProps = DistributiveOmit<CheckboxProps, "checked" | "defaultChecked" | "onChange" | "value" | "type"> & {
  /** 勾选状态;`FormField` 注入。 */
  checked?: boolean;
  /** `FormField` 注入。 */
  onChange?: (checked: boolean) => void;
  ref?: Ref<HTMLInputElement>;
};

/** 单个布尔勾选框(`label` / `help` 沿用 `Checkbox`)。`FormField` 自动按 `checked` 注入。 */
export const FieldCheckbox = /* @__PURE__ */ withFormFieldValueProp(/* @__PURE__ */ withFormFieldDefaultSpan(function FieldCheckbox({
  checked,
  onChange,
  disabled,
  id,
  className,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  "aria-required": required,
  ...rest
}: FieldCheckboxProps) {
  const resolvedDisabled = useFormDisabled(disabled);
  const wired = useAntdFieldProps({ id, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required });
  return (
    <Checkbox
      {...rest}
      id={id ?? wired.id}
      className={boxClass(className, Boolean(wired["aria-invalid"]))}
      aria-describedby={wired["aria-describedby"]}
      aria-invalid={wired["aria-invalid"]}
      aria-required={wired["aria-required"]}
      checked={checked ?? false}
      disabled={resolvedDisabled}
      onChange={(event) => onChange?.(event.target.checked)}
    />
  );
}, 1), "checked");

export interface FieldCheckboxOption {
  readonly value: string;
  readonly label: ReactNode;
  readonly disabled?: boolean;
}

export interface FieldCheckboxGroupProps {
  readonly options: readonly FieldCheckboxOption[];
  /** 选中项的 `value`;`FormField` 注入,不给视为都未勾选。 */
  readonly value?: readonly string[] | null;
  /** `FormField` 注入;结果按选项顺序,值不在 `options` 里的已选项保留在末尾。 */
  readonly onChange?: (values: string[]) => void;
  /** 整组禁用;缺省跟随 antd Form。 */
  readonly disabled?: boolean;
  /** `vertical`(缺省)逐行排列;`horizontal` 并排换行。 */
  readonly layout?: "vertical" | "horizontal";
  /** 落到组根(`FormField` 注入,校验失败滚动定位)。 */
  readonly id?: string;
  readonly "aria-describedby"?: string;
  readonly "aria-invalid"?: boolean | "true" | "false";
  /** 组的读屏名;优先于 `aria-labelledby` 与 Field 标签。 */
  readonly "aria-label"?: string;
  readonly "aria-labelledby"?: string;
  readonly labels?: Partial<FieldCheckboxGroupLabels>;
  /** 文案语言,缺省跟随 UiLocaleProvider。 */
  readonly locale?: UiLocale;
  readonly className?: string;
  /** 组的 data-test-id;每个勾选框为 `${testId}-${value}`。 */
  readonly testId?: string;
  /** 焦点句柄。 */
  readonly ref?: Ref<FieldFocusHandle>;
}

/** 勾选 / 取消勾选 `value`:按选项顺序输出,不在选项里的已选项留在末尾。 */
function toggled(options: readonly FieldCheckboxOption[], current: readonly string[], value: string, checked: boolean): string[] {
  const next = new Set(current);
  if (checked) next.add(value);
  else next.delete(value);
  const known = new Set(options.map((option) => option.value));
  return [...options.map((option) => option.value).filter((v) => next.has(v)), ...[...next].filter((v) => !known.has(v))];
}

const LAYOUT_CLASS = {
  vertical: "flex flex-col gap-1",
  horizontal: "flex flex-wrap gap-x-4 gap-y-1",
} as const;

function groupName(own: { label?: string; labelledBy?: string }, fieldLabelId: string | undefined, fallback: string) {
  if (own.label) return { "aria-label": own.label };
  const labelledBy = own.labelledBy ?? fieldLabelId;
  return labelledBy ? { "aria-labelledby": labelledBy } : { "aria-label": fallback };
}

/** 选项值 / useId 里不能进 DOM id 与选择器的字符(同 FormField 的 useControlId)。 */
const UNSAFE_ID_CHARS = /[^\w-]/g;

/** 多选勾选组:`value` 为字符串数组。 */
export const FieldCheckboxGroup = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldCheckboxGroup({
  options,
  value,
  onChange,
  disabled,
  layout = "vertical",
  id,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  "aria-label": ariaLabel,
  "aria-labelledby": labelledBy,
  labels,
  locale,
  className = "",
  testId,
  ref,
}: FieldCheckboxGroupProps) {
  const text = useDefaultLabels(FIELD_CHECKBOX_GROUP_LABEL_CATALOG, labels, locale);
  const resolvedDisabled = useFormDisabled(disabled);
  const wired = useFieldControl({ id, "aria-describedby": describedBy, "aria-invalid": invalid }, { labelable: false, ariaRequired: false });
  const selected = value ?? [];
  const isInvalid = wired.invalid;
  // 每个选项有稳定 id(不依赖 testId):`${组 id}-${值}`;不在 Field 里、组没有 id 时用生成值。
  const fallbackId = useId().replace(UNSAFE_ID_CHARS, "");
  const groupId = wired.id ?? fallbackId;
  return (
    <FocusHandleScope handle={ref}>
      <div
        role="group"
        id={groupId}
        {...groupName({ label: ariaLabel, labelledBy }, wired.labelId, text.group)}
        aria-describedby={wired.describedBy}
        aria-invalid={wired.invalid || undefined}
        aria-disabled={resolvedDisabled || undefined}
        className={`${LAYOUT_CLASS[layout]} ${className}`.trim()}
        data-test-id={testId}
      >
        {options.map((option) => (
          <Checkbox
            key={option.value}
            label={option.label}
            checked={selected.includes(option.value)}
            disabled={resolvedDisabled || option.disabled}
            className={boxClass(undefined, isInvalid)}
            onChange={(event) => onChange?.(toggled(options, selected, option.value, event.target.checked))}
            id={`${groupId}-${String(option.value).replace(UNSAFE_ID_CHARS, "")}`}
            testId={partId(testId, option.value)}
          />
        ))}
      </div>
    </FocusHandleScope>
  );
}, "full");
