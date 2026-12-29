/**
 * 控件向 `FormField` 声明的约定(组件类型上的静态标记,`FormField` 按子元素的 `type` 读,不渲染、不看 DOM):
 * - 取值 prop:库自己的 `Field*` 适配件(如 `FieldCheckbox` 的值在 `checked` 上)带标记,`FormField` 据此决定把 Form 的值注入到哪个 prop,
 *   宿主不必再写 `valuePropName`;
 * - 缺省跨度:适配件按控件类型声明在栅格里跨几列(输入 / 选择 / 实体选择 / 日期 / 时间 / 数字 / 开关 / 勾选 / 颜色 1,
 *   区间 / 日期时间 / 标签输入 2,多行文本 / 地址 / 单选行组 / 勾选组 / 上传 / 穿梭框 full,分段按选项宽度);
 *   `FormField` 的 `span` 没写时用它,写了以 `span` 为准。可以是函数(按控件自己的 props 决定,如「带时间的日期」)。
 *   同一个标记可带弹性下限 `{ minSpan: 1 }`(只对 2 列有意义,见 `FormGridMinSpan`):库内控件都不带,宿主给长名称的单值选择 / 输入声明;
 *   `FormField` 显式写了 `span` 时标记的下限一并作废(除非也显式写 `minSpan`),显式 `minSpan` 永远优先。
 *
 * 宿主自己的控件两种办法:显式写 `valuePropName` / `span`(优先),或用 `withFormFieldValueProp(MyControl, "checked")` /
 * `withFormFieldDefaultSpan(MyControl, 2)` 给自己的组件挂同一个标记(`./antd` 导出)。`memo(FieldCheckbox)` / `forwardRef` 包装件会沿
 * `.type` / `.render` 链读到里面那一层的标记(`primitives/component-traits`);宿主自写的函数组件包装库适配件时不会继承,要自己挂标记或显式写。
 */

import { componentTraitOf, withComponentTrait } from "../primitives/component-traits";
import type { FormGridMinSpan, FormGridSpan } from "../primitives/form-grid";

const VALUE_PROP_KEY = "formFieldValueProp";
const DEFAULT_SPAN_KEY = "formFieldDefaultSpan";

/** 给控件组件挂上「值注入到哪个 prop」的标记;返回同一个组件(类型不变),调用处加 PURE 注解即可摇树。 */
export function withFormFieldValueProp<C extends object>(component: C, valuePropName: string): C {
  return withComponentTrait(component, VALUE_PROP_KEY, valuePropName);
}

/** 控件类型上的 `valuePropName` 标记;没有时 undefined(`FormField` 再回落到 `value`)。 */
export function formFieldValuePropOf(type: unknown): string | undefined {
  const mark = componentTraitOf(type, VALUE_PROP_KEY);
  return typeof mark === "string" ? mark : undefined;
}

/** 缺省跨度:固定值,或按控件自己的 props 算(`P` 是控件 props)。 */
export type FormFieldDefaultSpan<P> = FormGridSpan | ((props: P) => FormGridSpan);

/** 缺省跨度的附加声明:`minSpan: 1` = 弹性下限(2 列字段在能把下一行唯一的字段提上来时收成 1 列)。 */
export interface FormFieldDefaultSpanOptions {
  minSpan?: FormGridMinSpan;
}

/** 标记本体:跨度与下限挂在同一层,沿包装链读到的永远是同一次声明。 */
interface DefaultSpanMark {
  span: unknown;
  minSpan?: unknown;
}

/**
 * 给控件组件挂「在栅格里缺省跨几列」的标记(`1` / `2` / `"full"`,库内适配件用,宿主自己的控件也可用);返回同一个组件。
 * 宿主包装件声明缺省跨度的唯一办法:如包 EntityPicker 的客户选择器(长法定名称)
 * `withFormFieldDefaultSpan(CustomerPicker, 2, { minSpan: 1 })` —— 有空位时 2 列,收成 1 列能省一行时 1 列。
 */
export function withFormFieldDefaultSpan<C extends object, P = never>(component: C, span: FormFieldDefaultSpan<P>, options?: FormFieldDefaultSpanOptions): C {
  const mark: DefaultSpanMark = { span, minSpan: options?.minSpan };
  return withComponentTrait(component, DEFAULT_SPAN_KEY, mark);
}

function markOf(control: { type: unknown }): DefaultSpanMark | undefined {
  const mark = componentTraitOf(control.type, DEFAULT_SPAN_KEY);
  return typeof mark === "object" && mark !== null && "span" in mark ? (mark as DefaultSpanMark) : undefined;
}

/** 这个控件元素声明的缺省跨度;没有标记时 undefined(`FormField` 再回落到 `Field` 的 `1`)。 */
export function formFieldDefaultSpanOf(control: { type: unknown; props: object }): FormGridSpan | undefined {
  const span = markOf(control)?.span;
  // 函数写法的返回值同样核对:宿主(JS / `as any`)返回旧档位("md" 之类)时按没声明处理,不生成不存在的类。
  return validSpan(typeof span === "function" ? (span as (props: object) => unknown)(control.props) : span);
}

/** 这个控件元素声明的弹性下限(只有 `1`);没声明时 undefined。只对缺省跨度为 2 的有意义(由 `Field` 判断)。 */
export function formFieldDefaultMinSpanOf(control: { type: unknown }): FormGridMinSpan | undefined {
  return markOf(control)?.minSpan === 1 ? 1 : undefined;
}

function validSpan(value: unknown): FormGridSpan | undefined {
  return value === 1 || value === 2 || value === "full" ? value : undefined;
}
