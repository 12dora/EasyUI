"use client";

import type { ReactNode } from "react";

import type { MotionProp } from "../motion-policy";
import { hasContent } from "../primitives/has-content";

import { CARD_GUTTER, joinClasses, StaleSlot, TEMPLATE_STACK, TemplateBlock, TemplateHeader, TemplateRoot, type TemplateWidth } from "./template-parts";

export type DetailSideWidth = "sm" | "md";

export interface DetailPageTemplateProps {
  /**
   * 页头卡:一个 `PageHeader`,承载详情页顶部的全部内容 ——
   * 返回(`back`)、对象名(`title`)、状态(`status`)、数据时间(`dataAsOf`)、关键事实(`facts`,一个 `<dl>` / DescriptionList)、
   * 操作(`actions`)、分区页签(`tabs`)。模板不再另画顶行、摘要卡或页签区。
   */
  header: ReactNode;
  /** 主体(TabPanel / 内容卡片)。 */
  children: ReactNode;
  /** 侧栏:ws-lg 起与主体并排,更窄时排在主体下方。 */
  side?: ReactNode;
  /** 侧栏宽度:sm = 16rem,md(默认)= 20rem。 */
  sideWidth?: DetailSideWidth;
  /**
   * 全高阅读模式:模板根(`data-shell-fill="true"`)与主体沿 flex 链占满 `<main>` 扣除页脚后的剩余高度(`flex-1 min-h-0`),
   * `<main>` 本身不出现滚动(外壳内容层只裁纵向溢出),页脚始终贴底。主体保底 `min-h-[20rem]`:剩余高度放不下页头 + 20rem 时
   * 由模板根自身纵向滚动(页脚仍留在下方),配合 `PdfPreview fill` 等自管滚动的单栏页签,不再写死 `75vh`。
   * 用于无侧栏(`side`)的全高阅读页签;若同时传入 `side`,桌面(`ws-lg`)两栏拉伸等高,窄屏下主体与侧栏在模板根内纵向滚动。
   */
  fill?: boolean;
  /**
   * 宽度规格:`"default"` 沿用工作区留白;`"full"` 自 `md` 起抵消 `<main>` 的横向留白(`--app-shell-main-px`),
   * 仅保留 16px 安全边(手机端保持 `<main>` 原有 16px 留白),让阅读型详情页(页头与正文同宽)吃满宽屏工作区。
   */
  width?: TemplateWidth;
  stale?: boolean;
  /** 入场动效覆盖(首次挂载各区域错峰淡入一次);"none" 关闭。默认跟随 MotionPolicy。 */
  motion?: MotionProp;
  /** 追加到模板根节点(如最大宽度、外边距)。 */
  className?: string;
  testId?: string;
}

// 静态类名,Tailwind 才能扫描到。
const SIDE_COLUMNS: Record<DetailSideWidth, string> = {
  sm: "ws-lg:grid-cols-[minmax(0,1fr)_16rem]",
  md: "ws-lg:grid-cols-[minmax(0,1fr)_20rem]",
};

const FILL_STALE_SLOT =
  "min-h-0 flex-1 [&>[role=tabpanel]]:flex [&>[role=tabpanel]]:min-h-0 [&>[role=tabpanel]]:flex-1 [&>[role=tabpanel]]:flex-col";

function columnsClassName(hasSide: boolean, sideWidth: DetailSideWidth, fill: boolean): string {
  if (!hasSide) return fill ? "flex min-h-0 min-w-0 flex-1 flex-col" : "min-w-0";
  const align = fill ? "ws-lg:items-stretch min-h-0 flex-1" : "ws-lg:items-start";
  return `grid min-w-0 grid-cols-1 ${CARD_GUTTER} ${align} ${SIDE_COLUMNS[sideWidth]}`;
}

/**
 * 详情页模板:页头(PageHeader:返回 / 标题 / 状态 / 关键事实 / 操作 / 页签)→ 主体;可选侧栏。
 *
 * 适用:单条记录(客户 360、订单、合同)的查看页。
 * 不适用:编辑 / 新建(用 FormPageTemplate)、多条记录浏览(用 ListPageTemplate)。
 * 侧栏只放与主体并行阅读的补充信息(负责人、时间线);主要内容放主体或页签。
 */
export function DetailPageTemplate(props: DetailPageTemplateProps) {
  const { header, children, side, sideWidth = "md", fill = false, width, stale, motion, className, testId } = props;
  const hasSide = hasContent(side);
  const columnsClass = columnsClassName(hasSide, sideWidth, fill);
  return (
    <TemplateRoot kind="detail" fill={fill} width={width} testId={testId} motion={motion} className={className}>
      <TemplateHeader>{header}</TemplateHeader>
      {/* 无论有无侧栏都保持同一层级:侧栏异步出现时主体不重挂载(页签、滚动、行内编辑不丢)。 */}
      <TemplateBlock className={columnsClass} part="template-columns" order={0} data-side-width={hasSide ? sideWidth : undefined}>
        <div className={joinClasses("min-w-0", fill && "flex min-h-[20rem] flex-1 flex-col")} data-part="template-body">
          {/* 主体与侧栏都是纵向栈:多张卡片 / 提示之间自带 --ui-gap-lg,宿主不必再包 ui-stack-lg;单个子项渲染不变。 */}
          <StaleSlot stale={stale} testId={testId} className={joinClasses(TEMPLATE_STACK, fill && FILL_STALE_SLOT)}>
            {children}
          </StaleSlot>
        </div>
        {hasSide ? (
          <aside className={TEMPLATE_STACK} data-part="template-side">
            {side}
          </aside>
        ) : null}
      </TemplateBlock>
    </TemplateRoot>
  );
}
