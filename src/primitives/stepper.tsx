"use client";

import type { ReactNode } from "react";
import { Icon } from "../icons/icon";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { STEPPER_LABEL_CATALOG, type StepperLabels } from "./stepper-labels";
import { TruncatedText } from "./truncated-text";

export type { StepperLabels } from "./stepper-labels";

export type StepState = "done" | "current" | "upcoming" | "error";

export interface StepItem {
  key: string;
  title: ReactNode;
  /** 说明槽(次要文字、处理人、时间等)。 */
  description?: ReactNode;
  /** 显式状态;不给时按 `current` 推导。 */
  state?: StepState;
}

export type StepperSize = "md" | "sm";

export interface StepperProps {
  steps: readonly StepItem[];
  /** 当前步骤下标(0 起):之前 done、该步 current、之后 upcoming。 */
  current?: number;
  orientation?: "horizontal" | "vertical";
  /**
   * 缺省 `md`。`sm` = 紧凑步骤条(嵌在详情滑窗 / 卡片里的流程线):标记 20px(勾 / 数字 12px),标题 `text-label` 常规字重(当前步 / 出错步仍加粗),说明 `text-caption`;
   * 横向、纵向同一套字号,连接线仍接在标记中心。
   */
  size?: StepperSize;
  /** 各状态的读屏说明;缺省取 `STEPPER_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<StepperLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  className?: string;
  testId?: string;
}

/** 编号步骤条(流程向导 / 多步表单)。与 Timeline(事件流)区分:这里只表达「走到第几步」。 */
export function Stepper({ steps, current = 0, orientation = "horizontal", size = "md", labels, locale, className = "", testId }: StepperProps) {
  const l = useDefaultLabels(STEPPER_LABEL_CATALOG, labels, locale);
  const vertical = orientation === "vertical";
  return (
    <ol
      data-test-id={testId}
      data-part="stepper"
      data-orientation={orientation}
      data-size={size}
      className={`flex ${vertical ? "flex-col" : "flex-row items-start"} ${className}`.trim()}
    >
      {steps.map((step, i) => (
        <StepRow
          key={step.key}
          step={step}
          index={i}
          isCurrent={i === current}
          state={stepState(step, i, current)}
          prevDone={i > 0 && stepState(steps[i - 1]!, i - 1, current) === "done"}
          first={i === 0}
          solo={steps.length === 1}
          last={i === steps.length - 1}
          vertical={vertical}
          size={size}
          srLabel={l[stepState(step, i, current)]}
          testId={testId ? `${testId}-step-${step.key}` : undefined}
        />
      ))}
    </ol>
  );
}

export function stepState(step: StepItem, index: number, current: number): StepState {
  if (step.state) return step.state;
  if (index < current) return "done";
  return index === current ? "current" : "upcoming";
}

/*
 * 整条里只有当前步用强调色(--action);已完成是安静的中性标记(浅底 + 细边 + ink-soft 勾),
 * 多条步骤条并排时不会出现一片高饱和的勾。出错保留 signal。
 */
/** 状态切换时颜色按 token 时长过渡(只动颜色,不动宽度 / 位置);级别 none 下时长为 0。 */
const COLOR_TRANSITION = "transition-colors duration-[var(--duration-base)] ease-[var(--ease-out-paper)] motion-reduce:transition-none";

const MARKER: Record<StepState, string> = {
  done: "border-hairline-strong bg-paper-subtle text-ink-soft",
  current: "border-action bg-action text-on-action",
  upcoming: "border-hairline-strong bg-paper text-ink-faint",
  error: "border-[rgb(var(--signal))] bg-paper text-[rgb(var(--signal-ink))]",
};

const TITLE: Record<StepState, string> = {
  done: "text-ink",
  current: "text-ink font-medium",
  upcoming: "text-ink-faint",
  error: "text-[rgb(var(--signal-ink))] font-medium",
};

/** `sm` 标题常规字重(`text-label` 自带 500,这里压回 400);当前步 / 出错步保持加粗。 */
const TITLE_SM: Record<StepState, string> = {
  done: "text-ink font-normal",
  current: "text-ink font-medium",
  upcoming: "text-ink-faint font-normal",
  error: "text-[rgb(var(--signal-ink))] font-medium",
};

/** sm 的勾 / 叉 12px:图标档位只有 14 / 16 / 20,这里按 CSS 把库图标缩到 12px(viewBox 等比)。 */
const MARKER_BOX: Record<StepperSize, string> = { md: "size-6", sm: "size-5 [&_svg]:size-3" };

function Marker({ state, index, size }: { state: StepState; index: number; size: StepperSize }) {
  const content = state === "done" ? <Icon glyph="check" size={14} /> : state === "error" ? <Icon glyph="x" size={14} /> : index + 1;
  return (
    <span
      data-part="marker"
      aria-hidden="true"
      className={`inline-flex ${MARKER_BOX[size]} shrink-0 items-center justify-center rounded-full border text-caption tabular-nums ${COLOR_TRANSITION} ${MARKER[state]}`}
    >
      {content}
    </span>
  );
}

interface StepRowProps {
  step: StepItem;
  index: number;
  /** 当前步(出错的当前步同样是当前步,读屏仍报「当前步骤」)。 */
  isCurrent: boolean;
  state: StepState;
  /** 上一步是否已完成(横向:本步标记左侧那半段连接线的深浅)。 */
  prevDone: boolean;
  first: boolean;
  /** 整条只有一步(横向):靠起始边对齐,不居中。 */
  solo: boolean;
  last: boolean;
  vertical: boolean;
  size: StepperSize;
  srLabel: string;
  testId?: string;
}

/** 已完成之后的连接线只比未开始的略深(中性),不用强调色。 */
function connectorTone(done: boolean): string {
  return done ? "bg-hairline-strong" : "bg-hairline";
}

/** 竖线的左边距 = 标记半宽,让线落在标记中心(md 24px → ml-3,sm 20px → ml-2.5)。 */
const VERTICAL_RAIL_OFFSET: Record<StepperSize, string> = { md: "ml-3", sm: "ml-2.5" };

function VerticalConnector({ done, size }: { done: boolean; size: StepperSize }) {
  return <span data-part="connector" data-done={done || undefined} aria-hidden="true" className={`${VERTICAL_RAIL_OFFSET[size]} my-1 block w-px min-h-4 flex-1 ${COLOR_TRANSITION} ${connectorTone(done)}`} />;
}

/**
 * 横向:每步等宽,标记居中,左右各半段连接线(`flex-1`)。相邻两步的半段首尾相接,
 * 所以标记到标记的线长 = 列宽 − 标记宽,各段相等,与标题 / 说明的长短无关。首尾外侧是不可见的等宽占位。
 */
function RailHalf({ done, hidden }: { done: boolean; hidden: boolean }) {
  if (hidden) return <span data-part="rail-pad" aria-hidden="true" className="block h-px min-w-0 flex-1" />;
  return <span data-part="connector" data-done={done || undefined} aria-hidden="true" className={`block h-px min-w-0 flex-1 ${COLOR_TRANSITION} ${connectorTone(done)}`} />;
}

/** 标题盒:md 14/24(与 24px 标记同高),sm 13/20(与 20px 标记同高),文字与标记在竖向对得齐。 */
const TITLE_BOX: Record<StepperSize, string> = {
  md: `text-body leading-6 ${COLOR_TRANSITION}`,
  sm: `text-label ${COLOR_TRANSITION}`,
};
const DESCRIPTION_BOX = "text-caption text-ink-soft";

function titleClass(size: StepperSize, state: StepState): string {
  return `${TITLE_BOX[size]} ${(size === "sm" ? TITLE_SM : TITLE)[state]}`;
}

/**
 * 横向:标题与说明各一行,超出省略,不参与连接线的几何。省略走库内统一的 `TruncatedText`:
 * 只有真被截断时才可聚焦,悬停 / 键盘聚焦 / 触屏点按在说明浮层里看全文(节点标题同样适用);没截断不多一个 Tab 停顿。
 * 读屏的状态后缀放在截断文本之外,不进浮层。
 */
function HorizontalText({ step, state, size, srLabel, solo, testId }: { step: StepItem; state: StepState; size: StepperSize; srLabel: string; solo: boolean; testId?: string }) {
  return (
    <span data-part="text" className={`flex w-full min-w-0 flex-col gap-0.5 ${solo ? "items-start" : "items-center px-0.5 text-center"}`}>
      <span data-part="title" className={`flex max-w-full min-w-0 ${titleClass(size, state)}`}>
        <TruncatedText testId={testId ? `${testId}-title` : undefined}>{step.title}</TruncatedText>
        <span className="sr-only">({srLabel})</span>
      </span>
      {step.description && (
        <TruncatedText data-part="description" className={`max-w-full ${DESCRIPTION_BOX}`} testId={testId ? `${testId}-description` : undefined}>
          {step.description}
        </TruncatedText>
      )}
    </span>
  );
}

/** 纵向宽度充足,标题与说明允许换行。 */
function VerticalText({ step, state, size, srLabel }: { step: StepItem; state: StepState; size: StepperSize; srLabel: string }) {
  return (
    <span data-part="text" className="flex min-w-0 flex-col gap-0.5">
      <span data-part="title" className={titleClass(size, state)}>
        {step.title}
        <span className="sr-only">({srLabel})</span>
      </span>
      {step.description && (
        <span data-part="description" className={DESCRIPTION_BOX}>
          {step.description}
        </span>
      )}
    </span>
  );
}

function StepRow({ step, index, isCurrent, state, prevDone, first, solo, last, vertical, size, srLabel, testId }: StepRowProps) {
  const done = state === "done";
  const common = { "data-part": "step", "data-state": state, "data-test-id": testId, "aria-current": isCurrent ? ("step" as const) : undefined };
  if (vertical) {
    return (
      <li {...common} className="flex gap-3">
        <span className="flex flex-col items-start">
          <Marker state={state} index={index} size={size} />
          {!last && <VerticalConnector done={done} size={size} />}
        </span>
        <span className={last ? "" : "pb-4"}>
          <VerticalText step={step} state={state} size={size} srLabel={srLabel} />
        </span>
      </li>
    );
  }
  if (solo) {
    // 只有一步:没有连接线可对齐,标记靠起始边,文字在其下左对齐。
    return (
      <li {...common} className="flex min-w-0 flex-1 basis-0 flex-col items-start gap-1">
        <Marker state={state} index={index} size={size} />
        <HorizontalText step={step} state={state} size={size} srLabel={srLabel} solo testId={testId} />
      </li>
    );
  }
  return (
    <li {...common} className="flex min-w-0 flex-1 basis-0 flex-col items-center gap-1">
      <span data-part="rail" className="flex w-full items-center gap-1.5">
        <RailHalf done={prevDone} hidden={first} />
        <Marker state={state} index={index} size={size} />
        <RailHalf done={done} hidden={last} />
      </span>
      <HorizontalText step={step} state={state} size={size} srLabel={srLabel} solo={false} testId={testId} />
    </li>
  );
}
