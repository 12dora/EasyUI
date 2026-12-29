"use client";

/**
 * 宿主自绘的可排序行:行元素铺 `rowProps`(`data-row-key`、拖拽状态、位移),拖柄元素铺 `handleProps`。
 * 同一组行须是同一父元素的直接子元素(落点按屏幕顺序在同组里算),且处在 `SortableScope` / `SortableList` 之内。
 */

import type { CSSProperties } from "react";

import type { MotionSpec } from "../motion-policy";
import { useSortActive, useSortController, useSortRowOffset, useSortRowState, type SortController } from "./sortable-controller";
import { useSortHandleProps, type SortHandleProps } from "./sortable-handle";
import type { SortRowState } from "./sortable-model";

export interface SortableRowProps {
  "data-row-key": string;
  /** 拖拽中的外观状态:`dragging` = 被拖的行;`before` / `after` = 落点在这一行之前 / 之后。 */
  "data-sort-state"?: Exclude<SortRowState, null>;
  /** 位移(动效全开时):拖动中让位的 `transform` 与过渡;不在拖时不给。 */
  style?: CSSProperties;
}

export interface SortableRow {
  rowProps: SortableRowProps;
  handleProps: SortHandleProps;
  state: SortRowState;
  /** 拖动中这一行的纵向位移(px);不位移(减弱动效)时恒为 0,此时按 `state` 画插入线。 */
  offset: number;
  /** 这一组是否在位移模式(动效全开)。 */
  displacing: boolean;
  disabled: boolean;
}

function requireController(controller: SortController | null): SortController {
  if (!controller) throw new Error("useSortableRow 须在 SortableScope / SortableList 之内使用");
  return controller;
}

function displacementStyle(spec: MotionSpec, offset: number, state: SortRowState): CSSProperties {
  return {
    transform: offset ? `translate3d(0, ${offset}px, 0)` : undefined,
    transition: `transform ${spec.duration}s cubic-bezier(${spec.ease.join(", ")})`,
    position: state === "dragging" ? "relative" : undefined,
    zIndex: state === "dragging" ? 1 : undefined,
  };
}

export function useSortableRow(rowKey: string): SortableRow {
  const controller = requireController(useSortController());
  const state = useSortRowState(rowKey);
  const offset = useSortRowOffset(rowKey);
  const active = useSortActive(controller.store);
  const handleProps = useSortHandleProps(controller, rowKey);
  const spec = controller.displace;
  const rowProps: SortableRowProps = { "data-row-key": rowKey };
  if (state) rowProps["data-sort-state"] = state;
  // 放下时过渡与位移一起去掉:宿主同一次提交里换了顺序,行直接停在新位置,不从旧位移再滑一次。
  if (spec && active) rowProps.style = displacementStyle(spec, offset, state);
  return { rowProps, handleProps, state, offset, displacing: spec !== null, disabled: controller.disabled };
}
