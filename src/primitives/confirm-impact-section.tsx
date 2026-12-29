"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

import { useAsyncData } from "../data";
import { formatNumber } from "../format";
import { RouterLink } from "../router";
import { ConfirmImpactLoading, CONFIRM_IMPACT_GROUP_LIMIT, impactPartId, type ConfirmImpact, type ConfirmImpactCount, type ConfirmImpactGroup, type ConfirmImpactLink, type ConfirmImpactState } from "./confirm-impact";
import { InlineNotice } from "./inline-notice";

/**
 * 影响面评估的重部件(取数 + 正文):ConfirmAction 只在传了 `load` 时经 React.lazy 加载本文件,
 * 没有影响面的确认框不必带上 useAsyncData / 路由链接。
 */

/** 打开才加载,每次打开都重新评估(不走缓存键)。 */
function useConfirmImpact<T>(open: boolean, load: (signal: AbortSignal) => Promise<T>, present?: (data: T) => ConfirmImpact): ConfirmImpactState {
  const loadRef = useRef(load);
  const presentRef = useRef(present);
  useEffect(() => {
    loadRef.current = load;
    presentRef.current = present;
  });
  // 稳定的加载函数:宿主内联箭头不会触发重取。
  const stableLoad = useCallback((signal: AbortSignal) => loadRef.current(signal), []);
  const result = useAsyncData(stableLoad, open);
  // 按数据记忆映射结果:状态要回报给 ConfirmAction,每次渲染新建对象会无限回报。
  const impact = useMemo(() => {
    if (result.data === null) return null;
    const map = presentRef.current;
    return map ? map(result.data) : (result.data as unknown as ConfirmImpact);
  }, [result.data]);
  return useMemo(() => ({ impact, loading: result.loading, error: result.error, reload: result.reload }), [impact, result.loading, result.error, result.reload]);
}

const LINK_CLASS = "rounded-sm text-action-ink outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45";

function ImpactLinkItem({ item, testId }: { item: ConfirmImpactLink; testId?: string }) {
  // 链接走库路由层:挂了 EasyRouterProvider 用宿主 Link,否则原生 <a>。
  const label = item.href ? (
    <RouterLink href={item.href} className={LINK_CLASS}>
      {item.label}
    </RouterLink>
  ) : (
    <span className="text-ink">{item.label}</span>
  );
  return (
    <li className="flex min-w-0 items-baseline gap-2" data-part="confirm-impact-link" data-test-id={impactPartId(testId, `link-${item.id}`)}>
      <span className="min-w-0 truncate">{label}</span>
      {item.hint ? <span className="shrink-0 text-caption text-ink-faint">{item.hint}</span> : null}
    </li>
  );
}

function ImpactGroup({ group, groupId, moreLabel, testId }: { group: ConfirmImpactGroup; groupId: string; moreLabel: string; testId?: string }) {
  const shown = group.items.slice(0, CONFIRM_IMPACT_GROUP_LIMIT);
  const rest = group.items.length - shown.length;
  return (
    <div className="space-y-1" data-part="confirm-impact-group" data-test-id={impactPartId(testId, `group-${groupId}`)}>
      <div className="text-caption text-ink-soft">{group.title}</div>
      <ul className="space-y-0.5 text-body">
        {shown.map((item) => (
          <ImpactLinkItem key={item.id} item={item} testId={testId} />
        ))}
        {rest > 0 ? (
          <li className="text-caption text-ink-faint" data-part="confirm-impact-more" data-test-id={impactPartId(testId, `group-${groupId}-more`)}>
            <span aria-hidden>+{formatNumber(rest, { decimals: 0 })}</span>
            <span className="sr-only">{moreLabel.replace("{count}", formatNumber(rest, { decimals: 0 }))}</span>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function ImpactCounts({ counts, testId }: { counts: readonly ConfirmImpactCount[]; testId?: string }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-body" data-part="confirm-impact-counts" data-test-id={impactPartId(testId, "counts")}>
      {counts.map((count, index) => (
        <div key={count.id ?? index} className="flex min-w-0 items-baseline justify-between gap-2" data-part="confirm-impact-count" data-test-id={impactPartId(testId, `count-${count.id ?? index}`)}>
          <dt className="min-w-0 truncate text-ink-soft">{count.label}</dt>
          <dd className="tabular-nums text-ink">{formatNumber(count.value, { decimals: 0 })}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface ConfirmImpactLabelSet {
  loading: string;
  failed: string;
  retry: string;
  /** 「+N」的读屏文案,`{count}` 为折叠条数。 */
  more: string;
}

function ConfirmImpactView({ state, labels, testId }: { state: ConfirmImpactState; labels: ConfirmImpactLabelSet; testId?: string }) {
  if (state.error) return <InlineNotice tone="error" message={labels.failed} actionLabel={labels.retry} onAction={state.reload} testId={impactPartId(testId, "error")} />;
  if (state.loading || !state.impact) return <ConfirmImpactLoading label={labels.loading} testId={testId} />;
  // 确认按钮的阻断原因只在悬停 / 读屏时可见,影响面阻断必须在正文明示。
  const { counts, groups, warning, blocked } = state.impact;
  return (
    <div className="space-y-3" data-part="confirm-impact" data-test-id={impactPartId(testId, "")}>
      {blocked ? <InlineNotice tone="warning" message={blocked} testId={impactPartId(testId, "blocked")} /> : null}
      {counts && counts.length > 0 ? <ImpactCounts counts={counts} testId={testId} /> : null}
      {groups?.map((group, index) => (
        <ImpactGroup key={group.id ?? index} group={group} groupId={group.id ?? String(index)} moreLabel={labels.more} testId={testId} />
      ))}
      {warning ? (
        <div className="text-body text-ink-soft" data-test-id={impactPartId(testId, "warning")}>
          {warning}
        </div>
      ) : null}
    </div>
  );
}

export interface ConfirmImpactSectionProps<T> {
  open: boolean;
  load: (signal: AbortSignal) => Promise<T>;
  present?: (data: T) => ConfirmImpact;
  labels: ConfirmImpactLabelSet;
  /** 评估状态回报给 ConfirmAction,用于合成确认按钮的阻断原因。 */
  onState: (state: ConfirmImpactState) => void;
  testId?: string;
}

export default function ConfirmImpactSection<T>({ open, load, present, labels, onState, testId }: ConfirmImpactSectionProps<T>) {
  const state = useConfirmImpact(open, load, present);
  const onStateRef = useRef(onState);
  useEffect(() => {
    onStateRef.current = onState;
  });
  useEffect(() => {
    onStateRef.current(state);
  }, [state]);
  return <ConfirmImpactView state={state} labels={labels} testId={testId} />;
}
