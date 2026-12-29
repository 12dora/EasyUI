"use client";

/**
 * Field → 控件的连线上下文。
 *
 * `Field` 把控件 id、提示 / 错误节点 id、错误态、必填与尺寸放进上下文;任何控件(原生 Input /
 * Select / Textarea、EntityPicker、`@easy-enterprise/ui/antd` 的 FieldInput 等适配件、宿主自写控件)
 * 调 `useFieldControl(自身 props)` 取回合并后的结果,不再靠 Field 克隆直接子元素或给组件挂静态标记。
 *
 * 控件放在 Field 里的任意层级都能连上;组合控件里有多个输入框时,用 `<FieldControlProvider value={null}>`
 * 包住不该接管 id 的那几个,避免重复 id。
 */

import { createContext, useContext, useEffect, useLayoutEffect } from "react";

import { useControlSize, type ControlSize } from "../control-size";
import type { FieldLabelPlacement } from "./form-layout-context";

export interface FieldControlContextValue {
  /** 控件 id:Field 的 htmlFor → 直接子元素自带 id → 生成值。控件自带 id 时以控件为准。 */
  id: string;
  /** 提示 / 错误节点 id(空格分隔);无则 undefined。 */
  describedBy?: string;
  invalid: boolean;
  required: boolean;
  /** 标签元素 id(Field 有 label 时);不可被 `<label for>` 关联的控件(contenteditable、role=combobox 的 div)用 aria-labelledby 指向它。 */
  labelId?: string;
  /** Field 显式给的尺寸;未给时为 undefined,控件再按 ControlSizeProvider → md 解析。 */
  size?: ControlSize;
  /** 控件挂载时登记实际使用的 id,Field 据此把 `<label htmlFor>` 指过去;返回注销函数。先登记的在前,它卸载后由下一个顶上。 */
  claim?: (id: string, options?: FieldClaimOptions) => () => void;
}

/** 登记选项。 */
export interface FieldClaimOptions {
  /**
   * 控件能否被 `<label for>` 关联。缺省 true;`role="group"` 这类容器控件传 false:
   * Field 不再给标签写 `for`、改画成纯文字标签(名字走 `aria-labelledby` 指向 `labelId`)。
   */
  labelable?: boolean;
  /**
   * 控件根能否写 `aria-required`。缺省 true;`role="group"` / `tablist` 这类 ARIA 不允许该属性的容器控件传 false:
   * Field 必填时在标签里补一段读屏可见的「必填」/ "required"(星号对读屏隐藏),组名经 `aria-labelledby` 读到它。
   */
  ariaRequired?: boolean;
}

const FieldControlContext = createContext<FieldControlContextValue | null>(null);

/** Field 内部使用;传 `value={null}` 可切断连线(组合控件里的次要输入框)。 */
export const FieldControlProvider = FieldControlContext.Provider;

/** 原始上下文:不在 Field 内为 null。适配件用它判断 Field 是否显式给了尺寸。 */
export function useFieldContext(): FieldControlContextValue | null {
  return useContext(FieldControlContext);
}

/**
 * 区内 Field 的标签位置覆盖:比 Field 自身的 `labelPlacement` 弱;区内再嵌的 FormLayout 与浮层(LayerBoundary:
 * Dialog / SlideOver / Popover…)把它重置为不覆盖 —— 就近生效,不穿进区内的表单与弹窗。
 * 容器用它让宿主写的 Field / FormField 自动换版式(如 EditableTable 的单元格给 `"hidden"`);`null` = 不覆盖。
 */
const FieldLabelPlacementContext = createContext<FieldLabelPlacement | null>(null);

export const FieldLabelPlacementProvider = FieldLabelPlacementContext.Provider;

export function useFieldLabelPlacementOverride(): FieldLabelPlacement | null {
  return useContext(FieldLabelPlacementContext);
}

/**
 * Field 错误(连同提示 / 说明)的显示方式:`inline` = 控件下方一行字(表单栅格);`tooltip` = 不占版面,控件红框 + 悬停 / 聚焦控件时浮出原文,
 * 读屏仍经 aria-describedby 读到(明细表格单元格、条件行这类一行一排的紧凑编辑区)。
 */
export type FieldErrorDisplay = "inline" | "tooltip";

/**
 * 区内**没有可见标签**的 Field 的错误显示方式:比 Field 自身的 `errorDisplay` 弱;`null` = 不覆盖(按 `inline`)。
 * 紧凑行编辑区给 `"tooltip"`:EditableTable 表格形态的单元格(与标签 `hidden` 一起给)、RepeatableRows 的行内排版。
 * 区外的字段(含单独 `labelPlacement="hidden"` 的)一律 `inline`。不对外导出:宿主的紧凑区用这两个组件。
 * 与标签位置覆盖同样就近生效:区内再嵌的 FormLayout 与浮层(LayerBoundary)把它重置为不覆盖。
 */
const FieldErrorDisplayContext = createContext<FieldErrorDisplay | null>(null);

export const FieldErrorDisplayProvider = FieldErrorDisplayContext.Provider;

export function useFieldErrorDisplayOverride(): FieldErrorDisplay | null {
  return useContext(FieldErrorDisplayContext);
}

type AriaBool = boolean | "true" | "false";

/** 控件自身已有的 props;自身值优先,Field 只补缺(错误 / 必填为「或」关系)。 */
export interface FieldControlOwnProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: AriaBool | "grammar" | "spelling";
  "aria-required"?: AriaBool;
  size?: ControlSize;
}

export interface FieldControlState {
  id?: string;
  /** 所在 Field 的标签 id;不在 Field 内或无标签时为 undefined。 */
  labelId?: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
  /** 已解析:自身 size → Field size → ControlSizeProvider → md。 */
  size: ControlSize;
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function isTrue(value: AriaBool | "grammar" | "spelling" | undefined): boolean {
  return value === true || value === "true";
}

/** 自身描述在前、Field 的提示 / 错误在后,去重。 */
function joinIds(...ids: ReadonlyArray<string | undefined>): string | undefined {
  const parts = ids.flatMap((value) => (value ? value.split(/\s+/) : [])).filter(Boolean);
  return parts.length > 0 ? Array.from(new Set(parts)).join(" ") : undefined;
}

/**
 * 任何控件接入 Field:传入自身 props,得到合并后的 id / aria 与尺寸。不在 Field 内时原样返回自身值。
 */
export function useFieldControl(own: FieldControlOwnProps = {}, options: FieldClaimOptions = {}): FieldControlState {
  const field = useFieldContext();
  const id = own.id ?? field?.id;
  const size = useControlSize(own.size ?? field?.size);
  useClaim(field?.claim, id, options.labelable !== false, options.ariaRequired !== false);
  return { id, size, labelId: field?.labelId, ...mergeAria(own, field) };
}

/** 挂载时向 Field 登记实际 id,label 据此指向控件。 */
function useClaim(claim: FieldControlContextValue["claim"], id: string | undefined, labelable: boolean, ariaRequired: boolean) {
  useIsomorphicLayoutEffect(() => (claim && id ? claim(id, { labelable, ariaRequired }) : undefined), [claim, id, labelable, ariaRequired]);
}

function mergeAria(own: FieldControlOwnProps, field: FieldControlContextValue | null) {
  if (!field) {
    return { describedBy: joinIds(own["aria-describedby"]), invalid: isTrue(own["aria-invalid"]), required: isTrue(own["aria-required"]) };
  }
  return {
    describedBy: joinIds(own["aria-describedby"], field.describedBy),
    invalid: field.invalid || isTrue(own["aria-invalid"]),
    required: field.required || isTrue(own["aria-required"]),
  };
}

/** 原生控件可直接展开的属性;false 不输出,保持 DOM 干净。 */
export function fieldAriaProps(state: FieldControlState) {
  return {
    id: state.id,
    "aria-describedby": state.describedBy,
    "aria-invalid": state.invalid || undefined,
    "aria-required": state.required || undefined,
  };
}
