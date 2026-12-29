"use client";

/**
 * 表单错误汇总 —— 提交失败时在表单顶部列出所有出错字段,点一项即聚焦并滚到该字段。
 * 字段旁的行内错误仍由 `Field error=…` 负责;这里只做「一眼看全 + 一键直达」。
 */

import { useEffect, useId, useRef } from "react";

import { useMotion, type MotionProp } from "../motion-policy";

export interface FormErrorSummaryItem {
  /**
   * 点条目的跳转,唯一的一套:收到汇总按动效偏好解出的 `reduced`(true = 瞬移)。
   * DOM id 已知的宿主用 `focusFieldById(id, reduced)`;antd 表单用 `useFormErrorSummary`。没有它的条目是纯文字(如隐藏字段)。
   */
  onSelect?: (reduced: boolean) => void;
  /** 条目前缀(粗体),给没有控件可去的字段(如隐藏字段)标明是哪一项;文案里已带字段名时不要再给。 */
  label?: string;
  message: string;
}

export interface FormErrorSummaryProps {
  title: string;
  errors: readonly FormErrorSummaryItem[];
  /** 每次变化(例如提交次数)且有错误时,重新聚焦并滚到汇总标题。 */
  focusKey?: string | number;
  /** 标题层级,按所在页面的大纲选择;默认 2。 */
  headingLevel?: 2 | 3 | 4;
  /** 缺省 true:出现 / `focusKey` 变化时聚焦标题。宿主把焦点交给出错字段时设 false(标题不再抢焦点,仍滚入视野)。 */
  autoFocus?: boolean;
  /** 滚到汇总 / 字段时的动效覆盖;`"none"`、MotionPolicy `none` 或系统减少动态时瞬移,否则平滑滚动。 */
  motion?: MotionProp;
  testId?: string;
}

// 与 InlineNotice 的 error 色调一致:文字走 `--signal-ink` 保证对比度,边框/底色走 `--signal`。
const TONE_CLASS =
  "border-[rgb(var(--signal))]/30 bg-signal-soft text-[rgb(var(--signal-ink))]";

/** 滚到并聚焦 DOM id 为 `fieldId` 的控件(找不到时不动);`reduced` = 瞬移。给 `onSelect` 用。 */
export function focusFieldById(fieldId: string, reduced: boolean): void {
  const target = document.getElementById(fieldId);
  if (!target) return;
  target.scrollIntoView?.({ block: "center", behavior: reduced ? "auto" : "smooth" });
  // preventScroll:滚动已由上面按动效偏好处理,别让 focus 再瞬跳一次。
  target.focus({ preventScroll: true });
}

function useSummaryFocus(hasErrors: boolean, focusKey: string | number | undefined, reduced: boolean, autoFocus: boolean) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hadErrorsRef = useRef(false);
  const lastKeyRef = useRef(focusKey);

  // 「无 → 有」或 focusKey 变化(再次提交)时聚焦标题:读屏借焦点播报,所以不再用 role=alert 重复播报;
  // 仅错误条目增减时不打断用户。
  useEffect(() => {
    const keyChanged = !Object.is(lastKeyRef.current, focusKey);
    lastKeyRef.current = focusKey;
    const appeared = hasErrors && !hadErrorsRef.current;
    hadErrorsRef.current = hasErrors;
    if (!autoFocus || !hasErrors || (!appeared && !keyChanged)) return;
    const heading = headingRef.current;
    heading?.scrollIntoView?.({ block: "center", behavior: reduced ? "auto" : "smooth" });
    heading?.focus({ preventScroll: true });
  }, [hasErrors, focusKey, reduced, autoFocus]);

  return headingRef;
}

/** 有 `onSelect` 的条目是按钮;没有的(隐藏字段)是纯文字,前缀标签粗体。 */
function SummaryEntry({ error, reduced }: { error: FormErrorSummaryItem; reduced: boolean }) {
  const { onSelect } = error;
  const label = error.label ? <span className="font-medium" data-part="label">{error.label} </span> : null;
  if (!onSelect) {
    return (
      <span data-part="text">
        {label}
        {error.message}
      </span>
    );
  }
  return (
    <button
      type="button"
      className="text-left underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2"
      onClick={() => onSelect(reduced)}
      data-part="link"
    >
      {label}
      {error.message}
    </button>
  );
}

export function FormErrorSummary({ title, errors, focusKey, headingLevel = 2, autoFocus = true, motion, testId }: FormErrorSummaryProps) {
  // 滚动定位属「导航」类动效:跟随 MotionPolicy / `motion`,系统减少动态时同样为 null。
  const reduced = useMotion("navigation", motion) === null;
  const hasErrors = errors.length > 0;
  const headingRef = useSummaryFocus(hasErrors, focusKey, reduced, autoFocus);
  const headingId = useId();

  if (!hasErrors) return null;
  const Heading = `h${headingLevel}` as const;

  return (
    <section
      aria-labelledby={headingId}
      className={`rounded-[var(--radius-surface,0.5rem)] border px-3 py-2 text-body ${TONE_CLASS}`}
      data-part="form-error-summary"
      data-test-id={testId}
    >
      <Heading id={headingId} ref={headingRef} tabIndex={-1} className="mb-1 font-medium outline-none" data-part="title">
        {title}
      </Heading>
      <ul className="list-disc space-y-1 pl-5 text-caption" data-part="list">
        {errors.map((error, index) => (
          <li key={`${error.label ?? ""}-${index}`} data-part="item">
            <SummaryEntry error={error} reduced={reduced} />
          </li>
        ))}
      </ul>
    </section>
  );
}
