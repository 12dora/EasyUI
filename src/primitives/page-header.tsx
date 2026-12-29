"use client";

import type { CSSProperties, ReactNode } from "react";
import { PageBackLink, type PageBackLinkRenderer, type PageBackNav } from "./page-back-link";
import { PageHeaderFactsProvider } from "./page-header-facts-context";
import { useStickyStuck } from "./use-sticky-stuck";

export {
  PageBackLink,
  type PageBackAppearance,
  type PageBackLinkRenderArgs,
  type PageBackLinkRenderer,
  type PageBackNav,
} from "./page-back-link";

/**
 * 根节点透传的 `data-*` 属性(宿主的 `data-align-ignore`、埋点标记等)。
 * 库自己写的 `data-part` / `data-test-id` / `data-sticky` / `data-stuck` / `data-settled` / `data-bleed` / `data-density` 不在其内:
 * 类型上禁止传(test id 用 `testId`),运行时即使传了也被库的值覆盖。
 */
export type PageHeaderDataAttributes = {
  [attribute: `data-${string}`]: string | number | boolean | undefined;
} & {
  "data-part"?: never;
  "data-test-id"?: never;
  "data-sticky"?: never;
  "data-stuck"?: never;
  "data-settled"?: never;
  "data-bleed"?: never;
  "data-density"?: never;
};

/**
 * 通栏档:`phone` = 手机(< md)上页头抵消外壳左右内边距,底线(吸顶时连同底色)贴到屏幕两边;内容仍与正文左右对齐。
 * 只给外壳内容区的直接子级(页面模板的页头区)用:负外边距按外壳内边距算,嵌在卡片 / 有内边距的容器里会溢出。
 */
export type PageHeaderBleed = "phone";

/**
 * 密度:`regular`(缺省)= 22px 标题、标题左侧圆形图标返回、底线;
 * `compact` = 紧凑手机外壳用:返回是标题之上单独一行的可见文字链,16px 标题,小号副标题,无底线、无下内边距。
 */
export type PageHeaderDensity = "regular" | "compact";

/**
 * 页头只放:标题 / 状态 / 数据时间 / 动作,外加可选的返回控件、视图切换、关键事实行与页签行。
 * 关键事实行(`facts`)只放 3–6 条识别这条记录的要素,用 DescriptionList(页头内缺省 inline、名值同为 13px);
 * 完整的单据要素仍放正文(lint:easy-ui/page-header-slots)。
 */
export type PageHeaderProps = PageHeaderDataAttributes & {
  /** 对象名 / 页面名(h1)。 */
  title: ReactNode;
  /**
   * 一个语义状态(通常是一枚 StatusBadge),内联在 h1 之后的同一行(徽标不单独占一行);
   * 标题长时 h1 自己换行 / 截断,徽标不被挤走。
   */
  status?: ReactNode;
  /**
   * 标题行末尾的标签 / 短元信息(分类、类型等属性文字),排在 h1 与 `status` 之后的同一行;放不下时整组换到标题下一行,
   * 组内各项自行换行,不再单独占一行副标题。字号 / 字色同副标题(属性用文字,不画徽标);按钮进 `actions`,
   * 页签进 `tabs`,状态进 `status`(lint:easy-ui/page-header-slots)。
   */
  titleExtra?: ReactNode;
  /** 数据时间(通常是 `<DataAsOf />`),排在标题行下面的副信息行。 */
  dataAsOf?: ReactNode;
  /** 右侧动作:主按钮 / 溢出菜单。并排时与标题行垂直居中。 */
  actions?: ReactNode;
  /** 返回控件:regular 时内联在 h1 左侧(图标),compact 时是标题之上的一行文字链。 */
  back?: PageBackNav;
  /** 宿主路由器的链接渲染函数,只给 `back` 用;不传走 `RouterLink`(EasyRouterProvider)。 */
  renderLink?: PageBackLinkRenderer;
  /** 栏目名(可选;手机上同样显示,宿主可能用它承载信息)。 */
  eyebrow?: ReactNode;
  /** 一句说明(可选)。 */
  subtitle?: ReactNode;
  /**
   * 页面级视图切换(通常是 SegmentedToggle / TabList,如「我的 / 团队」「列表 / 看板」),
   * 排在动作之前;窄工作区占满一行、放不下时换行。
   */
  views?: ReactNode;
  /**
   * 关键事实行:详情页识别这条记录的几条要素(金额、负责人、签订日期…),排在标题 / 副信息之下、页签之上,占满页头宽度。
   * 传一个 DescriptionList(或宿主包一层的 `*Facts`):页头内它缺省 `layout="inline"` + `size="sm"`(名与值同行紧挨着、像一行文字一样折行),
   * 名与值同用 13px 常规字重(名 `ink-soft`、值 `ink`),不必再写这两个属性;显式写别的 `layout` 会被 lint `page-header-slots` 与对齐审计 `page-header-facts` 挡下。
   * 容器自己是同一档 13px / 20px,与上一行的间距取 `--ui-page-header-facts-mt`;传原生 `<dl>` 时排版与标签样式归内容。
   */
  facts?: ReactNode;
  /**
   * 页签行(通常是 `TabList`,underline 变体):排在标题 / 视图切换 / 动作那一行**下面**,作为页头最后一行;
   * 页头因此去掉下内边距,页签条的下划线压在页头底线上(一条线,不是两条)。
   * 与 `views` 的区别:views 是同一行里的范围 / 视图切换,tabs 切换页面的分区内容。
   */
  tabs?: ReactNode;
  /**
   * 吸顶:粘在滚动区(外壳 `<main>`)顶部,长页面(试卷 / 表单编辑)滚动时标题、动作、页签一直可见。
   * 用 `before:` 挡板盖住外壳上内边距那条缝(高度读 `--app-shell-main-pt`);贴住后带 `data-stuck="true"` 与一层下阴影。
   */
  sticky?: boolean;
  /** 通栏(见 `PageHeaderBleed`),可与 `sticky` 同用:吸顶底色与阴影随之贴边。根节点带 `data-bleed`。 */
  bleed?: PageHeaderBleed;
  /** 密度(见 `PageHeaderDensity`),缺省 `regular`;compact 时根节点带 `data-density="compact"`。 */
  density?: PageHeaderDensity;
  /**
   * 页头自带下外边距(16px)。默认 false:间距归父级栈(页面模板的 gap-4、`ui-stack-lg` 等)管,
   * 页头不再自己 `mb-*`,避免与父级 gap 叠成 36px。单独放在无间距容器里时传 true。
   */
  spaced?: boolean;
  testId?: string;
  /** 追加到根 header。 */
  className?: string;
  style?: CSSProperties;
};

function hasNode(node: ReactNode): boolean {
  return node !== null && node !== undefined && typeof node !== "boolean" && node !== "";
}

const SLOT_CLASS = "inline-flex min-w-0 items-center gap-2";

/** 密度相关的字号:静态类名,Tailwind 才能扫描到。 */
const DENSITY_TYPE: Record<PageHeaderDensity, { title: string; subtitle: string }> = {
  regular: { title: "text-page-title", subtitle: "text-body max-md:text-caption" },
  compact: { title: "text-section-title", subtitle: "text-caption" },
};

/**
 * 并排(工作区 ≥ ws-md)时标题列格子固定在第 1 列;动作区占住第 2 列的两行,标题列的格子不会落进第 2 列。
 * 更窄时整块竖排:标题列 → 动作区(各占一行,动作靠右)—— 480–640 之间并排会把长标题挤成几个字。
 */
const TITLE_CELL = "min-w-0 ws-md:col-start-1";

interface TitleLayout {
  /** 有动作区:并排时标题行最小高 32px(= 默认按钮高),动作区与它垂直居中。 */
  withAside: boolean;
  density: PageHeaderDensity;
}

/**
 * 副信息行:数据时间(状态不在这里,内联在标题之后)。手机上同一行放得下就并排,放不下才换行。
 * 规则:徽标永远跟着标题走,副信息行只放文字类事实 —— 只有状态时不会出现一行孤零零的徽标。
 */
function PageHeaderMeta({ dataAsOf }: Pick<PageHeaderProps, "dataAsOf">) {
  if (!hasNode(dataAsOf)) return null;
  return (
    /* 12px 下限,与标签同档;等宽数字让时间不跳宽。 */
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-faint tabular-nums max-md:gap-x-3" data-part="page-header-meta">
      <div className={SLOT_CLASS} data-part="page-header-data-as-of">
        {dataAsOf}
      </div>
    </div>
  );
}

type TitleRowProps = Pick<PageHeaderProps, "title" | "status" | "titleExtra" | "back" | "renderLink"> & TitleLayout;

/** 返回控件(regular,可选)+ h1 + 状态徽标:始终同一行,换行只发生在它们与 titleExtra 之间。 */
function TitleLine({ title, status, back, renderLink, density }: Omit<TitleRowProps, "titleExtra" | "withAside">) {
  const inlineBack = density === "regular" && back ? back : undefined;
  return (
    <>
      {inlineBack ? <PageBackLink back={inlineBack} renderLink={renderLink} /> : null}
      {/* 有返回控件时标题与它抢同一行的宽度,必须截断而不是把控件挤走。 */}
      <h1 className={`min-w-0 ${DENSITY_TYPE[density].title} font-semibold tracking-tight text-ink ${inlineBack ? "truncate" : ""}`}>{title}</h1>
      {hasNode(status) ? (
        <div className={`${SLOT_CLASS} shrink-0`} data-part="page-header-status">
          {status}
        </div>
      ) : null}
    </>
  );
}

/**
 * 标题行:返回控件 + h1 + 状态徽标同行;有 `titleExtra` 时行可换行,前三者包成一组(组内不换行、h1 规则不变),
 * 标签组跟在后面,放不下时整组落到标题下一行。
 */
function PageHeaderTitleRow({ titleExtra, withAside, ...line }: TitleRowProps) {
  const extraType = DENSITY_TYPE[line.density].subtitle;
  const rowClass = [TITLE_CELL, "flex items-center", withAside ? "ws-md:min-h-8" : ""].filter(Boolean).join(" ");
  if (!hasNode(titleExtra)) {
    return (
      /* 徽标 shrink-0,h1 让位(有返回控件时截断,否则自身换行),390 宽下徽标仍挨着标题。 */
      <div className={`${rowClass} gap-2`} data-part="page-header-title-row">
        <TitleLine {...line} />
      </div>
    );
  }
  return (
    <div className={`${rowClass} flex-wrap gap-x-2 gap-y-1`} data-part="page-header-title-row">
      <div className="flex min-w-0 max-w-full items-center gap-2" data-part="page-header-title-line">
        <TitleLine {...line} />
      </div>
      {/* 与副标题同一档字号 / 字色:属性类标签按 UI-RULES 用文字,不画徽标。 */}
      <div className={`flex min-w-0 max-w-full flex-wrap empty:hidden items-center gap-x-3 gap-y-1 text-ink-soft ${extraType}`} data-part="page-header-title-extra">
        {titleExtra}
      </div>
    </div>
  );
}

/** 副标题 + 副信息行包成一格:并排时它在第 2 行(高度 1fr),动作区折成两行也不会把它往下推。 */
function PageHeaderDetails({ subtitle, dataAsOf, density }: Pick<PageHeaderProps, "subtitle" | "dataAsOf"> & { density: PageHeaderDensity }) {
  if (!hasNode(subtitle) && !hasNode(dataAsOf)) return null;
  return (
    <div className={TITLE_CELL} data-part="page-header-details">
      {hasNode(subtitle) ? <p className={`mt-1.5 max-w-2xl text-ink-soft ${DENSITY_TYPE[density].subtitle}`}>{subtitle}</p> : null}
      <PageHeaderMeta dataAsOf={dataAsOf} />
    </div>
  );
}

/**
 * 动作区(视图切换 + 动作):窄于 ws-md 时排在标题列之后、各占一行;并排时放第 2 列、跨标题行与详情两行,顶对齐,
 * 首行最小高 32px 且垂直居中 = 与标题行居中;按内容取宽,只有标题列留够下限后仍放不下时才在自己的列里折行。
 */
function PageHeaderAside({ views, actions }: Pick<PageHeaderProps, "views" | "actions">) {
  const withViews = hasNode(views);
  const withActions = hasNode(actions);
  if (!withViews && !withActions) return null;
  return (
    <div
      className="mt-[var(--ui-gap-lg,16px)] flex min-w-0 flex-col gap-[var(--ui-gap-lg,16px)] max-md:mt-[min(var(--ui-gap-md,4px),8px)] max-md:gap-[min(var(--ui-gap-md,4px),8px)] ws-md:col-start-2 ws-md:row-span-2 ws-md:row-start-1 ws-md:mt-0 ws-md:min-h-8 ws-md:flex-row ws-md:flex-wrap ws-md:content-start ws-md:items-center ws-md:justify-end ws-md:self-start"
      data-part="page-header-aside"
    >
      {withViews ? (
        <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 ws-md:w-auto" data-part="page-header-views">
          {views}
        </div>
      ) : null}
      {/* 竖排时动作行占满一行、按钮靠右(与并排时同侧);并排折行时 ml-auto 同样把它推到右边。 */}
      {withActions ? (
        <div className="ml-auto flex w-full min-w-0 flex-wrap items-center justify-end gap-2 ws-md:w-auto" data-part="page-header-actions">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

/**
 * 吸顶变体的类:`-top-px` 让贴住时顶边被滚动口裁掉 1px,`useStickyStuck` 靠它判断贴住(见该 hook);
 * `before:` 挡板 = 外壳上内边距(`APP_SHELL_MAIN_PADDING_TOP_VAR`,不在外壳里时为 0),盖住从缝里穿过去的正文。
 * 挡板与阴影都挂在 `data-stuck` 上而不是改 className:根节点的类串不变,样式不会因滚动重算;
 * 阴影的过渡挂在 `data-settled` 上(首次观测之后一帧才打开):挂载时就已贴住的页头直接带着阴影出现,不淡入。
 * 挡板只在贴住时显示 —— 未贴住时它会盖住页头上方的正文(父级 gap 比外壳上内边距小时)。
 * 底色取工作区底 `bg-paper-deep`(AppShell main 的底色):页头只占内容区宽度，用白底会在左右内边距处露出两条灰缝。
 */
const STICKY_CLASS =
  "sticky -top-px z-10 bg-paper-deep before:absolute before:inset-x-0 before:bottom-full before:hidden before:h-[var(--app-shell-main-pt,0px)] before:bg-paper-deep before:content-[''] data-[stuck=true]:before:block " +
  "data-[settled=true]:transition-shadow data-[settled=true]:duration-[var(--duration-fast)] motion-reduce:transition-none data-[stuck=true]:shadow-[0_6px_14px_-10px_rgb(var(--shadow-ink)/0.45)]";

/**
 * 手机通栏:负外边距抵消外壳左右内边距(`APP_SHELL_MAIN_PADDING_X_VAR`,不在外壳里时为 0),同值内边距把内容放回原位。
 * 吸顶时底色、挡板、阴影都随根节点一起贴边。
 */
const BLEED_CLASS: Record<PageHeaderBleed, string> = {
  phone: "max-md:-mx-[var(--app-shell-main-px,0px)] max-md:px-[var(--app-shell-main-px,0px)]",
};

interface HeaderClassArgs {
  tabs: boolean;
  sticky: boolean;
  spaced: boolean;
  density: PageHeaderDensity;
  bleed?: PageHeaderBleed;
  className?: string;
}

/**
 * 底线与下内边距:regular 有底线,下内边距随「行距」偏好(`--ui-page-header-pb`:紧凑 8、宽松 16);
 * 有页签行时不留下内边距(页签条 `-mb-px` 压在底线上);compact 无底线、无下内边距。
 */
function frameClass(density: PageHeaderDensity, tabs: boolean): string {
  if (density === "compact") return "";
  return tabs ? "border-b border-hairline" : "border-b border-hairline pb-[var(--ui-page-header-pb,16px)]";
}

function headerClass({ tabs, sticky, spaced, density, bleed, className }: HeaderClassArgs): string {
  return [frameClass(density, tabs), spaced ? "mb-4" : "", sticky ? STICKY_CLASS : "", bleed ? BLEED_CLASS[bleed] : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
}

/** 宿主传入的 `data-*`(其余属性不透传)。 */
function dataAttributesOf(props: PageHeaderProps): Record<string, unknown> {
  const attributes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("data-")) attributes[key] = value;
  }
  return attributes;
}

/**
 * 标题区:有动作区时 ws-md 起两列网格 + 两行(标题行 auto、详情 1fr);否则单纯竖排。
 * 列宽:动作列按内容(auto,先于 1fr 取满内容宽),标题列至少 min(10rem, 30%) —— 标题短时动作区一行排开、不在半宽处折行;
 * 两者合起来放不下时动作区才在自己的列里折行,长标题仍留得住约 10rem(页面标题字号约 7 个字)。
 */
function mainRowClass(withAside: boolean): string {
  return withAside ? "flex flex-col ws-md:grid ws-md:grid-cols-[minmax(min(10rem,30%),1fr)_auto] ws-md:grid-rows-[auto_1fr] ws-md:gap-x-4" : "flex flex-col";
}

/** 标题区:标题行 + 详情(副标题 / 数据时间)+ 动作区。 */
function PageHeaderMain(props: PageHeaderProps & { density: PageHeaderDensity }) {
  const { views, actions, density } = props;
  const withAside = hasNode(views) || hasNode(actions);
  return (
    <div className={mainRowClass(withAside)} data-part="page-header-main">
      <PageHeaderTitleRow
        title={props.title}
        status={props.status}
        titleExtra={props.titleExtra}
        back={props.back}
        renderLink={props.renderLink}
        withAside={withAside}
        density={density}
      />
      <PageHeaderDetails subtitle={props.subtitle} dataAsOf={props.dataAsOf} density={density} />
      <PageHeaderAside views={views} actions={actions} />
    </div>
  );
}

/** compact 的返回行:标题之上单独一行的文字链。 */
function CompactBackRow({ back, renderLink }: Pick<PageHeaderProps, "back" | "renderLink">) {
  if (!back) return null;
  return (
    <div className="flex min-w-0" data-part="page-header-back">
      <PageBackLink back={back} renderLink={renderLink} appearance="text" />
    </div>
  );
}

/** 库自己写在根节点上的 data-*(覆盖宿主透传的同名键)。 */
function ownDataAttributes(props: PageHeaderProps, stuck: boolean, settled: boolean) {
  const { sticky = false, bleed, density = "regular", testId } = props;
  return {
    "data-part": "page-header",
    "data-sticky": sticky ? "" : undefined,
    "data-stuck": sticky ? String(stuck) : undefined,
    "data-settled": sticky ? String(settled) : undefined,
    "data-bleed": bleed,
    "data-density": density === "compact" ? "compact" : undefined,
    "data-test-id": testId,
  };
}

/** 标题区之下的两行:关键事实行、页签行(各自为空时不留包裹层)。 */
function PageHeaderLowerRows({ facts, tabs }: Pick<PageHeaderProps, "facts" | "tabs">) {
  return (
    <>
      {hasNode(facts) ? (
        /* 名与值同一档 13px / 20px 常规字重(`text-label` 的 500 字重由 `font-normal` 压回 400):原生 `<dl>` 宿主也对齐。 */
        <div className="mt-[var(--ui-page-header-facts-mt,12px)] min-w-0 text-label font-normal text-ink max-md:mt-[min(var(--ui-page-header-facts-mt,4px),8px)]" data-part="page-header-fact-list">
          <PageHeaderFactsProvider value>{facts}</PageHeaderFactsProvider>
        </div>
      ) : null}
      {hasNode(tabs) ? (
        /* 页签触发器自带 8px 上内边距,外边距取 md 档(4 / 8 / 16):事实行 → 页签文字约 12–16px,与标题 → 事实行同一节奏。 */
        <div className="mt-[var(--ui-gap-md,4px)] -mb-px max-md:mt-[min(var(--ui-gap-md,4px),8px)]" data-part="page-header-tabs">
          {tabs}
        </div>
      ) : null}
    </>
  );
}

/**
 * 页头:标题区(标题列 + 视图切换 / 动作)、可选的关键事实行与页签行。页头是页面骨架,首屏与路由切换都立即以满不透明度渲染,不播入场(模板的页头区域同理)。
 *
 * 并排布局按工作区(`ws-md`);间距 / 字号是手机密度档,按视口 `max-md:` —— 没有 `.easy-workspace`
 * 容器的裸页(登录、OIDC 回调)在桌面上也要拿到桌面间距。页头不带下外边距(见 `spaced`)。
 */
export function PageHeader(props: PageHeaderProps) {
  const { tabs, sticky = false, spaced = false, bleed, density = "regular", className, style } = props;
  const { ref, stuck, settled } = useStickyStuck<HTMLElement>(sticky);
  return (
    <header
      {...dataAttributesOf(props)}
      {...ownDataAttributes(props, stuck, settled)}
      ref={ref}
      className={headerClass({ tabs: hasNode(tabs), sticky, spaced, density, bleed, className })}
      style={style}
    >
      {density === "compact" ? <CompactBackRow back={props.back} renderLink={props.renderLink} /> : null}
      {hasNode(props.eyebrow) ? <div className="eyebrow mb-1" data-part="page-header-eyebrow">{props.eyebrow}</div> : null}
      <PageHeaderMain {...props} density={density} />
      <PageHeaderLowerRows facts={props.facts} tabs={tabs} />
    </header>
  );
}
