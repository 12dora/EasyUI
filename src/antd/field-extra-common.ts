import type { ControlSize } from "../control-size";
import { useAntdFieldProps, type AntdFieldOwnProps, type AntdFieldProps } from "./field-adapters";

/** `FieldCascader` / `FieldMentions` / `FieldTimeRangePicker` 共有的 props:Field 连线 + 尺寸 + 禁用。 */
export interface FieldExtraOwnProps extends Omit<AntdFieldOwnProps, "id" | "size"> {
  /** 缺省取所在 Field / `FormField` 的控件 id。 */
  id?: string;
  /** 缺省跟随 Field / `ControlSizeProvider`。 */
  size?: ControlSize;
  /** 缺省跟随 antd `Form` / `ConfigProvider` 的禁用;只有为 true 才下发给控件。 */
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

/** 要展开到 antd 控件上的连线结果:`disabled` 只在为 true 时存在,Form 的 `disabled` 才不被覆盖。 */
export type FieldExtraWiring = AntdFieldProps & { disabled?: true };

/**
 * 连线:id / aria / 错误态 / 尺寸 / `data-test-id`(`testId` 转出,`anchored` 时不写根上,由调用方落到子元素)。
 * 结果必含最终 id(自带的优先)。
 */
export function useFieldExtraProps(own: FieldExtraOwnProps, anchored = false): FieldExtraWiring {
  const { id, size, status, testId, disabled } = own;
  const wired = useAntdFieldProps({
    id,
    size,
    status,
    testId: anchored ? undefined : testId,
    "data-test-id": own["data-test-id"],
    "aria-describedby": own["aria-describedby"],
    "aria-invalid": own["aria-invalid"],
    "aria-required": own["aria-required"],
  });
  return { ...wired, id: id ?? wired.id, disabled: disabled ? true : undefined };
}
