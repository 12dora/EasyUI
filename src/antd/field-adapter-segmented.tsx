"use client";

/**
 * `FieldSegmented`:库的分段切换接入 antd `Form.Item`(约定见 `field-adapters-choice.tsx` 文件头)。
 * 单独成文件,`@easy-enterprise/ui/antd/field-segmented` 只加载分段切换,不连带开关与单选行组;`field-adapters-choice` 同名再导出。
 */

import type { Ref } from "react";

import { FORM_COLUMN_MIN_REM } from "../breakpoints";
import { standardControlSize, useStandardControlSize, type ControlSize, type StandardControlSize } from "../control-size";
import { useFieldContext } from "../primitives/field-context";
import type { FormGridSpan } from "../primitives/form-grid";
import { SegmentedToggle, type SegmentedToggleProps } from "../primitives/segmented-toggle";
import { useAntdFieldProps } from "./field-adapters";
import { FocusHandleScope, type FieldFocusHandle } from "./field-focus-handle";
import { useFormDisabled } from "./form-disabled";
import { DENSITY_SCALE, TYPE_SCALE } from "../tokens-base";
import { withFormFieldDefaultSpan } from "./form-field-traits";

export interface FieldSegmentedProps<T extends string> extends Omit<SegmentedToggleProps<T>, "value" | "onChange" | "size"> {
  /** `Form.Item` 注入;不给或不对应任何选项时没有选中项。 */
  readonly value?: T;
  /** `Form.Item` 注入。 */
  readonly onChange?: (value: T) => void;
  /** 缺省跟随 `ControlSizeProvider`(未设定为 md),与同一表单里的输入框同高。 */
  readonly size?: ControlSize;
  /** 焦点句柄(`form.focusField` / `scrollToField({ focus: true })` 聚焦到选中项)。 */
  readonly ref?: Ref<FieldFocusHandle>;
}

// group / tablist 不允许 aria-required(ARIA 1.2):只接 aria-describedby / aria-invalid,Form.Item 注入的 aria-required 落在 rest 里,SegmentedToggle 不写到 DOM;
// 必填改由 Field 标签里的读屏文字表达(登记 `ariaRequired: false`)。组根是 div,`<label for>` 关联不上:登记 `labelable: false`,
// 在 Field 里组名经 `aria-labelledby` 取 Field 标签(含读屏「必填」),优先于 `aria-label`。

export const FieldSegmented = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldSegmented<T extends string>({ value, onChange, size, disabled, id, ref, "aria-describedby": describedBy, "aria-invalid": invalid, ...rest }: FieldSegmentedProps<T>) {
  const resolvedSize = useStandardControlSize(size);
  const resolvedDisabled = useFormDisabled(disabled);
  const wired = useAntdFieldProps({ id, "aria-describedby": describedBy, "aria-invalid": invalid }, { labelable: false, ariaRequired: false });
  const fieldLabelId = useFieldContext()?.labelId;
  const labelledBy = rest["aria-labelledby"] ?? fieldLabelId;
  return (
    <FocusHandleScope handle={ref}>
      <SegmentedToggle
        {...rest}
        // 尚未取值:没有选项与之相等,不显示选中项(键盘 tab stop 落到第一个可用项)。
        value={value as T}
        onChange={(next) => onChange?.(next)}
        size={resolvedSize}
        disabled={resolvedDisabled}
        id={id ?? wired.id}
        aria-labelledby={labelledBy}
        aria-describedby={wired["aria-describedby"]}
        aria-invalid={wired["aria-invalid"]}
      />
    </FocusHandleScope>
  );
}, segmentedSpan);

/** 分段切换各尺寸档的选项字号与单侧内边距(px),与 SegmentedToggle 的 `text-caption px-2.5` / `text-body px-3` / `text-body-plus px-4` 一致。 */
const SEGMENTED_METRICS: Readonly<Record<StandardControlSize, { font: number; pad: number }>> = {
  sm: { font: TYPE_SCALE.caption.size, pad: 10 },
  md: { font: TYPE_SCALE.body.size, pad: 12 },
  lg: { font: TYPE_SCALE.bodyPlus.size, pad: 16 },
};

/** 估算分段切换的宽度(px):全角字 = 字号、其余 0.6 字号;每项两侧内边距,计数另加 4 + 每位 0.6 字号;轨道描边与内边距 6。 */
function segmentedWidth(options: ReadonlyArray<{ label?: unknown; count?: number }>, size: ControlSize): number {
  const { font, pad } = SEGMENTED_METRICS[standardControlSize(size)];
  const textWidth = (label: unknown) =>
    typeof label === "string" ? Array.from(label).reduce((sum, ch) => sum + (/[\u2E80-\uFFEF]/.test(ch) ? font : font * 0.6), 0) : 4 * font;
  const countWidth = (count: number | undefined) => (count === undefined ? 0 : 4 + String(count).length * font * 0.6);
  return options.reduce((sum, option) => sum + textWidth(option.label) + pad * 2 + countWidth(option.count), 6);
}

/** 按紧凑档几何(列最小宽 C、紧凑行距的 G = 4px,三档里最窄)算跨 1 / 2 列的宽度上限。 */
const SEGMENTED_TIERS: ReadonlyArray<readonly [FormGridSpan, number]> = ([1, 2] as const).map((span) => {
  const column = FORM_COLUMN_MIN_REM * 16;
  const gap = DENSITY_SCALE.compact.gapMd;
  return [span, span * column + (span - 1) * gap] as const;
});

/**
 * 分段切换的缺省跨度按选项估算(选项是静态的,不会像异步下拉那样跳档):按控件尺寸档(`size`,不写按 md)算宽度,
 * 放得进 1 列取 1,否则 2 列,再宽整行(紧凑档几何,最窄的情形);估算离上限不到 10% 时取更宽一档 —— 避免选项藏到横向滚动后面。
 * 由 `ControlSizeProvider` 继承到 lg 的宿主请显式写 `size` 或 `span`。
 */
function segmentedSpan(props: { options?: ReadonlyArray<{ label?: unknown; count?: number }>; size?: ControlSize }): FormGridSpan {
  const width = segmentedWidth(props.options ?? [], props.size ?? "md");
  return SEGMENTED_TIERS.find(([, max]) => width <= max * 0.9)?.[0] ?? "full";
}
