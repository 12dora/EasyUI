"use client";

import type { ReactNode } from "react";

import type { MotionProp } from "../motion-policy";
import { CardBleed } from "../primitives/card-bleed";
import { CardInsetScope, useCardInset } from "../primitives/card-context";
import { Card } from "../primitives/card-root";
import { FilterMergeScope } from "../primitives/filter-merge";
import { hasContent } from "../primitives/has-content";
import { TrailingSlot, TrailingSlotConsume, TrailingSlotScope } from "../primitives/trailing-slot";
import { useCompactLayoutState } from "../primitives/use-compact-layout";
import { StaleSlot, TemplateHeader, TemplateRegion, TemplateRoot, joinClasses, useRegionMotion } from "./template-parts";

export type ListPageFramed = "always" | "desktop" | "never";

/** 列表表面的版式选项。 */
export interface ListPageSurface {
  /**
   * 列表贴边:表格 / 列表行直达卡片左右边缘(Card `flush`),筛选条仍保留卡片的水平内边距,
   * 二者左缘各自对齐卡片网格。只对卡片表面(framed 为 always / desktop)生效。
   * 正文区里表格以外的内容(汇总行、说明文字、空状态)自动补回同样的内边距,与筛选条左缘对齐(0.87);
   * 表格 / 卡片列表仍直达卡片边缘,宿主不必再包 `CardInset` / `CardBleed`。
   */
  flush?: boolean;
}

export interface ListPageTemplateProps {
  /** 通常是 PageHeader(标题 + 新建等操作 + 数据时间)。 */
  header: ReactNode;
  /** 加载失败 / 同步提示等 InlineNotice。 */
  notice?: ReactNode;
  /**
   * 指标行(通常是 StatGrid + StatCard),位于提示之后、列表表面之前,与其他区域同一模板间距。
   * 用于台账类列表页顶部的汇总 KPI;不要再借 `notice` 放指标卡。
   */
  stats?: ReactNode;
  /**
   * 视图页签行:表面顶部、筛选之上,放页面级「换哪张表」的一条 `TabList inset`(页签左对齐、文字与正文对齐、
   * 底线通到卡片左右边缘;贴边 / 不贴边卡片同一外观,手机无卡片外观时与正文同宽)。不在筛选区的内边距里。
   * 页头不再放视图切换(PageHeader `views` 留给非列表页)。
   * 列表本体(`children`)包一层同 `idBase` / `activeKey` 的 `TabPanel`:选中页签的 `aria-controls` 指向它。
   */
  views?: ReactNode;
  /** 筛选行(FilterBar),位于视图页签行之下、列表之上;多个子项纵向排列,间距为行距 `--ui-gap-md`。 */
  filters?: ReactNode;
  /** 列表本体(DataTable / 卡片列表)。 */
  children: ReactNode;
  /** 表面之后的分页 / 汇总。 */
  footer?: ReactNode;
  /**
   * 列表表面:`desktop`(默认)= 工作区 ws-md 起为卡片表面,手机直接铺在页面底色上;
   * `always` = 始终为卡片;`never` = 始终无表面(宿主自带卡片网格时)。
   */
  framed?: ListPageFramed;
  /** 表面版式(如 `{ flush: true }` 让表格贴边、筛选条保持内边距)。 */
  surface?: ListPageSurface;
  /** 切换筛选 / 翻页时保留上一屏并淡化,而不是闪空。 */
  stale?: boolean;
  /** 入场动效覆盖(首次挂载各区域错峰淡入一次);"none" 关闭。默认跟随 MotionPolicy。 */
  motion?: MotionProp;
  /** 追加到模板根节点(如最大宽度、外边距)。 */
  className?: string;
  testId?: string;
}

const PLAIN_SURFACE = "flex min-w-0 flex-col gap-3";

/**
 * 筛选条在表面里的额外 class:只有卡片表面 + flush 时补水平内边距(= Card md 的 `--ui-card-pad`)。
 * desktop 版式紧凑时没有卡片外观(与 Card phoneSurface 同一个紧凑判定),不补;紧凑与否未知(服务端 / 水合那一帧)时
 * 与 Card、CardBleed 同一条 ws-md 容器查询,水合前后筛选条与视图页签都不挪位。
 */
function listFilterPadding(framed: ListPageFramed, flush: boolean | undefined, compact: boolean | null): string | undefined {
  if (!flush || framed === "never") return undefined;
  if (framed === "always" || compact === false) return "px-[var(--ui-card-pad,16px)]";
  return compact === null ? "ws-md:px-[var(--ui-card-pad,16px)]" : undefined;
}

/**
 * 贴边卡片表面里正文区(`template-body`)的水平内缩,与筛选条同一判定(`listFilterPadding`):非表格内容(汇总行、说明、空状态)
 * 与筛选条左缘对齐,不贴卡片边框。正文区同时设 `--eui-list-inset`,`theme.css` 用它把正文里的表格 / 卡片列表负外边距拉回卡片内缘
 * (表格照旧贴边)。表面未定时(服务端 / 水合那一帧)两者都只从 ws-md 起生效。
 */
function listBodyInset(framed: ListPageFramed, flush: boolean | undefined, compact: boolean | null): string | undefined {
  const padding = listFilterPadding(framed, flush, compact);
  if (!padding) return undefined;
  return padding.startsWith("ws-md:") ? `${padding} ws-md:[--eui-list-inset:var(--ui-card-pad,16px)]` : `${padding} [--eui-list-inset:var(--ui-card-pad,16px)]`;
}

/**
 * 列表正文区。贴边卡片表面上补回卡片水平内边距,并用 `CardInsetScope` 把子孙复位为不贴边(与 `CardBodyFrame` 缺省同一做法,
 * 里面的 CardHeader / Section 不再补第二次);表格 / 卡片列表由 `theme.css` 的后代规则出血回卡片内缘 ——
 * 不靠包一层组件,`KeepPreviousFrame`、`TabPanel`、Fragment 里的表格同样生效。
 */
function ListBody({ inset, stale, testId, children }: { inset: string | undefined; stale?: boolean; testId?: string; children: ReactNode }) {
  return (
    <div className={joinClasses("min-w-0", inset)} data-part="template-body" data-inset={inset ? true : undefined}>
      <CardInsetScope active={Boolean(inset)}>
        <StaleSlot stale={stale} testId={testId}>
          {children}
        </StaleSlot>
      </CardInsetScope>
    </div>
  );
}

interface SurfaceProps {
  framed: ListPageFramed;
  flush?: boolean;
  children: ReactNode;
}

function ListSurface({ framed, flush = false, children }: SurfaceProps) {
  const motion = useRegionMotion(2);
  const content = <FilterMergeScope>{children}</FilterMergeScope>;
  if (framed !== "never") {
    // desktop:窄屏无卡片外观、ws-md 起才是卡片 —— 交给 Card 的 phoneSurface,不在这里复刻卡片样式。
    return (
      <div className={joinClasses("min-w-0", motion.className)} style={motion.style} onAnimationEnd={motion.onAnimationEnd} data-part="template-surface" data-framed={framed} data-flush={flush || undefined}>
        <Card phoneSurface={framed === "desktop" ? "plain" : "card"} flush={flush}>
          {content}
        </Card>
      </div>
    );
  }
  return (
    <div className={joinClasses(PLAIN_SURFACE, motion.className)} style={motion.style} onAnimationEnd={motion.onAnimationEnd} data-part="template-surface" data-framed={framed}>
      {content}
    </div>
  );
}

/** 兜底尾槽(视图行里没有 TabList 当槽时):靠右、补回贴边卡片的右内边距(左侧不补,与视图自己的右内边距相接)。 */
function ViewsFallbackSlot() {
  const inset = useCardInset("x");
  return <TrailingSlot className={`ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2 py-1 ${inset}`.trim()} style={{ paddingInlineStart: 0 }} />;
}

/**
 * 视图页签行:CardBleed 让它直达卡片左右边缘(不吃筛选区的内边距),里面的 `TabList inset` 补回文字缩进。
 * 只有 `trailing` 的 `FilterBar` 默认由视图里的 `TabList` 自己当槽(同一个外框,见 `trailing-slot.tsx`);视图不是 TabList 时用右端的兜底槽。
 * 行可换行:兜底槽在窄宽下掉到视图下方、靠右(视图 `basis-[min(100%,20rem)]`,不被挤成滚动条)。
 */
function ListViews({ children }: { children?: ReactNode }) {
  if (!hasContent(children)) return null;
  return (
    <CardBleed part="template-views" className="flex min-w-0 flex-wrap items-center">
      <div className="min-w-0 flex-1 basis-[min(100%,20rem)] self-end">{children}</div>
      <ViewsFallbackSlot />
    </CardBleed>
  );
}

/**
 * 列表页模板:页头 → 提示 → 指标行 → 表面(视图页签行 → 筛选行 → 列表)→ 页脚(分页 / 汇总)。
 * 手机上表面里只有一个「筛选」开关:FilterBar 承接卡片列表的列筛选(`FilterMergeScope`,见 filter-merge.tsx)。
 *
 * 适用:客户、订单、拜访等以一张表或一组列表行为主体的页面。
 * 不适用:以 KPI + 多卡片为主的首页(用 WorkbenchTemplate)、单条记录详情(用 DetailPageTemplate)。
 */
export function ListPageTemplate(props: ListPageTemplateProps) {
  const { header, notice, stats, views, filters, children, footer, framed = "desktop", surface, stale, motion, className, testId } = props;
  const compact = useCompactLayoutState();
  return (
    <TemplateRoot kind="list" testId={testId} motion={motion} className={className}>
      <TemplateHeader>{header}</TemplateHeader>
      <TemplateRegion part="template-notice" order={0}>{notice}</TemplateRegion>
      <TemplateRegion part="template-stats" order={1}>{stats}</TemplateRegion>
      <ListSurface framed={framed} flush={surface?.flush}>
        {/* 尾槽作用域只含视图行与筛选区:只有筛选区里的 FilterBar 能把 trailing 上提到视图行;正文区、页脚、浮层都不在里面。 */}
        <TrailingSlotScope enabled={hasContent(views)} consume={false}>
          <ListViews>{views}</ListViews>
          {/* 筛选区是纵向栈(行距 `ui-stack` = --ui-gap-md):Fragment 里的页签条 + 筛选条各占一行、留标准间距;单个子项不受影响。
              子组件什么都没渲染(如没有可用筛选的 FilterBar 返回 null)时包裹层 `empty:hidden` 收起,表面里不留空行与 gap。 */}
          <TrailingSlotConsume>
            <TemplateRegion part="template-filters" className={joinClasses("ui-stack empty:hidden", listFilterPadding(framed, surface?.flush, compact))}>{filters}</TemplateRegion>
          </TrailingSlotConsume>
        </TrailingSlotScope>
        <ListBody inset={listBodyInset(framed, surface?.flush, compact)} stale={stale} testId={testId}>
          {children}
        </ListBody>
      </ListSurface>
      <TemplateRegion part="template-footer" order={3}>{footer}</TemplateRegion>
    </TemplateRoot>
  );
}
