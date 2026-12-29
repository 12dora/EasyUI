"use client";

import { useCallback, useEffect, useState } from "react";

import { useMeasureGate } from "./measure-gate";

/** 内容比可视宽度多出这么多(px)才算溢出:吸收亚像素取整,刚好放得下时不进入滚动。 */
export const SEGMENTED_OVERFLOW_SLACK_PX = 1;

/** 选项行里的选项按钮(按元素类型取:选中滑块是绝对定位的 span 装饰,不算内容;不看 data 属性,宿主的 `dataOptionAttribute` 可以是任何名字)。 */
function optionChildren(element: Element): Element[] {
  return Array.from(element.children).filter((child) => child.tagName === "BUTTON");
}

/**
 * 选项本身(第一个选项左缘到最后一个选项右缘)比选项行宽出多少(px);没有选项或量到 0 宽(未布局 / `display: none`)返回 null。
 * 不用 `scrollWidth`:粗指针下选项的命中区(easy-hit 的 `::after`,绝对定位、至少 44px 宽)会伸出窄选项两侧,
 * 最后一个选项右侧伸出的那几像素(32px 的选项是 6px)计入 scrollWidth,却不是内容 —— 按它判断会让放得下的控件进入滚动。
 * 选项行没有横向内边距 / 边框,边框盒宽 = 可视宽;两端选项的差值与滚动位置无关。
 */
export function segmentedContentOverflow(element: Element): number | null {
  const options = optionChildren(element);
  const first = options[0];
  const last = options[options.length - 1];
  const width = element.getBoundingClientRect().width;
  if (!first || !last || width === 0) return null;
  return last.getBoundingClientRect().right - first.getBoundingClientRect().left - width;
}

/**
 * 分段切换的选项行是否真的放不下:选项总宽 > 选项行宽 + 1px(`segmentedContentOverflow`)。只有这时滚动层才打开横向滚动 ——
 * 平时它是 `overflow: visible`,不裁任何东西(描边、圆角、选中项投影、触屏命中区)。
 *
 * 何时量(避免每次重渲染都 getBoundingClientRect 造成布局抖动):
 * - 挂载、`signature`(选项 / 选中值 / 尺寸档等决定选项盒子的输入)或选项行文字变化时,在 layout 阶段同步量一次
 *   (`useMeasureGate`,首帧不闪);父级无关的重渲染不读布局。
 * - 盒子变化(父容器变宽变窄、字体就绪)由 ResizeObserver 触发,在回调里同步量(回调本身就在布局之后、绘制之前,一批条目一次回调)。
 * - `optionsKey`(选项集合,不含选中值)变了才重新观察新的选项按钮;只换选中值不重连观察器。
 * 量到 0 宽(未布局 / `display: none`)时沿用上次判定。开关滚动不改变任何盒子的宽度(滚动条隐藏),不会来回抖。
 */
export function useSegmentedOverflow(node: HTMLElement | null, signature: string, optionsKey: string): boolean {
  const [overflowing, setOverflowing] = useState(false);
  const measure = useCallback(() => {
    const over = node ? segmentedContentOverflow(node) : null;
    if (over === null) return;
    const next = over > SEGMENTED_OVERFLOW_SLACK_PX;
    setOverflowing((current) => (current === next ? current : next));
  }, [node]);
  useMeasureGate(node, signature, measure);
  useEffect(() => {
    if (!node || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    // 选项行本身不缩时(父容器更宽),内容变宽体现在轨道 / 根节点的盒子上。
    for (const child of optionChildren(node)) observer.observe(child);
    return () => observer.disconnect();
    // optionsKey 变了(选项换了)要改观察新的选项按钮。
  }, [node, measure, optionsKey]);
  return overflowing;
}
