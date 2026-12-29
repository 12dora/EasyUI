"use client";

/**
 * antd 输入框 / 数字框的半高档(`ControlSize "2xs"`,16px)。antd 没有 16px 档:尺寸桥与 Field 都按 small 下发(最近的一档),
 * 适配件在解析出 2xs 时给根节点加 `easy-size-2xs`,theme.css「半高控件」块在细指针下把盒高压到 16px、文字 micro 12/14、
 * 去掉上下内边距;粗指针(触屏)下不生效,控件就是 small 的 24px。
 * 不写 `data-size`:antd 把未知属性落在内部 `<input>` 上,那不是控件盒,对齐巡检会把它当成控件量错。
 */

import { createContext, createElement, useContext, type ComponentType, type ReactNode } from "react";

import { useControlSize, type ControlSize } from "../control-size";
import { useFieldContext } from "../primitives/field-context";

/** 半高根类名(theme.css、对齐巡检、测试共用)。 */
export const HALF_HEIGHT_CLASS = "easy-size-2xs";

/** 控件自己写的 `ControlSize`(适配件在下发 antd size 之前记下它,半高档靠它判断)。 */
const OwnSizeContext = createContext<ControlSize | undefined>(undefined);

/** 把控件自带的 `size` 交给里面的半高判断;provider 恒在树上(`size` 在有 / 无之间变化只改值,不让控件重挂载),没有自带尺寸时沿用外层的。 */
export function OwnControlSize({ size, children }: { size: ControlSize | undefined; children?: ReactNode }): ReactNode {
  const outer = useContext(OwnSizeContext);
  return createElement(OwnSizeContext.Provider, { value: size ?? outer }, children);
}

/**
 * 解析为 2xs 时为 true:控件自带 `size` → 所在 Field → ControlSizeProvider。
 * 控件上显式写 `size="md"` / `"lg"` 即退出半高;写 `size="2xs"` 即半高。
 */
export function useHalfHeight(): boolean {
  const own = useContext(OwnSizeContext);
  const field = useFieldContext();
  return useControlSize(own ?? field?.size) === "2xs";
}

/** 宿主的 `rootClassName` 与半高根类合并;不是半高时原样返回。 */
export function halfHeightRootClass(half: boolean, rootClassName: string | undefined): string | undefined {
  if (!half) return rootClassName;
  return rootClassName ? `${rootClassName} ${HALF_HEIGHT_CLASS}` : HALF_HEIGHT_CLASS;
}

type HalfHeightProps = { rootClassName?: string };

/**
 * 给 antd 单行输入类组件(`Input.Password`)接上半高根类,供 `FieldInput` 的静态成员使用。
 * 组合控件(`Search` 带按钮)、多行文本(`TextArea`)与 `OTP` 不做半高。
 */
export function withHalfHeight<P extends HalfHeightProps>(Inner: ComponentType<P>): ComponentType<P> {
  function HalfHeight(props: P) {
    const half = useHalfHeight();
    return createElement(Inner, { ...props, rootClassName: halfHeightRootClass(half, props.rootClassName) });
  }
  HalfHeight.displayName = Inner.displayName ?? Inner.name;
  return HalfHeight;
}
