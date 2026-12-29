"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef } from "react";

import { useControlSize } from "../control-size";
import { standardControlSize, type ControlSize, type StandardControlSize } from "../control-size-tokens";
import { textWidthUnits } from "./content-width";

/**
 * 按内容定宽的控件区:FilterBar 的控件行、BlockHeader / CardHeader 的工具条在根上开启。
 * 区内、且不在 Field / 表单栅格里的单选 `FieldSelect` 与单个 `PeriodPicker` 按最宽内容定宽(选中前后不变);
 * 区外宽度归容器(堆叠布局、表格单元格、antd `Form.Item` 照旧铺满)。宿主自排的工具条行要同样定宽,根上包 `<ContentSizedScope value>`。
 */
const ContentSizedContext = createContext(false);

export const ContentSizedScope = ContentSizedContext.Provider;

/** 当前是否在按内容定宽的控件区里。 */
export function useContentSizedControls(): boolean {
  return useContext(ContentSizedContext);
}

/** 控件报给所在列的文字:已选名字、选项、占位里最宽的几段,与控件尺寸档(决定内边距与箭头位)。 */
export interface ContentTextsReport {
  texts: readonly string[];
  size: StandardControlSize;
}

/** `null` = 撤回(控件卸下或拿不到文字)。 */
export type ContentTextsReporter = (report: ContentTextsReport | null) => void;

/**
 * 按内容定宽的表格列(`EditableColumn.fit`)给格内控件的回报口:列宽要容纳下拉的已选值与选项,而选项平时不在 DOM 里,
 * 只有控件知道。区外(没有回报口)控件什么都不做。
 */
const ContentTextsContext = createContext<ContentTextsReporter | null>(null);

export const ContentTextsScope = ContentTextsContext.Provider;

/** 只报最宽的几段(按估算字宽):表格再逐段实测,选项很多时也只量这几段。 */
const REPORTED_TEXTS = 4;

/** `texts` 里估算最宽的 `count` 段(去掉空串与重复)。 */
export function widestTexts(texts: readonly (string | null | undefined)[], count = REPORTED_TEXTS): string[] {
  const unique = [...new Set(texts.filter((text): text is string => typeof text === "string" && text.trim() !== ""))];
  return unique
    .map((text) => ({ text, units: textWidthUnits(text) }))
    .sort((a, b) => b.units - a.units)
    .slice(0, count)
    .map((entry) => entry.text);
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type ReportedTexts = readonly (string | null | undefined)[] | null;

function resolveTexts(texts: ReportedTexts | (() => ReportedTexts)): ReportedTexts {
  return typeof texts === "function" ? texts() : texts;
}

/**
 * 控件把要显示的文字报给所在的按内容定宽列(`ContentTextsScope`);区外不做事。布局阶段报上,表格在首帧绘制前定宽。
 * `texts` 可给函数(选项多时只在区内才收集);`null` = 没有可报的文字(多选标签块、拿不到文字的选项),撤回上次的回报。
 */
export function useReportContentTexts(texts: ReportedTexts | (() => ReportedTexts), size?: ControlSize): void {
  const reporter = useContext(ContentTextsContext);
  const standard = standardControlSize(useControlSize(size));
  const resolved = reporter ? resolveTexts(texts) : null;
  const picked = resolved ? widestTexts(resolved) : null;
  const signature = picked ? JSON.stringify(picked) : null;
  const latest = useRef(picked);
  latest.current = picked;
  useIsomorphicLayoutEffect(() => {
    const current = latest.current;
    reporter?.(current && current.length > 0 ? { texts: current, size: standard } : null);
  }, [reporter, signature, standard]);
  // 卸下时撤回;换回报口时撤回旧的。
  useIsomorphicLayoutEffect(() => () => reporter?.(null), [reporter]);
}
