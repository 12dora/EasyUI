"use client";

import type { SelectProps } from "antd";
import type { ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { PENDING_LABEL_LABEL_CATALOG, type PendingLabelLabels } from "../primitives/pending-label-labels";
import { useDefaultLabels } from "../use-default-labels";
import { selectLabelText } from "./select-label-text";

type LabelRender = NonNullable<SelectProps["labelRender"]>;
type SelectValue = Parameters<LabelRender>[0]["value"];

export interface PendingLabelRenderOptions {
  /**
   * 按值取名字;返回 `undefined` / `null` 时退回 antd 选项自带的 label;两者都没有才算还没到。
   * 传了 resolve 时,与 value 相同的 label 视为 antd 找不到选项的回落(不是名字);
   * 不传时选项 label 就是名字,与 value 相同也照常显示(币种 / 单位等以键为名的列表)。
   * 只有字符串 / 数字算名字(见 `selectLabelText`)。
   */
  resolve?: (value: SelectValue) => string | null | undefined;
  /** 名字没到时显示的文字;缺省取 `PENDING_LABEL_LABEL_CATALOG`(加载中 / Loading)。 */
  labels?: Partial<PendingLabelLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
}

/** antd 找不到选项时 label 回落为 value 本身:有 resolve 时那不是名字;没有 resolve 时选项 label 就是唯一来源。 */
function optionName(label: ReactNode, value: SelectValue, strict: boolean): ReactNode {
  if (label === undefined || label === null) return null;
  return strict && label === value ? null : label;
}

/**
 * 给 antd `Select labelRender` 用的 hook:回纯文本 —— 名字,或名字没到时的「加载中」;绝不显示原始 id
 * (输入框、`title` 与 rc-select 的读屏播报区都一样,原因见 `selectLabelText`)。
 * 是 hook 才能让「加载中」跟随 `UiLocaleProvider`;在组件顶层调用,不要写进 JSX 属性里。
 *
 * ```tsx
 * const labelRender = usePendingLabelRender({ resolve: (v) => names.get(String(v)) });
 * <Select value={id} options={options} labelRender={labelRender} />
 * ```
 */
export function usePendingLabelRender({ resolve, labels, locale }: PendingLabelRenderOptions = {}): LabelRender {
  const { loading } = useDefaultLabels(PENDING_LABEL_LABEL_CATALOG, labels, locale);
  return function renderPendingLabel({ label, value }) {
    return selectLabelText(resolve?.(value) ?? optionName(label, value, resolve !== undefined), loading);
  };
}
