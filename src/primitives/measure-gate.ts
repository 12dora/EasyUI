"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * 只在几何可能变了时才测量的 layout effect 闸门。
 *
 * 每次提交只比较两样廉价的东西:调用方给的 `stamp`(决定几何的输入:key、选中项、方向、尺寸快照、字体就绪……
 * 拼成的字符串)与 `node.textContent`(标签是 JSX 时数据里看不到的文字变化,如后到的计数)。读 textContent 不触发布局;
 * 两者与节点都没变时不调 `measure`,父级无关的重渲染不再读 offset* / getBoundingClientRect。
 * `measure` 每次取本次渲染的闭包,不会用到旧值。
 */
export function useMeasureGate(node: HTMLElement | null, stamp: string, measure: () => void): void {
  const last = useRef<{ node: HTMLElement | null; stamp: string; text: string } | null>(null);
  useLayoutEffect(() => {
    const text = node?.textContent ?? "";
    const previous = last.current;
    if (previous && previous.node === node && previous.stamp === stamp && previous.text === text) return;
    last.current = { node, stamp, text };
    measure();
  });
}

/** 拼 stamp:各段之间用不可见分隔符,避免「a|b」与「a」「|b」撞上。 */
export function measureStamp(parts: readonly unknown[]): string {
  return parts.map(String).join("\u0001");
}

/** 页签数据里文字之外会改变触发器几何的部分:自带类名(字号 / 内边距)、禁用、按钮与链接两种渲染。 */
export interface GeometryTab {
  readonly key: string;
  readonly className?: string;
  readonly disabled?: boolean;
  readonly href?: string;
}

export function tabShapeSignature(tabs: readonly GeometryTab[]): string {
  return tabs.map((tab) => `${tab.key}\u0000${tab.className ?? ""}\u0000${tab.disabled ? 1 : 0}\u0000${tab.href === undefined ? 0 : 1}`).join("\u0002");
}
