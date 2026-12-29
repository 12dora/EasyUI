"use client";

/**
 * 模拟视口宽度 —— 在桌面浏览器里预览「手机宽度」时,让挂在 `document.body` 上的浮层(Dialog / SlideOver)
 * 与 `useIsPhone` / `useOverlayCompact` 都按该宽度的真手机行事。
 *
 * 只给页面内容限宽(如 `max-w-[390px]`)不够:浮层是 portal,不受那层限宽,视口媒体查询读的又是真实窗口,
 * 于是预览里 Dialog 仍是桌面卡片、SlideOver 宽度按整个窗口算、表格不换卡片。
 *
 * React context 穿过 portal(沿 React 树而不是 DOM 树),所以只要 Dialog / SlideOver 在 `SimulatedViewportProvider`
 * 的 React 子树里,即使渲染到 body 也读得到。没有 Provider(或 `width={null}`)时一切照真实视口。
 */
import { createContext, createElement, useContext, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import { BREAKPOINTS_REM, readRootFontPx } from "../breakpoints";

/** 服务端 / 水合那一帧假定的根字号(浏览器默认 16px)。 */
const SERVER_ROOT_FONT_PX = 16;

/** `null` = 没有模拟,按真实视口。 */
const SimulatedViewportContext = createContext<number | null>(null);

export interface SimulatedViewportProviderProps {
  /** 模拟的视口宽度(px,如 390);`null` / 非正数 = 取消外层的模拟、回到真实视口。 */
  width: number | null;
  children?: ReactNode;
}

/** 声明其子树(含 portal 出去的浮层)处在 `width` px 宽的视口里;嵌套时内层覆盖外层。 */
export function SimulatedViewportProvider({ width, children }: SimulatedViewportProviderProps) {
  const value = typeof width === "number" && Number.isFinite(width) && width > 0 ? width : null;
  return createElement(SimulatedViewportContext.Provider, { value }, children);
}

/** 最近的模拟视口宽度(px);没有模拟为 `null`。 */
export function useSimulatedViewportWidth(): number | null {
  return useContext(SimulatedViewportContext);
}

/** 模拟宽度是否落在手机断点内(< 48rem,按 `fontPx` 换算,缺省读当前根字号);没有模拟为 `false`。 */
export function isSimulatedPhoneWidth(width: number | null, fontPx: number = readRootFontPx()): boolean {
  return width !== null && width < BREAKPOINTS_REM.viewport.md * fontPx;
}

const noopSubscribe = () => () => undefined;

/**
 * 处在「模拟的手机视口」里:模拟宽度 < 48rem(与 `PHONE_MEDIA_QUERY` 同为 rem 口径,用户调大浏览器默认字号时断点跟着走)。
 * Dialog / SlideOver 据此切到手机形态(整宽 sheet、16px 留白)。
 *
 * 水合稳定:服务端与水合那一帧按 16px 根字号判定(`getServerSnapshot`),水合后立刻按真实根字号重判
 * (`useSyncExternalStore`),根字号不是 16px 时不会出现服务端 / 客户端输出不一致。根字号运行中不订阅(极少变化,下次渲染即生效)。
 */
export function useSimulatedPhone(): boolean {
  const width = useSimulatedViewportWidth();
  return useSyncExternalStore(
    noopSubscribe,
    () => isSimulatedPhoneWidth(width),
    () => isSimulatedPhoneWidth(width, SERVER_ROOT_FONT_PX),
  );
}

/**
 * Dialog / SlideOver 左右留白:真实视口靠 `max-md:` 在 < md 收到 16px;模拟手机里视口媒体查询不命中,
 * 所以直接写 16px。其余形态(桌面)读 `--ui-dialog-px`(随「行距」)。
 */
export function overlayInlinePad(simulatedPhone: boolean): string {
  return simulatedPhone ? "px-4" : "px-[var(--ui-dialog-px,24px)] max-md:px-4";
}

/**
 * Dialog / SlideOver 正文留白:保留 `scrollbar-gutter: stable` 防止展开时横向抖动,
 * 同时按实际预留槽宽(`--ui-body-gutter`,覆盖式滚动条为 0)扣减行末内边距,
 * 让非覆盖式滚动条下满宽正文右缘与标题栏 / 页脚对齐。
 */
export function overlayBodyPad(simulatedPhone: boolean): string {
  return simulatedPhone
    ? "px-4 pe-[max(0px,calc(1rem-var(--ui-body-gutter,0px)))] py-4"
    : `${overlayInlinePad(false)} pe-[max(0px,calc(var(--ui-dialog-px,24px)-var(--ui-body-gutter,0px)))] max-md:pe-[max(0px,calc(1rem-var(--ui-body-gutter,0px)))] py-[var(--ui-dialog-py,20px)] max-md:py-4`;
}

export function overlayBodyStyle(gutter: number): CSSProperties {
  return gutter > 0
    ? ({ scrollbarGutter: "stable", "--ui-body-gutter": `${gutter}px` } as CSSProperties)
    : { scrollbarGutter: "stable" };
}
