"use client";

import type { ReactNode } from "react";

import type { MotionProp } from "../motion-policy";
import { hasContent } from "../primitives/has-content";

import { TemplateBlock, TemplateHeader, TemplateRegion, TemplateRoot, joinClasses } from "./template-parts";

/** 有上限的两档(分组栏宽见 `SETTINGS_WIDTH_REM`)。 */
export type SettingsCappedWidth = "md" | "lg";
/** `full`(默认,0.70 起)= 不限宽:页头、导航与分组栏铺满工作区,表单的可读宽度由分组里的 FormGrid 列与库设置面的正文栏负责。 */
export type SettingsMaxWidth = SettingsCappedWidth | "full";
/**
 * 限宽作用范围(只对 md / lg 档有意义):
 * - `page`(缺省):整页(页头 + 正文)限宽居中。
 * - `body`:页头(标题、页签)占满工作区宽,只有正文(导航 + 设置分组)限宽居中 —— 设置页是某个模块的一个页签,
 *   兄弟页签是满宽的数据页时用它,切页签时页头与页签不跳。
 */
export type SettingsConstrain = "page" | "body";

export interface SettingsPageTemplateProps {
  /** 追加到模板根节点。 */
  className?: string;
  /** 页头(PageHeader)。 */
  header: ReactNode;
  /** 设置分组:`SettingsGroup`(左说明右卡片);也可直接放 Card。 */
  children: ReactNode;
  /**
   * 整页保存栏(`SaveBar`,0.70):排在导航 + 分组之后、与页头同宽(有导航时也不会只占右栏)。
   * 放在 `children` 里的 SaveBar 只有分组栏那么宽 —— 有导航或窄档时就是一条停在半屏处的吸底条(巡检 `page-width`)。
   */
  footer?: ReactNode;
  /**
   * 分组锚点导航(16rem):ws-xl 起显示在左侧并随滚动吸顶,更窄时隐藏(分组本身已纵向排列)。
   * 导航不占设置宽度:有导航时限宽 = 设置宽度 + 导航 16rem + 间距 1.5rem,分组栏仍是 `maxWidth` 那么宽。
   */
  nav?: ReactNode;
  /**
   * 设置分组栏的最大宽度:`full`(默认,0.70 起)= 不限宽、铺满工作区(此时 `constrain` 无意义);md = 48rem,lg = 64rem(0.70 前缺省)。
   * md / lg 违反「页面占满工作区」,巡检 `page-width` 会报,除非同时写 `narrowReason`。
   */
  maxWidth?: SettingsMaxWidth;
  /** 限宽作用范围,缺省 `page`(整页限宽居中);`body` = 页头满宽、只限正文,见 `SettingsConstrain`。 */
  constrain?: SettingsConstrain;
  /** md / lg 档的理由(`data-width-reason`),有它时巡检 `page-width` 不报这一页。 */
  narrowReason?: string;
  /** 导航的无障碍名称(aria-label),由宿主提供文案。 */
  navLabel?: string;
  /** 入场动效覆盖(首次挂载各区域错峰淡入一次);"none" 关闭。默认跟随 MotionPolicy。 */
  motion?: MotionProp;
  testId?: string;
}

/** 设置分组栏宽(rem)与导航列(rem):有导航时整体限宽 = 分组栏 + 导航 + 间距,分组栏宽不因导航变窄。 */
export const SETTINGS_WIDTH_REM: Readonly<Record<SettingsCappedWidth, number>> = { md: 48, lg: 64 };
export const SETTINGS_NAV_REM = 16;
export const SETTINGS_NAV_GAP_REM = 1.5;

/** 完整字面量(Tailwind 才扫得到);`settings-geometry.test.ts` 核对数值 = 上面的常量。导航 ws-xl 起才出现,宽档也从 ws-xl 起。 */
const MAX_WIDTH: Record<SettingsCappedWidth, { plain: string; withNav: string }> = {
  md: { plain: "max-w-3xl", withNav: "max-w-3xl ws-xl:max-w-[65.5rem]" },
  lg: { plain: "max-w-5xl", withNav: "max-w-5xl ws-xl:max-w-[81.5rem]" },
};

/** 限宽居中的类(纯函数,测试用);`full` 不限宽也不居中。 */
export function settingsWidthClass(maxWidth: SettingsMaxWidth, hasNav: boolean): string {
  if (maxWidth === "full") return "w-full";
  const width = MAX_WIDTH[maxWidth];
  return `mx-auto w-full ${hasNav ? width.withNav : width.plain}`;
}

interface SettingsBodyProps {
  nav?: ReactNode;
  navLabel?: string;
  /** `constrain="body"` 时正文自己的限宽类;`page` 时为空(限宽在根节点上)。 */
  widthClass: string;
  /** `maxWidth="full"`:分组栏标 `data-max-width="full"`,巡检 `settings-width` 据此不量它。 */
  uncapped: boolean;
  children: ReactNode;
}

/** 无论有无导航都保持同一层级:导航异步出现时设置分组不重挂载(未保存的输入不丢)。 */
function SettingsBody({ nav, navLabel, widthClass, uncapped, children }: SettingsBodyProps) {
  const hasNav = hasContent(nav);
  const columns = hasNav ? "grid min-w-0 grid-cols-1 gap-[var(--ui-section-gap,24px)] ws-xl:grid-cols-[16rem_minmax(0,1fr)] ws-xl:items-start" : "min-w-0";
  return (
    <TemplateBlock className={joinClasses(columns, widthClass)} part="template-columns" order={0}>
      {hasNav ? (
        <nav className="hidden min-w-0 ws-xl:sticky ws-xl:top-0 ws-xl:block" aria-label={navLabel} data-part="template-nav">
          {nav}
        </nav>
      ) : null}
      {/* 组与组之间 = 分区间距,随「行距」(紧凑 16、宽松 24)。 */}
      <div className="flex min-w-0 flex-col gap-[var(--ui-section-gap,24px)]" data-part="template-body" data-max-width={uncapped ? "full" : undefined}>
        {children}
      </div>
    </TemplateBlock>
  );
}

/**
 * 设置页模板:页头 → (可选左侧分组导航)+ 设置分组。缺省(0.70 起)铺满工作区、左对齐,与列表 / 详情页同一左右边。
 * 显式 md / lg 时限宽并居中(`constrain="body"` 时页头满宽、只限正文),需写 `narrowReason`。
 * 分组用 `SettingsGroup`:分组自身 ≥ 47rem 时左 1/3 标题 + 说明、右 2/3 卡片,更窄时上下排。
 *
 * 适用:应用设置、个人偏好、规则配置等由若干独立分组组成的页面。
 * 不适用:一次性提交的长表单(用 FormPageTemplate);设置项只有一两组时不必传 nav。
 */
export function SettingsPageTemplate({ header, children, footer, nav, navLabel, maxWidth = "full", constrain = "page", narrowReason, motion, testId, className }: SettingsPageTemplateProps) {
  const width = settingsWidthClass(maxWidth, hasContent(nav));
  const narrow = maxWidth !== "full";
  return (
    <TemplateRoot
      kind="settings"
      testId={testId}
      motion={motion}
      className={joinClasses(constrain === "page" ? width : "w-full", className)}
      narrow={narrow && (narrowReason ?? true)}
    >
      <TemplateHeader>{header}</TemplateHeader>
      <SettingsBody nav={nav} navLabel={navLabel} widthClass={constrain === "body" ? width : ""} uncapped={maxWidth === "full"}>
        {children}
      </SettingsBody>
      {/* display:contents:SaveBar 的 sticky 以整个模板根为范围,宽 = 模板根 = 页头。 */}
      <TemplateRegion part="template-footer" className="contents">
        {footer}
      </TemplateRegion>
    </TemplateRoot>
  );
}
