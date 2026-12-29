"use client";

import { useEffect, useRef, useState, type AnimationEvent, type ReactNode, type RefObject } from "react";

import { motionStyle, useEntryOnce, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { AsyncStateTransition, type AsyncSurfaceState } from "../primitives/async-state-transition";
import type { UiLocale } from "../label-locale";
import { hasContent } from "../primitives/has-content";

import { CARD_GUTTER, StaleSlot, TEMPLATE_STACK, TemplateBlock, TemplateEntryScope, TemplateHeader, TemplateRegion, TemplateRoot, joinClasses, type RegionMotion } from "./template-parts";
import type { TemplateLabels } from "./template-labels";
import { WorkbenchSkeleton } from "./workbench-skeleton";
import { staggerChildNodes } from "./template-stagger";

export interface WorkbenchTemplateProps {
  /** 页头(标题 + 视图切换 + 数据时间 + 快捷入口):加载、失败、切换视图时都保持原位,不淡出,任何时候都不播入场。 */
  header: ReactNode;
  /** 页头下的提示条(数据延迟、权限范围等);`stale` 时随主体一起变淡。 */
  notice?: ReactNode;
  /** 指标行(StatGrid / StatCard)。 */
  kpis?: ReactNode;
  /** 主区卡片。 */
  main: ReactNode;
  /** 侧区卡片:ws-lg 起主区与侧区 2:1 并排,更窄时排在主区下方。 */
  side?: ReactNode;
  /**
   * 主体当前画的是哪个视图(多视图工作台)。变化时主体整体淡入一次,卡片不再错峰,页头不动。
   * 传「已画出的数据所属的视图」,不是「刚选中的视图」:新视图数据未到时用 `stale` 保留上一视图。
   */
  view?: string | number;
  /** 切换视图 / 刷新期间保留上一屏(KeepPreviousFrame,作用于页头以下:提示与主体一起变淡;加载 / 失败时不认)。 */
  stale?: boolean;
  /** 首屏数据未到:页头照常显示,主体显示 `skeleton`;数据落地时淡入并按卡片错峰入场。 */
  loading?: boolean;
  /** 加载中的主体,缺省为与主体同形的骨架(指标行 + 2:1 卡片,读屏念目录里的「加载中」);`null` 关闭缺省骨架(加载中主体留空)。 */
  skeleton?: ReactNode;
  /** 缺省骨架的读屏文案覆盖。 */
  labels?: Partial<TemplateLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 首屏加载失败(没有可显示的数据)时的主体,如带重试的 InlineNotice;有内容即替代主体,与加载 / 数据同一淡入淡出。 */
  error?: ReactNode;
  /** 入场动效覆盖(首次出现内容时各区域错峰淡入一次);"none" 关闭。默认跟随 MotionPolicy。 */
  motion?: MotionProp;
  /** 主区 / 侧区的直接子节点首次出现时逐个错峰(各包一层 `data-part="template-stagger-item"`)。默认 true;false 不包层。 */
  staggerChildren?: boolean;
  /** 追加到模板根节点(如最大宽度、外边距)。 */
  className?: string;
  testId?: string;
}

/** 主区 / 侧区内多张卡片纵向排列,卡片间距与列缝一致。 */
const COLUMN_STACK = `flex min-w-0 flex-col ${CARD_GUTTER}`;

interface BodySlots {
  kpis?: ReactNode;
  main: ReactNode;
  side?: ReactNode;
  staggerChildren: boolean;
}

/** 无论有无侧区都保持同一层级:侧区异步出现时主区不重挂载。 */
function WorkbenchColumns({ main, side, stagger }: { main: ReactNode; side?: ReactNode; stagger: { spec: MotionSpec | null; enabled: boolean } }) {
  const hasSide = hasContent(side);
  return (
    <TemplateBlock className={hasSide ? `grid min-w-0 grid-cols-1 ${CARD_GUTTER} ws-lg:grid-cols-3 ws-lg:items-start` : "min-w-0"} part="template-columns" order={2}>
      <div className={hasSide ? `${COLUMN_STACK} ws-lg:col-span-2` : COLUMN_STACK} data-part="template-main">
        {staggerChildNodes(main, stagger)}
      </div>
      {hasSide ? (
        <aside className={COLUMN_STACK} data-part="template-side">
          {staggerChildNodes(side, stagger)}
        </aside>
      ) : null}
    </TemplateBlock>
  );
}

/**
 * 内容是否为模板里第一次出现:锁存在挂载时。先骨架后数据时,第一次出现的是数据落地那一帧;
 * 之后的重挂载(切换视图、失败后重试)都不算首次。
 */
function useFirstContent(seen: RefObject<boolean>): boolean {
  const [first] = useState(() => !seen.current);
  useEffect(() => {
    seen.current = true;
  }, [seen]);
  return first;
}

/** 非首次出现(切换视图)的主体整体淡入一次,播完摘类,之后显示 / 隐藏不重放。 */
function useViewFade(spec: MotionSpec | null): RegionMotion {
  const [latched, setLatched] = useState(spec);
  if (!latched) return {};
  const onAnimationEnd = (event: AnimationEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) setLatched(null);
  };
  return { className: "easy-motion-fade", style: motionStyle(latched), onAnimationEnd };
}

/** 一个视图的主体:指标行 → 主区 / 侧区。按 `view` 换 key,换视图即换一份,模板与页头不动。 */
function WorkbenchView({ slots, spec, seen, view }: { slots: BodySlots; spec: MotionSpec | null; seen: RefObject<boolean>; view?: string | number }) {
  const first = useFirstContent(seen);
  // 只在内容首帧给入场:之后才出现的区域 / 子卡(侧区异步、刷新新增)不播;已挂载的在自身首帧锁存了入场。
  const entry = useEntryOnce() && first;
  const fade = useViewFade(first ? null : spec);
  return (
    <TemplateEntryScope entry={entry}>
      {/* 指标行 → 主区之间也是卡片列缝:横竖同一个间距。 */}
      <div
        className={joinClasses(`flex min-w-0 flex-col ${CARD_GUTTER}`, fade.className)}
        style={fade.style}
        onAnimationEnd={fade.onAnimationEnd}
        data-part="template-view"
        data-view={view === undefined ? undefined : String(view)}
      >
        <TemplateRegion part="template-kpis" order={1}>{slots.kpis}</TemplateRegion>
        <WorkbenchColumns main={slots.main} side={slots.side} stagger={{ spec: entry ? spec : null, enabled: slots.staggerChildren }} />
      </div>
    </TemplateEntryScope>
  );
}

function bodyState(loading: boolean, error: ReactNode): AsyncSurfaceState {
  if (hasContent(error)) return "error";
  return loading ? "loading" : "ready";
}

/**
 * 工作台模板:页头 → 提示 → 指标行 → 主区 / 侧区(ws-lg 起 2:1)。模板负责整套视图切换:
 *
 * - 页头始终在原位,从不播入场(首屏与路由切换都立即显示);加载 / 失败 / 切换视图都不淡出。
 * - 主体在 加载(`loading` + `skeleton`)/ 失败(`error`)/ 数据 之间用同一淡入淡出(AsyncStateTransition)。
 * - 数据第一次出现时各区域与卡片错峰入场;之后换 `view` 只整体淡入一次,刷新新增的卡片不播入场。
 * - `stale` 用 KeepPreviousFrame 保留上一视图(变淡、挡交互),提示与主体一起变淡;包裹层不随 stale 重挂载。
 * - 换视图时主体里自带入场的组件(StatGrid 错峰、CardGrid 等)也不重放:模板的入场作用域同时改写 `MotionEntryScope`。
 *
 * 适用:个人 / 部门首页、看板,一屏汇总多个模块的待办与指标。
 * 不适用:以单张表为主体的页面(用 ListPageTemplate)。
 */
export function WorkbenchTemplate(props: WorkbenchTemplateProps) {
  const { header, notice, view, stale, loading = false, skeleton, error, motion, className, testId } = props;
  const defaultSkeleton = <WorkbenchSkeleton labels={props.labels} locale={props.locale} testId={testId ? `${testId}-skeleton` : undefined} />;
  const spec = useMotion("enter", motion);
  const seen = useRef(false);
  const slots: BodySlots = { kpis: props.kpis, main: props.main, side: props.side, staggerChildren: props.staggerChildren ?? true };
  const state = bodyState(loading, error);
  return (
    <TemplateRoot kind="workbench" testId={testId} motion={motion} className={className}>
      <TemplateHeader>{header}</TemplateHeader>
      {/* 提示与主体同在一个 stale 框里:换视图时提示随上一屏一起变淡(它往往说的就是这屏数据)。只在有数据时变淡。 */}
      <StaleSlot stale={Boolean(stale) && state === "ready"} testId={testId} className={TEMPLATE_STACK}>
        <TemplateRegion part="template-notice" order={0}>{notice}</TemplateRegion>
        <div className="min-w-0" data-part="template-body">
          <AsyncStateTransition
            state={state}
            loading={skeleton === undefined ? defaultSkeleton : skeleton}
            error={error}
            ready={<WorkbenchView key={view ?? ""} slots={slots} spec={spec} seen={seen} view={view} />}
            motion={motion}
            className="min-w-0"
            testId={testId ? `${testId}-body` : undefined}
          />
        </div>
      </StaleSlot>
    </TemplateRoot>
  );
}
