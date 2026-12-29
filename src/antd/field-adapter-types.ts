/**
 * `Field*` 适配件的类型:原控件的类型 + `testId?: string`,泛型不擦除。
 *
 * - 非泛型控件(Input、TextArea、RangePicker…):`FieldComponent<C>` = 静态成员 + `(props: 原 props & { testId }) => 元素`;
 * - 泛型控件(Select、DatePicker、InputNumber):手写同样的泛型签名,props 用实例化表达式 `Parameters<typeof X<V, O>>[0]`
 *   取原控件在该泛型参数下的 props,再并上 `testId` —— `FieldSelect<number>` 的 `value` / `onChange` 照旧是 number。
 *
 * `size` 一律是 `ControlSize`(`2xs | sm | md | lg`),antd 自己的 `small | middle | large` 类型上不再接受。
 * 静态成员(`Select.Option`…)原样带上(`FieldInputNumber` 除外:它包的是加了 `unit` 的内层组件,没有静态成员);`Input.Password` / `Search` / `TextArea` / `OTP` 与 `DatePicker.RangePicker` 同样带 `testId`。
 * 区间选择器的 `testId` 落成 `${testId}-start` / `${testId}-end`(两个输入框各一个)。
 */
import type { DatePicker, Input, InputNumber, Select } from "antd";
import type { InputNumberProps } from "antd/es/input-number";
import type { BaseOptionType, DefaultOptionType, SelectProps } from "antd/es/select";
import type { Dayjs } from "dayjs";
import type { JSXElementConstructor, ReactElement } from "react";

import type { ControlSize } from "../control-size";
import type { FieldNumberKind } from "./field-number-kind";
import type { FieldSelectExtraProps } from "./field-select";
import type { FieldSelectAntdProps } from "./field-select-props";
import type { ChangeMeta } from "./parent-scope";
import type { FieldRangePickerProps } from "./field-range-quick";

type TestIdProp = { testId?: string };
/** 适配件对外的尺寸:`ControlSize`,运行期映射成 antd size。 */
type SizeProp = { size?: ControlSize };

/** 本身就是输入控件的静态成员(`Input.Password`、`DatePicker.RangePicker`…):类型上同样带 `testId`。 */
type NestedControlKey = "Password" | "Search" | "TextArea" | "OTP" | "RangePicker";

/** 去掉调用签名,只留静态成员;输入控件型的静态成员换成带 `testId` 的类型,其余(`Option`、`Group`…)原样。 */
type StaticsOf<C> = Omit<C, NestedControlKey> & {
  [K in Extract<keyof C, NestedControlKey>]: K extends "RangePicker" ? FieldRangePickerComponent : FieldComponent<C[K]>;
};

type PropsOf<C> = C extends JSXElementConstructor<infer P> ? P : never;

/** 非泛型控件。 */
export type FieldComponent<C> = StaticsOf<C> & ((props: Omit<PropsOf<C>, "size"> & TestIdProp & SizeProp) => ReactElement | null);

/**
 * `FieldSelect`:只收 `FieldSelectAntdProps` 列出的 antd `Select` 属性(见 `field-select-props.ts`)外加 `FieldSelectExtraProps`;
 * 要用清单之外的 antd 属性,用 `withField(Select)`。
 */
export type FieldSelectComponent = StaticsOf<typeof Select> &
  (<V = SelectProps["value"], O extends BaseOptionType | DefaultOptionType = DefaultOptionType>(props: FieldSelectProps<V, O>) => ReactElement);

/** `FieldSelect` 的 props(宿主包一层下拉、要透传其余属性时用它,不要再用 antd 的 `SelectProps`)。 */
export type FieldSelectProps<V = SelectProps["value"], O extends BaseOptionType | DefaultOptionType = DefaultOptionType> = FieldSelectAntdProps<V, O> & {
  /** `meta.source`:`user` 用户操作,`auto` 父值联动(清空 / 唯一选项自动选中);只写前两个参数的处理函数照常可用。 */
  onChange?: (value: V, option: O | O[] | undefined, meta: ChangeMeta) => void;
} & TestIdProp &
  SizeProp &
  FieldSelectExtraProps;

/** 日期选择器的 `Week / Month / Year` 静态成员:同 `DatePicker`,`size` 换成 `ControlSize`。 */
type FieldPickerParts = {
  WeekPicker: <V = Dayjs, M extends boolean = false>(props: Omit<Parameters<typeof DatePicker.WeekPicker<V, M>>[0], "size"> & TestIdProp & SizeProp) => ReactElement;
  MonthPicker: <V = Dayjs, M extends boolean = false>(props: Omit<Parameters<typeof DatePicker.MonthPicker<V, M>>[0], "size"> & TestIdProp & SizeProp) => ReactElement;
  YearPicker: <V = Dayjs, M extends boolean = false>(props: Omit<Parameters<typeof DatePicker.YearPicker<V, M>>[0], "size"> & TestIdProp & SizeProp) => ReactElement;
};

export type FieldDatePickerComponent = Omit<StaticsOf<typeof DatePicker>, keyof FieldPickerParts> &
  FieldPickerParts &
  (<V = Dayjs, M extends boolean = false>(props: Omit<Parameters<typeof DatePicker<V, M>>[0], "size"> & TestIdProp & SizeProp) => ReactElement);

type NumberValue = NonNullable<InputNumberProps["value"]>;

/**
 * 数字框的单位:显示为输入框后缀(`suffix` 也给时以 `suffix` 为准);跨度不变(缺省 1 列)。
 * `kind`:金额 / 数量 / 百分比预设(`money` 缺省后缀「元」、2 位小数、千分位、右对齐;`currency` 换后缀,如「美元」;`quantity` 后缀取 `unit`);缺省 1 列。
 */
type UnitProp = { unit?: string; kind?: FieldNumberKind; currency?: string };

/**
 * 数字框不带 antd `InputNumber` 的静态成员:适配件包的是加了 `unit` 的内层组件(只有内部用的面板静态成员,没有公开的),
 * 类型上就不声明,免得 `FieldInputNumber.X` 编译通过、运行是 undefined。
 */
export type FieldInputNumberComponent = <T extends NumberValue = NumberValue>(props: Omit<Parameters<typeof InputNumber<T>>[0], "size"> & TestIdProp & SizeProp & UnitProp) => ReactElement;

export type FieldInputComponent = FieldComponent<typeof Input>;

/** 区间选择器:antd RangePicker + `testId` + 快捷区间(`quickRanges` 等,见 `field-range-quick.tsx`)。 */
export type FieldRangePickerComponent = StaticsOf<typeof DatePicker.RangePicker> & ((props: FieldRangePickerProps) => ReactElement | null);
