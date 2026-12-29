"use client";

import type { ReactNode } from "react";

import { BlockHeader, type BlockHeaderTitleTag } from "./block-header";
import type { CardHeaderAction } from "./card-header-actions";
import { LazyCardHeaderActions } from "./card-header-actions-lazy";
import { CARD_HEADER_MARK, COLLAPSE_TOGGLE_BOX, useCardCollapse, useCardLayout } from "./card-context";
import type { CollapsibleTitleProps } from "./card-collapsible";
import { useCardHeaderInset } from "./card-header-inset";
import { hasContent } from "./has-content";
import { lazyPart } from "./lazy-part";

export type CardHeaderTitleTag = BlockHeaderTitleTag;

export interface CardHeaderProps {
  title: ReactNode;
  /** 标题元素,默认 div;需要标题语义时传 h2/h3/h4(样式不变)。 */
  titleAs?: CardHeaderTitleTag;
  /** 标题行下方、发丝线之上的说明(caption,可换行)。 */
  description?: ReactNode;
  count?: ReactNode;
  /**
   * 标题旁的提示标记（计数或需要立即关注的短标签）。
   * 若表达整张卡片 / 单据的流程或记录状态（如「已生效」「审批中」），请用靠最右排在 `actions` 左侧的 `status`。
   */
  badge?: ReactNode;
  icon?: ReactNode;
  meta?: ReactNode;
  /**
   * 标题行左侧的内联筛选控件(FilterToggleChip、紧凑 Select、SegmentedToggle 等):
   * 紧跟标题 / 计数 / 徽标之后、右侧留白之前(不与标题一同截断,窄宽时整体换到下一行靠左),
   * 默认注入 `sm` 控件尺寸与按内容定宽,且**永不**被收进「⋯」溢出菜单。
   * 搜索框、视图切换与动词动作留在右侧 `toolbar` / `actions`。
   */
  filters?: ReactNode;
  /**
   * 标题行右侧的内联工具 / 切换控件(SearchInput、SegmentedToggle、动词入口等):
   * 排在 `status` / `actions` 左侧,与标题垂直居中对齐(`gap-2`),默认注入 `sm` 控件尺寸,且**永不**被收进「⋯」溢出菜单。
   */
  toolbar?: ReactNode;
  /**
   * 标题行最右侧的状态槽（整张卡片的记录 / 流程状态，如审批记录的「已生效」徽标）：
   * 排在 `toolbar` 之后、紧邻 `actions` 左侧，垂直居中、永不收进「⋯」。
   * 与 `badge` 分工：`status` 表达整卡流程状态，`badge` 表达标题旁的关注标记。
   */
  status?: ReactNode;
  /** 结构化动作槽:同一规格小文字按钮(动词 / 链接),超过 2 个或标题行剩余宽度不够时收进「⋯」。 */
  actions?: readonly CardHeaderAction[];
  /**
   * 空态文案:写在标题行右侧(caption、弱化),并去掉发丝线 —— 不要再在正文里放高大 EmptyState。
   * 有 `meta` 时仍显示 `empty`(空卡片的「暂无…」)。
   */
  empty?: ReactNode;
  /**
   * 标题带下的发丝线;缺省按 `blockHeaderHasDivider` 唯一规则判定(md / lg 有正文时画线,sm 或 `empty` 不画)。
   * 注:`CardHeader` 以 `!hasContent(empty)` 作为 `hasBody` 的代理(因 `Card` 子节点可能由 Fragment 或宿主组件包裹);
   * 不带 `empty` 的纯标题 `md` / `lg` 卡片若无需底部分隔线,请显式传 `divider={false}`。
   * 卡片处于折叠收起态时恒不画底部分隔线。
   */
  divider?: boolean;
  testId?: string;
}

/** 可折叠卡片的标题披露按钮在 `card-collapsible.tsx`(与可折叠卡片同一分包);到达前画同盒子的占位(16px 箭头位 + 标题)。 */
const LazyCollapsibleTitle = /* @__PURE__ */ lazyPart<CollapsibleTitleProps>(() => import("./card-collapsible").then((module) => module.CollapsibleTitle), {
  fallback: ({ title }) => (
    <span className={COLLAPSE_TOGGLE_BOX} data-part="card-collapse-toggle-placeholder">
      <span aria-hidden="true" className="inline-flex size-4 shrink-0" />
      <span className="min-w-0 truncate">{title}</span>
    </span>
  ),
});

function headerActionSlot(actions: readonly CardHeaderAction[] | undefined): ReactNode {
  if (actions && actions.length > 0) return <LazyCardHeaderActions items={actions} />;
  return undefined;
}

/**
 * 标题带 = BlockHeader(见 block-header.tsx),按所在 Card 的尺寸 / 贴边取版式:
 * 贴边卡片补水平内边距,普通卡片带发丝线时通栏出血;紧凑 plain 表面没有卡片内边距,不出血。
 * 标题单行省略,可点卡片里标题是拉伸链接,`toolbar` / `status` / `actions` 自动抬到拉伸层之上。
 * 可折叠卡片(`Card collapsible`)里标题区是披露按钮(前置箭头、`aria-expanded`),右侧 `toolbar` / `status` / `actions` 独立可点不触发展开收起,收起时不画底部分隔线。
 */
export function CardHeader({ title, badge, filters, toolbar, status, actions, divider, empty, meta, ...rest }: CardHeaderProps) {
  const { size } = useCardLayout();
  const collapse = useCardCollapse();
  const collapsed = collapse !== null && !collapse.open;
  const hasBody = !hasContent(empty) && !collapsed;
  const effectiveDivider = collapsed ? false : divider;
  const inset = useCardHeaderInset(effectiveDivider, hasBody);
  const structured = Boolean(actions && actions.length > 0);
  const renderedTitle = collapse ? <LazyCollapsibleTitle title={title} collapse={collapse} /> : title;
  return (
    <BlockHeader
      {...rest}
      title={renderedTitle}
      part="card"
      size={size}
      hasBody={hasBody}
      divider={effectiveDivider}
      badge={badge}
      meta={!hasContent(empty) ? meta : empty}
      filters={filters}
      toolbar={toolbar}
      status={status}
      actions={headerActionSlot(actions)}
      actionsWrap={!structured || hasContent(toolbar) || hasContent(filters)}
      titleTruncate={!collapse}
      className={inset || undefined}
    />
  );
}

(CardHeader as unknown as { [CARD_HEADER_MARK]?: true })[CARD_HEADER_MARK] = true;
