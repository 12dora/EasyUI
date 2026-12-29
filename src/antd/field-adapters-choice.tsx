"use client";

/**
 * 库自己的选择控件(SegmentedToggle / Switch / ChoiceList)接入 antd `Form.Item`:
 *
 *   <Form.Item name="direction" label="方向">
 *     <FieldSegmented aria-label="方向" options={DIRECTIONS} block />
 *   </Form.Item>
 *   <Form.Item name="enabled" label="启用">
 *     <FieldSwitch />
 *   </Form.Item>
 *
 * - 取值:`Form.Item` 注入的 `value` + `onChange`(`FieldSwitch` 同时认 `checked`,与 antd Switch 一样不必写
 *   `valuePropName="checked"`);两者都可以不给(尚未取值:分段没有选中项、开关为关)。
 * - 版式:保存型的是/否项 = `FormField label` + 不带文字的 `FieldSwitch`:开关在与输入框同高的控件槽里垂直居中,右侧缺省不跟状态文字
 *   (`showState` 才显示「开启 / 关闭」,`labels.switchOn` / `switchOff` 覆盖)。开关自己带 `label` 文字时(`FormField` 不写标签),
 *   整格就是这一行(不占整行时留空标签带与同行对齐,`span="full"` 不留)。缺省 1 列(带不带文字都一样)。立即生效的开关列表用 `ToggleGrid`,不放在表单里。
 * - 禁用:自身 `disabled` 优先,否则跟随 antd `Form disabled` / `ConfigProvider componentDisabled`。
 * - 外观不变:仍是库的分段切换与开关;`FieldSegmented block` 撑满一行与输入框同宽,尺寸缺省跟随
 *   `ControlSizeProvider`(未设定为 md,与同一表单里的 antd 控件同高)。
 * - `id`:`Form.Item` / 库 `Field` 给的 id 落到控件根节点(校验失败滚动定位、label 关联);
 *   都从 `Form.Item` / 库 `Field` 取 aria-describedby / aria-invalid(校验失败时分段轨道描边转红);
 *   aria-required 写在开关与 ChoiceList 的 radiogroup 上;分段切换(group / tablist 不允许该属性)向 Field 登记 `ariaRequired: false`,
 *   必填时 Field 在标签里补读屏可见的「必填」。
 * - 缺省跨度:`FieldSegmented` 按选项宽度 1 / 2 列或整行、`FieldChoiceList` `full`(行组 / 网格分列)、开关 1。
 */

import type { Ref } from "react";

import { ChoiceList, type ChoiceListProps } from "../primitives/choice-list";
import { FIELD_LABEL_CATALOG } from "../primitives/field-labels";
import { Switch, type SwitchProps } from "../primitives/switch";
import { useAntdFieldProps } from "./field-adapters";
import { FocusHandleScope, type FieldFocusHandle } from "./field-focus-handle";
import { useFormDisabled } from "./form-disabled";
import { useDefaultLabels } from "../use-default-labels";
import { withFormFieldDefaultSpan } from "./form-field-traits";

export { FieldSegmented, type FieldSegmentedProps } from "./field-adapter-segmented";

export interface FieldSwitchProps extends Omit<SwitchProps, "checked" | "onChange" | "value" | "stateLabels"> {
  /** 开关右侧显示状态文字(缺省 false:开关旁已有字段标签 / 文字时不再重复「开启 / 关闭」;要显示给 true,文案见 `labels.switchOn` / `switchOff`)。 */
  showState?: boolean;
  /** 开关状态;`Form.Item` 用 `valuePropName="checked"` 时注入到这里。 */
  checked?: boolean;
  /** `Form.Item` 缺省注入的值(与 `checked` 同义,`checked` 优先)。 */
  value?: boolean;
  /** `Form.Item` 注入。 */
  onChange?: (checked: boolean) => void;
}

export const FieldSwitch = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldSwitch({ checked, value, onChange, disabled, showState = false, labels, locale, id, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required, ...rest }: FieldSwitchProps) {
  const text = useDefaultLabels(FIELD_LABEL_CATALOG, labels, locale);
  const resolvedDisabled = useFormDisabled(disabled);
  const wired = useAntdFieldProps({ id, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required });
  return (
    <Switch
      {...rest}
      id={id ?? wired.id}
      aria-describedby={wired["aria-describedby"]}
      aria-invalid={wired["aria-invalid"]}
      aria-required={wired["aria-required"]}
      checked={checked ?? value ?? false}
      onChange={(next) => onChange?.(next)}
      disabled={resolvedDisabled}
      labels={labels}
      locale={locale}
      stateLabels={showState ? { on: text.switchOn, off: text.switchOff } : undefined}
    />
  );
}, 1);

export interface FieldChoiceListProps extends ChoiceListProps {
  /** 焦点句柄(`form.focusField` / `scrollToField({ focus: true })` 聚焦到选中行)。 */
  ref?: Ref<FieldFocusHandle>;
}

/** 单选行组接入 `Form.Item`:尚未取值时没有选中项;禁用跟随 antd Form。radiogroup 允许 aria-required:Field 的必填落到组上。 */
export const FieldChoiceList = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldChoiceList({ value, onChange, disabled, id, ref, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required, ...rest }: FieldChoiceListProps) {
  const resolvedDisabled = useFormDisabled(disabled);
  const wired = useAntdFieldProps({ id, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required });
  return (
    <FocusHandleScope handle={ref}>
      <ChoiceList
        {...rest}
        value={value ?? null}
        onChange={onChange}
        disabled={resolvedDisabled}
        id={id ?? wired.id}
        aria-describedby={wired["aria-describedby"]}
        aria-invalid={wired["aria-invalid"]}
        aria-required={wired["aria-required"]}
      />
    </FocusHandleScope>
  );
}, "full");
