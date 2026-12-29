"use client";

/**
 * `FieldCascader`:通用级联选择(antd `Cascader`,区别于省市区专用的 `RegionCascader`)。
 *
 *   <FieldCascader options={tree} value={path} onChange={setPath} showSearch changeOnSelect />
 *
 * - 值:单选是路径数组 `(string | number)[]`(从根到所选节点的 value),空为 `null`;`multiple` 时是路径数组的数组;
 * - `loadData`:选中尚未加载的节点时调用,宿主取回子级后更新 `options`(叶子标 `isLeaf`);
 * - `changeOnSelect`:选到任一层级即生效(非叶子节点也可作为值);
 * - `showSearch`:按路径标签搜索(中文 / 全角折叠匹配,命中高亮,同 `FieldSelect`),任一级节点带 `subject`(`namePinyin` / `namePinyinInitials` / 别名 / 编码)时按该节点自己的拼音 / 首字母搜(不跨级拼接);给对象 `{ filter, limit, render, sort }` 可逐项覆盖(签名同 antd);
 * - 接入 `Field` / `FormField`(id / aria / 错误态 / 尺寸 / testId、`ref` 的 focus / blur),下拉展开期间进 Esc 层栈;
 * - 多选缺省值是叶子路径(`showCheckedStrategy="child"`):子级全选时标签仍逐个显示叶子;`"parent"` 时子级全选折成父节点;
 * - `value` 给 `null` 即受控且为空:宿主不接受选择时控件保持为空;不给 `value` 才是非受控;
 * - `disabled` 只在为 true 时下发,antd `Form` 的 `disabled` 照常生效。
 */

import { Cascader, type CascaderProps } from "antd";
import type { DefaultOptionType } from "antd/es/cascader";
import type { ComponentType, FocusEventHandler, ReactNode, Ref } from "react";

import { useOwnedInputAutoComplete } from "../autocomplete-default";
import type { UiLocale } from "../label-locale";
import { usePopupEscape, type PopupOpenProps } from "../primitives/use-popup-escape";
import { useDefaultLabels } from "../use-default-labels";
import { useFieldExtraProps, type FieldExtraOwnProps, type FieldExtraWiring } from "./field-extra-common";
import { useCascaderSearch, type FieldCascaderSearch, type FieldCascaderSubject } from "./field-adapter-cascader-search";
import { FIELD_CASCADER_LABEL_CATALOG, type FieldCascaderLabels } from "./field-extra-labels";
import { withFormFieldDefaultSpan } from "./form-field-traits";

/** 级联节点:`value` / `label` / `children` / `disabled` / `isLeaf`,可带宿主自己的字段;`subject` 给搜索用的拼音 / 首字母(同 `FieldSelectOption`)。 */
export interface FieldCascaderOption extends DefaultOptionType, FieldCascaderSubject {}

export type { FieldCascaderSearch, FieldCascaderSubject } from "./field-adapter-cascader-search";

/** `displayRender` 的节点参数:路径上还没加载到的层级是空(值只有 `value`)。 */
export type FieldCascaderDisplayOption = FieldCascaderOption | null | undefined;

/** 一条选择路径:从根到所选节点的 value。 */
export type FieldCascaderPath = (string | number)[];

/** `ref` 暴露的句柄(`form.focusField` 经它聚焦)。 */
export interface FieldCascaderHandle {
  focus: () => void;
  blur: () => void;
}

interface FieldCascaderBaseProps extends FieldExtraOwnProps, PopupOpenProps {
  options?: FieldCascaderOption[];
  /** 选中未加载的节点时调用;宿主取回子级后更新 `options`。 */
  loadData?: (selectedOptions: FieldCascaderOption[]) => void;
  /** 按路径标签搜索;缺省 false。给对象时逐项覆盖默认匹配 / 高亮 / 条数 / 排序。 */
  showSearch?: boolean | FieldCascaderSearch;
  /** 选到任一层级即生效(非叶子也可作为值);缺省 false(只有叶子生效)。 */
  changeOnSelect?: boolean;
  /** 子级展开方式;缺省 `click`。 */
  expandTrigger?: "click" | "hover";
  /** 节点字段名映射;缺省 `label` / `value` / `children`。 */
  fieldNames?: { label?: string; value?: string; children?: string };
  placeholder?: string;
  /** 缺省 true。 */
  allowClear?: boolean;
  /**
   * 已选值框里的显示;收到根到所选节点的标签与节点。缺省单选用「 / 」连接各级标签,多选只显示末级。
   * 标签可能是数字或节点;选项未加载时标签退为 value、对应节点为空。
   */
  displayRender?: (labels: ReactNode[], selectedOptions?: FieldCascaderDisplayOption[]) => ReactNode;
  onFocus?: FocusEventHandler<HTMLElement>;
  /** `FormField validateTrigger="onBlur"` 靠它校验。 */
  onBlur?: FocusEventHandler<HTMLElement>;
  ref?: Ref<FieldCascaderHandle>;
  /** 缺省取 `FIELD_CASCADER_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<FieldCascaderLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
}

export interface FieldCascaderSingleProps extends FieldCascaderBaseProps {
  multiple?: false;
  value?: FieldCascaderPath | null;
  onChange?: (value: FieldCascaderPath | null, options: FieldCascaderOption[]) => void;
}

export interface FieldCascaderMultipleProps extends FieldCascaderBaseProps {
  multiple: true;
  /** 多选时可折叠标签:`responsive` 按宽度收起。 */
  maxTagCount?: number | "responsive";
  /** 子级全选时的回填:`child`(缺省)逐个叶子路径,`parent` 折成父节点路径。 */
  showCheckedStrategy?: "child" | "parent";
  value?: FieldCascaderPath[] | null;
  onChange?: (value: FieldCascaderPath[], options: FieldCascaderOption[][]) => void;
}

export type FieldCascaderProps = FieldCascaderSingleProps | FieldCascaderMultipleProps;

/** antd `Cascader` 在单 / 多选下值类型不同,适配件内部统一按 unknown 收发,在 `changeHandler` 里归一。 */
interface InnerCascaderProps extends FieldExtraWiring {
  className?: string;
  options?: FieldCascaderOption[];
  loadData?: FieldCascaderBaseProps["loadData"];
  showSearch?: CascaderProps["showSearch"];
  changeOnSelect?: boolean;
  expandTrigger?: FieldCascaderBaseProps["expandTrigger"];
  fieldNames?: FieldCascaderBaseProps["fieldNames"];
  placeholder?: string;
  allowClear?: boolean;
  displayRender?: FieldCascaderBaseProps["displayRender"];
  multiple?: boolean;
  maxTagCount?: number | "responsive";
  showCheckedStrategy?: "SHOW_CHILD" | "SHOW_PARENT";
  value?: unknown;
  onChange?: (value: unknown, options: unknown) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onFocus?: FocusEventHandler<HTMLElement>;
  onBlur?: FocusEventHandler<HTMLElement>;
  "aria-label"?: string;
  classNames?: { input?: string };
  ref?: Ref<FieldCascaderHandle>;
}

const InnerCascader = Cascader as unknown as ComponentType<InnerCascaderProps>;

function isPath(value: unknown): value is FieldCascaderPath {
  return Array.isArray(value) && value.length > 0;
}

/** 单选清空时 antd 给 `undefined`,统一成 `null`;多选清空给 `[]`。 */
function changeHandler(props: FieldCascaderProps): (value: unknown, options: unknown) => void {
  if (props.multiple) {
    const { onChange } = props;
    return (value, options) => onChange?.(Array.isArray(value) ? (value as FieldCascaderPath[]) : [], Array.isArray(options) ? (options as FieldCascaderOption[][]) : []);
  }
  const { onChange } = props;
  return (value, options) => (isPath(value) ? onChange?.(value, options as FieldCascaderOption[]) : onChange?.(null, []));
}

/**
 * 给了 `value` 就是受控:`null` 是「宿主值为空」,按空路径 / 空数组交给 antd(它只把 `undefined` 当非受控),
 * 宿主拒绝一次选择时控件才不会显示没生效的选项。
 */
function valueOf(props: FieldCascaderProps): unknown {
  if (props.value !== null) return props.value;
  return props.multiple ? [] : null;
}

/** 多选才有的三项:多选开关、标签折叠、回填策略(缺省叶子)。 */
function multipleOf(props: FieldCascaderProps): Pick<InnerCascaderProps, "multiple" | "maxTagCount" | "showCheckedStrategy"> {
  if (!props.multiple) return {};
  return { multiple: true, maxTagCount: props.maxTagCount, showCheckedStrategy: props.showCheckedStrategy === "parent" ? "SHOW_PARENT" : "SHOW_CHILD" };
}

/** 通用级联选择:缺省 1 列。 */
export const FieldCascader = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldCascader(props: FieldCascaderProps) {
  const labels = useDefaultLabels(FIELD_CASCADER_LABEL_CATALOG, props.labels, props.locale);
  const wired = useFieldExtraProps(props);
  const opener = usePopupEscape(props);
  const showSearch = useCascaderSearch(props.showSearch, props.options);
  const searchable = Boolean(props.showSearch);
  const { ref: setRef, classNames: selectClassNames } = useOwnedInputAutoComplete<FieldCascaderHandle>({
    hostRef: props.ref,
    deps: [props.multiple, searchable],
  });
  return (
    <InnerCascader
      {...wired}
      {...opener}
      ref={setRef}
      classNames={selectClassNames}
      className={props.className}
      aria-label={props["aria-label"]}
      options={props.options}
      loadData={props.loadData}
      showSearch={showSearch}
      changeOnSelect={props.changeOnSelect}
      expandTrigger={props.expandTrigger}
      fieldNames={props.fieldNames}
      allowClear={props.allowClear}
      displayRender={props.displayRender}
      {...multipleOf(props)}
      placeholder={props.placeholder ?? labels.placeholder}
      value={valueOf(props)}
      onChange={changeHandler(props)}
      onFocus={props.onFocus}
      onBlur={props.onBlur}
    />
  );
}, 1);
