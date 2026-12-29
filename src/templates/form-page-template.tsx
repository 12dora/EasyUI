"use client";

import type { CSSProperties, ReactNode } from "react";

import type { MotionProp } from "../motion-policy";

import { TEMPLATE_STACK, TemplateBlock, TemplateHeader, TemplateRegion, TemplateRoot, joinClasses } from "./template-parts";

/** 有上限的三档(sm 36 / md 48 / lg 60rem):只给明确要窄栏的流程(登录后改密、单列短表单)用,需写 `narrowReason`。 */
export type FormPageNarrowWidth = "sm" | "md" | "lg";
/** `full`(默认,0.70)= 表单栏铺满工作区,可读宽度由表单的等宽列栅格负责。 */
export type FormPageWidth = "full" | FormPageNarrowWidth;

export interface FormPageTemplateProps {
  /** 追加到模板根节点。 */
  className?: string;
  /** 页头(PageHeader,可带返回)。 */
  header: ReactNode;
  /** 校验汇总 / 草稿恢复等 InlineNotice。 */
  notice?: ReactNode;
  /** 表单分组。 */
  children: ReactNode;
  /**
   * 提交栏(FormFooter),排在表单栏之后、与页头同宽;吸底由 FormFooter 自己负责。
   * 窄档 `constrain="body"` 时按钮行收到表单栏右缘,只对**直接**传进来的 `FormFooter` 生效(选择器是 `footer 槽 > form-footer > action-row`);
   * 包了一层组件 / Fragment 外再套 div 的,按钮仍在提交栏右端(提交栏本身照样与页头同宽)。
   */
  footer: ReactNode;
  /**
   * 栏宽:`full`(默认)= 铺满工作区;sm = 36rem,md = 48rem,lg = 60rem(0.70 前缺省 md)。
   * 窄档违反「页面占满工作区」,巡检 `page-width` 会报,除非同时写 `narrowReason`。
   */
  width?: FormPageWidth;
  /**
   * 窄档时的限宽范围(`width="full"` 时无意义):
   * - `body`:模板根、页头与提交栏占满工作区,只有表单栏(提示 + 表单)限宽靠左,提交栏的按钮收在表单栏右缘。
   * - `page`(缺省):整页(页头 + 表单 + 提交栏)限宽居中;提交栏与页头同宽,不会出现半截浮条。
   */
  constrain?: "page" | "body";
  /**
   * 有意用窄档的理由(写给评审看,落在 `data-width-reason`):有它时巡检 `page-width` 不报这一页。
   * 不写理由的窄档一律报 —— 「看起来太宽」不是理由,交给表单栅格。
   */
  narrowReason?: string;
  /** 入场动效覆盖(首次挂载各区域错峰淡入一次);"none" 关闭。默认跟随 MotionPolicy。 */
  motion?: MotionProp;
  testId?: string;
}

/** 窄档栏宽 sm 36 / md 48 / lg 60rem。完整字面量(Tailwind 才扫得到);`--easy-form-col` 从类名里取数值。 */
const WIDTH: Record<FormPageWidth, string> = {
  full: "",
  sm: "max-w-[36rem]",
  md: "max-w-[48rem]",
  lg: "max-w-[60rem]",
};

/**
 * `constrain="body"` 的窄档:提交栏铺满模板根,按钮行(`action-row`)收到表单栏宽,按钮右缘 = 表单栏右缘。
 * 包裹层是 display:contents,子选择器照常命中它里面的 FormFooter。
 */
const FOOTER_ACTIONS_TO_COLUMN = "[&>[data-part=form-footer]>[data-part=action-row]]:max-w-(--easy-form-col)";

/**
 * 表单页模板:页头 → 表单栏(提示 → 表单)→ 提交栏。缺省(0.70 起)铺满工作区:页头、表单栏与吸底提交栏同一左右边。
 * 提交栏总是表单栏的兄弟、与页头同宽 —— 白底带阴影的吸底条不会停在半屏处。窄档见 `width` / `constrain` / `narrowReason`。
 *
 * 适用:整页编辑流程(字段多、需要独立地址的编辑页)。
 * 不适用:新建 / 登记(一律右侧 `SlideOver`,宽度按表单复杂度选 sm…2xl);确认、原因、短提示(用 Dialog);
 * 分组独立保存的设置页(用 SettingsPageTemplate)。
 */
export function FormPageTemplate({ header, notice, children, footer, width = "full", constrain, narrowReason, motion, testId, className }: FormPageTemplateProps) {
  const cap = WIDTH[width];
  const narrow = cap !== "";
  const body = narrow && constrain === "body";
  return (
    <TemplateRoot
      kind="form"
      testId={testId}
      motion={motion}
      className={joinClasses("w-full", narrow && !body && `mx-auto ${cap}`, className)}
      style={body ? ({ "--easy-form-col": cap.slice(7, -1) } as CSSProperties) : undefined}
      narrow={narrow && (narrowReason ?? true)}
    >
      <TemplateHeader>{header}</TemplateHeader>
      {/* 表单栏:自己是一个栈,窄档时限宽靠左(不居中)。结构在各档之间不变,换档不重挂载表单。 */}
      <div className={joinClasses(TEMPLATE_STACK, "w-full", body && cap)} data-part="template-form-column">
        <TemplateRegion part="template-notice" order={0}>{notice}</TemplateRegion>
        <TemplateBlock className={TEMPLATE_STACK} part="template-body" order={1}>
          {children}
        </TemplateBlock>
      </div>
      {/* display:contents:包裹层不生成盒子,FormFooter 的 sticky 以整个模板根为滚动范围、宽度 = 模板根 = 页头。 */}
      <TemplateRegion part="template-footer" className={joinClasses("contents", body && FOOTER_ACTIONS_TO_COLUMN)}>
        {footer}
      </TemplateRegion>
    </TemplateRoot>
  );
}
