"use client";

import { type CSSProperties, type ReactNode, type Ref } from "react";

import { CardCollapseFrameContext, useCardSpec } from "./card-context";
import { useCardFooterLayer, type CardClickProps } from "./card-click";
import type { CardPhoneSurface, CardSize } from "./card-context";
import { CardFrame } from "./card-frame";
import { lazyPart } from "./lazy-part";

/**
 * `Card` 本体与页脚(不含标题带 / 动作槽等再导出):库内只要卡片外壳的模块从这里引,不经 `card.tsx` 入口。契约见 `card.tsx`。
 */
export type CardTone = "default" | "attention";
export type CardOverflow = "clip" | "hidden" | "visible";

export interface CardProps extends CardClickProps {
  as?: "section" | "div" | "article";
  size?: CardSize;
  /** 正文贴边(表格 / 列表);标题带与页脚保留水平内边距。 */
  flush?: boolean;
  /** `attention` = 左侧 3px 琥珀线(待处理),与 StatCard 一致。 */
  tone?: CardTone;
  /** 悬停上浮(easy-lift);仅视觉。整卡可点用 `href` / `onClick`。 */
  interactive?: boolean;
  /**
   * 默认 `clip`:按圆角裁切但不形成滚动容器(内部 sticky 仍生效),并留 4px 裁切余量让聚焦环可见。
   * 裁切是给贴边内容用的(贴边表格 / 列表的直角、通栏发丝线、表头底色不越过卡片圆角);卡片**不负责**收拾横向放不下的内容 ——
   * 筛选条 / 工具行放不下时由它们自己整件换行(FilterBar),不该靠卡片把控件削掉一截。
   * `hidden` = 旧的 overflow-hidden;`visible` 让吸底页脚 / 弹出层越过卡片边界。
   */
  overflow?: CardOverflow;
  /**
   * 默认 `card`;`plain` 在紧凑版式下去掉边框、阴影、圆角、底色与水平内边距(列表 / 表格直接落在画布上)。
   * 紧凑与否由 `useCompactLayout()` 判定 —— 与 DataTable / ClientTable 换卡片的判定是同一个,
   * 所以卡片列表不会套在带框的卡片里,桌面表格也不会没有外框。
   */
  phoneSurface?: CardPhoneSurface;
  /**
   * 可折叠卡片:标题区为披露按钮(前置箭头、`aria-expanded`、支持键盘 Enter / 空格),
   * 正文(`CardBody` 及标题带之后的内容)经 `CollapseReveal` 展开 / 收起(收起时保持挂载且 `inert`,同 `FormSection`);
   * 标题带右侧 `toolbar` / `status` / `actions` 独立可点不触发展开收起;收起时不画底部分隔线。
   * 切分规则:第一个 `CardHeader`(或经 `markCardHeader` 标记的宿主包装组件)及其之前为常显标题区,之后的子节点进折叠面板;
   * 没有标记的标题带时把第一个子节点当标题区。可折叠卡片的标题是披露按钮,**整卡可点(`href` / `onClick`)不生效**(开发环境报一次)。
   */
  collapsible?: boolean;
  /** 非受控时的初始展开状态;缺省 true(需要默认收起如已生效的审批记录时传 `false`)。 */
  defaultOpen?: boolean;
  /** 受控展开状态。 */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  testId?: string;
  id?: string;
  style?: CSSProperties;
  /** 卡片自身作为地标 / 区域命名时用(`as="section"` 配 aria-labelledby)。 */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  /** React 19:ref 是普通 prop;指向根元素(div / section / article)。 */
  ref?: Ref<HTMLElement>;
  children: ReactNode;
}

/** 可折叠卡片的实现(`card-collapsible.tsx`)按需加载;到达前的占位按 `open ?? defaultOpen` 画出同版面(标题带 + 展开 / 收起的正文)。 */
const LazyCollapsibleCard = /* @__PURE__ */ lazyPart<CardProps>(() => import("./card-collapsible").then((module) => module.CollapsibleCard), {
  fallback: (props) => <CollapsibleCardPlaceholder {...props} />,
});

const NOOP = () => undefined;

function CollapsibleCardPlaceholder(props: CardProps) {
  const { collapsible: _collapsible, defaultOpen = true, open, onOpenChange: _onOpenChange, ...rest } = props;
  const value = { open: open ?? defaultOpen, toggle: NOOP, panelId: undefined, testId: props.testId };
  return (
    <CardCollapseFrameContext.Provider value={{ value, panel: false }}>
      <CardFrame {...rest} />
    </CardCollapseFrameContext.Provider>
  );
}

/**
 * 卡片外壳。可折叠卡片(`collapsible`)走按需加载的 `card-collapsible.tsx`(它包一层折叠接线再渲染这里的外壳),
 * 不可折叠的卡片不带折叠代码。`collapsible` 在挂载后切换会重挂整张卡。
 */
export function Card(props: CardProps) {
  return props.collapsible ? <LazyCollapsibleCard {...props} /> : <CardFrame {...props} />;
}

export type CardFooterAlign = "start" | "between" | "end";

export interface CardFooterProps {
  align?: CardFooterAlign;
  className?: string;
  children: ReactNode;
}

const FOOTER_ALIGN: Record<CardFooterAlign, string> = {
  start: "justify-start",
  between: "justify-between",
  end: "justify-end",
};

/** 页脚带:`mt-auto` 贴底 + 固定最小高度,同一行卡片的页脚落在同一水平线上。可点卡片里页脚内容自动在拉伸层之上。 */
export function CardFooter({ align = "end", className = "", children }: CardFooterProps) {
  const { spec, flush } = useCardSpec();
  const layer = useCardFooterLayer();
  return (
    <div
      className={`mt-auto flex shrink-0 items-center gap-2 ${spec.footer} ${FOOTER_ALIGN[align]} ${flush ? spec.paddingX : ""} ${layer} ${className}`.replace(/\s+/g, " ").trim()}
      data-part="card-footer"
      data-align={align}
    >
      {children}
    </div>
  );
}
