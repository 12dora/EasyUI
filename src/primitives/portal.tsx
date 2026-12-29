"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { LayerBoundary } from "./layer-boundary";

/**
 * 浮层挂载目标:元素,或返回元素的函数(挂载时才取,适合 shadow root / iframe 之类晚创建的容器)。
 * `null` / 未给 → `document.body`。
 */
export type PortalContainer = Element | DocumentFragment | null | (() => Element | DocumentFragment | null);

const PortalContainerContext = createContext<PortalContainer>(null);

export interface PortalContainerProviderProps {
  /** 子树内所有 Portal(菜单、提示、锚定浮层)的默认挂载目标。 */
  container: PortalContainer;
  children: ReactNode;
}

/** 宿主把浮层统一挂到别处(微前端、shadow DOM、全屏元素)时在根部挂一次;Portal 自己的 `container` 仍优先。 */
export function PortalContainerProvider({ container, children }: PortalContainerProviderProps) {
  return <PortalContainerContext.Provider value={container}>{children}</PortalContainerContext.Provider>;
}

export interface PortalProps {
  children: ReactNode;
  /** 挂载目标;不给时取 `PortalContainerProvider`,再缺省 `document.body`。 */
  container?: PortalContainer;
  /** `true` 时原地渲染(不搬家),用于打印视图或调用方自己已在顶层的场景。 */
  disabled?: boolean;
}

const noopSubscribe = () => () => undefined;

/** 服务端与水合首帧为 false,客户端挂载后为 true —— 不产生水合不一致。 */
function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

function resolveContainer(container: PortalContainer): Element | DocumentFragment {
  const resolved = typeof container === "function" ? container() : container;
  return resolved ?? document.body;
}

/**
 * 把子树渲染到 `document.body`(或指定容器)。
 * 工作区 `.easy-workspace` 是 `container-type` 容器,会裁剪 / 成为 fixed 后代的包含块;
 * 需要按视口定位的浮层都经这里搬出去。服务端渲染时不输出任何内容。
 */
export function Portal({ children, container, disabled = false }: PortalProps) {
  const isClient = useIsClient();
  const inherited = useContext(PortalContainerContext);
  if (disabled) return <>{children}</>;
  if (!isClient) return null;
  // 搬出去的浮层不继承触发处的 Field 连线与局部尺寸。原地渲染(disabled)保持原样。
  return createPortal(<LayerBoundary>{children}</LayerBoundary>, resolveContainer(container ?? inherited));
}
