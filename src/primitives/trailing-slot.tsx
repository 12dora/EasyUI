"use client";

import { useContext, type CSSProperties, type ReactNode } from "react";

import { ConsumerContext, HostContext, useSlotHostState } from "./trailing-slot-host";

/**
 * 页签行右端的「尾槽」:有自然页签行的表面用 `TrailingSlotScope` 声明本表面可以接收尾槽内容。
 * `FilterBar` 在左侧没有筛选控件、只有 `trailing`(或查询 / 重置)时,经 portal 把它送进尾槽,自己不占一行;
 * 没有尾槽(没有页签行,或在作用域之外)时 `FilterBar` 照常画自己的一行。
 *
 * - 谁来「当槽」:作用域里第一个 `TabList` 自动把槽放进自己的 `tab-list-trailing`(同一个外框、同一份内边距,不会双重缩进);
 *   作用域里没有 `TabList`(或它自己带了 `trailing`)时,由 `TrailingSlot` 兜底渲染。槽的容器只在有 `FilterBar` 申请时才出现;
 *   作用域里的 `TabList` 始终带一层外框(不带申请时是 `display: contents`,不改变版式),申请出现 / 消失只改类名、不重挂页签条(焦点与指示条保持)。
 * - 谁来「用槽」:`FilterBar` 只用「消费域」里的槽。`TrailingSlotScope` 缺省整个子树都是消费域;`consume={false}` 时只有 `TrailingSlotConsume` 包住的区域才是
 *   (如 `ListPageTemplate` 只有筛选区),`TrailingSlotBoundary` 切断(浮层经 `LayerBoundary` 已内置,正文区不在作用域里;
 *   `TabSwitchPanel` 的隐藏面板已内置)。
 * - 水合:是否上提只由 props 与是否在消费域内决定,服务端 / 首帧 / 槽尚未挂载都渲染为空,槽挂载后下一次提交才送入。
 */
export interface TrailingSlotScopeProps {
  /** 本表面是否真的有页签行(能渲染槽);false 时 `FilterBar` 走自己的一行。 */
  enabled: boolean;
  /** 整个子树都是消费域(缺省);false 时只有 `TrailingSlotConsume` 包住的区域能用。 */
  consume?: boolean;
  children: ReactNode;
}

/** 声明尾槽作用域;始终渲染同一个 Provider,`enabled` 变化不重挂子树。 */
export function TrailingSlotScope({ enabled, consume = true, children }: TrailingSlotScopeProps) {
  const host = useSlotHostState(enabled);
  return (
    <HostContext.Provider value={host}>
      <ConsumerContext.Provider value={consume ? host : null}>{children}</ConsumerContext.Provider>
    </HostContext.Provider>
  );
}

/** `consume={false}` 的作用域里,把这一块区域标为消费域(`FilterBar` 只在这里上提)。 */
export function TrailingSlotConsume({ children }: { children: ReactNode }) {
  const host = useContext(HostContext);
  return <ConsumerContext.Provider value={host}>{children}</ConsumerContext.Provider>;
}

export interface TrailingSlotBoundaryProps {
  /** 缺省 true 切断;传 false 原样透传外层(始终渲染同一个 Provider,开关变化不重挂子树)。如 `keepMounted` 的隐藏面板:`blocked={!active}`。 */
  blocked?: boolean;
  children: ReactNode;
}

/** 切断尾槽:子树里的 `FilterBar` 不上提、`TabList` 也不当槽(浮层 / 隐藏面板)。`LayerBoundary` 已内置。 */
export function TrailingSlotBoundary({ blocked = true, children }: TrailingSlotBoundaryProps) {
  const host = useContext(HostContext);
  const consumer = useContext(ConsumerContext);
  return (
    <HostContext.Provider value={blocked ? null : host}>
      <ConsumerContext.Provider value={blocked ? null : consumer}>{children}</ConsumerContext.Provider>
    </HostContext.Provider>
  );
}

export interface TrailingSlotProps {
  /** 版式由所在行决定(靠右、内边距、换行),这里不带任何视觉类。 */
  className?: string;
  style?: CSSProperties;
}

/**
 * 兜底尾槽节点:作用域里没有 `TabList` 当槽时(如视图行是 `SegmentedToggle`),放在页签行右端。
 * 有申请、且作用域里没有 `TabList` 候选时才渲染;不在作用域内不渲染。
 */
export function TrailingSlot({ className, style }: TrailingSlotProps) {
  const host = useContext(HostContext);
  if (host === null || !host.requested || host.candidates > 0 || host.owner !== null) return null;
  return <div ref={host.attach} className={className} style={style} data-part="trailing-slot" />;
}
