"use client";

/**
 * 一组边框相接的控件(antd `Space.Compact`):金额输入 + 币种下拉这类「一个标签、几个控件」的横排组合。
 *
 *   <FormField name="cost" label="运费">
 *     <CostControl />   // 内部:<FieldGroup><FieldInput …/><FieldSelect …/></FieldGroup>
 *   </FormField>
 *
 * 只有第一个成员接 `Field` / `FormField` 的连线(id、标签点击聚焦、aria-describedby、错误态);其余成员脱离该连线
 * —— 否则几个控件会写同一个 id。第一个成员须是 `Field*` 适配件(或自己调 `useFieldControl` 的控件);裸 antd 控件拿不到 Field 的 id,
 * 标签点不到它,请先 `withField(...)` 包一层。其余成员要有可访问名称请自带 `aria-label`。成员各自管自己的值,组本身没有值。
 * 禁用:成员跟随 antd `Form` 的 `disabled`,单个成员也可自己写 `disabled`。
 * 缺省铺满控件槽(`block`);尺寸给了就下发给全部成员(包括第一个成员的 Field 连线,组的 `size` 优先于 Field 的),否则跟随 Field;
 * 解析出的尺寸(含半高 `2xs`)对全部成员一致。
 */

import { Space } from "antd";
import { Children, isValidElement, useMemo, type ReactNode } from "react";

import type { ControlSize } from "../control-size";
import { ANTD_CONTROL_SIZE } from "../control-size-tokens";
import { FieldControlProvider, useFieldContext, type FieldControlContextValue } from "../primitives/field-context";
import { OwnControlSize } from "./field-half-height";
import { withFormFieldDefaultSpan } from "./form-field-traits";

export interface FieldGroupProps {
  /** 成员控件:`Field*` 适配件或任何 antd 输入类控件。 */
  children: ReactNode;
  size?: ControlSize;
  /** 铺满父级宽度;缺省 true。 */
  block?: boolean;
  className?: string;
  testId?: string;
  /** 组名;缺省取 Field 的标签。 */
  "aria-label"?: string;
}

/**
 * 每个成员包一层 Field 上下文:第一个成员拿组的 Field 连线(尺寸已按组解析),其余成员为「无 Field」,不再认领 id / aria。
 * 解析出的 EasyUI 尺寸另外下发给全部成员(`OwnControlSize`):antd 没有半高档,`Space.Compact` 只能下发 small,
 * 不下发的话 `2xs` 只落在第一个成员上,其余成员是 24px。成员自己写的 `size` 仍然优先。
 */
function bindMember(first: FieldControlContextValue | null, size: ControlSize | undefined): (child: ReactNode, index: number) => ReactNode {
  return (child, index) => {
    const key = isValidElement(child) && child.key !== null ? child.key : `member-${index}`;
    return (
      <FieldControlProvider key={key} value={index === 0 ? first : null}>
        <OwnControlSize size={size}>{child}</OwnControlSize>
      </FieldControlProvider>
    );
  };
}

/** 缺省 2 列,单列放得下时收成 1 列(同金额 + 单位这类组合的版面习惯)。 */
export const FieldGroup = /* @__PURE__ */ withFormFieldDefaultSpan(
  function FieldGroup({ children, size, block = true, className, testId, "aria-label": ariaLabel }: FieldGroupProps) {
    const field = useFieldContext();
    const resolved = size ?? field?.size;
    // 组自己给了 `size` 时覆盖 Field 的:否则第一个成员的显式 Field 尺寸会盖掉 Compact 下发的尺寸,成员高度不一致。
    const first = useMemo(() => (field && size ? { ...field, size } : field), [field, size]);
    const members = Children.toArray(children).map(bindMember(first, resolved));
    return (
      <Space.Compact
        block={block}
        size={resolved ? ANTD_CONTROL_SIZE[resolved] : undefined}
        className={className}
        role="group"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel ? undefined : field?.labelId}
        data-test-id={testId}
      >
        {members}
      </Space.Compact>
    );
  },
  2,
  { minSpan: 1 },
);
