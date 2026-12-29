"use client";

import { useEffect, useId, useState, useSyncExternalStore, type AnimationEvent, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { UiLocale } from "../label-locale";
import { DURATION } from "../motion";
import type { MotionDomLevel, MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { useEscapeCapture } from "./escape-capture";
import { useFocusTrap, type InitialFocusTarget } from "./focus-trap";
import { LayerBoundary } from "./layer-boundary";
import { LAYER_Z_CLASS } from "./layer-tiers";
import { lockPageScroll, unlockPageScroll } from "./scroll-lock";
import { SLIDE_OVER_LABEL_CATALOG, type SlideOverLabels } from "./slide-over-labels";
import { useGuardedClose, type GuardedCloseOptions } from "./slide-over-guard";
import { SLIDE_OVER_DEFAULT_WIDTH, SLIDE_OVER_SIZES, SlideOverBody, SlideOverFooter, SlideOverHeader, type SlideOverSize } from "./slide-over-parts";
import { useSimulatedViewportWidth } from "./simulated-viewport";
import { SlideOverBodySkeleton } from "./slide-over-body-skeleton";
import { deferMinHeight, SlideOverEnteredProvider, useDeferredInitialFocus, useSlideOverEnter, type SlideOverDeferBody } from "./slide-over-entered";
import { useExitPresence, useOverlayMotion } from "./use-overlay-motion";

export { useGuardedClose, type GuardedClose, type GuardedCloseOptions } from "./slide-over-guard";
export { useSlideOverEntered, type SlideOverDeferBody } from "./slide-over-entered";
export { SlideOverBodySkeleton, type SlideOverBodySkeletonProps } from "./slide-over-body-skeleton";
export { SlideOverHost, createSlideOverSelection, useSlideOverSelection, useSlideOverState, type SlideOverHostProps, type SlideOverSelection, type SlideOverState } from "./slide-over-selection";

export type SlideOverPhase = "open" | "closing" | "closed";

export interface SlideOverProps {
  open: boolean;
  /** Called on Esc and on a backdrop click. The host flips `open`; the sheet plays its exit, then unmounts. */
  onClose: () => void;
  /** Edge the sheet slides in from. Default `right`. */
  side?: "left" | "right";
  /** Accessible name of the sheet (`aria-label`). Optional when `title` is given (then `aria-labelledby` points at it). */
  label?: string;
  /** 文案覆盖(遮罩与标题栏关闭按钮的读屏名);缺省取 `SLIDE_OVER_LABEL_CATALOG`(按 `locale`)。 */
  labels?: Partial<SlideOverLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 标题;给了 title / eyebrow / description / actions 任一项即渲染与 Dialog 一致的标题栏(含关闭按钮)。 */
  title?: ReactNode;
  /** 标题下方的一段说明(muted,单段);面板经 `aria-describedby` 指向它。 */
  description?: ReactNode;
  /** 标题上方的眉题。 */
  eyebrow?: ReactNode;
  /** 标题栏右侧动作(关闭按钮左边)。 */
  actions?: ReactNode;
  /**
   * 底部固定动作条(与 Dialog / FormFooter 同外观,留出安全区;不随正文滚动)。详情滑窗的主动作也放这里(靠右),
   * 与 `FormSlideOver` 的提交按钮同一位置。
   */
  footer?: ReactNode;
  /** 底栏左侧附加内容(如「上一条 / 下一条」、次要说明),与 `FormSlideOver` / `ConfirmAction` 的 `footerStart` 同位;动作仍在 `footer`(靠右)。 */
  footerStart?: ReactNode;
  /** 宽度档位:sm 28 / md 36 / lg 42 / xl 46 / 2xl 60rem(不超过视口),按表单列数选(1 / 2 / ≈ 3 / 3 / 4 列,见 `SlideOverSize`)。都不给时为历史 24rem。 */
  size?: SlideOverSize;
  /** 任意宽度的逃生口(完整 Tailwind 宽度类,如 `w-[min(52rem,100vw)]`),给了即优先于 `size`;常规宽度用 `size`。 */
  widthClass?: string;
  /** 「不能关 / 动作进行中」:Esc / 遮罩 / 关闭按钮全部不关(Esc 仍被本层接住)。默认 false。数据加载不用它。 */
  busy?: boolean;
  /**
   * 关闭前确认(承载表单时传 `{ when: dirty }`):`when` 为真时 × / Esc / 遮罩先弹「放弃未保存的修改？」,选「放弃」才调 `onClose`。
   * 页脚「取消」走同一个确认:宿主用 `useGuardedClose(onClose, guard)` 拿 `requestClose`。`busy` 时照旧一律不关、不问。
   */
  confirmClose?: GuardedCloseOptions;
  /** 进退场动效(`useOverlayMotion`,与 Dialog 同一套);"none"、级别 none 或系统减少动态时关闭即卸载。 */
  motion?: MotionProp;
  /**
   * 入场动画结束时调用(每次打开一次;无动效时打开后即调用)。动画后再做的副作用(地址栏写回、聚焦重控件)挂这里,
   * 不要嗅探面板类名 / 关键帧名。正文里要读同一信号用 `useSlideOverEntered()`。
   */
  onEntered?: () => void;
  /**
   * 正文延后到入场结束再挂载(重子树不压在入场第一帧上):之前画一块固定最小高度的骨架(`true` 缺省 16rem,
   * 或 `{ minHeight }`,数字为 px)。无动效时立即挂载;退场期间正文保持挂载。标题栏与底栏不延后。数据请求不要跟着延后。
   */
  deferBody?: SlideOverDeferBody;
  /** Extra classes for the panel (it is already a full-height flex column on `bg-paper`). */
  className?: string;
  /** Control that receives focus on open (an element or any `{ focus() }` handle, e.g. a `Field*` ref); defaults to the panel itself. */
  initialFocusRef?: RefObject<InitialFocusTarget | null>;
  children: ReactNode;
  /** Test id of the root; parts get `-panel` / `-backdrop` / `-close` / `-title` / `-description` / `-footer`. */
  testId?: string;
}

/** 只认面板的退场关键帧。 */
const EXIT_KEYFRAMES: Record<"left" | "right", string> = { left: "easyDrawerPanelOut", right: "easyDrawerPanelOutRight" };

const noopSubscribe = () => () => undefined;

/** 水合后才为 true:portal 不进 SSR。 */
function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/** 贴边类:模拟视口里改读 `--simulated-inset`(窗口居中的模拟列的边距),完整字面量保证 Tailwind 扫描得到。 */
const EDGE_CLASS = {
  real: { right: "right-0 border-l", left: "left-0 border-r" },
  simulated: { right: "right-[max(0px,var(--simulated-inset))] border-l", left: "left-[max(0px,var(--simulated-inset))] border-r" },
} as const;

function panelClass(side: "left" | "right", closing: boolean, widthClass: string, className: string | undefined, simulated: boolean): string {
  const base = closing ? "easy-drawer-panel-exit" : "easy-drawer-panel-enter";
  const motion = side === "right" ? `${base}-right` : base;
  const edge = EDGE_CLASS[simulated ? "simulated" : "real"][side];
  return `${motion} absolute inset-y-0 ${edge} flex max-w-full flex-col border-hairline bg-paper shadow-overlay outline-none ${widthClass} ${className ?? ""}`.trim();
}

/**
 * 模拟视口(预览「手机宽度」)里的面板几何:宽度不超过模拟宽度(而不是 `100vw` = 整个窗口),并贴着居中的模拟列的边而不是窗口的边。
 * 宽度类仍然生效(`min(档位, 100vw)`),`maxWidth` 再把它夹到模拟宽度;没有模拟时返回 undefined,行为不变。
 */
function simulatedPanelStyle(simulatedWidth: number | null): CSSProperties | undefined {
  if (simulatedWidth === null) return undefined;
  return { maxWidth: simulatedWidth, "--simulated-inset": `calc((100% - ${simulatedWidth}px) / 2)` } as CSSProperties;
}

function suffixId(testId: string | undefined, suffix: string): string | undefined {
  return testId ? `${testId}-${suffix}` : undefined;
}

/** 左 / 右侧滑模态层:portal 到 body,焦点陷阱 + Esc / 遮罩关闭;退场期间保持挂载(`data-state="closing"`)。 */
export function SlideOver(props: SlideOverProps) {
  const { open, onClose, side = "right", busy = false } = props;
  // 与 Dialog 同一套退场;无动效时关闭即卸载。
  const overlayMotion = useOverlayMotion(props.motion);
  // 只认面板自己的退场关键帧(遮罩、子元素、迟到的入场事件都不算)。
  const presence = useExitPresence(open, overlayMotion.exitMs(DURATION.base), { exitAnimation: EXIT_KEYFRAMES[side] });
  const hydrated = useHydrated();
  const simulatedWidth = useSimulatedViewportWidth();
  const phase: SlideOverPhase = open ? "open" : presence.exiting ? "closing" : "closed";
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  // 入场时长 token 与退场同式(同一段 --duration-base,按档位换算);无动效为 null = 立即入场。
  const enter = useSlideOverEnter({ open, exiting: presence.exiting, enterMs: overlayMotion.exitMs(DURATION.base), side, panel, onEntered: props.onEntered });
  const active = phase === "open";
  const labels = useDefaultLabels(SLIDE_OVER_LABEL_CATALOG, props.labels, props.locale);
  const closeLabel = labels.close;
  const titleId = useId();
  const descriptionId = `${titleId}-description`;
  // × / Esc / 遮罩都走关闭守卫。
  const guarded = useGuardedClose(onClose, props.confirmClose);
  useFocusTrap(panel, active, props.initialFocusRef);
  // 焦点目标在延后挂载的正文里:正文挂上时焦点若还停在面板上,补一次。
  useDeferredInitialFocus(panel, enter.entered && active && Boolean(props.deferBody), props.initialFocusRef);
  // Esc 走全库唯一的层栈:叠放时只关最上层(确认框打开时 Esc 归它);提交中照样接住、不关。
  useEscapeCapture(active, () => {
    if (!busy) guarded.requestClose();
  }, { root });

  if (!presence.present || !hydrated) return null;
  const frame = buildFrame(props, {
    phase,
    titleId,
    descriptionId,
    closeLabel,
    requestClose: guarded.requestClose,
    onAnimationEnd: (event) => {
      enter.onEnterAnimationEnd(event);
      presence.onExitAnimationEnd(event);
    },
    overlayMotion,
    simulatedWidth,
    setRoot,
    setPanel,
  });
  // LayerBoundary:抽屉不继承触发处的 Field 连线与局部尺寸。
  return (
    <>
      {createPortal(
        <LayerBoundary>
          <SlideOverFrame {...frame}>
            <SlideOverEnteredProvider entered={enter.entered}>{renderContent(props, frame, { titleId, descriptionId }, bodyOf(props, enter.entered, labels.loading))}</SlideOverEnteredProvider>
          </SlideOverFrame>
        </LayerBoundary>,
        document.body,
      )}
      {guarded.dialog}
    </>
  );
}

interface FrameContext {
  phase: SlideOverPhase;
  titleId: string;
  descriptionId: string;
  closeLabel: string;
  /** 经关闭守卫的关闭请求(见 `confirmClose`)。 */
  requestClose: () => void;
  onAnimationEnd: SlideOverFrameProps["onAnimationEnd"];
  overlayMotion: { domLevel: MotionDomLevel | undefined; style: CSSProperties | undefined };
  /** 模拟视口宽度(px);没有模拟为 null。 */
  simulatedWidth: number | null;
  setRoot: (node: HTMLDivElement | null) => void;
  setPanel: (node: HTMLDivElement | null) => void;
}

/** 组装框架属性:退场中禁用遮罩 / 关闭入口,提交中同样禁用。 */
function buildFrame(props: SlideOverProps, context: FrameContext): SlideOverFrameProps {
  const side = props.side ?? "right";
  const closing = context.phase === "closing";
  return {
    phase: context.phase,
    side,
    label: props.label,
    labelledBy: props.title ? context.titleId : undefined,
    describedBy: props.description ? context.descriptionId : undefined,
    closeLabel: context.closeLabel,
    panelClassName: panelClass(side, closing, panelWidth(props), props.className, context.simulatedWidth !== null),
    onBackdrop: closing || props.busy ? undefined : context.requestClose,
    onAnimationEnd: context.onAnimationEnd,
    motionLevel: context.overlayMotion.domLevel,
    motionStyle: context.overlayMotion.style,
    panelStyle: { ...simulatedPanelStyle(context.simulatedWidth), ...context.overlayMotion.style },
    setRoot: context.setRoot,
    setPanel: context.setPanel,
    testId: props.testId,
  };
}

/** 宽度:widthClass(任意宽度逃生口)优先,其次 size 档位,都没有时历史 24rem。 */
function panelWidth(props: SlideOverProps): string {
  return props.widthClass ?? (props.size ? SLIDE_OVER_SIZES[props.size] : SLIDE_OVER_DEFAULT_WIDTH);
}

/** `deferBody` 且尚未入场时换成骨架,否则原样的 children。 */
function bodyOf(props: SlideOverProps, entered: boolean, loadingLabel: string): ReactNode {
  const minHeight = deferMinHeight(props.deferBody);
  if (minHeight === null || entered) return props.children;
  return <SlideOverBodySkeleton minHeight={minHeight} label={loadingLabel} testId={suffixId(props.testId, "body-skeleton")} />;
}

/** 只有正文时原样渲染,否则按 Dialog 三段式。 */
function renderContent(props: SlideOverProps, frame: SlideOverFrameProps, { titleId, descriptionId }: { titleId: string; descriptionId: string }, body: ReactNode): ReactNode {
  const hasHeader = Boolean(props.title || props.eyebrow || props.description || props.actions);
  const hasFooter = Boolean(props.footer || props.footerStart);
  if (!hasHeader && !hasFooter) return body;
  return (
    <>
      {hasHeader ? (
        <SlideOverHeader
          title={props.title}
          eyebrow={props.eyebrow}
          description={props.description}
          actions={props.actions}
          titleId={titleId}
          descriptionId={descriptionId}
          closeLabel={frame.closeLabel}
          onClose={frame.onBackdrop}
          testId={frame.testId}
        />
      ) : null}
      <SlideOverBody>{body}</SlideOverBody>
      {hasFooter ? (
        <SlideOverFooter testId={frame.testId} start={props.footerStart}>
          {props.footer}
        </SlideOverFooter>
      ) : null}
    </>
  );
}

interface SlideOverFrameProps {
  phase: SlideOverPhase;
  side: "left" | "right";
  label: string | undefined;
  labelledBy: string | undefined;
  describedBy: string | undefined;
  closeLabel: string;
  panelClassName: string;
  onBackdrop: (() => void) | undefined;
  onAnimationEnd: (event: AnimationEvent<HTMLDivElement>) => void;
  /** portal 挂在 body 下、不在 MotionPolicy 包裹里:档位写在根节点上(见 useOverlayMotion)。 */
  motionLevel: MotionDomLevel | undefined;
  /** `motion={{ duration }}` 时的 --easy-motion-duration,写在遮罩与面板上(变量不继承)。 */
  motionStyle: CSSProperties | undefined;
  /** 面板自己的 style:动效变量 + 模拟视口下的宽度夹取与边距。 */
  panelStyle: CSSProperties;
  setRoot: (node: HTMLDivElement | null) => void;
  setPanel: (node: HTMLDivElement | null) => void;
  testId: string | undefined;
  children?: ReactNode;
}

function SlideOverFrame(props: SlideOverFrameProps) {
  const { phase, side, label, labelledBy, describedBy, closeLabel, panelClassName, onBackdrop, onAnimationEnd, motionLevel, motionStyle, panelStyle, setRoot, setPanel, testId, children } = props;
  const closing = phase === "closing";
  useEffect(() => {
    lockPageScroll();
    return () => unlockPageScroll();
  }, []);
  return (
    <div
      ref={setRoot}
      className={`fixed inset-0 ${LAYER_Z_CLASS.modal}${closing ? " pointer-events-none" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      data-state={phase}
      data-side={side}
      data-easy-motion={motionLevel}
      data-test-id={testId}
    >
      <button
        type="button"
        aria-label={closeLabel}
        tabIndex={-1}
        onClick={onBackdrop}
        disabled={onBackdrop === undefined && phase === "open" ? true : undefined}
        className={`${closing ? "easy-drawer-backdrop-exit" : "easy-drawer-backdrop-enter"} absolute inset-0 h-full w-full cursor-default bg-overlay-scrim/45`}
        style={motionStyle}
        data-test-id={suffixId(testId, "backdrop")}
      />
      {/* During the exit the whole layer is pointer-events-none (clicks reach the page, e.g. the opener); the panel is also inert for keyboard / AT. */}
      <div
        ref={setPanel}
        tabIndex={-1}
        onAnimationEnd={onAnimationEnd}
        className={panelClassName}
        style={panelStyle}
        data-test-id={suffixId(testId, "panel")}
        {...(closing ? { inert: true as const } : {})}
      >
        {children}
      </div>
    </div>
  );
}
