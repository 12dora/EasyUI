"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { InlineNotice } from "./inline-notice";

/**
 * 影响面的类型、阻断原因合成与加载占位:随 ConfirmAction 静态加载,保持轻量。
 * 取数(useAsyncData)与正文视图在 `confirm-impact-section.tsx`,传了 `load` 才按需加载。
 */

/** 影响计数:如「关联订单 12」。`id` 用于派生 `${testId}-impact-count-${id}`,缺省取序号。 */
export interface ConfirmImpactCount {
  id?: string;
  label: ReactNode;
  value: number;
}

/** 受影响的单条记录;给 `href` 时渲染为链接。测试锚点 `${testId}-impact-link-${id}`。 */
export interface ConfirmImpactLink {
  id: string;
  label: string;
  hint?: string;
  href?: string;
}

/** `id` 用于派生 `${testId}-impact-group-${id}`,缺省取序号。 */
export interface ConfirmImpactGroup {
  id?: string;
  title: ReactNode;
  items: readonly ConfirmImpactLink[];
}

/** `present(data)` 的产物:领域差异由宿主在 present 里消化,组件只认这一种形状。 */
export interface ConfirmImpact {
  /** 有值即阻断确认,并作为阻断原因。 */
  blocked?: string;
  counts?: readonly ConfirmImpactCount[];
  groups?: readonly ConfirmImpactGroup[];
  warning?: ReactNode;
}

/** 每组最多列出的条数,其余折成「+N」。 */
export const CONFIRM_IMPACT_GROUP_LIMIT = 5;

export interface ConfirmImpactState {
  impact: ConfirmImpact | null;
  loading: boolean;
  error: boolean;
  reload: () => void;
}

/** 打开后、评估部件加载完成前的状态:按「评估中」阻断确认。 */
export const CONFIRM_IMPACT_PENDING: ConfirmImpactState = { impact: null, loading: true, error: false, reload: () => undefined };

/** `${testId}-impact…` 派生;没有 testId 时不落属性。 */
export function impactPartId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-impact${part ? `-${part}` : ""}` : undefined;
}

/** 评估中占位;也是评估部件加载期间的 Suspense 兜底,两者外观一致。 */
export function ConfirmImpactLoading({ label, testId }: { label: string; testId?: string }) {
  return (
    <div role="status" className="text-caption text-ink-faint" data-part="confirm-impact-loading" data-test-id={impactPartId(testId, "loading")}>
      {label}
    </div>
  );
}

/**
 * 评估部件分包加载失败的界面:与取数失败同一外观与重试入口(`-impact-error`);
 * 挂载即把「失败」回报给 ConfirmAction(确认保持阻断,原因为 `failed`),重试时先回到「评估中」再重新加载部件。
 */
export function ConfirmImpactLoadFailure({ labels, onState, retry, testId }: { labels: { failed: string; retry: string }; onState: (state: ConfirmImpactState) => void; retry: () => void; testId?: string }) {
  const retryRef = useRef(retry);
  const onStateRef = useRef(onState);
  useEffect(() => {
    retryRef.current = retry;
    onStateRef.current = onState;
  });
  useEffect(() => {
    onStateRef.current({ impact: null, loading: false, error: true, reload: () => retryRef.current() });
  }, []);
  const onRetry = () => {
    onState(CONFIRM_IMPACT_PENDING);
    retry();
  };
  return <InlineNotice tone="error" message={labels.failed} actionLabel={labels.retry} onAction={onRetry} testId={impactPartId(testId, "error")} />;
}

/** 阻断原因合成:外部 > 影响面阻断 > 加载中 > 加载失败 > 输入不匹配。 */
export function resolveBlockedReason(args: { external?: string; state: ConfirmImpactState; hasLoad: boolean; loadingLabel: string; failedLabel: string; mismatch?: string }): string | undefined {
  const { external, state, hasLoad, loadingLabel, failedLabel, mismatch } = args;
  if (external) return external;
  if (state.impact?.blocked) return state.impact.blocked;
  if (hasLoad && state.error) return failedLabel;
  if (hasLoad && (state.loading || !state.impact)) return loadingLabel;
  return mismatch;
}
