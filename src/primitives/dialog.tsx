"use client";

import { createContext, useContext, useEffect, useId, useState, type CSSProperties, type ReactNode, type RefObject, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { DURATION } from "../motion";
import type { MotionDomLevel, MotionProp } from "../motion-policy";
import { Icon } from "../icons/icon";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { DIALOG_LABEL_CATALOG, type DialogLabels } from "./dialog-labels";
import { useEscapeCapture } from "./escape-capture";
import { useFocusTrap, type InitialFocusTarget } from "./focus-trap";
import { LayerBoundary } from "./layer-boundary";
import { lockPageScroll, unlockPageScroll } from "./scroll-lock";
import { useExitPresence, useOverlayMotion } from "./use-overlay-motion";
import { CompactLayoutProvider, useOverlayBody } from "./use-compact-layout";
import { LAYER_Z_CLASS } from "./layer-tiers";
import { overlayBodyPad, overlayBodyStyle, overlayInlinePad, useSimulatedPhone, useSimulatedViewportWidth } from "./simulated-viewport";

// 标题行右侧插槽:body 里的内容组件(常常才持有数据)可把补充信息渲染到标题同一行,
// 不必为一行小字把数据获取提升到 Dialog 调用方。不在 Dialog 内时原地渲染兜底。
const HeaderAsideContext = createContext<HTMLElement | null>(null);

export function DialogHeaderAside({ children }: { children: ReactNode }) {
  const slot = useContext(HeaderAsideContext);
  if (!slot) return <>{children}</>;
  return createPortal(children, slot);
}

interface Props {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  eyebrow?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** 宽度档(参照尺寸族,见 DESIGN-SPEC §2.5):sm 28 / md 36 / lg 48 / xl 64rem;手机一律全屏。缺省 md。 */
  size?: DialogSize;
  /** 文案覆盖(遮罩与右上角关闭按钮的可访问名称);缺省取 `DIALOG_LABEL_CATALOG`(按 `locale`)。 */
  labels?: Partial<DialogLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /**
   * 「不能关 / 动作进行中」:Esc、遮罩、关闭按钮全部不关(Esc 仍被本层接住,不会落到下层)。缺省 false。
   * 数据加载不用它 —— 正文里的加载态由内容自己的 `loading` 表达。
   */
  busy?: boolean;
  /**
   * 是否可直接关闭,默认 true。`false` 用于必须确认的提示:不显示右上角 ×,Esc 与点遮罩都不关闭,
   * 只能经页脚按钮离开(调用方必须在 footer 里给出口)。
   */
  dismissible?: boolean;
  /**
   * 打开时首个焦点落在哪个控件上;不传就落在对话框容器上(默认行为:不在任何按钮上画焦点环)。
   * 需要「安全按钮预选中」的确认框走这里,不要在按钮上写 React 的 `autoFocus` ——
   * 后者会抢在焦点陷阱记录「打开前的焦点」之前移动焦点,关闭时焦点还不回触发者。
   */
  initialFocusRef?: RefObject<InitialFocusTarget | null>;
  /**
   * 入场 / 退场动效:缺省跟随最近的 `<MotionPolicy>`;`"none"` 关闭(关闭时立即卸载);
   * `"subtle"` 缩短;`{ duration }`(秒)改时长。系统「减少动态」永远优先。
   */
  motion?: MotionProp;
  /**
   * 根节点 `data-test-id`;子节点派生 `-panel` / `-title` / `-close` / `-overlay` / `-footer` / `-header-aside`。
   * 不传时整个对话框不输出任何 `data-test-id`。
   */
  testId?: string;
  /** 追加到对话框面板(role=dialog)。 */
  className?: string;
  /** 合并到对话框面板 style(动效变量之后)。 */
  style?: CSSProperties;
}

/** 子节点测试 id:只在给了 testId 时派生。 */
function partTestId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

/** 对话框宽度档;`ConfirmAction` 等基于 Dialog 的组件沿用同一套。 */
export type DialogSize = "sm" | "md" | "lg" | "xl";

const SIZES: Record<DialogSize, string> = {
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-3xl",
  xl: "max-w-5xl",
};

/**
 * Modal dialog with CSS enter/exit (no motion/react).
 * Presence stays mounted through the exit class so the panel can fade out
 * before unmount (animationend on the panel, timer fallback = --duration-dialog
 * scaled by the motion level). Level none / reduced motion unmounts at once.
 */
/** 对话框正文:滚动节点不带内边距;内边距与工作区容器(宽度 = 对话框内容宽)在内层包裹上,sticky 子节点静止时与兄弟对齐。里面的表格按面板宽度(< 30rem 或手机视口)而不是页面宽度判定紧凑版式。 */
function DialogBody({ children }: { children: ReactNode }) {
  const body = useOverlayBody();
  const pad = overlayBodyPad(useSimulatedPhone());
  return (
    <div
      ref={body.ref}
      data-part="dialog-body"
      // 与 AppShell / CompactAppFrame 相同:内容展开导致滚动条出现 / 消失时内容不横向抖动;非覆盖式滚动条下扣减行末内边距以对齐页脚。
      style={overlayBodyStyle(body.gutter)}
      className="min-h-0 flex-1 overflow-y-auto"
    >
      <div data-part="dialog-body-inner" className={`easy-workspace ui-stack ${pad}`}>
        <CompactLayoutProvider compact={body.compact}>{children}</CompactLayoutProvider>
      </div>
    </div>
  );
}

export function Dialog({ open, onClose, title, eyebrow, children, footer, size = "md", labels, locale, busy = false, dismissible = true, initialFocusRef, motion, testId, className, style }: Props) {
  const titleId = useId();
  const overlayMotion = useOverlayMotion(motion);
  const presence = useExitPresence(open, overlayMotion.exitMs(DURATION.dialog));
  const resolvedCloseLabel = useDefaultLabels(DIALOG_LABEL_CATALOG, labels, locale).close;

  if (typeof document === "undefined" || !presence.present) return null;
  // LayerBoundary:弹窗不继承触发处的 Field 连线与局部尺寸(筛选栏 sm)。
  return createPortal(
    <LayerBoundary>
      <DialogFrame
        onClose={onClose}
        title={title}
        eyebrow={eyebrow}
        footer={footer}
        size={size}
        titleId={titleId}
        closeLabel={resolvedCloseLabel}
        busy={busy}
        dismissible={dismissible}
        exiting={presence.exiting}
        initialFocusRef={initialFocusRef}
        motionLevel={overlayMotion.domLevel}
        motionStyle={overlayMotion.style}
        onExitAnimationEnd={presence.onExitAnimationEnd}
        testId={testId}
        className={className}
        style={style}
      >
        {children}
      </DialogFrame>
    </LayerBoundary>,
    document.body,
  );
}

/**
 * 版式类:真实视口靠 `sm:` 断点(桌面居中卡片 / 手机整屏 sheet)。模拟的手机视口(预览「手机宽度」)里媒体查询读的是真实窗口,
 * `sm:` 桌面卡片不能生效:整宽 sheet,宽度 = 模拟宽度。
 */
function useDialogLayout(size: DialogSize) {
  const simulatedWidth = useSimulatedViewportWidth();
  const simulatedPhone = useSimulatedPhone();
  return {
    simulatedPhone,
    overlayLayout: simulatedPhone ? "" : "sm:items-start sm:px-4 sm:py-10",
    panelLayout: simulatedPhone ? "" : `${SIZES[size]} sm:max-h-[90dvh] sm:rounded-[var(--radius-dialog)]`,
    panelWidth: simulatedPhone ? ({ maxWidth: simulatedWidth ?? undefined } satisfies CSSProperties) : undefined,
  };
}

/** 退场中整层不拦截指针(触发按钮可点),面板 inert 且不再自称模态。 */
const OVERLAY_PHASE_CLASS = { enter: "easy-dialog-overlay-enter", exit: "easy-dialog-overlay-exit pointer-events-none" } as const;
const PANEL_PHASE_PROPS = { enter: { "aria-modal": "true" as const }, exit: { inert: true as const } };

function DialogFrame({
  onClose,
  title,
  eyebrow,
  children,
  footer,
  size,
  titleId,
  closeLabel,
  busy,
  dismissible,
  exiting,
  initialFocusRef,
  motionLevel,
  motionStyle,
  onExitAnimationEnd,
  testId,
  className,
  style,
}: Omit<Props, "open" | "labels" | "locale" | "motion"> & {
  size: DialogSize;
  titleId: string;
  closeLabel: string;
  busy: boolean;
  dismissible: boolean;
  exiting: boolean;
  motionLevel: MotionDomLevel | undefined;
  motionStyle: CSSProperties | undefined;
  onExitAnimationEnd: (event: SyntheticEvent<Element, Event>) => void;
}) {
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [headerAside, setHeaderAside] = useState<HTMLElement | null>(null);
  useFocusTrap(panel, !exiting, initialFocusRef);
  // 提交进行中 / 退场中禁用一切 dismiss 入口(遮罩 / 关闭按钮)。
  const locked = busy || exiting;
  const handleDismiss = locked ? undefined : onClose;
  // Esc 走全库唯一的层栈:嵌套时只关最上层;不能关(busy / dismissible=false)时照样接住,不落到下层。
  useEscapeCapture(!exiting, () => {
    if (!busy && dismissible) onClose();
  }, { root: panel });
  // 滚动锁绑定到本组件挂载/卸载:退出动画完成后 present=false 才卸载,期间背景不滚动。
  useEffect(() => {
    lockPageScroll();
    return () => unlockPageScroll();
  }, []);
  const phase = exiting ? "exit" : "enter";
  const { simulatedPhone, overlayLayout, panelLayout, panelWidth } = useDialogLayout(size);
  return (
    <div
      className={`fixed inset-0 ${LAYER_Z_CLASS.modal} flex items-stretch justify-center overflow-y-auto p-0 ${overlayLayout} ${OVERLAY_PHASE_CLASS[phase]}`.replace(/\s+/g, " ")}
      data-dialog-phase={phase}
      data-easy-motion={motionLevel}
      style={motionStyle}
      data-test-id={testId}
    >
      <DialogOverlay dismissible={dismissible} locked={locked} onDismiss={handleDismiss} closeLabel={closeLabel} testId={testId} />
      {/* Near full-screen on phones (edge-to-edge, dvh height); a centered card from sm up.
          Header + footer stay pinned while only the body scrolls.
          左右 / 正文上下留白随「行距」偏好(`--ui-dialog-px` / `--ui-dialog-py`:紧凑 20 / 16、宽松 24 / 20);
          手机上 sheet 已经贴边,卡片留白再吃宽度,所以 < md 统一收到 16px。 */}
      <div
        ref={setPanel}
        role="dialog"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        {...PANEL_PHASE_PROPS[phase]}
        style={{ ...panelWidth, ...motionStyle, ...style }}
        onAnimationEnd={onExitAnimationEnd}
        data-test-id={partTestId(testId, "panel")}
        data-simulated-phone={simulatedPhone || undefined}
        className={`relative z-10 flex max-h-[100dvh] w-full flex-col paper-card shadow-overlay ${panelLayout} rounded-none p-0 focus:outline-none easy-dialog-panel-${phase} ${className ?? ""}`.replace(/\s+/g, " ").trim()}
      >
        <DialogHeader
          eyebrow={eyebrow}
          title={title}
          onClose={dismissible ? handleDismiss : null}
          titleId={titleId}
          closeLabel={closeLabel}
          busy={locked}
          asideRef={setHeaderAside}
          testId={testId}
        />
        <HeaderAsideContext.Provider value={headerAside}>
          {/* 正文自己就是一摞行:子节点之间的竖向节奏走共享行距刻度(theme.css 的 `.ui-stack`),
              跟着用户的「行距」偏好一起收紧 / 放宽;留白(px/py)是容器几何,不归行距管。
              只传一个子节点的调用方不受影响(`> * + *` 命不中)。 */}
          {/* easy-workspace:正文是工作区容器(宽度 = 对话框),里面的内容可以用 ws-* 变体排版。 */}
          <DialogBody>{children}</DialogBody>
        </HeaderAsideContext.Provider>
        {footer ? <DialogFooter testId={testId}>{footer}</DialogFooter> : null}
      </div>
    </div>
  );
}

function DialogHeader({
  eyebrow,
  title,
  onClose,
  titleId,
  closeLabel,
  busy,
  asideRef,
  testId,
}: {
  eyebrow?: ReactNode;
  title?: ReactNode;
  /** `null` = 不可直接关闭,不渲染 ×。 */
  onClose: (() => void) | null | undefined;
  titleId: string;
  closeLabel: string;
  busy?: boolean;
  asideRef?: (el: HTMLElement | null) => void;
  testId?: string;
}) {
  const simulatedPhone = useSimulatedPhone();
  const pad = simulatedPhone ? `${overlayInlinePad(true)} pb-4 pt-4` : `${overlayInlinePad(false)} pb-4 pt-5 max-md:pt-4`;
  return (
    <div className={`flex shrink-0 items-start justify-between gap-4 border-b border-ink/12 ${pad}`}>
      <div className="min-w-0 flex-1">
        {eyebrow ? <div className="eyebrow mb-1.5">{eyebrow}</div> : null}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 id={titleId} className="font-semibold text-section-title text-ink" data-test-id={partTestId(testId, "title")}>
            {title}
          </h3>
          <div ref={asideRef} className="min-w-0" data-test-id={partTestId(testId, "header-aside")} />
        </div>
      </div>
      {onClose === null ? null : (
      <button
        type="button"
        onClick={busy ? undefined : onClose}
        aria-disabled={busy || undefined}
        className="easy-hit inline-flex items-center justify-center text-ink-soft hover:text-ink -mr-1 aria-disabled:opacity-40 aria-disabled:cursor-default"
        aria-label={closeLabel}
        data-test-id={partTestId(testId, "close")}
      >
        <Icon glyph="x" size={16} />
      </button>
      )}
    </div>
  );
}

/** 遮罩 45%、不模糊(Ant Modal mask 0.45;模糊只会让背后的字发虚,像没加载完)。与 SlideOver 同一档。 */
const SCRIM_CLASS = "fixed inset-0 cursor-default bg-overlay-scrim/45";

/** 遮罩:可直接关闭时是带可读名的按钮;`dismissible={false}` 时只是装饰层,点了不关。 */
function DialogOverlay({ dismissible, locked, onDismiss, closeLabel, testId }: { dismissible: boolean; locked: boolean; onDismiss?: () => void; closeLabel: string; testId?: string }) {
  const id = partTestId(testId, "overlay");
  if (!dismissible) return <div aria-hidden="true" data-test-id={id} className={SCRIM_CLASS} />;
  return (
    <button
      type="button"
      aria-label={closeLabel}
      onClick={onDismiss}
      disabled={locked}
      aria-disabled={locked || undefined}
      data-test-id={id}
      className={SCRIM_CLASS}
    />
  );
}

/** 页脚也是工作区容器:里面的 ActionRow 靠 `ws-sm:flex-nowrap` 按对话框宽度决定是否换行。 */
function DialogFooter({ children, testId }: { children: ReactNode; testId?: string }) {
  // 上下留白与正文同一变量(`--ui-dialog-py`,随「行距」);手机收到 16px,底部让出 iOS 安全区。
  const pad = useSimulatedPhone()
    ? `${overlayInlinePad(true)} pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]`
    : `${overlayInlinePad(false)} py-[var(--ui-dialog-py,20px)] max-md:pt-4 max-md:pb-[max(1rem,env(safe-area-inset-bottom))]`;
  return (
    <div
      data-test-id={partTestId(testId, "footer")}
      className={`easy-workspace flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-ink/12 bg-paper-deep/30 ${pad}`}
    >
      {children}
    </div>
  );
}
