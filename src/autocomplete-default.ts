"use client";

import { useCallback, useId, useLayoutEffect, useMemo, useRef, type DependencyList, type Ref, type RefObject } from "react";

/**
 * 输入历史的默认口径(唯一来源):EasyUI 渲染的表单与文本输入默认 `autocomplete="off"`,
 * 不弹浏览器自己的输入历史(别的页面 / 站点填过的值)。
 *
 * 两层,各管一段:
 * - 表单层:库的 `<form>`(`primitives/form` 的 `Form`、`antd/form-field` 导出的 antd `Form`)默认关,
 *   表单里没写 `autoComplete` 的输入框随表单;
 * - 输入层:可能不在表单里的文本输入(原生 `Input` / `Textarea`、`FieldInput` 及其 `Search` / `TextArea`、`FieldTextArea`、
 *   `FieldAutoComplete`、`FieldSelect` / `EntityPicker` / `FieldTagInput` / `FieldCascader` / `TreePicker` / `RegionCascader`、
 *   `FieldMentions`、`FieldTransfer`、`FieldInputNumber`、`PlateInput`、`UrlField`、`PdfFindBar`、`QueryInput`)
 *   统一经本模块默认关;日期 / 时间选择器的 antd 控件自带 `"off"`。
 *
 * 宿主显式传的值永远优先(`username` / `current-password` / `new-password` / `one-time-code` 等);
 * `type="password"` 不补默认值,登录 / 密码框保持浏览器行为。宿主不需要逐个字段写 `autoComplete="off"`。
 */
export const AUTOCOMPLETE_DEFAULT = "off";

/** 表单层:没写就关。 */
export function formAutoComplete(autoComplete: string | undefined): string {
  return autoComplete ?? AUTOCOMPLETE_DEFAULT;
}

/** 输入层:没写就关;密码框不补(保持浏览器的密码管理行为)。 */
export function inputAutoComplete(autoComplete: string | undefined, type: string | undefined): string | undefined {
  if (autoComplete !== undefined) return autoComplete;
  return type === "password" ? undefined : AUTOCOMPLETE_DEFAULT;
}

/** 为单个控件实例生成专属 CSS 标记类,用于精确定位其自有输入框(不依赖 antd `prefixCls`,也不跨进嵌套子控件)。 */
export function ownedInputMarker(instanceId: string): string {
  return `easy-ac-${instanceId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

function applyInputAutoComplete(input: HTMLInputElement, autoComplete: string | undefined): void {
  if (input.type === "password") return;
  const resolved = inputAutoComplete(autoComplete, input.type);
  if (resolved !== undefined && input.getAttribute("autocomplete") !== resolved) {
    input.setAttribute("autocomplete", resolved);
  }
}

/**
 * 同步组件自有输入框的原生 `autocomplete` 属性:antd Select / AutoComplete / Cascader / TreeSelect
 * 的内部 `<input>` 不透传外层 `autoComplete`(由 rc-select 写成 `"new-password"`),由各实例通过
 * `classNames={{ input: marker }}` 打上唯一标记,渲染后仅改写带本实例标记的 `<input>`。
 * 不依赖 antd `prefixCls`,跳过密码框,绝不改写宿主在 `labelRender` / `tagRender` 等处嵌入的输入框或嵌套组合框。
 */
export function syncMarkedInputsAutoComplete(
  root: Element | null | undefined,
  marker: string,
  autoComplete: string | undefined,
): void {
  if (!root || !marker) return;
  for (const node of root.getElementsByClassName(marker)) {
    if (node.tagName === "INPUT") applyInputAutoComplete(node as HTMLInputElement, autoComplete);
  }
}

/**
 * 同步 antd `Transfer` 自有搜索框的原生 `autocomplete` 属性:
 * 按实例标记 `bodyMarker`(`classNames.body`)定位本组件的两栏正文,仅在直接子搜索容器(`searchWrapperClass`)内查找 `<input>`。
 * 既不依赖写死的 `ant-*` 前缀,也不会触及列表项或嵌套控件。
 */
export function syncTransferSearchAutoComplete(
  root: Element | null | undefined,
  bodyMarker: string,
  searchWrapperClass: string,
  autoComplete: string | undefined,
): void {
  if (!root || !bodyMarker) return;
  for (const body of root.getElementsByClassName(bodyMarker)) {
    for (const child of body.children) {
      if (!child.classList.contains(searchWrapperClass)) continue;
      for (const input of child.getElementsByTagName("input")) {
        applyInputAutoComplete(input, autoComplete);
      }
    }
  }
}

const EMPTY_DEPS: DependencyList = [];

type OwnedInputClassNamesObject = { readonly input?: string; readonly [key: string]: unknown };
export type OwnedInputClassNames =
  | OwnedInputClassNamesObject
  | ((info: never) => OwnedInputClassNamesObject | undefined);

type MergedClassNamesPart<P> = P extends (...args: infer A) => infer R
  ? (...args: A) => Exclude<R, undefined> & { input: string }
  : P & { input: string };

export type MergedInputClassNames<C> = [Exclude<C, undefined>] extends [never]
  ? { input: string }
  : MergedClassNamesPart<Exclude<C, undefined>>;

export interface OwnedInputAutoCompleteOptions<
  TRef = { nativeElement?: HTMLElement },
  TClassNames extends OwnedInputClassNames | undefined = undefined,
> {
  /** 外层显式 `autoComplete`;未传时默认同步 `"off"`,跳过密码框。 */
  autoComplete?: string;
  /** 转发给宿主的实例 ref(保留 React 19 回调 ref 清理函数)。 */
  hostRef?: Ref<TRef>;
  /** 根节点变更时同步通知(如键盘导航捕获挂载)。 */
  onRoot?: (element: HTMLElement | null) => void;
  /** 宿主 / 控件已有的 `classNames`,本 hook 仅合并追加 `input` 标记类。 */
  classNames?: TClassNames;
  /** 触发内部 `<input>` 重挂或条件挂载的额外依赖(如 `mode`、`showSearch`、`multiple`、`levels`)。 */
  deps?: DependencyList;
}

export interface OwnedInputAutoCompleteBinding<
  TRef = { nativeElement?: HTMLElement },
  TClassNames extends OwnedInputClassNames | undefined = undefined,
> {
  ref: (instance: TRef | null) => (() => void) | void;
  classNames: MergedInputClassNames<TClassNames>;
  rootRef: RefObject<HTMLElement | null>;
}

function mergeInputClassNames(host: OwnedInputClassNames | undefined, marker: string): unknown {
  const merge = (obj: OwnedInputClassNamesObject | undefined) => ({ ...obj, input: obj?.input ? `${obj.input} ${marker}` : marker });
  return typeof host === "function" ? (info: never) => merge(host(info)) : merge(host);
}

function forwardHostRef<T>(ref: Ref<T> | undefined, instance: T | null): (() => void) | void {
  if (typeof ref === "function") return ref(instance);
  if (ref) ref.current = instance;
  return undefined;
}

/**
 * 组合框自有输入框的 `autocomplete` 统一绑定(`FieldSelect` / `FieldAutoComplete` / `EntityPicker` /
 * `FieldTagInput` / `FieldCascader` / `TreePicker` / `RegionCascader` / `PermissionPicker` 共用):
 * 生成实例专属标记并合并 `classNames.input`,从组件 ref 提取 `nativeElement` 并转发宿主 ref,
 * 在 layout 阶段及内部输入重挂时定向同步原生 `autocomplete` 属性。
 */
export function useOwnedInputAutoComplete<
  TRef = { nativeElement?: HTMLElement },
  TClassNames extends OwnedInputClassNames | undefined = undefined,
>(options: OwnedInputAutoCompleteOptions<TRef, TClassNames> = {}): OwnedInputAutoCompleteBinding<TRef, TClassNames> {
  const { autoComplete, hostRef, onRoot, classNames, deps = EMPTY_DEPS } = options;
  const marker = ownedInputMarker(useId());
  const rootRef = useRef<HTMLElement | null>(null);
  const mergedClassNames = useMemo(
    () => mergeInputClassNames(classNames, marker),
    [classNames, marker],
  ) as MergedInputClassNames<TClassNames>;
  const ref = useCallback(
    (instance: TRef | null) => {
      const element = (instance as { nativeElement?: HTMLElement } | null)?.nativeElement ?? null;
      rootRef.current = element;
      onRoot?.(element);
      if (element) syncMarkedInputsAutoComplete(element, marker, autoComplete);
      return forwardHostRef(hostRef, instance);
    },
    [autoComplete, hostRef, marker, onRoot],
  );
  useLayoutEffect(() => {
    syncMarkedInputsAutoComplete(rootRef.current, marker, autoComplete);
  }, [autoComplete, marker, ...deps]);
  return { ref, classNames: mergedClassNames, rootRef };
}
