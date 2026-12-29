"use client";

/**
 * 整页吸底保存栏:`dirtyCount > 0` 时出现,「N 项改动 · 放弃 · 保存」。
 * 外观与吸底机制与 FormFooter 同一套(`sticky-action-bar.tsx`:白底、上发丝线、轮廓阴影、offsetBottom 探针、滚动内边距)。
 *
 * 无障碍:
 * - 计数走一个**常驻**的 `role="status"` 节点(视觉隐藏):0 → n、n → m、n → 0 都在同一个活区域里改文字,读屏能播报;
 *   保存栏本身是 `role="region"`(名称取文案 `region`),说明指向这个计数。
 * - 保存 / 放弃后栏先淡出(`easy-motion-exit`,退场期间 `inert`、计数定格在退场前的值)再卸载:焦点若还在栏里(或掉到 `<body>`),
 *   退场一开始就还给进栏之前的元素(与 Toaster 同一 `useReturnFocus`);操作自己把焦点挪去别处时不抢。
 * - 计数变化走 `ValueSwap`(先出后入);减少动态 / none 时入场、退场、换值都直接切换。
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import type { UiLocale } from "../label-locale";
import { motionStyle, useEntryOnce, useMotion, useMotionLevel, type MotionSpec } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { ActionRow } from "./action-row";
import { Button } from "./button";
import { SAVE_BAR_LABEL_CATALOG, type SaveBarLabels } from "./save-bar-labels";
import { STICKY_BAR_BUTTONS, STICKY_BAR_PAGE_SURFACE, STICKY_BAR_POSITION, STICKY_BAR_SURFACE, useStickyBar } from "./sticky-action-bar";
import { partId } from "./test-id";
import { useExitPresence, type ExitPresence } from "./use-overlay-motion";
import { useReturnFocus } from "./use-return-focus";
import { useSwapSequence } from "./value-swap";

export type { SaveBarLabels } from "./save-bar-labels";

export interface SaveBarProps {
  dirtyCount: number;
  onSave: () => void;
  onDiscard: () => void;
  busy?: boolean;
  error?: string;
  labels?: Partial<SaveBarLabels>;
  locale?: UiLocale;
  /** 同 FormFooter:CSS 长度,把吸底栏抬离下方仍占视口底的 chrome(如宿主 WebView 底栏)。缺省 `"0px"`。 */
  offsetBottom?: string;
  /** 落在哪:`page`(缺省,页级吸底,带浮起阴影)/ `card`(卡片内吸底,不画页级阴影;同 FormFooter `placement`)。 */
  placement?: "page" | "card";
  testId?: string;
  className?: string;
}

/** 退场关键帧名(theme.css `.easy-motion-exit`):只认它的 animationend 作为退场结束。 */
const EXIT_ANIMATION = "easy-motion-exit";

interface SaveBarMotion {
  enter: MotionSpec | null;
  exit: MotionSpec | null;
}

/** 保存栏固定走减弱档;外层 MotionPolicy 为 none 时整体关闭(不能被固定的 "subtle" 盖过)。 */
function useSaveBarMotion(): SaveBarMotion {
  const prop = useMotionLevel() === "none" ? "none" : "subtle";
  return { enter: useMotion("enter", prop), exit: useMotion("exit", prop) };
}

function useSaveBarEnter(spec: MotionSpec | null, exiting: boolean): { className: string; style: CSSProperties } {
  const entryOnce = useEntryOnce();
  const [entry] = useState(entryOnce);
  if (!spec || !entry || exiting) return { className: "", style: {} };
  return { className: "easy-motion-enter", style: motionStyle(spec) };
}

/** 退场期间计数定格在退场前的值(dirtyCount 已是 0,不能显示「0 项改动」)。 */
function useHeldCount(count: number): number {
  const [held, setHeld] = useState(count);
  if (count > 0 && count !== held) setHeld(count);
  return count > 0 ? count : held;
}

interface ActionsProps {
  busy: boolean;
  onDiscard: () => void;
  onSave: () => void;
  labels: SaveBarLabels;
  testId?: string;
}

function SaveBarActions({ busy, onDiscard, onSave, labels, testId }: ActionsProps) {
  return (
    <div className="flex justify-end gap-2">
      <Button variant="secondary" aria-disabled={busy || undefined} onClick={onDiscard} testId={partId(testId, "discard")}>
        {labels.discard}
      </Button>
      <Button variant="primary" busy={busy} onClick={onSave} testId={partId(testId, "save")}>
        {labels.save}
      </Button>
    </div>
  );
}

/** 退场开始与卸载时把焦点还给进栏之前的元素(只在焦点还留在栏里 / 掉到 body 时)。 */
function useRestoreFocusOnUnmount(exiting: boolean): (node: HTMLDivElement | null) => void {
  const panel = useRef<HTMLDivElement | null>(null);
  const restore = useReturnFocus((element) => panel.current?.contains(element) ?? false);
  useEffect(() => {
    if (exiting) restore();
  }, [exiting, restore]);
  useEffect(() => () => restore(), [restore]);
  return useCallback((node: HTMLDivElement | null) => {
    panel.current = node;
  }, []);
}

interface PanelState {
  motion: SaveBarMotion;
  exiting: boolean;
  onExitAnimationEnd: ExitPresence["onExitAnimationEnd"];
}

type PanelProps = Omit<SaveBarProps, "labels" | "locale"> & PanelState & { labels: SaveBarLabels; statusId: string };

/** 退场期间:不可交互、对读屏隐藏(计数的播报由常驻 status 节点承担)。 */
function exitAttributes(exiting: boolean) {
  return exiting ? { "data-exiting": "true", inert: true, "aria-hidden": true as const } : {};
}

function panelClassName(placement: "page" | "card", phase: string, className: string): string {
  const shadow = placement === "page" ? STICKY_BAR_PAGE_SURFACE : "";
  return `${STICKY_BAR_SURFACE} ${shadow} ${STICKY_BAR_POSITION} ${phase} ${className}`.trim();
}

/**
 * 可见计数:变化走先出后入(`useSwapSequence`,与 ValueSwap 同一时序)。退场开始时定格在当时显示的文字、阶段类和内联样式,
 * 并停掉换值 —— 退场途中不会再把旧数字换成新数字,也不会因换了元素属性让淡出 / 淡入中的数字跳回全不透明。
 */
function SaveBarCount({ count, exiting, text }: { count: number; exiting: boolean; text: (count: number) => string }) {
  const swap = useSwapSequence(count, { content: text(count) });
  const className = `${swap.swapProps.className} inline-block`;
  const frozen = useRef({ content: swap.content, className, phase: swap.phase, style: swap.swapProps.style });
  useLayoutEffect(() => {
    if (!exiting) frozen.current = { content: swap.content, className, phase: swap.phase, style: swap.swapProps.style };
  });
  if (exiting) {
    const held = frozen.current;
    return (
      <span className={held.className} style={held.style} data-swap-phase={held.phase} data-part="value-swap">
        {held.content}
      </span>
    );
  }
  return (
    <span {...swap.swapProps} className={className} data-part="value-swap">
      {swap.content}
    </span>
  );
}

function SaveBarError({ error, testId }: { error: string | undefined; testId?: string }) {
  if (!error) return null;
  return (
    <p className="mb-2 text-caption text-signal-ink" role="alert" data-test-id={partId(testId, "error")}>
      {error}
    </p>
  );
}

function SaveBarPanel({ dirtyCount, onSave, onDiscard, busy = false, error, labels, offsetBottom, placement = "page", statusId, testId, className = "", motion, exiting, onExitAnimationEnd }: PanelProps) {
  const enter = useSaveBarEnter(motion.enter, exiting);
  const bar = useStickyBar(true, offsetBottom, exiting ? motionStyle(motion.exit) : enter.style);
  const focusRef = useRestoreFocusOnUnmount(exiting);
  const barRef = bar.ref;
  const ref = useCallback((node: HTMLDivElement | null) => {
    barRef(node);
    focusRef(node);
  }, [barRef, focusRef]);
  return (
    <div
      ref={ref}
      role="region"
      aria-label={labels.region}
      aria-describedby={statusId}
      className={panelClassName(placement, exiting ? "easy-motion-exit" : enter.className, className)}
      style={bar.style}
      data-part="save-bar"
      data-placement={placement}
      data-easy-float-avoid="true"
      data-test-id={testId}
      onAnimationEnd={onExitAnimationEnd}
      {...exitAttributes(exiting)}
    >
      {bar.probe}
      <SaveBarError error={error} testId={testId} />
      <ActionRow align="between" className={STICKY_BAR_BUTTONS}>
        {/* 计数的读屏播报走常驻的 status 节点;这里是可见副本。 */}
        <p className="text-body text-ink" aria-hidden="true" data-part="save-bar-count">
          <SaveBarCount count={dirtyCount} exiting={exiting} text={labels.changes} />
        </p>
        <SaveBarActions busy={busy} onDiscard={onDiscard} onSave={onSave} labels={labels} testId={testId} />
      </ActionRow>
    </div>
  );
}

export function SaveBar({ labels: labelsProp, locale, ...props }: SaveBarProps) {
  const labels = useDefaultLabels(SAVE_BAR_LABEL_CATALOG, labelsProp, locale);
  const statusId = useId();
  const dirty = props.dirtyCount > 0;
  const motion = useSaveBarMotion();
  const presence = useExitPresence(dirty, motion.exit ? Math.round(motion.exit.duration * 1000) : null, { exitAnimation: EXIT_ANIMATION });
  const shownCount = useHeldCount(props.dirtyCount);
  return (
    <>
      <span id={statusId} role="status" className="sr-only" data-part="save-bar-status" data-test-id={partId(props.testId, "status")}>
        {dirty ? labels.changes(props.dirtyCount) : ""}
      </span>
      {presence.present ? (
        <SaveBarPanel
          {...props}
          dirtyCount={shownCount}
          labels={labels}
          statusId={statusId}
          motion={motion}
          exiting={presence.exiting}
          onExitAnimationEnd={presence.onExitAnimationEnd}
        />
      ) : null}
    </>
  );
}
