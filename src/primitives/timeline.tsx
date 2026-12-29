"use client";

import type { UiLocale } from "../label-locale";
import type { ReactNode } from "react";
import type { MotionProp } from "../motion-policy";
import {
  dayKey,
  dayLabel,
  DEFAULT_TIME_ZONE,
  formatTimeIn,
  StaggerLi,
  toneColor,
  type TimelineStepState,
  type TimelineTone,
} from "./timeline-parts";
import type { RouterLinkBehavior, RouterLinkRenderBehavior } from "../router";
import { linked, StepsTimeline, type TimelineFold } from "./timeline-steps";
import type { StepFoldState } from "./step-fold-model";
import { useDefaultLabels } from "../use-default-labels";
import { TIMELINE_LABEL_CATALOG, type TimelineLabels } from "./timeline-labels";
import { useCardLayout } from "./card-context";
import { partId } from "./test-id";

export type { TimelineStepState, TimelineTone } from "./timeline-parts";
export type { TimelineFold } from "./timeline-steps";
// 文案类型与中英缺省(`TIMELINE_LABEL_CATALOG`)在纯数据的 `timeline-labels.ts`。
export type { TimelineLabels } from "./timeline-labels";

/** 标题链接可带链接行为字段(`prefetch` / `scroll` / `replace` / `target` / `rel`),省略按宿主路由缺省。 */
export interface TimelineItem extends RouterLinkBehavior {
  key: string;
  /** ISO 时间;activity 用于按天分组与右侧时间。 */
  at?: string;
  title: ReactNode;
  description?: ReactNode;
  actor?: ReactNode;
  avatar?: ReactNode;
  icon?: ReactNode;
  tone?: TimelineTone;
  /** 仅 steps 变体使用。可多个 `current`(并行);`blocked` = 受阻(✕)。 */
  state?: TimelineStepState;
  /** steps:子状态短句(如「发货单待审核」),只在 `current` / `blocked` 步画,在标题下一行。 */
  status?: ReactNode;
  /** steps:动作槽(按钮 / 链接),只在 `current` / `blocked` 步画,在子状态行右侧。 */
  action?: ReactNode;
  /** steps + `fold`:`true` = 这一步永不折叠(同当前 / 受阻),用于宿主的旁注步骤;不改变状态。 */
  keep?: boolean;
  /** steps 折叠行里用的纯文本名称;缺省 `title` 为字符串时取 `title`。 */
  label?: string;
  /** steps:步骤下的明细(按车 / 按票),收起时一行汇总,展开至多列 3 项;有 `blocked` 的项时步骤标成受阻并默认展开。 */
  parts?: TimelineStepPart[];
  /** 明细收起时的汇总文字(如「2 车：已发货 1 · 发货中 1」);缺省「共 N 项」。 */
  partsSummary?: ReactNode;
  /** 明细没列全时跟在「还有 N 项」后的宿主链接(如「去履约页签」)。 */
  partsMore?: ReactNode;
  /** 右侧内容;缺省时 activity 显示 `formatTime(at)`。 */
  meta?: ReactNode;
  /** 标题链接;缺省 `RouterLink`(EasyRouterProvider),`renderLink` 单独覆盖。 */
  href?: string;
  renderLink?: (link: RouterLinkRenderBehavior & { href: string; children: ReactNode }) => ReactNode;
}

/** steps 步骤下的一项明细。 */
export interface TimelineStepPart {
  key: string;
  title: ReactNode;
  /** 缺省 `upcoming`。 */
  state?: Exclude<StepFoldState, "skipped">;
  status?: ReactNode;
  /** 右侧日期 / 数量等。 */
  meta?: ReactNode;
}

export interface TimelineProps {
  items: TimelineItem[];
  variant?: "activity" | "steps";
  groupByDay?: boolean;
  /**
   * 「今天 / 昨天」分组名与当前步读屏文案;缺省取 `TIMELINE_LABEL_CATALOG`,逐键覆盖
   * (某键传 `""` 则不用:分组退回 `formatDay`,当前步不念)。
   */
  labels?: Partial<TimelineLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  formatDay?: (iso: string) => string;
  formatTime?: (iso: string) => string;
  /** 根 `${testId}`,条目 `${testId}-item-<key>`。 */
  testId?: string;
  emptyText?: ReactNode;
  /** 入场错峰与当前步光晕:缺省跟随最近的 `<MotionPolicy>`;`"none"` 静止;`{ duration }`(秒)改时长。 */
  motion?: MotionProp;
  /** 分组与默认时间所用时区(IANA),默认 "Asia/Shanghai",保证 SSR 与浏览器输出一致。 */
  timeZone?: string;
  /** 「今天/昨天」的参照时间;缺省为渲染时刻(测试可固定)。 */
  now?: Date;
  /**
   * 仅 steps:折叠长链。`true` = 按容器宽度(ResizeObserver,不看视口)取可见步数:窄于 30rem 5 步、更宽 7 步,
   * 手机视口(< 40rem)3 步;`{ budget }` 固定可见步数。当前 / 受阻步永不折叠;总步数 ≤ 预算 + 1 时不折;规则见 `foldSteps`。
   * 打开后 `skipped` 不显示、不计数。缺省不折叠。
   */
  fold?: TimelineFold;
}

function Marker({ item }: { item: TimelineItem }) {
  if (item.avatar) return <span className="relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center">{item.avatar}</span>;
  if (item.icon) {
    return (
      <span
        className="relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
        style={{ backgroundColor: toneColor(item.tone, 0.12), color: toneColor(item.tone) }}
      >
        {item.icon}
      </span>
    );
  }
  return (
    <span className="relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center" aria-hidden="true">
      <span className="h-2.5 w-2.5 rounded-full ring-2 ring-[rgb(var(--paper))]" style={{ backgroundColor: toneColor(item.tone) }} />
    </span>
  );
}

interface ActivityRowProps {
  item: TimelineItem;
  index: number;
  last: boolean;
  formatTime: (iso: string) => string;
  testId?: string;
  motion?: MotionProp;
}

function ActivityRow({ item, index, last, formatTime, testId, motion }: ActivityRowProps) {
  const meta = item.meta ?? (item.at ? <time dateTime={item.at}>{formatTime(item.at)}</time> : null);
  return (
    <StaggerLi index={index} className="relative flex gap-3 pb-4 last:pb-0" testId={partId(testId, `item-${item.key}`)} motion={motion}>
      {last ? null : <span aria-hidden="true" className="absolute bottom-0 left-3 top-6 w-px bg-[rgb(var(--hairline))]" />}
      <Marker item={item} />
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex items-baseline gap-2">
          <div className="min-w-0 flex-1 text-body text-ink">
            {item.actor ? <span className="mr-1 font-medium">{item.actor}</span> : null}
            {linked(item)}
          </div>
          {meta ? <div className="shrink-0 text-caption tabular-nums text-ink-faint">{meta}</div> : null}
        </div>
        {item.description ? <div className="mt-0.5 text-caption leading-5 text-ink-soft">{item.description}</div> : null}
      </div>
    </StaggerLi>
  );
}

/** 按日期键分组(Map 保持首次出现顺序,不相邻的同一天也并入同组)。 */
function groupItems(items: TimelineItem[], timeZone: string): { key: string; iso: string; items: TimelineItem[] }[] {
  const groups = new Map<string, { key: string; iso: string; items: TimelineItem[] }>();
  for (const item of items) {
    const key = dayKey(item.at, timeZone);
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { key, iso: item.at ?? "", items: [item] });
  }
  return Array.from(groups.values());
}

/**
 * 分天标题是吸顶的不透明条,底色必须与所在表面一致:Card 内 = `--paper`;工作区(含紧凑版式下不画卡片外观的
 * plain Card)= `--paper-deep`,否则灰色工作区上会出现一条比内容区窄的白带。
 */
function dayHeaderClassFor(inCardSurface: boolean): string {
  const fill = inCardSurface ? "bg-paper" : "bg-paper-deep";
  return `sticky top-0 z-[2] mb-2 ${fill} py-0.5 text-caption font-medium text-ink-faint`;
}

function ActivityTimeline({ items, groupByDay, labels, formatDay, formatTime: customTime, testId, timeZone = DEFAULT_TIME_ZONE, now, motion }: TimelineProps) {
  const { inCard, phoneSurface } = useCardLayout();
  const inCardSurface = inCard && phoneSurface !== "plain";
  const formatTime = customTime ?? ((iso: string) => formatTimeIn(iso, timeZone));
  if (!groupByDay) {
    return (
      <ol className="easy-timeline" data-test-id={testId} data-variant="activity">
        {items.map((item, i) => (
          <ActivityRow key={item.key} item={item} index={i} last={i === items.length - 1} formatTime={formatTime} testId={testId} motion={motion} />
        ))}
      </ol>
    );
  }
  let offset = 0;
  const dayHeaderClass = dayHeaderClassFor(inCardSurface);
  return (
    <div className="easy-timeline space-y-4" data-test-id={testId} data-variant="activity">
      {groupItems(items, timeZone).map((group) => {
        const start = offset;
        offset += group.items.length;
        return (
          <section key={group.key || "no-day"} data-timeline-day={group.key}>
            {group.key ? (
              <h3 className={dayHeaderClass}>
                {dayLabel(group.iso, { today: labels?.today, yesterday: labels?.yesterday, formatDay, now, timeZone })}
              </h3>
            ) : null}
            <ol>
              {group.items.map((item, i) => (
                <ActivityRow key={item.key} item={item} index={start + i} last={i === group.items.length - 1} formatTime={formatTime} testId={testId} motion={motion} />
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

/**
 * 时间线:`activity` 动态流(可按天分组)/ `steps` 审批链。
 * 文案缺省取 `TIMELINE_LABEL_CATALOG`,`labels` 逐键覆盖。入场错峰走 CSS .easy-motion-enter(跟随 MotionPolicy),当前步光晕走 CSS .easy-step-halo;级别 none / 减少动态下静止。
 */
export function Timeline(rawProps: TimelineProps) {
  const props = { ...rawProps, labels: useDefaultLabels(TIMELINE_LABEL_CATALOG, rawProps.labels, rawProps.locale) };
  if (props.items.length === 0) {
    return props.emptyText ? (
      <p className="text-body text-ink-faint" data-test-id={props.testId}>
        {props.emptyText}
      </p>
    ) : null;
  }
  if (props.variant === "steps") {
    return <StepsTimeline items={props.items} labels={props.labels} fold={props.fold} testId={props.testId} motion={props.motion} timeZone={props.timeZone} />;
  }
  return <ActivityTimeline {...props} />;
}
