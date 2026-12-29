"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import { Icon } from "../icons/icon";
import { useEntryOnce } from "../motion-policy";
import { Button } from "./button";
import { CollapseReveal } from "./collapse-reveal";
import { FEEDBACK_GLYPH, FEEDBACK_INK_ON_SOFT, FEEDBACK_SOFT_SURFACE, type FeedbackTone } from "./feedback-tone";

export type InlineNoticeTone = FeedbackTone;

/** `stack`(缺省):文字列不足 16rem 时动作列折到下一行靠右;`inline`:不换行,动作列始终与文字同一行。 */
export type InlineNoticeLayout = "stack" | "inline";

interface InlineNoticeProps {
  tone?: InlineNoticeTone;
  title?: ReactNode;
  message: ReactNode;
  /** 动作文案;与 `onAction` 一起渲染成白色描边小按钮(`Button variant="outline" size="sm"`),在条内最右。 */
  actionLabel?: string;
  onAction?: () => void;
  /**
   * 自定义动作(优先于 `actionLabel`),放在条内最右的动作列。规则:提示里的动作一律描边(`variant="outline"`),不放主按钮;
   * 多个动作直接传 Fragment / 多个按钮,动作列按顺序排列、间距 8px、放不下时折行。
   */
  action?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /**
   * 缺省 `stack`:容器放不下「文字列(至少约 16rem)+ 动作列」时动作列整体折到下一行并靠右,适合卡片 / 滑窗 / 表单里的整宽提示。
   * `inline`:文字列按内容定宽、不换行,动作列始终在同一行最右 —— 用于按内容收缩的短横幅
   * (`w-fit` / `inline-flex` / 绝对定位 / 吸顶的「正在以…身份查看」条等宿主,`stack` 的百分比基准在这些宿主里会算出多余换行)。
   */
  layout?: InlineNoticeLayout;
  /**
   * 缺省 true。传 false 时先淡出并收起高度(CollapseReveal,下方内容不跳),结束后卸载;收起期间保持关闭前最后一次的内容。
   * 宿主用 `{error && <InlineNotice />}` 条件渲染也行:稍后出现的会展开 + 淡入,但直接卸载没有退场动画 —— 要退场请用 `open`。
   */
  open?: boolean;
  testId?: string;
}

// 表面浅底 + 描边与 `FEEDBACK_INK_ON_SOFT` 配套(来自 `FEEDBACK_SOFT_SURFACE`,与 FloatingBar 共用)。

/**
 * Live semantics: tone is not only a colour, it is the announcement contract.
 * `error` interrupts (role=alert / implicit aria-live=assertive) because it
 * blocks the user; every other tone is announced politely (role=status) so it
 * never cuts across what the screen reader is already reading.
 */
const TONE_ROLE: Record<InlineNoticeTone, "alert" | "status"> = {
  error: "alert",
  warning: "status",
  info: "status",
  success: "status",
};

type NoticeBodyProps = Omit<InlineNoticeProps, "open">;

/** 首屏已绘制(first-contentful-paint 之后):此后才挂载的通知算「稍后出现」,播展开 + 淡入;首屏里就在的不播。 */
function pagePainted(): boolean {
  if (typeof performance === "undefined" || typeof performance.getEntriesByName !== "function") return false;
  return performance.getEntriesByName("first-contentful-paint").length > 0;
}

const subscribeNever = () => () => undefined;

/** 服务端 / 水合首渲染为 false,纯客户端渲染为 true:水合时不会因首屏已绘制而与服务端输出不一致。 */
function useClientRendered(): boolean {
  return useSyncExternalStore(subscribeNever, () => true, () => false);
}

/**
 * 挂载时是否要播出现动画:纯客户端挂载、稍后出现(首屏已绘制)且允许入场(`MotionEntryScope entry={false}` 之下不播)。
 * 水合的首渲染与服务端输出一致(直接展开);该决定在首渲染时锁定,水合完成后的重渲染不改变它。
 * 返回 false 的首帧先以收起态挂载,布局副作用里立刻转为展开(CollapseReveal 从收起几何过渡到展开)。
 */
function useRevealed(): boolean {
  const entry = useEntryOnce();
  const client = useClientRendered();
  const [revealed, setRevealed] = useState(() => !(entry && client && pagePainted()));
  useLayoutEffect(() => {
    setRevealed(true);
  }, []);
  return revealed;
}

/** 收起退场期间保持关闭前最后一次的内容(宿主此时多半已清掉 message)。 */
function useHeldWhileClosed(open: boolean, props: NoticeBodyProps): NoticeBodyProps {
  const last = useRef(props);
  useLayoutEffect(() => {
    if (open) last.current = props;
  });
  return open ? props : last.current;
}

/**
 * 版式(横向 flex,不量宽、不用 JS):[色条][图标][文字列][动作列]。
 * `stack`:根 flex-wrap,文字列 `basis` 取 `min(16rem, 100% − 图标 − 间距)`:图标与文字列永远同在一行;
 * 容器放得下「文字列 + 动作列」时动作列在文字列右侧、整条垂直居中;文字不足 16rem 时动作列整体折到下一行,仍靠右(`ml-auto`)。
 * `inline`:不换行,文字列 `basis-auto`,动作列同行最右(给按内容收缩的宿主用)。
 */
const LAYOUT_ROOT: Record<InlineNoticeLayout, string> = { stack: "flex-wrap", inline: "flex-nowrap" };
const LAYOUT_TEXT: Record<InlineNoticeLayout, string> = {
  stack: "min-w-0 flex-1 basis-[min(16rem,calc(100%-1.5rem))]",
  inline: "min-w-0 flex-1 basis-auto",
};

/** 动作列:`action` 节点原样放入(宿主传白色描边按钮);`actionLabel` + `onAction` 渲染 outline sm 按钮。 */
function NoticeActions({ actionLabel, onAction, action }: Pick<NoticeBodyProps, "actionLabel" | "onAction" | "action">) {
  const content =
    action ??
    (actionLabel && onAction && (
      <Button type="button" variant="outline" size="sm" onClick={onAction}>
        {actionLabel}
      </Button>
    ));
  if (!content) return null;
  return (
    <div data-part="notice-actions" className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 empty:hidden">
      {content}
    </div>
  );
}

function NoticeBody({
  tone = "info",
  title,
  message,
  actionLabel,
  onAction,
  action,
  layout = "stack",
  className = "",
  style,
  testId,
}: NoticeBodyProps) {
  const ink = FEEDBACK_INK_ON_SOFT[tone];
  return (
    <div
      role={TONE_ROLE[tone]}
      className={`relative flex ${LAYOUT_ROOT[layout]} items-center gap-x-2 gap-y-2 overflow-hidden rounded-md border py-2 pl-3.5 pr-3 text-body ${FEEDBACK_SOFT_SURFACE[tone]} ${ink.text} ${className}`}
      style={style}
      data-tone={tone}
      data-layout={layout}
      data-test-id={testId}
    >
      {/* 3px 左色条(Carbon InlineNotification):远看就分得出语气,不靠扫文字。 */}
      <span aria-hidden="true" data-part="notice-accent" className={`absolute inset-y-0 left-0 w-0.75 ${ink.bg}`} />
      {/* 图标框高 = 正文行高(22px):无标题时随整行垂直居中;有标题时图标与文字列都贴顶(动作列仍按整条居中)。 */}
      <span data-part="notice-icon" className={`flex h-5.5 shrink-0 items-center ${title ? "self-start" : ""}`}>
        <Icon glyph={FEEDBACK_GLYPH[tone]} size={16} />
      </span>
      <div data-part="notice-text" className={`${LAYOUT_TEXT[layout]} ${title ? "self-start" : ""}`.trim()}>
        {title && <div className="mb-1 font-medium">{title}</div>}
        <div>{message}</div>
      </div>
      <NoticeActions actionLabel={actionLabel} onAction={onAction} action={action} />
    </div>
  );
}

/**
 * 内联通知。展开 / 收起走 CollapseReveal(高度 + 淡入淡出,布局不跳,跟随 MotionPolicy,减少动态 / none 直接切换):
 * 首屏里就在的不播;稍后出现的展开;`open={false}` 收起后卸载。
 */
export function InlineNotice({ open = true, ...props }: InlineNoticeProps) {
  const revealed = useRevealed();
  const shown = useHeldWhileClosed(open, props);
  return (
    <CollapseReveal open={open && revealed}>
      <NoticeBody {...shown} />
    </CollapseReveal>
  );
}

export function InlineErrorBanner(props: Omit<InlineNoticeProps, "tone">) {
  return <InlineNotice {...props} tone="error" />;
}
