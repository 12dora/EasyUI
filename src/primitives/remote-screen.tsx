"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";

import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { REMOTE_SCREEN_LABEL_CATALOG, type RemoteScreenLabels } from "./remote-screen-labels";
import {
  REMOTE_MOVE_INTERVAL_MS,
  isRemoteTypingKey,
  remoteModifiersOf,
  remoteKeyInput,
  remotePointFrom,
  type RemoteKeyInput,
  type RemotePointerInput,
  type RemoteViewport,
  type RemoteWheelInput,
} from "./remote-screen-model";
import { partId } from "./test-id";

export type { RemoteScreenLabels } from "./remote-screen-labels";
export {
  REMOTE_MOVE_INTERVAL_MS,
  isRemoteTypingKey,
  remoteModifiersOf,
  remoteKeyInput,
  remotePointFrom,
  type RemoteBoxRect,
  type RemoteKeyInput,
  type RemoteModifiers,
  type RemotePoint,
  type RemotePointerInput,
  type RemoteViewport,
  type RemoteWheelInput,
} from "./remote-screen-model";

export interface RemoteScreenProps {
  /** 当前一帧:图片地址(含 data: / blob: 地址)或图片 Blob(组件自建对象地址,换帧 / 卸载时释放)。null = 还没有画面。 */
  frame: string | Blob | null;
  /** 远端视口尺寸;画面按它的宽高比显示,指针坐标按它换算。 */
  viewport: RemoteViewport;
  /** 指针按下 / 抬起 / 移动(移动按 `moveIntervalMs` 节流,拖动时带按住的键)。 */
  onPointer?: (input: RemotePointerInput) => void;
  /** 滚轮(画面上的滚轮不再滚动页面)。 */
  onWheel?: (input: RemoteWheelInput) => void;
  /** 画面有焦点时的按键(经 `shouldForwardKey` 筛过,已 `preventDefault`)。 */
  onKey?: (input: RemoteKeyInput) => void;
  /** 哪些按键转发;缺省 `isRemoteTypingKey`(组合键、Tab、输入法组字留给页面)。 */
  shouldForwardKey?: (event: KeyboardEvent) => boolean;
  /** 移动的最小发送间隔(毫秒),缺省 33;0 = 不节流。 */
  moveIntervalMs?: number;
  /** 只看不操作:不转发任何输入,画面仍可聚焦。 */
  disabled?: boolean;
  /** 状态浮层(连接中、已断开 + 重连按钮等),盖在画面上;浮层上的点击不转发给远端。 */
  overlay?: ReactNode;
  /** 画面读屏名(如「网关浏览器画面」);缺省目录 `label`。 */
  label?: string;
  labels?: Partial<RemoteScreenLabels>;
  locale?: UiLocale;
  /** 外框附加类(宽度、最大高度等);画面按视口宽高比自适应。 */
  className?: string;
  /** 根 test id;画面 `-screen`,图片 `-image`,浮层 `-overlay`。 */
  testId?: string;
}

/** Blob 帧 → 对象地址;换帧或卸载时释放上一个。字符串帧原样使用。 */
function useFrameSrc(frame: string | Blob | null): string | null {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const blob = typeof frame === "string" ? null : frame;
  useEffect(() => {
    if (!blob) {
      setBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return typeof frame === "string" ? frame : blobUrl;
}

/** 最新的属性(事件回调、视口)放进 ref:原生滚轮监听只挂一次,不随每帧重绑。 */
function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

function pointOf(element: HTMLElement, event: { clientX: number; clientY: number }, viewport: RemoteViewport) {
  return remotePointFrom(element.getBoundingClientRect(), event.clientX, event.clientY, viewport);
}

/** 滚轮用原生非被动监听:React 的 onWheel 是被动的,`preventDefault` 拦不住页面滚动。 */
function useWheelForwarding(screenRef: RefObject<HTMLDivElement | null>, props: RefObject<RemoteScreenProps>) {
  useEffect(() => {
    const element = screenRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const { onWheel: forward, disabled, viewport } = props.current;
      if (disabled || !forward) return;
      event.preventDefault();
      const point = pointOf(element, event, viewport);
      if (point) forward({ point, deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode, modifiers: remoteModifiersOf(event) });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [screenRef, props]);
}

/** 按下后捕获指针:拖动(滑块)离开画面也继续收到移动与抬起;不支持或指针已失效时忽略。 */
function capture(element: HTMLElement, pointerId: number): void {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // 捕获只是拖动时的增强,失败不影响已发送的按下事件。
  }
}

type PointerHandler = (event: ReactPointerEvent<HTMLDivElement>) => void;

/** 指针转发:按下 / 抬起不节流;移动节流并带按住的键;被系统取消(pointercancel)时补发抬起,远端不会卡在拖动中。 */
function usePointerForwarding(props: RefObject<RemoteScreenProps>): { down: PointerHandler; up: PointerHandler; move: PointerHandler; cancel: PointerHandler } {
  const pressed = useRef<number | null>(null);
  const lastMove = useRef(Number.NEGATIVE_INFINITY);
  const send = (kind: RemotePointerInput["kind"], event: ReactPointerEvent<HTMLDivElement>, button: number | null) => {
    const { onPointer, disabled, viewport } = props.current;
    if (disabled || !onPointer) return false;
    const point = pointOf(event.currentTarget, event, viewport);
    if (!point) return false;
    onPointer({ kind, point, button, buttons: event.buttons, pointerType: event.pointerType, modifiers: remoteModifiersOf(event) });
    return true;
  };
  const down: PointerHandler = (event) => {
    event.currentTarget.focus({ preventScroll: true });
    if (!send("down", event, event.button)) return;
    pressed.current = event.button;
    capture(event.currentTarget, event.pointerId);
  };
  const up: PointerHandler = (event) => {
    if (pressed.current === null) return;
    pressed.current = null;
    send("up", event, event.button);
  };
  const move: PointerHandler = (event) => {
    const now = performance.now();
    if (now - lastMove.current < (props.current.moveIntervalMs ?? REMOTE_MOVE_INTERVAL_MS)) return;
    if (send("move", event, pressed.current)) lastMove.current = now;
  };
  const cancel: PointerHandler = (event) => {
    const button = pressed.current;
    if (button === null) return;
    pressed.current = null;
    send("up", event, button);
  };
  return { down, up, move, cancel };
}

function useKeyForwarding(props: RefObject<RemoteScreenProps>) {
  return (kind: "down" | "up", event: ReactKeyboardEvent<HTMLDivElement>) => {
    const { onKey, disabled, shouldForwardKey = isRemoteTypingKey } = props.current;
    if (disabled || !onKey || !shouldForwardKey(event.nativeEvent)) return;
    event.preventDefault();
    onKey(remoteKeyInput(kind, event.nativeEvent));
  };
}

function ScreenImage({ src, testId }: { src: string | null; testId: string | undefined }) {
  if (!src) return null;
  // 实时画面:每帧换地址,不走懒加载与尺寸优化;不可拖走(拖动要转发给远端)。
  return <img src={src} alt="" draggable={false} className="pointer-events-none block size-full object-fill" data-part="remote-screen-image" data-test-id={partId(testId, "image")} />;
}

/**
 * 远程画面:显示宿主推来的画面帧(图片地址或 Blob),把指针(按下 / 抬起 / 移动,拖动带按住的键)、滚轮
 * (非被动,页面不跟着滚)与键盘(画面有焦点时)按远端视口坐标交给回调;右键菜单不弹。
 * 不含任何连接:WebSocket / CDP 等传输由宿主负责。画面可 Tab 聚焦(`role="application"`),点击画面即聚焦。
 */
export function RemoteScreen(props: RemoteScreenProps) {
  const text = useDefaultLabels(REMOTE_SCREEN_LABEL_CATALOG, props.labels, props.locale);
  const latest = useLatest(props);
  const screenRef = useRef<HTMLDivElement>(null);
  const src = useFrameSrc(props.frame);
  const pointer = usePointerForwarding(latest);
  const forwardKey = useKeyForwarding(latest);
  useWheelForwarding(screenRef, latest);
  const { width, height } = props.viewport;
  return (
    <div data-part="remote-screen" className={`relative w-full ${props.className ?? ""}`.trim()} data-test-id={props.testId}>
      <div
        ref={screenRef}
        role="application"
        aria-label={props.label ?? text.label}
        aria-disabled={props.disabled ? true : undefined}
        tabIndex={0}
        className="relative w-full cursor-default touch-none select-none overflow-hidden rounded-surface border border-hairline bg-paper-deep outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45"
        style={{ aspectRatio: width > 0 && height > 0 ? `${width} / ${height}` : undefined }}
        onPointerDown={pointer.down}
        onPointerUp={pointer.up}
        onPointerMove={pointer.move}
        onPointerCancel={pointer.cancel}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => forwardKey("down", event)}
        onKeyUp={(event) => forwardKey("up", event)}
        data-part="remote-screen-surface"
        data-test-id={partId(props.testId, "screen")}
      >
        <ScreenImage src={src} testId={props.testId} />
        {!src && !props.overlay ? <span className="absolute inset-0 flex items-center justify-center text-caption text-ink-faint">{text.noFrame}</span> : null}
      </div>
      {props.overlay ? (
        <div data-part="remote-screen-overlay" aria-live="polite" className="absolute inset-0 flex items-center justify-center rounded-surface bg-paper/80 p-4 text-center" data-test-id={partId(props.testId, "overlay")}>
          {props.overlay}
        </div>
      ) : null}
    </div>
  );
}
