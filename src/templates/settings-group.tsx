"use client";

import type { ReactNode } from "react";

import { CARD_GUTTER } from "./template-parts";

export type SettingsGroupTitleTag = "div" | "h2" | "h3";

export interface SettingsGroupProps {
  /** 左栏标题(16px semibold,与卡片 / 分区标题同一档)。 */
  title: ReactNode;
  /** 左栏标题下的说明(这一组设置是什么、影响什么)。 */
  description?: ReactNode;
  /** 左栏说明下的组级操作(如「了解更多」链接、次要按钮);保存走整页 SaveBar,不放在这里。 */
  actions?: ReactNode;
  /** 标题元素,默认 h2;页面里已有 h2 层级冲突时传 h3 / div(样式不变)。 */
  titleAs?: SettingsGroupTitleTag;
  /** 右栏:一张或几张 Card(只包控件,不再把组标题当卡头)。 */
  children: ReactNode;
  className?: string;
  testId?: string;
  /** 标题元素的测试标识。 */
  titleTestId?: string;
}

/**
 * 分组自己是尺寸容器(`settings-group`),两栏按**分组自身宽**切换,不看工作区宽:旁边有没有设置页导航都同一套几何。
 * 完整字面量,Tailwind 才扫得到。两栏 = 左 `minmax(12rem,1fr)`(约 1/3)+ 右 `minmax(33rem,2fr)`;并排档 47rem =
 * 12 + 间距 2 + 33(`BREAKPOINTS_REM.settingsGroupTwoColumns`)。右栏 ≥ 33rem 保证卡片里的 FormGrid / ToggleGrid
 * 不掉进 30rem 手机单列。两栏间距 `gap-x-8` 是两栏档推导的输入,不随密度;竖排时说明 → 内容、组内卡片之间、
 * 组与组之间随「行距」(`--ui-gap-lg` / `--ui-section-gap`)。
 */
const CONTAINER = "@container/settings-group min-w-0";
const GRID =
  "grid min-w-0 grid-cols-1 gap-x-8 gap-y-[var(--ui-gap-lg,16px)] @min-[47rem]/settings-group:grid-cols-[minmax(12rem,1fr)_minmax(33rem,2fr)]";

type HeadingProps = Pick<SettingsGroupProps, "title" | "description" | "actions" | "titleTestId"> & { titleAs: SettingsGroupTitleTag };

function SettingsGroupHeading({ title, description, actions, titleAs: TitleTag, titleTestId }: HeadingProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1" data-part="settings-group-heading">
      <TitleTag className="m-0 text-card-title font-semibold text-ink" data-part="settings-group-title" data-test-id={titleTestId}>
        {title}
      </TitleTag>
      {description ? (
        <p className="m-0 text-body text-ink-soft" data-part="settings-group-description">
          {description}
        </p>
      ) : null}
      {actions ? (
        <div className="mt-2 flex flex-wrap items-center gap-2" data-part="settings-group-actions">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

/**
 * 设置分组(Polaris 式「左说明右内容」):分组自身 ≥ 47rem 时左栏约 1/3 放标题 + 说明,右栏约 2/3(≥ 33rem)放卡片;
 * 更窄时上下排(说明在上)。组与组之间用发丝线分隔。
 *
 * 适用:SettingsPageTemplate 的子节点,以及单独成页的设置面(如账号安全)。
 * 不适用:一次性提交的长表单(用 FormSection / FormPageTemplate);只有一组设置时直接用 Card。
 */
export function SettingsGroup({ title, description, actions, titleAs = "h2", children, className = "", testId, titleTestId }: SettingsGroupProps) {
  return (
    <section
      className={`${CONTAINER} border-t border-hairline-soft pt-[var(--ui-section-gap,24px)] first:border-t-0 first:pt-0 ${className}`.trim()}
      data-part="settings-group"
      data-test-id={testId}
    >
      <div className={GRID} data-part="settings-group-grid">
        <SettingsGroupHeading title={title} description={description} actions={actions} titleAs={titleAs} titleTestId={titleTestId} />
        <div className={`flex min-w-0 flex-col ${CARD_GUTTER}`} data-part="settings-group-content">
          {children}
        </div>
      </div>
    </section>
  );
}
