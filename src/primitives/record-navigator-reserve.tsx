/**
 * RecordNavigator(逐条导航条)的占位:计数 / 位置按队列里最宽时的样子留宽(不可见占位与实际内容叠在同一格),翻到 10、100 时导航条不变宽。
 * 另给排版判定用的文字摘要(位置的纯文字、重算键)。
 */
import { isValidElement, type ReactElement, type ReactNode } from "react";

import { RecordNavigatorPosition, type RecordNavigatorPositionProps, type RecordNavigatorPositionSegment } from "./record-navigator-position";

export function titleOf(node: ReactNode): string | undefined {
  return typeof node === "string" || typeof node === "number" ? String(node) : undefined;
}

const DIGIT_RUNS = /\d+/g;
/** 位置每段数字至少按 2 位留宽(页码 / 页内序号翻到 10 时不变宽)。 */
const MIN_POSITION_DIGITS = 2;

/** 计数占位:每段数字都按最长那段的位数换成 9(「47 / 412」→「999 / 999」)。 */
export function recordNavigatorCounterReserve(text: string): string {
  const runs = text.match(DIGIT_RUNS);
  if (!runs) return text;
  const digits = Math.max(...runs.map((run) => run.length));
  return text.replace(DIGIT_RUNS, "9".repeat(digits));
}

/** 位置占位:每段数字换成同位数(至少 2 位)的 9。 */
export function positionTextReserve(text: string): string {
  return text.replace(DIGIT_RUNS, (run) => "9".repeat(Math.max(run.length, MIN_POSITION_DIGITS)));
}

function isPositionElement(node: ReactNode): node is ReactElement<RecordNavigatorPositionProps> {
  return isValidElement(node) && node.type === RecordNavigatorPosition;
}

function segmentReserve(segment: RecordNavigatorPositionSegment): RecordNavigatorPositionSegment {
  const value = segment.reserve ?? (typeof segment.value === "string" || typeof segment.value === "number" ? positionTextReserve(String(segment.value)) : segment.value);
  return { ...segment, value };
}

export function counterReserveOf(counter: ReactNode, explicit: ReactNode): ReactNode {
  if (explicit !== undefined) return explicit;
  const text = titleOf(counter);
  return text === undefined ? null : recordNavigatorCounterReserve(text);
}

export function positionReserveOf(position: ReactNode, explicit: ReactNode): ReactNode {
  if (explicit !== undefined) return explicit;
  const text = titleOf(position);
  if (text !== undefined) return positionTextReserve(text);
  if (isPositionElement(position)) return <RecordNavigatorPosition segments={position.props.segments.map(segmentReserve)} />;
  return null;
}

/** 位置的纯文字(计数悬停 title、排版重算的键用);拼不出时 undefined。 */
export function positionText(position: ReactNode): string | undefined {
  const text = titleOf(position);
  if (text !== undefined || !isPositionElement(position)) return text;
  const parts = position.props.segments.map((segment) => [segment.prefix, segment.value, segment.suffix].map(titleOf).filter(Boolean).join(" "));
  return parts.join(" · ");
}

/** 排版重算的键里用到的节点摘要:文字取文字,其它节点只记「有」。 */
export function keyOf(node: ReactNode): string {
  if (node === undefined || node === null || node === false) return "";
  if (isPositionElement(node)) return positionText(node) ?? "";
  return titleOf(node) ?? "#";
}
