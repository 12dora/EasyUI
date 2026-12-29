"use client";

import { forwardRef, useCallback, useRef, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode, type Ref } from "react";

import { useAnchoredPosition, useAnchorHiddenDismiss, useDismiss, useFocusReturn, type DismissReason, type ElementRef } from "./anchored-popover-hooks";
import type { AnchoredPosition, PopoverPlacement } from "./anchored-position";
import type { MotionProp } from "../motion-policy";
import { PopoverSurface } from "./popover-surface";
import { Portal, type PortalContainer } from "./portal";
import { LAYER_Z_CLASS } from "./layer-tiers";

export interface AnchoredPopoverProps extends Omit<ComponentPropsWithoutRef<"div">, "children" | "style"> {
  /** 是否打开;关闭即卸载(PopoverSurface 保留退场动效克隆)。 */
  open: boolean;
  /** 锚点(触发按钮等);位置按它的视口矩形计算。 */
  anchorRef: ElementRef;
  children: ReactNode;
  /** 首选位置,放不下时纵向翻转、横向夹进视口。默认 `bottom-start`。 */
  placement?: PopoverPlacement;
  /** 与锚点的间距(px),默认 4。 */
  offset?: number;
  /** 与视口边缘的最小距离(px),默认 8。 */
  viewportPadding?: number;
  /** 点外面 / Esc / 锚点滚出视口时回调;不给则调用方自己管关闭(锚点滚出视口时浮层仍会隐藏)。 */
  onDismiss?: (reason: DismissReason) => void;
  /** 关闭后焦点「无处可去」时还给锚点,默认 true。 */
  returnFocus?: boolean;
  /** 浮层最小宽度跟锚点一致(下拉选择类),默认 false。 */
  matchAnchorWidth?: boolean;
  /** 挂载目标,默认 `PortalContainerProvider` → `document.body`。 */
  container?: PortalContainer;
  /** 额外内联样式(不能覆盖 position / top / left)。 */
  style?: CSSProperties;
  /** 进出场动效,交给 PopoverSurface:缺省跟随最近的 `<MotionPolicy>`;`"none"` 关闭。 */
  motion?: MotionProp;
  testId?: string;
}

function setForwardedRef(ref: Ref<HTMLDivElement>, node: HTMLDivElement | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

interface PlacementStyleArgs {
  position: AnchoredPosition | null;
  anchor: HTMLElement | null;
  matchAnchorWidth: boolean;
  style?: CSSProperties;
}

/** 限高内滚;锚点滚出视口时先隐藏。 */
function fitStyle(position: AnchoredPosition | null): CSSProperties {
  if (!position) return {};
  return { maxHeight: position.maxHeight, overflowY: "auto", visibility: position.anchorHidden ? "hidden" : undefined };
}

/** fixed 视口坐标;首帧放 (0,0),layout effect 绘制前定位(不用 visibility 占位:隐藏元素拿不到焦点)。 */
function placementStyle({ position, anchor, matchAnchorWidth, style }: PlacementStyleArgs): CSSProperties {
  const minWidth = matchAnchorWidth && anchor ? anchor.offsetWidth : undefined;
  return {
    ...style,
    ...fitStyle(position),
    position: "fixed",
    minWidth: minWidth ?? style?.minWidth,
    top: position?.top ?? 0,
    left: position?.left ?? 0,
  };
}

/** 锚定浮层:portal 到 body,相对锚点定位(翻转 / 夹边 / 跟随滚动);外观由调用方给。 */
export const AnchoredPopover = forwardRef(function AnchoredPopover(
  {
    open,
    anchorRef,
    children,
    placement = "bottom-start",
    offset,
    viewportPadding,
    onDismiss,
    returnFocus = true,
    matchAnchorWidth = false,
    container,
    className = "",
    style,
    motion,
    testId,
    ...rest
  }: AnchoredPopoverProps,
  ref: Ref<HTMLDivElement>,
) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const attachRef = useCallback(
    (node: HTMLDivElement | null) => {
      panelRef.current = node;
      setForwardedRef(ref, node);
    },
    [ref],
  );
  const position = useAnchoredPosition({ open, anchorRef, panelRef, placement, offset, padding: viewportPadding });
  useDismiss({ open, insideRefs: [anchorRef, panelRef], onDismiss });
  useFocusReturn(open && returnFocus, anchorRef, panelRef);
  useAnchorHiddenDismiss(position, onDismiss);

  if (!open) return null;
  return (
    <Portal container={container}>
      <PopoverSurface
        ref={attachRef}
        {...rest}
        motion={motion}
        className={`${LAYER_Z_CLASS.popover} ${className}`.trim()}
        style={placementStyle({ position, anchor: anchorRef.current, matchAnchorWidth, style })}
        data-part="anchored-popover"
        data-placement={position?.placement ?? placement}
        data-test-id={testId}
      >
        {children}
      </PopoverSurface>
    </Portal>
  );
});
