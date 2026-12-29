"use client";

import { useContext, useMemo, type ReactNode } from "react";

import { CardContext, CardInsetScope, useCardInset, type CardContextValue, type CardInsetAxes, type CardSize } from "./card-context";

/**
 * 卡片里补回 / 抵消内边距的两块:`CardInset`(贴边卡片里需要内边距的一行)与 `CardBleed`(通栏到卡片边缘的一块)。
 * 单独成模块:正文框(`card-body-frame`)、列表页模板只要这两块,不经 `card.tsx` 入口(那里还再导出标题带、动作槽等)。契约见 `card.tsx`。
 */
export interface CardInsetProps {
  /** 缺省 `x`。 */
  axes?: CardInsetAxes;
  /** 排版类(如 `flex items-center justify-between gap-3`);不要再写 `px-*` —— 内边距由卡片尺寸给。 */
  className?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * 贴边卡片里需要内边距的一行 / 一块(页签条 + 筛选、表单区):补回卡片的内边距,子孙按不贴边处理。
 * 代替宿主手写的 `px-2 ws-md:px-3` 包裹层;不在贴边卡片里时只是一个普通 div。
 * 只有页签条或只有面板时直接用 `TabList inset` / `TabPanel inset` / `TabSwitchPanel inset`。
 */
export function CardInset({ axes = "x", className = "", testId, children }: CardInsetProps) {
  const inset = useCardInset(axes);
  return (
    <div className={`${inset} ${className}`.trim() || undefined} data-part="card-inset" data-test-id={testId}>
      <CardInsetScope active>{children}</CardInsetScope>
    </div>
  );
}

// 完整字面量,保证 Tailwind 扫描得到。
const BLEED_MARGIN: Record<CardSize, string> = { sm: "-mx-[min(var(--ui-card-pad,12px),12px)]", md: "-mx-[var(--ui-card-pad,16px)]", lg: "-mx-5" };
const PENDING_BLEED_MARGIN: Record<CardSize, string> = {
  sm: "ws-md:-mx-[min(var(--ui-card-pad,12px),12px)]",
  md: "ws-md:-mx-[var(--ui-card-pad,16px)]",
  lg: "ws-md:-mx-5",
};

export interface CardBleedProps {
  className?: string;
  /** 根节点 `data-part`,缺省 `card-bleed`(模板的区域传自己的区域名)。 */
  part?: string;
  dataFlush?: boolean;
  dataScroll?: boolean;
  testId?: string;
  children: ReactNode;
}

/** 通栏块的负外边距:卡片外观下抵消卡片内边距;表面未定时只从 ws-md 起(与卡片内边距同一条容器查询)。 */
function bleedMargin(outer: CardContextValue, framed: boolean): string {
  if (outer.flush) return "";
  if (framed) return BLEED_MARGIN[outer.size];
  return outer.pending ? PENDING_BLEED_MARGIN[outer.size] : "";
}

/**
 * 卡片里通栏的一块(卡顶页签行):普通卡片里用负外边距抵消卡片水平内边距,直达卡片左右边缘;
 * 块内按贴边卡片处理,里面的 `TabList inset` 再补回内边距 —— 页签文字与正文对齐、底线贴到卡片边。
 * 贴边卡片本来就通栏,不加外边距;紧凑 plain 表面没有卡片内边距,不出血,块内的 inset 也不补。
 * 表面紧凑与否未知时(服务端 / 水合那一帧),外边距与块内的 inset 都只从 ws-md 起生效,水合前后位置一致。
 */
export function CardBleed({ className = "", part, dataFlush, dataScroll, testId, children }: CardBleedProps) {
  const outer = useContext(CardContext);
  const framed = outer.inCard && outer.phoneSurface === "card";
  const margin = bleedMargin(outer, framed);
  // 通栏块里一律按「贴边」补内边距 —— 但只在卡片外观下;plain 表面正文贴着画布,块内也不补。
  const value = useMemo(
    () => (outer.inCard ? { ...outer, flush: framed || outer.pending, insetFromWide: !framed && outer.pending } : outer),
    [framed, outer],
  );
  const mergedClass = `${margin} ${className}`.replace(/\s+/g, " ").trim();
  return (
    <div
      className={mergedClass || undefined}
      data-part={part ?? "card-bleed"}
      data-bleeds={margin ? true : undefined}
      data-flush={dataFlush || undefined}
      data-scroll={dataScroll || undefined}
      data-test-id={testId}
    >
      <CardContext.Provider value={value}>{children}</CardContext.Provider>
    </div>
  );
}
