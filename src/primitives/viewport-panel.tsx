"use client";

import type { UiLocale } from "../label-locale";
import { useEffect, useRef, type ReactNode } from "react";

import { Icon } from "../icons/icon";
import type { MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { Portal } from "./portal";
import { useViewportPanel, type ViewportPanelOptions } from "./use-viewport-panel";
import { VIEWPORT_PANEL_LABEL_CATALOG, type ViewportPanelLabels } from "./viewport-panel-labels";
import type { Dock, Size } from "./viewport-panel-model";

export type { ViewportPanelLabels } from "./viewport-panel-labels";
export { useViewportPanel, type ViewportPanelHandleProps, type ViewportPanelOptions, type ViewportPanelState } from "./use-viewport-panel";
export { readMainBounds } from "./viewport-panel-dom";
export {
  BOTTOM_SNAP_PX,
  DEFAULT_DOCK,
  NUDGE_PX,
  PANEL_EDGE_GAP,
  clampPoint,
  nudgeDock,
  panelBounds,
  parseDock,
  pointOf,
  serializeDock,
  snapTo,
  type Bounds,
  type Dock,
  type DockX,
  type PanelBoundsInput,
  type Point,
  type Size,
} from "./viewport-panel-model";

export interface ViewportPanelProps {
  /** 会话存档键:同一个键的面板在整个会话里记住停靠。 */
  storageKey: string;
  /** 量可用区域;缺省视口 ∩ 外壳 `<main>` 可视带。宿主有吸顶页眉 / 内容栏 / 页脚时自己量。 */
  getBounds?: ViewportPanelOptions["getBounds"];
  /** 额外盯尺寸的节点(吸顶页眉、内容栏)。 */
  observe?: ViewportPanelOptions["observe"];
  /** 拖柄行的内容(标题、收起按钮);整行可拖,行内按钮照常可点。 */
  bar: ReactNode;
  children: ReactNode;
  defaultDock?: Dock;
  /**
   * 停靠或尺寸变化时回调(量到尺寸之后才开始):宿主据此给主区留位,
   * 如贴底时在内容末尾垫 `size.height + PANEL_EDGE_GAP`、贴右时收窄右侧内容。
   * 卸载时不再回调:宿主关闭面板(不再渲染)时自己按 `open` 清掉留位。
   */
  onLayoutChange?: (layout: ViewportPanelLayout) => void;
  motion?: MotionProp;
  labels?: Partial<ViewportPanelLabels>;
  locale?: UiLocale;
  testId?: string;
  className?: string;
}

/** 面板对外的布局:停靠(贴哪条边、是否贴底)与外框尺寸。 */
export interface ViewportPanelLayout {
  dock: Dock;
  size: Size;
}

/** 停靠 / 尺寸变了才回调;回调本身变化不重发。 */
function useLayoutReport(dock: Dock, size: Size, onLayoutChange: ((layout: ViewportPanelLayout) => void) | undefined) {
  const callback = useRef(onLayoutChange);
  useEffect(() => {
    callback.current = onLayoutChange;
  });
  const measured = size.width > 0 || size.height > 0;
  useEffect(() => {
    if (measured) callback.current?.({ dock: { x: dock.x, y: dock.y }, size: { width: size.width, height: size.height } });
  }, [dock.x, dock.y, measured, size.width, size.height]);
}

const KEYS = "ArrowLeft ArrowRight ArrowUp ArrowDown";

const GRIP_CLASS =
  "easy-hit inline-flex size-6 shrink-0 cursor-grab items-center justify-center rounded-[var(--radius-control)] text-ink-faint " +
  "hover:text-ink-soft active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]";

function partTestId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

/**
 * 视口内拖动面板(打分、计算器、对照预览一类常驻浮窗):`Portal` 到 `body`、`position: fixed`。
 *
 * - 拖柄行整行可拖(行内按钮 / 输入框照常点),松手吸到左 / 右边,离底 64px 内贴底;
 *   键盘用行首的把手按钮:←/→ 换边、↑/↓ 每次 24px。
 * - 位置夹在可用区域内(缺省视口 ∩ 外壳 `<main>` 可视带,各留 8px);面板高度封顶为可用带高,正文自滚。
 * - 停靠按 `storageKey` 存 sessionStorage(读写失败、坏数据都回落 `defaultDock`)。
 * - 过渡跟随 `MotionPolicy`,减少动效时直接落位;拖动中不加过渡。
 * - 停靠与尺寸经 `onLayoutChange` 报给宿主(主区留位);根节点同时标 `data-dock-x`(left / right)与贴底时的 `data-dock-bottom`。
 * testId:`-bar` / `-grip` / `-body`;根节点 `data-dragging`。
 */
export function ViewportPanel({ storageKey, getBounds, observe, bar, children, defaultDock, onLayoutChange, motion, labels, locale, testId, className }: ViewportPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const text = useDefaultLabels(VIEWPORT_PANEL_LABEL_CATALOG, labels, locale);
  const panel = useViewportPanel({ panelRef, storageKey, getBounds, observe, defaultDock, motion });
  const { onKeyDown, ...pointer } = panel.handleProps;
  useLayoutReport(panel.dock, panel.size, onLayoutChange);
  return (
    <Portal>
      <div
        ref={panelRef}
        style={panel.style}
        className={`fixed z-30 flex w-max max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-lg border border-hairline bg-paper shadow-raised ${className ?? ""}`.trim()}
        data-part="viewport-panel"
        data-dragging={panel.dragging ? "true" : undefined}
        data-dock-x={panel.dock.x}
        data-dock-bottom={panel.dock.y === "bottom" ? "true" : undefined}
        data-test-id={testId}
      >
        <div {...pointer} className="flex shrink-0 touch-none select-none items-center gap-2 border-b border-hairline-soft px-2 py-1.5" data-part="viewport-panel-bar" data-test-id={partTestId(testId, "bar")}>
          <button
            type="button"
            aria-label={text.grip}
            title={text.grip}
            aria-keyshortcuts={KEYS}
            onKeyDown={onKeyDown}
            className={GRIP_CLASS}
            data-panel-grip=""
            data-part="viewport-panel-grip"
            data-test-id={partTestId(testId, "grip")}
          >
            <Icon glyph="gripVertical" size={14} />
          </button>
          <div className="min-w-0 flex-1">{bar}</div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto" data-part="viewport-panel-body" data-test-id={partTestId(testId, "body")}>
          {children}
        </div>
      </div>
    </Portal>
  );
}
