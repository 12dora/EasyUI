"use client";

/**
 * antd 控件接入 `Field`:从 FieldControlContext 取 id / aria-describedby / aria-invalid / aria-required,
 * 错误时补 `status="error"`,`size`(`ControlSize`:2xs / sm / md / lg)或 Field 的 `size` 映射成 antd size。
 *
 *   <Field label="版本名称" error={errors.label}>
 *     <FieldInput value={label} onChange={...} />
 *   </Field>
 *
 * 不必再逐个写 `aria-label` / `status={error ? "error" : undefined}`。自身传入的 id / status / size 优先;
 * `testId` 与库的其他组件一致,转成 `data-test-id` 落到 antd 控件上(同时给了 `data-test-id` 时以后者为准;
 * antd 控件本身没有 `testId` 属性,不转就会成为无效的 DOM 属性,e2e 定位不到);
 * 不在 Field 内时与原生 antd 控件完全一致。其他 antd 控件(Cascader、TreeSelect、TimePicker…)用 `withField` 包一次。
 *
 * 本文件只放连线内核(`useAntdFieldProps` / `withField`),不引入任何 antd 控件;各适配件按控件分文件
 * (`field-adapter-input` / `-number` / `-date` / `-select`),只用 `FieldInput` 的页面不会加载日期、数字、下拉的实现。
 *
 * 尺寸:`Field*` 适配件的 `size` 只认 `ControlSize`(`2xs | sm | md | lg`,经 `ANTD_CONTROL_SIZE` 映射成 antd 的 small / middle / large),
 * antd 自己的 `small | middle | large` 不再接受;只在控件或 Field 显式给 `size` 时下发,否则交给 antd `ConfigProvider componentSize`
 * (EasyAntdConfig / FilterBar 已经按 ControlSizeProvider 桥接),与裸 antd 控件一致。半高 2xs 下发 small,
 * `FieldInput` / `FieldInputNumber` 另加半高根类压成 16px,其余 antd 控件就是 small(24px)。
 * `withField` 包的原 antd 控件(逃生口)仍按 antd 自己的 `size` 取值。
 */

import { createElement, type ComponentType, type JSXElementConstructor, type Ref } from "react";

import type { ControlSize } from "../control-size";
import { ANTD_CONTROL_SIZE } from "../control-size-tokens";
import { OwnControlSize } from "./field-half-height";
import { useRangeAnchors } from "./field-range-anchors";
import { useFieldContext, useFieldControl, type FieldClaimOptions, type FieldControlContextValue } from "../primitives/field-context";
import { usePopupEscape, type PopupOpenProps } from "../primitives/use-popup-escape";

type AntdSize = "small" | "middle" | "large";
/** 与 antd 6 各控件的 status 取值一致(Input 系列多了 success / validating)。 */
type AntdStatus = "" | "error" | "warning" | "success" | "validating";
type AriaBool = boolean | "true" | "false";

/** 能接入 Field 的 antd 控件需要接受的 props(都可选;RangePicker 的 `{ start, end }` 形 id 也接受)。 */
export interface AntdFieldOwnProps {
  id?: unknown;
  "aria-describedby"?: string;
  "aria-invalid"?: AriaBool | "grammar" | "spelling";
  "aria-required"?: AriaBool;
  status?: AntdStatus;
  /** 控件自己的尺寸档(`2xs` 半高 / `sm` / `md` / `lg`);给了就优先于 Field,不给跟随 Field / `ControlSizeProvider`。 */
  size?: ControlSize;
  /** 与库的其他组件一致:转成 `data-test-id`。 */
  testId?: string;
  "data-test-id"?: string;
}

/** `withField` 接受的控件 props:同 `AntdFieldOwnProps`,但 `size` 也可以是 antd 自己的取值(被包的是原 antd 控件)。 */
export type AntdNativeFieldProps = Omit<AntdFieldOwnProps, "size"> & { size?: AntdSize | "medium" | ControlSize };

/** `useAntdFieldProps` 的结果,直接展开到 antd 控件上。 */
export interface AntdFieldProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
  status?: AntdStatus;
  size?: AntdSize;
  "data-test-id"?: string;
  /** 字段控件标记:`theme.css` 据此把 antd 选择类控件画成块级(见 `[data-field-block]`)。 */
  "data-field-block": "";
}

/** 字符串 id 原样;RangePicker 的 `{ start }` 取开始框(label 指向它)。 */
function ownIdOf(id: unknown): string | undefined {
  if (typeof id === "string") return id;
  if (id && typeof id === "object" && "start" in id && typeof id.start === "string") return id.start;
  return undefined;
}

/** `testId` → `data-test-id`;调用方自己写了 `data-test-id` 时不覆盖。 */
function testIdProps(own: AntdFieldOwnProps): Pick<AntdFieldProps, "data-test-id"> {
  if (own["data-test-id"] !== undefined || own.testId === undefined) return {};
  return { "data-test-id": own.testId };
}

/** 去掉 `testId`:antd 控件不认它,留着只会落成无效的 DOM 属性(只在库自己的 `Field*` 适配件里用)。 */
function withoutTestId<P extends AntdFieldOwnProps>(props: P): Omit<P, "testId"> {
  const rest: Partial<P> = { ...props };
  delete rest.testId;
  return rest as Omit<P, "testId">;
}

/** 控件自带的 `ControlSize` → antd size;`native`(只有 `withField` 的原 antd 控件)时 antd 自己的取值原样放行。 */
/** withField 包原生 antd 控件时,宿主写的 antd 尺寸原样认。 */
const NATIVE_ANTD_SIZE: Readonly<Record<string, AntdSize>> = { small: "small", middle: "middle", medium: "middle", large: "large" };

function ownSizeOf(own: unknown, native: boolean): AntdSize | undefined {
  if (typeof own !== "string") return undefined;
  const control = (ANTD_CONTROL_SIZE as Readonly<Record<string, AntdSize>>)[own];
  if (control) return control;
  return native ? NATIVE_ANTD_SIZE[own] : undefined;
}

function sizeOf(own: unknown, field: FieldControlContextValue | null, native: boolean): AntdSize | undefined {
  const mapped = ownSizeOf(own, native);
  if (mapped) return mapped;
  return field?.size ? ANTD_CONTROL_SIZE[field.size] : undefined;
}

/** 连线 props(id / aria / status / size),不含 testId 的转换。`claim` 同 `useFieldControl` 的登记选项。 */
function useFieldWiring(own: AntdNativeFieldProps, claim?: FieldClaimOptions, native = false): AntdFieldProps {
  const field = useFieldContext();
  const state = useFieldControl(
    {
      id: ownIdOf(own.id),
      "aria-describedby": own["aria-describedby"],
      "aria-invalid": own["aria-invalid"],
      "aria-required": own["aria-required"],
    },
    claim,
  );
  const wired: AntdFieldProps = {
    "aria-describedby": state.describedBy,
    "aria-invalid": state.invalid || undefined,
    "aria-required": state.required || undefined,
    status: own.status ?? (state.invalid ? "error" : undefined),
    size: sizeOf(own.size, field, native),
    "data-field-block": "",
  };
  if (own.id === undefined && state.id) wired.id = state.id;
  return wired;
}

/**
 * 自写 antd 组合控件时用:传入自身 props,得到要展开的连线 props(含由 `testId` 转出的 `data-test-id`)。
 * 调用方已给 id(含 RangePicker 的对象形)时结果不含 id,不覆盖。自己展开 props 时别把 `testId` 再传给 antd 控件。
 * `claim`:向 Field 登记的选项 —— 组根不能被 `<label for>` 关联(`labelable: false`)、组根写不了 aria-required
 * (`ariaRequired: false`,Field 改在标签里补读屏「必填」)。
 */
export function useAntdFieldProps(own: AntdFieldOwnProps, claim?: FieldClaimOptions): AntdFieldProps {
  return { ...testIdProps(own), ...useFieldWiring(own, claim) };
}

/** 组件的 props(同 React `ComponentProps`,但不要求 `JSXElementConstructor<any>` 约束);泛型组件按约束擦除,只用于校验。 */
type PropsOf<C> = C extends JSXElementConstructor<infer P> ? P : never;

/** React 自己认的组件静态字段:不拷到包装件上(包装件有自己的 displayName,ref 由 props 透传)。 */
const REACT_STATICS = new Set([
  "$$typeof",
  "render",
  "compare",
  "type",
  "displayName",
  "defaultProps",
  "propTypes",
  "contextType",
  "contextTypes",
  "childContextTypes",
  "getDefaultProps",
  "getDerivedStateFromProps",
  "getDerivedStateFromError",
]);

/** 函数组件 / 类组件,或 forwardRef / memo 这类带 `$$typeof` 的组件对象。 */
function isComponentLike(value: unknown): value is object {
  if (typeof value === "function") return true;
  return typeof value === "object" && value !== null && "$$typeof" in value && ("render" in value || "type" in value);
}

/**
 * `testId` 怎么落到被包的组件上:
 *   none   —— 不处理,`testId` 原样交给被包的组件(宿主自己的组件可能自己渲染 `data-test-id={testId}`),这是公开 `withField` 的行为;
 *   single —— 转成 `data-test-id`(库的 `Field*` 适配件:antd 控件不认 `testId`);
 *   range  —— 区间选择器:两个输入框分别写 `${testId}-start` / `${testId}-end`。
 */
type AnchorMode = "none" | "single" | "range";

/**
 * 包装方式:`anchor` 见上;`popup` —— 日期类选择器,面板展开期间进 Esc 层栈(`usePopupEscape`);
 * `finishRange` —— range 锚点的包装件最后再过一道(日期区间加快捷区间,由 `field-adapter-date` 传入,内核不引日期依赖)。
 */
interface WrapMode {
  anchor: AnchorMode;
  popup: boolean;
  finishRange?: <C>(wired: C) => C;
}

/** 静态成员的锚点方式:区间选择器永远是 range(有两个输入框),其余沿用外层。 */
function nestedMode(key: string, mode: WrapMode): WrapMode {
  return mode.anchor !== "none" && key === "RangePicker" ? { ...mode, anchor: "range" } : mode;
}

/** 把原控件的静态成员挂到包装件上,组件型成员(`Input.Password`、`DatePicker.RangePicker`…)同样包一层(包装方式一并沿用)。 */
function hoistStatics(target: object, source: object, visiting: Set<object>, mode: WrapMode): void {
  for (const key of Object.getOwnPropertyNames(source)) {
    if (REACT_STATICS.has(key) || key in target) continue;
    const descriptor = Object.getOwnPropertyDescriptor(source, key);
    if (!descriptor) continue;
    const value: unknown = descriptor.get ? undefined : descriptor.value;
    if (isComponentLike(value) && !visiting.has(value)) {
      Object.defineProperty(target, key, { value: wrapComponent(value, undefined, visiting, nestedMode(key, mode)), enumerable: descriptor.enumerable, configurable: true });
    } else {
      Object.defineProperty(target, key, { ...descriptor, configurable: true });
    }
  }
}

type WiredProps = AntdFieldOwnProps & PopupOpenProps;
type RangeWiredProps = WiredProps & { ref?: Ref<unknown> };

/** `popup`:面板展开期间进 Esc 层栈,对话框里第一次 Esc 只收面板。 */
function createWired(Component: ComponentType<AntdFieldOwnProps>, anchor: AnchorMode, popup: boolean): ComponentType<AntdFieldOwnProps> {
  // 下发给被包控件的 `size` 已是 antd 取值,与对外的 `ControlSize` 不同型:内部按宽松的 `AntdNativeFieldProps` 接。
  const Inner = Component as ComponentType<AntdNativeFieldProps>;
  if (anchor === "range") {
    return function FieldWired(props: RangeWiredProps) {
      const wired = useFieldWiring(props);
      const opener = usePopupEscape(props, popup);
      const ref = useRangeAnchors(props.testId, props.ref, undefined, ownIdOf(props.id) ?? wired.id);
      return createElement(OwnControlSize, { size: props.size }, createElement(Inner, { ...withoutTestId(props), ...wired, ...opener, ref } as AntdNativeFieldProps));
    };
  }
  if (anchor === "single") {
    return function FieldWired(props: WiredProps) {
      const wired = useFieldWiring(props);
      const opener = usePopupEscape(props, popup);
      return createElement(OwnControlSize, { size: props.size }, createElement(Inner, { ...withoutTestId(props), ...testIdProps(props), ...wired, ...opener } as AntdNativeFieldProps));
    };
  }
  return function FieldWired(props: AntdNativeFieldProps) {
    const wired = useFieldWiring(props, undefined, true);
    return createElement(Inner, { ...props, ...wired } as AntdNativeFieldProps);
  };
}

function wrapComponent(Component: object, displayName: string | undefined, visiting: Set<object>, mode: WrapMode): ComponentType<AntdFieldOwnProps> {
  const Inner = Component as ComponentType<AntdFieldOwnProps>;
  const FieldWired = createWired(Inner, mode.anchor, mode.popup);
  FieldWired.displayName = displayName ?? `withField(${Inner.displayName ?? Inner.name})`;
  visiting.add(Component);
  hoistStatics(FieldWired, Component, visiting, mode);
  visiting.delete(Component);
  return mode.anchor === "range" && mode.finishRange ? mode.finishRange(FieldWired) : FieldWired;
}

/**
 * 把任意 antd(或同样接受 id / aria-* / status / size 的)控件包成 Field 感知版本;ref 照常透传(React 19)。
 *
 * 返回值的类型就是原控件的类型(`withField(Select)` 仍是 `typeof Select`):泛型签名
 * (`Select<ValueType, OptionType>`、`DatePicker` 的 `Dayjs`)原样保留,`onChange` / `value` 不会退化成 `unknown`。
 * `testId` **不处理**,原样交给被包的组件(宿主组件可能自己渲染 `data-test-id={testId}`)。要给 antd 控件挂测试锚点:
 * 直接写 `data-test-id`,或在自写组合控件里用 `useAntdFieldProps`(它把 `testId` 转成 `data-test-id`)。库的 `Field*` 适配件
 * 单独处理 `testId`,类型见 `field-adapter-types.ts`。
 * 静态成员一并挂上:组件型子控件同样接入 Field(`FieldInput.Password`、`FieldDatePicker.RangePicker` 在 Field 里
 * 也有 id / aria / 错误态),`FieldSelect.Option` / `OptGroup` 包过后仍带 rc-select 的标记,作为 children 照常可用;
 * 常量等非组件成员原样拷贝。
 *
 * `withField<Props>(X)` 返回 `ComponentType<Props>`(泛型按约束擦除)。
 */
export function withField<C extends ComponentType<never>>(
  Component: C & (PropsOf<C> extends AntdNativeFieldProps ? unknown : never),
  displayName?: string,
): C;
export function withField<P extends AntdNativeFieldProps>(Component: ComponentType<P>, displayName?: string): ComponentType<P>;
// 实现签名只是两个重载的公共上界;对外只看上面两个重载。
export function withField(Component: object, displayName?: string): unknown {
  return wrapComponent(Component, displayName, new Set(), { anchor: "none", popup: false });
}

/** `fieldControl` 的包装方式;缺省 single、不进 Esc 层栈。 */
export type FieldControlOptions = Partial<WrapMode>;

/** 库自己的 `Field*` 适配件(库内用,不从 `./antd` 导出):在 `withField` 之上再处理 `testId`;结果类型手写(见 `field-adapter-types.ts`)。 */
export function fieldControl<T>(Component: object, displayName: string, options: FieldControlOptions = {}): T {
  const mode: WrapMode = { anchor: options.anchor ?? "single", popup: options.popup ?? false, finishRange: options.finishRange };
  return wrapComponent(Component, displayName, new Set(), mode) as unknown as T;
}

/** 把 antd 控件的公开静态成员(`Select.Option` / `Input.Password` …)挂到包装件上;React 内部字段不拷(库内用)。 */
export function withStatics<C extends object>(target: C, source: object): C {
  for (const key of Object.getOwnPropertyNames(source)) {
    if (REACT_STATICS.has(key) || key in target) continue;
    Object.defineProperty(target, key, { ...Object.getOwnPropertyDescriptor(source, key), configurable: true });
  }
  return target;
}

