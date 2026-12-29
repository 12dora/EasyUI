"use client";

/**
 * 紧凑版式判定 —— 「表格换卡片」与「Card 去外观(phoneSurface="plain")」共用的唯一一处。
 *
 * 以前两边各判各的:表格看视口(< 48rem),Card 看工作区容器查询(ws-md = 40rem)。侧栏展开时
 * 两条线错开,于是出现「卡片列表套在带框的卡片里」和「桌面表格没有卡片外框」两种错位。
 * 现在统一按**内容实际可用宽度**判定,优先级:
 * 1. 最近的 `CompactLayoutProvider`(Dialog / SlideOver 正文按自身宽度给,宿主也可以强制);
 * 2. AppShell 工作区宽度 < ws-md(`useWorkspaceAtLeast("md")`);
 * 3. 不在 AppShell 里(或首次测量前):视口 < 48rem(`useIsPhone`),与旧行为一致。
 * 服务端一律「不紧凑」(桌面形态),水合后再切。
 */

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { BREAKPOINTS_REM, readRootFontPx } from "../breakpoints";
import { useWorkspaceAtLeast } from "../shell/workspace";
import { entrySize, observeOwn, readElementSize } from "./element-width-core";
import { useElementSize, type ElementSize } from "./use-element-size";
import { useIsPhone } from "./use-media-query";

/** `true` / `false` = 强制;`null` = 不知道,继续往外找。 */
const CompactLayoutContext = createContext<boolean | null>(null);

export interface CompactLayoutProviderProps {
  /** 该区域是否紧凑;`null`(如容器还没测到宽度)= 交给外层判定。 */
  compact: boolean | null;
  children?: ReactNode;
}

/** 给一块区域指定紧凑与否:Dialog / SlideOver 正文用 `useOverlayCompact` 的测量值,宿主可直接写死。 */
export function CompactLayoutProvider({ compact, children }: CompactLayoutProviderProps) {
  const outer = useContext(CompactLayoutContext);
  return createElement(CompactLayoutContext.Provider, { value: compact ?? outer }, children);
}

const noopSubscribe = () => () => undefined;

/** 服务端与水合那一帧为 false,之后为 true。 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/**
 * 三态判定:`null` = 还不知道(服务端渲染 / 水合那一帧,且没有 Provider、工作区也没测到)。
 * Card 在 `null` 时保留 0.7.0 的 ws-md 容器查询类,首屏与服务端输出一致;表格把 `null` 当「不紧凑」。
 */
export function useCompactLayoutState(): boolean | null {
  const forced = useContext(CompactLayoutContext);
  const workspaceWide = useWorkspaceAtLeast("md");
  const phone = useIsPhone();
  const hydrated = useHydrated();
  if (forced !== null) return forced;
  if (workspaceWide !== null) return !workspaceWide;
  return hydrated ? phone : null;
}

/** 当前内容区是否紧凑(窄于 ws-md);表格卡片切换与 Card `phoneSurface="plain"` 都读它。 */
export function useCompactLayout(): boolean {
  return useCompactLayoutState() ?? false;
}

/** 宽度(px)是否窄于阈值(rem,默认 ws-md);与工作区断点同口径(rem × 当前根字号)。 */
export function isCompactWidth(width: number, fontPx: number = readRootFontPx(), thresholdRem: number = BREAKPOINTS_REM.workspace.md): boolean {
  return width < thresholdRem * fontPx;
}

export interface CompactContainerOptions {
  /** 阈值(rem),默认 ws-md(40)。 */
  thresholdRem?: number;
  /** 量哪个盒:`content`(默认,去掉内边距)或 `border`(整块面板宽)。 */
  box?: "content" | "border";
}

export interface CompactContainer {
  /** 挂到要测量的容器上(回调 ref)。 */
  ref: (element: HTMLElement | null) => void;
  /** 容器是否窄于阈值;测到之前为 `null`。 */
  compact: boolean | null;
}

/**
 * 按某个容器自身的宽度判定紧凑:
 *
 *   const body = useCompactContainer();
 *   <div ref={body.ref}><CompactLayoutProvider compact={body.compact}>{children}</CompactLayoutProvider></div>
 *
 * 宽度由 `useElementSize` 的 `select` 换算成判定结果:只有跨过阈值时本组件才重渲染,同侧的宽度变化与高度变化都不重渲染,
 * 根字号也只在宽度变化时读。挂上时在 layout 阶段同步量一次,绘制前就定形态(打开时不会先画表格再变卡片)。
 * 量到之前为 `null`(交给外层);之后宽度为 0(隐藏的页签、折叠面板)沿用上一次的判定,隐藏期间不翻形态、再显示时不重挂。
 */
export function useCompactContainer({ thresholdRem, box = "content" }: CompactContainerOptions = {}): CompactContainer {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const ref = useCallback((next: HTMLElement | null) => setElement(next), []);
  const select = useCallback(
    (size: ElementSize, previous: boolean | null | undefined): boolean | null =>
      size.width > 0 ? isCompactWidth(size.width, undefined, thresholdRem) : (previous ?? null),
    [thresholdRem],
  );
  const compact = useElementSize(element, { box, axis: "width", select });
  return { ref, compact: compact ?? null };
}

/**
 * Dialog / SlideOver 正文用:按面板 border-box 与 `BREAKPOINTS_REM.overlayCompact`(30rem,比 ws-md 低 —— md / lg 面板里表格照旧是表格)判定;视口本身是手机时直接紧凑
 * (不等测量)。默认 Dialog(36rem)与 SlideOver md / lg 在桌面上保留表格,24 / 28rem 的窄抽屉换卡片。
 */
export function useOverlayCompact(): CompactContainer {
  const container = useCompactContainer({ thresholdRem: BREAKPOINTS_REM.overlayCompact, box: "border" });
  const phone = useIsPhone();
  return { ref: container.ref, compact: phone ? true : container.compact };
}

export interface OverlayBodyState extends CompactContainer {
  /** 滚动条保留槽宽(px);覆盖式滚动条或未测到时为 0。 */
  gutter: number;
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

interface MeasuredOverlayBody {
  readonly compact: boolean | null;
  readonly gutter: number;
}

const INITIAL_OVERLAY_BODY: MeasuredOverlayBody = { compact: null, gutter: 0 };

function nextOverlayBody(
  previous: MeasuredOverlayBody,
  element: HTMLElement,
  borderWidth: number,
): MeasuredOverlayBody {
  const compact = borderWidth > 0 ? isCompactWidth(borderWidth, undefined, BREAKPOINTS_REM.overlayCompact) : previous.compact;
  const gutter = element.offsetWidth > 0 ? Math.max(0, element.offsetWidth - element.clientWidth) : previous.gutter;
  return compact === previous.compact && gutter === previous.gutter ? previous : { compact, gutter };
}

/**
 * Dialog / SlideOver 正文共用:分别订阅滚动节点真实的 `border-box` 与 `content-box`,任一变化都重算紧凑版式
 * (`border-box < 30rem`)与滚动条保留槽宽(`offsetWidth - clientWidth`) —— 面板等外宽切换滚动条(只变内容宽)或
 * 面板外宽与槽宽同帧等量变化导致内容宽不变(只变边框宽)时都能即时更新,避免正文右沿与页脚错位。
 */
export function useOverlayBody(): OverlayBodyState {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [measured, setMeasured] = useState<MeasuredOverlayBody>(INITIAL_OVERLAY_BODY);
  const ref = useCallback((next: HTMLElement | null) => setElement(next), []);
  useIsomorphicLayoutEffect(() => {
    if (!element) return undefined;
    const sync = (borderWidth: number) => setMeasured((previous) => nextOverlayBody(previous, element, borderWidth));
    sync(readElementSize(element, "border").width);
    if (typeof ResizeObserver === "undefined") return undefined;
    const onResize = (entries: readonly ResizeObserverEntry[]) => {
      const entry = entries[entries.length - 1];
      if (entry) sync(entrySize(entry, "border").width);
    };
    const stopBorder = observeOwn([element], onResize, "border");
    const stopContent = observeOwn([element], onResize, "content");
    return () => {
      stopBorder();
      stopContent();
    };
  }, [element]);
  const phone = useIsPhone();
  return { ref, compact: phone ? true : measured.compact, gutter: measured.gutter };
}
