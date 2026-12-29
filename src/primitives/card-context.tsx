"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

/**
 * Card 版式上下文与读取它的钩子(尺寸档、贴边 / 内边距补回、浮层边界)。
 * 单独成模块:只要读版式的组件(FormFooter / FormLayout / Section / 页签条 …)不必拉进 Card 本体及其标题带、操作菜单。
 * 契约与对齐规则见 `card.tsx`。
 */
export type CardSize = "sm" | "md" | "lg";
export type CardPhoneSurface = "card" | "plain";

export interface CardSizeSpec {
  padding: string;
  paddingY: string;
  paddingX: string;
  /** 标题带的发丝线通栏出血:负外边距抵消卡片水平内边距,再用同量内边距把文字推回原位。 */
  bleed: string;
  gap: string;
  footer: string;
}

export const SIZE_SPEC: Record<CardSize, CardSizeSpec> = {
  // sm / md 的内边距、槽间距、页脚上距都随「行距」偏好(theme.css 的密度变量);lg 是固定档。
  // sm 内边距 = `--ui-card-pad` 封顶 12px:紧凑 8、适中 / 宽松 12,任何档位都不比 md 宽。完整字面量,保证 Tailwind 扫描得到。
  sm: {
    padding: "p-[min(var(--ui-card-pad,12px),12px)]",
    paddingY: "py-[min(var(--ui-card-pad,12px),12px)]",
    paddingX: "px-[min(var(--ui-card-pad,12px),12px)]",
    bleed: "-mx-[min(var(--ui-card-pad,12px),12px)] px-[min(var(--ui-card-pad,12px),12px)]",
    gap: "gap-[var(--ui-card-header-pb,4px)]",
    footer: "min-h-6 pt-[var(--ui-card-header-pb,4px)]",
  },
  md: {
    padding: "p-[var(--ui-card-pad,16px)]",
    paddingY: "py-[var(--ui-card-pad,16px)]",
    paddingX: "px-[var(--ui-card-pad,16px)]",
    bleed: "-mx-[var(--ui-card-pad,16px)] px-[var(--ui-card-pad,16px)]",
    gap: "gap-[var(--ui-gap-lg,8px)]",
    footer: "min-h-8 pt-[var(--ui-gap-lg,8px)]",
  },
  lg: { padding: "p-5", paddingY: "py-5", paddingX: "px-5", bleed: "-mx-5 px-5", gap: "gap-4", footer: "min-h-8 pt-3" },
};

export interface CardContextValue {
  size: CardSize;
  flush: boolean;
  phoneSurface: CardPhoneSurface;
  inCard: boolean;
  /** 表面紧凑与否未知(服务端 / 水合那一帧,`plain` 表面交给 ws-md 容器查询)。 */
  pending: boolean;
  /** CardBleed 里、表面未定:补回的内边距只从 ws-md 起生效(与卡片外观同一条容器查询)。 */
  insetFromWide: boolean;
}

// 默认值 inCard=false:Card 之外的子组件(如 FormFooter)据此不做贴边负外边距。
export const OUTSIDE_CARD: CardContextValue = { size: "md", flush: false, phoneSurface: "card", inCard: false, pending: false, insetFromWide: false };
export const CardContext = createContext<CardContextValue>(OUTSIDE_CARD);

export interface CardCollapseContextValue {
  open: boolean;
  toggle: () => void;
  /** 正文面板 id(标题按钮的 `aria-controls`);卡片在标题带之后没有内容时为 `undefined`,不写 `aria-controls`。 */
  panelId: string | undefined;
  testId?: string;
}

/** 标记卡片标题带组件（`CardHeader` / `BlockHeader`），让 `Card` 识别标题位置而不静态引入它们。 */
export const CARD_HEADER_MARK: unique symbol = Symbol.for("easyui.card.header");

export function isCardHeaderElement(type: unknown): boolean {
  return (typeof type === "function" || (typeof type === "object" && type !== null)) && (type as { [CARD_HEADER_MARK]?: true })[CARD_HEADER_MARK] === true;
}

/**
 * 把宿主包装的标题带组件标记为「卡片标题」(原样返回同一个组件):可折叠卡片(`Card collapsible`)按它切分标题与正文 ——
 * 标记组件之前(含它)是常显的标题区,之后的子节点进入折叠面板。包装组件须把 `CardHeader` 作为渲染结果、并把 props 原样转发
 * (标题按钮、`status` / `actions` 仍由 `CardHeader` 画)。没有标记时 `Card` 把第一个子节点当标题区:包装的标题带放在第一个位置即可不标记。
 * 用法:`const ApprovalHeader = markCardHeader(function ApprovalHeader(props: Props) { return <CardHeader {...} />; });`
 */
export function markCardHeader<C extends object>(component: C): C {
  (component as { [CARD_HEADER_MARK]?: true })[CARD_HEADER_MARK] = true;
  return component;
}

/**
 * 可折叠卡片交给卡片外壳(`Card` 本体)的接线:按需加载的 `card-collapsible.tsx`(或它到达前的占位)提供,
 * 外壳据此提供 `CardCollapseContext`、写 `data-collapsible` / `data-open`、关掉整卡点击。
 * `panel` = 正文已由折叠面板包好(根不加槽间距);占位时为 false(收起态按 CSS 先藏起标题带之后的内容)。
 */
export interface CardCollapseFrame {
  value: CardCollapseContextValue;
  panel: boolean;
}

export const CardCollapseFrameContext = createContext<CardCollapseFrame | null>(null);

/** 可折叠卡片标题披露按钮与它的占位共用的盒子(箭头 16px + 间距 + 标题)。不用负外边距:否则标题格按「内容宽 − 8px」定宽,宽裕时标题也被省略。 */
export const COLLAPSE_TOGGLE_BOX = "inline-flex max-w-full min-w-0 items-center gap-1.5";

/** 可折叠卡片的上下文：普通卡片为 `null`，`Card collapsible` 提供开关与正文面板 id。 */
export const CardCollapseContext = createContext<CardCollapseContextValue | null>(null);

export function useCardCollapse(): CardCollapseContextValue | null {
  return useContext(CardCollapseContext);
}

/**
 * 浮层边界:对话框 / 侧滑面板 / 抽屉 / Portal 浮层是新的一层表面,不在触发它的卡片里 ——
 * 卡片版式复位成「卡片之外」(不贴边、不报卡套卡)。`LayerBoundary` 已内置。
 */
export function CardBoundary({ children }: { children: ReactNode }) {
  return (
    <CardContext.Provider value={OUTSIDE_CARD}>
      <CardCollapseContext.Provider value={null}>{children}</CardCollapseContext.Provider>
    </CardContext.Provider>
  );
}

export function useCardSpec(): { spec: CardSizeSpec; flush: boolean } {
  const { size, flush } = useContext(CardContext);
  return { spec: SIZE_SPEC[size], flush };
}

export interface CardLayout {
  size: CardSize;
  flush: boolean;
  /** 卡片正文的水平内边距 class(如 `px-5`、`px-[var(--ui-card-pad,16px)]`);flush 时正文本身不留,但值仍按尺寸给出。 */
  paddingX: string;
  /** 当前**生效**的表面:`plain` 只在紧凑版式(或紧凑与否未知的服务端 / 水合首帧)下出现,宽时即使传了 `plain` 也是 `card`。 */
  phoneSurface: CardPhoneSurface;
  /** 是否位于 Card 内;false 时其余字段是 md 默认值。 */
  inCard: boolean;
}

/** 卡片内部组件(如 FormFooter)读取所在 Card 的版式,用于贴边对齐。 */
export function useCardLayout(): CardLayout {
  const { size, flush, phoneSurface, inCard } = useContext(CardContext);
  return { size, flush, paddingX: SIZE_SPEC[size].paddingX, phoneSurface, inCard };
}

/** 贴边卡片里「自带内边距」一块要补回的轴:`x` 只补水平;`xy` 水平 + 垂直(= 不贴边卡片的正文内边距)。 */
export type CardInsetAxes = "x" | "xy";

/**
 * 贴边卡片(Card `flush`)里补回卡片内边距的 class(按卡片尺寸:sm `min(--ui-card-pad, 12px)` / md `--ui-card-pad` / lg px-5,`xy` 再加同档 py);
 * 不在贴边卡片里(或 `axes` 为空)返回空串 —— 普通卡片本来就有内边距,不再叠加。
 */
export function useCardInset(axes: CardInsetAxes | false | undefined): string {
  const { size, flush, inCard, insetFromWide } = useContext(CardContext);
  if (!axes || !inCard || !flush) return "";
  const spec = SIZE_SPEC[size];
  const paddingX = insetFromWide ? PENDING_PADDING_X[size] : spec.paddingX;
  return axes === "xy" ? `${paddingX} ${spec.paddingY}` : paddingX;
}

/**
 * 补回了内边距的一块对子孙而言就是「不贴边的卡片正文」:改写卡片版式 context 为 `flush: false`,
 * 里面的 Section / CardHeader / FormFooter 不会再按贴边卡片补一次内边距(否则双重缩进)。
 * `active` 为 false 或不在贴边卡片里时原样透传;始终渲染同一个 Provider,开关变化不重挂子树。
 */
export function CardInsetScope({ active, children }: { active: boolean; children: ReactNode }) {
  const outer = useContext(CardContext);
  const value = useMemo(() => (active && outer.inCard && outer.flush ? { ...outer, flush: false } : outer), [active, outer]);
  return <CardContext.Provider value={value}>{children}</CardContext.Provider>;
}

// 完整字面量,保证 Tailwind 扫描得到。
export const PENDING_PADDING_X: Record<CardSize, string> = {
  sm: "ws-md:px-[min(var(--ui-card-pad,12px),12px)]",
  md: "ws-md:px-[var(--ui-card-pad,16px)]",
  lg: "ws-md:px-5",
};
