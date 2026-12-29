"use client";

import { createContext, useContext, useState, type AnimationEvent, type CSSProperties, type ReactNode } from "react";

import { MotionEntryScope, motionDelayMs, motionStyle, useEntryOnce, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { hasContent } from "../primitives/has-content";
import { KeepPreviousFrame } from "../primitives/keep-previous-frame";

/**
 * 页面模板共用部件。模板只排版不出文案:区域顺序、间距与手机行为固定在这里,
 * 内容全部由宿主经插槽传入。
 */
export type TemplateKind = "list" | "detail" | "workbench" | "settings" | "form";

/**
 * 卡片统一列缝:StatGrid / CardGrid / 工作台主侧栏 / 详情两栏共用 `--ui-gap-lg`,跟随「行距」偏好(紧凑 12、宽松 16)。
 */
export const CARD_GUTTER = "gap-[var(--ui-gap-lg,16px)]";

/**
 * 各区域纵向间距 = 卡片列缝(`--ui-gap-lg`),跟随「行距」偏好,桌面与手机一致。页头(PageHeader)不带下外边距,
 * 所以页头 → 第一块内容同样是这一个间距,不会叠加。
 */
export const TEMPLATE_STACK = `flex min-w-0 flex-col ${CARD_GUTTER}`;

/**
 * 全高填充:模板根与主体沿 flex 链传递剩余视口高度,让全高页签(如 PdfPreview fill)吃满剩余高。视口过矮(页头 + 主体
 * 20rem 下限放不下)时模板根自身纵向滚动——滚动容器放在模板根而不是 ShellContent:`width="full"` 的负外边距在模板根
 * 自己的盒子上,放在外层会被裁掉。
 */
export const TEMPLATE_FILL = "min-h-0 flex-1 overflow-y-auto";

/**
 * 宽幅工作区:自 md 起抵消 `<main>` 的横向留白(`--app-shell-main-px`),在模板自身保留紧凑安全边(16px,
 * 不超过 `<main>` 原有留白),让页头与正文同宽贴近工作区边缘;手机端保持 `<main>` 原有 16px 留白。
 */
export const TEMPLATE_FULL_WIDTH =
  "md:mx-[calc(var(--app-shell-main-px,0px)*-1)] md:px-[min(var(--app-shell-main-px,0px),16px)]";

export type TemplateWidth = "default" | "full";

export function joinClasses(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * 入场动效:模板首次挂载时各区域按顺序(提示 0、指标 1、主体 2…)错峰淡入一次;页头是页面骨架,不传 order、不入场。
 * 区域在模板首次渲染时把 spec 锁存进自身 state:类名在同一元素上保持不变,动画不会被重渲染打断,
 * 也不会重放;模板首次渲染之后才出现的区域(异步提示等)锁存为 null,不播入场。
 */
interface TemplateEntry {
  readonly spec: MotionSpec | null;
  readonly entry: boolean;
}

const TemplateEntryContext = createContext<TemplateEntry>({ spec: null, entry: false });

export interface RegionMotion {
  className?: string;
  style?: CSSProperties;
  onAnimationEnd?: (event: AnimationEvent<HTMLElement>) => void;
}

function regionMotion(spec: MotionSpec | null, order: number | undefined): RegionMotion {
  if (!spec || order === undefined) return {};
  const style: CSSProperties = { ...motionStyle(spec), ["--easy-motion-delay" as string]: `${motionDelayMs(spec, order)}ms` };
  return { className: "easy-motion-enter", style };
}

/** 区域入场的类名与样式;order 未传(或已不是首次挂载)时为空对象。 */
export function useRegionMotion(order?: number, present = true): RegionMotion {
  const { spec, entry } = useContext(TemplateEntryContext);
  // 首次渲染时为空(返回 null)的可选区域实例仍存活,后来有内容也不能沿用首帧锁存的入场。
  const [latched, setLatched] = useState(() => (entry && present ? spec : null));
  const motion = regionMotion(latched, order);
  if (!motion.className) return motion;
  // 播完即摘掉类名与变量:否则元素经 display:none 再显示(折叠、常驻页签)会重放入场。
  const onAnimationEnd = (event: AnimationEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) setLatched(null);
  };
  return { ...motion, onAnimationEnd };
}

/**
 * 改写子树的「是否首次挂载」:模板内容晚于模板本身出现(先骨架后数据、切换视图)时,
 * 由内容自己决定入场是否算首次。入场规格沿用模板根。
 */
export function TemplateEntryScope({ entry, children }: { entry: boolean; children: ReactNode }) {
  const { spec } = useContext(TemplateEntryContext);
  // 同时改写通用的入场作用域:子树里自带入场的组件(StatGrid 错峰等)跟随模板,不在换视图时重放。
  return (
    <TemplateEntryContext.Provider value={{ spec, entry }}>
      <MotionEntryScope entry={entry}>{children}</MotionEntryScope>
    </TemplateEntryContext.Provider>
  );
}

export interface TemplateRootProps {
  kind: TemplateKind;
  fill?: boolean;
  width?: TemplateWidth;
  className?: string;
  testId?: string;
  /** 入场动效覆盖:"none" 关闭,"subtle" 减弱,或预设名 / 局部 spec。默认跟随 MotionPolicy。 */
  motion?: MotionProp;
  /** 根节点 style(模板内部用,如表单栏宽变量)。 */
  style?: CSSProperties;
  /**
   * 宿主显式选了限宽档(表单页 sm / md / lg、设置页 md / lg):`true` 或限宽理由。根上标 `data-page-width="narrow"`,
   * 理由落在 `data-width-reason`;巡检 `page-width` 报没有理由的窄档。
   */
  narrow?: boolean | string;
  children: ReactNode;
}

export function TemplateRoot({ kind, fill = false, width = "default", className, testId, motion, style, narrow, children }: TemplateRootProps) {
  const spec = useMotion("enter", motion);
  const entry = useEntryOnce();
  return (
    <TemplateEntryContext.Provider value={{ spec, entry }}>
      <div
        className={joinClasses(TEMPLATE_STACK, fill && TEMPLATE_FILL, width === "full" && TEMPLATE_FULL_WIDTH, className)}
        data-template={kind}
        data-shell-fill={fill ? "true" : undefined}
        data-width={width === "full" ? "full" : undefined}
        data-page-width={narrow ? "narrow" : undefined}
        data-width-reason={(typeof narrow === "string" && narrow.trim()) || undefined}
        data-test-id={testId}
        style={style}
      >
        {children}
      </div>
    </TemplateEntryContext.Provider>
  );
}

export interface TemplateRegionProps {
  part: string;
  className?: string;
  /** 入场错峰序号;不传则该区域不参与入场动效。 */
  order?: number;
  children?: ReactNode;
}

/** 可选区域:没有内容时整段不渲染。 */
export function TemplateRegion({ part, className, order, children }: TemplateRegionProps) {
  const present = hasContent(children);
  const motion = useRegionMotion(order, present);
  if (!present) return null;
  return (
    <div className={joinClasses("min-w-0", className, motion.className)} style={motion.style} onAnimationEnd={motion.onAnimationEnd} data-part={part}>
      {children}
    </div>
  );
}

/**
 * 页头区域:页面骨架,首屏与路由切换都立即显示,不入场(不传 order)。
 * 子树同时关掉「首次出现」(`MotionEntryScope entry={false}`):页头槽里自带入场的组件(Section、StatGrid、Reveal 等)
 * 原本借着区域的入场类才不叠加动画,区域不再入场后它们会各播各的,每次导航都在页头里闪一下。空 header 不留包裹层。
 */
export function TemplateHeader({ children }: { children?: ReactNode }) {
  return (
    <TemplateRegion part="template-header" className="shrink-0">
      {hasContent(children) ? <MotionEntryScope entry={false}>{children}</MotionEntryScope> : null}
    </TemplateRegion>
  );
}

export interface TemplateBlockProps {
  part: string;
  className?: string;
  order: number;
  children?: ReactNode;
  "data-side-width"?: string;
}

/** 始终渲染的结构区域(主体、两栏网格),带入场错峰;不按内容增删,避免子树重挂载。 */
export function TemplateBlock({ part, className, order, children, "data-side-width": sideWidth }: TemplateBlockProps) {
  const motion = useRegionMotion(order);
  return (
    <div className={joinClasses(className, motion.className)} style={motion.style} onAnimationEnd={motion.onAnimationEnd} data-part={part} data-side-width={sideWidth}>
      {children}
    </div>
  );
}

export interface StaleSlotProps {
  stale?: boolean;
  className?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * 始终包一层 KeepPreviousFrame(未传 stale 视为 false):若按有无 stale 切换包裹层,
 * 子树会被重新挂载,表格滚动位置与展开状态随之丢失。
 */
export function StaleSlot({ stale = false, className, testId, children }: StaleSlotProps) {
  return (
    <KeepPreviousFrame stale={stale} className={className} testId={testId ? `${testId}-stale` : undefined}>
      {children}
    </KeepPreviousFrame>
  );
}
