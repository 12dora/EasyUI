/**
 * 断点唯一来源(rem)。库里所有 JS 常量 / 媒体查询 / 容器阈值都从这张表推导,src 的 JS 里不再出现
 * 字面量的 rem / px 断点;`theme.css` / `print.css` 手写,由 `breakpoints.test.ts` 逐条核对
 * (每个宽度查询必须等于表里某个值,且不许写 px)。
 *
 * 为什么是 rem:媒体查询与容器查询里的 rem 按浏览器默认字号算,用户把默认字号调大时 CSS 断点跟着缩放,
 * JS 侧也必须按 rem 比较,否则会留出「CSS 已切换、JS 还没切」的空档。
 *
 * 纯数据、零依赖,不带 "use client",可从任何入口 / 服务端读取。
 */

import { remToPx, STEPS_FOLD_WIDE_REM, VIEWPORT_SM_REM } from "./breakpoint-scalars";

export { DEFAULT_ROOT_FONT_PX, readRootFontPx, minWidthQuery, belowWidthQuery, remToPx, STEPS_FOLD_WIDE_REM, VIEWPORT_SM_REM } from "./breakpoint-scalars";

/**
 * 表单列最小宽 C(rem):FormGrid / FormLayout / FormSection / ToggleGrid 的 `--form-col`,
 * 栅格 `repeat(auto-fill, minmax(C, 1fr))` 等宽列。12rem ≈ 一个人名 / 公司简称 / 日期 / 金额放得下,
 * 2xl 抽屉(正文 ≈ 800–920px)两档行距都是 4 列。字段跨 1 / 2 列或整行。
 */
export const FORM_COLUMN_MIN_REM = 12;
/**
 * start 标签的最宽标签列(`labelWidth="lg"`,10rem)、标签列→控件列的间距(`gap-x-3`,0.75rem)与控件列最小宽(6.5rem ≈ 一个 md 控件);
 * 推导 `fieldStartTwoColumns`,巡检 `field-start-control` 按控件列最小宽核对。
 */
export const FIELD_START_LABEL_MAX_REM = 10;
export const FIELD_START_GAP_REM = 0.75;
export const FIELD_START_CONTROL_MIN_REM = 6.5;
/** 栅格间距 G 的上限(rem):「行距」偏好与 `gap` 档里最宽的那一档不超过它;「≥ 30rem 一定有 2 列」按它推导。 */
export const FORM_GRID_WIDEST_GAP_REM = 2;

/**
 * DescriptionList 两列档的推导输入:一列的最小宽 / 两列间最宽间距(md 档 `--ui-desc-col-gap` 两档里较宽的宽松 24px = 1.5rem)/ 余量。
 * 一列 15rem(≈ 240px):名在上、值在下时 12 个汉字的名(12px ≈ 9rem)与值(13px ≈ 9.75rem)各占一行不折;
 * 规格表(`bordered`)名格固定 8rem,值格仍余 ≈ 7rem。
 */
export const DESCRIPTION_LIST_MIN_COLUMN_REM = 15;
export const DESCRIPTION_LIST_WIDEST_GAP_REM = 1.5;
export const DESCRIPTION_LIST_COLUMN_MARGIN_REM = 0.5;
/** 规格表(`bordered`)一格名值左右排的推导输入:名格固定宽(`w-32`)/ 值格最小宽(12 个汉字正文 ≈ 9.75rem,取 10)。 */
export const DESCRIPTION_LIST_LABEL_CELL_REM = 8;
export const DESCRIPTION_LIST_MIN_VALUE_REM = 10;
/**
 * 横排(`horizontal`,Ant Descriptions 式)名值左右排的推导输入:名列缺省宽(`--description-label-width` 的兜底 8rem)/
 * 名值间距(`gap-x-4`)/ 值列最小宽(12rem ≈ 14 个汉字正文,一行放得下日期、金额、人名 + 部门)。
 */
export const DESCRIPTION_LIST_HORIZONTAL_LABEL_REM = 8;
export const DESCRIPTION_LIST_HORIZONTAL_GAP_REM = 1;
export const DESCRIPTION_LIST_HORIZONTAL_MIN_VALUE_REM = 12;

/**
 * SettingsGroup 两栏(左说明右内容)的推导输入:左栏(标题 + 说明)最小宽 / 两栏间距(`gap-x-8`)/ 右栏(卡片)最小宽。
 * 右栏 33rem = 卡片里表单栅格的手机档 30rem(`workspace.sm`,窄于它 FormGrid / ToggleGrid 一律单列)+ lg 卡片内边距 2 × 1.25rem
 * + 边框余量 0.5rem:右栏里的 FormGrid / ToggleGrid 永远按列排(≥ 2 列),不会掉进手机单列。
 */
export const SETTINGS_GROUP_HEADING_MIN_REM = 12;
export const SETTINGS_GROUP_GAP_REM = 2;
export const SETTINGS_GROUP_CONTENT_MIN_REM = 33;

export const BREAKPOINTS_REM = {
  /**
   * 视口断点 = Tailwind v4 的 `sm … 4xl`(`md:` / `max-md:` / `xl:` 等类名)。`sm` / `lg` / `2xl` 是 Tailwind 缺省值,
   * `3xl` / `4xl` 在 theme.css 的 `@theme` 里声明;类名无法从 JS 生成,所以由测试保证两边同值。
   * `xs`(30rem)Tailwind 没有,只给 antd 的 `screenXS`(Calendar / BackTop 阈值,保持 antd 缺省的 480px)。
   * 库自己只用到 `md`(手机 / 桌面)与 `xl`(侧栏 wide / narrow);其余给 antd 屏幕 token 与宿主类名对齐。
   */
  viewport: { xs: 30, sm: VIEWPORT_SM_REM, md: 48, lg: 64, xl: 80, "2xl": 96, "3xl": 120, "4xl": 160 },
  /** 工作区(AppShell `<main>` / 对话框 / 抽屉正文)容器断点,对应 theme.css 的 `ws-*` 变体。 */
  workspace: { sm: 30, md: 40, lg: 44, xl: 60, "2xl": 75 },
  /** 浮层(Dialog / SlideOver)里的紧凑阈值:按面板 border-box 算,比 `workspace.md` 低。 */
  overlayCompact: 30,
  /** 筛选栏列数:容器内容宽窄于 `[rem]` 时取对应列数,都不满足则为 `FILTER_MAX_COLUMNS`。 */
  filterColumns: [
    [32, 1],
    [49, 2],
    [66, 3],
  ],
  /** ChoiceList 网格:Tailwind 容器查询 `@md`(两列)/ `@lg`(三、四列)的缺省宽度。 */
  choiceGrid: { two: 28, many: 32 },
  /** StatCard 趋势图列:分到的宽度窄于它(整条 96px 折线)就藏起折线(theme.css 的 `@container easy-stat-trend`)。 */
  statTrendMin: 6,
  /** StatCard 数值:容器 `stat-value` 窄于它换小一号字(`@max-[12rem]/stat-value`)。 */
  statValueNarrow: 12,
  /** RepeatableRows `xs` 档:工作区宽于它才并排(`@min-[20rem]/workspace`);低于 `workspace.sm`,所以不在 `ws-*` 里。 */
  repeatableRowsXs: 20,
  /**
   * 折叠步骤(`Timeline variant="steps" fold`)的可见步数档:**容器自身**内容宽 ≤ 它 = 侧滑窄档(sm 侧滑正文 ≈ 400px)可见 5 步,
   * 宽于它可见 7 步;视口窄于 `viewport.sm`(手机 / 钉钉)可见 3 步。JS 用 ResizeObserver 量容器,不进 CSS。
   */
  stepsFoldWide: STEPS_FOLD_WIDE_REM,
  /**
   * DescriptionList `columns={2}`(`grid` / `bordered`)的两列档:清单**自身**宽 ≥ 它才两列,规格表名值才左右排
   * (theme.css 的 `@container easy-dl` / `dl-2col` 变体)。不走 `ws-*`:清单常放在 1/3 宽的侧栏卡片里,
   * 工作区宽不代表清单宽。数值手写(CSS 里写不了表达式),`breakpoints.test.ts` 核对它 =
   * 2 × `DESCRIPTION_LIST_MIN_COLUMN_REM` + `DESCRIPTION_LIST_WIDEST_GAP_REM` + `DESCRIPTION_LIST_COLUMN_MARGIN_REM`。
   */
  descriptionListTwoColumns: 32,
  /**
   * 规格表(`bordered`)每格名值左右排的档:清单自身宽 ≥ 它才左右排(theme.css 的 `dl-row` 变体),窄了名在上、值在下。
   * 单列规格表放在 ≈ 20rem 的侧栏里也要左右排,所以不复用两列档。
   * `breakpoints.test.ts` 核对它 = `DESCRIPTION_LIST_LABEL_CELL_REM` + `DESCRIPTION_LIST_MIN_VALUE_REM`。
   */
  descriptionListBorderedRow: 18,
  /**
   * 横排清单每项名左值右的档:清单自身宽 ≥ 它才左右排(theme.css 的 `dl-hrow` 变体),窄了名在上、值在下 ——
   * 手机卡片里(≈ 19rem)值列放不下 12rem 就堆叠,不再挤成一条窄缝。
   * `breakpoints.test.ts` 核对它 = 名列 + 名值间距 + 值列最小宽。
   */
  descriptionListHorizontalRow: 21,
  /**
   * 横排清单 `columns={2}` 的两列档:两列各放得下一个完整的名左值右项(名 8 + 间距 1 + 值 12)再加列间距 1.5、余量 0.5
   * (theme.css 的 `dl-h2col` 变体)。比名上值下的两列档(32rem)宽:32rem 时横排两列值列只剩 ≈ 6rem。
   */
  descriptionListHorizontalTwoColumns: 44,
  /**
   * SettingsGroup 左右两栏的档:分组**自身**宽 ≥ 它才并排(`@min-[47rem]/settings-group`),窄了上下排。
   * 不走 `ws-*`:分组旁边可能有设置页导航(16rem),工作区宽不代表分组宽。`breakpoints.test.ts` 核对它 =
   * `SETTINGS_GROUP_HEADING_MIN_REM` + `SETTINGS_GROUP_GAP_REM` + `SETTINGS_GROUP_CONTENT_MIN_REM`。
   */
  settingsGroupTwoColumns: 47,
  /**
   * 智能识别(`./ai-assistant`)按**自身**宽分档,只在 JS 里比:`split` 起列表与内容并排(列表 20rem + 内容 ≥ 27rem),
   * `columns` 起原文与识别结果也并排(1440 视口减 200px 侧栏与主区内边距放得下,1280 放不下)。
   */
  aiAssistant: { split: 48, columns: 73.5 },
  /**
   * Field `labelPlacement="start"` 标签并排的档:字段**自身**宽 ≥ 它才让标签占左列、控件占右列(theme.css 的 `field-cols` 变体,
   * 字段根是 `easy-field` 容器),窄了标签回落到上方。= 最宽标签列 + 列间距 + 控件列最小宽,保证控件列不被标签列挤没。
   * `breakpoints.test.ts` 核对它 = `FIELD_START_LABEL_MAX_REM` + `FIELD_START_GAP_REM` + `FIELD_START_CONTROL_MIN_REM`。
   */
  fieldStartTwoColumns: 17.25,
  /** 公司日历:年历部件**自身**宽 ≥ 它,「放假安排」放到月卡右侧(`@min-[60rem]/calendar`),窄了排在上方。 */
  calendarAside: 60,
  /** 公司日历月卡区的分列档(`@min-[..]/calendar-months`):两列 / 三列 / 四列,每张月卡不窄于约 17rem。 */
  calendarMonths: { two: 36, three: 54, four: 72 },
} as const;

/**
 * 手写在类名里的任意值断点(`@min-[Nrem]/容器` / `@max-[..]` / `@[..]` / `min-[..]` / `max-[..]`)清单。
 * 类名数字不能从 JS 生成,所以 `breakpoints.test.ts` 把它与 src 里扫到的字面量逐条一一核对:
 * 多写一处没登记的、或登记了源码里没用的,都会失败。`container` 为 null = 视口变体。
 * 样式表(`theme.css`)里的容器阈值(如 `statTrendMin`)由另一条测试核对,不在此列。
 */
export const CLASS_BREAKPOINTS: readonly { container: string | null; rem: number }[] = [
  { container: "stat-value", rem: BREAKPOINTS_REM.statValueNarrow },
  { container: "workspace", rem: BREAKPOINTS_REM.repeatableRowsXs },
  // 表单栅格的列档写成 `@min-[30rem]/workspace`(= ws-sm 的值)而不是 `ws-sm:`:跨度类与栅格本体的列模板 / 缺省整行类必须是同一种变体,
  // Tailwind 才按同一顺序输出、跨度类盖过缺省整行(自定义 `ws-*` 变体总排在 `@min-*` 之后)。
  { container: "workspace", rem: BREAKPOINTS_REM.workspace.sm },
  { container: "settings-group", rem: BREAKPOINTS_REM.settingsGroupTwoColumns },
  { container: "calendar", rem: BREAKPOINTS_REM.calendarAside },
  { container: "calendar-months", rem: BREAKPOINTS_REM.calendarMonths.two },
  { container: "calendar-months", rem: BREAKPOINTS_REM.calendarMonths.three },
  { container: "calendar-months", rem: BREAKPOINTS_REM.calendarMonths.four },
];

export type ViewportBreakpoint = keyof typeof BREAKPOINTS_REM.viewport;
export type WorkspaceBreakpoint = keyof typeof BREAKPOINTS_REM.workspace;

/**
 * antd 屏幕 token(`screenSM` … `screenXXXL` 及其 Min / Max)。antd 的 `Grid.useBreakpoint` 与 `Table` 的
 * `responsive` 列、`Row` / `Col` 用它给的 `xs … xxxl` 名字判断;antd 只认 px,所以按 16px 根字号换算,
 * 让这些名字与 Tailwind 同档:`sm` 640 / `md` 768 / `lg` 1024 / `xl` 1280 / `xxl` 1536 / `xxxl` 1920。
 * `xs` = 窄于 `sm`(`screenXS` 保持 480px)。这组 token 同时驱动 antd 组件自带的 CSS(Pagination 跳页项 ≤1024 隐藏、每页条数 ≤640 隐藏,
 * Form 垂直标签 ≤639,Calendar / BackTop ≤480,List ≤640),见 docs/WORKSPACE.md。`EASY_ANTD_THEME_TOKEN` 已带上它;自建 `ConfigProvider` 的宿主展开同名常量。
 */
function antdScreenToken() {
  const { xs, sm, md, lg, xl, "2xl": xxl, "3xl": xxxl } = BREAKPOINTS_REM.viewport;
  const px = (rem: number) => remToPx(rem);
  return {
    screenXS: px(xs),
    screenXSMin: px(xs),
    screenXSMax: px(sm) - 1,
    screenSM: px(sm),
    screenSMMin: px(sm),
    screenSMMax: px(md) - 1,
    screenMD: px(md),
    screenMDMin: px(md),
    screenMDMax: px(lg) - 1,
    screenLG: px(lg),
    screenLGMin: px(lg),
    screenLGMax: px(xl) - 1,
    screenXL: px(xl),
    screenXLMin: px(xl),
    screenXLMax: px(xxl) - 1,
    screenXXL: px(xxl),
    screenXXLMin: px(xxl),
    screenXXLMax: px(xxxl) - 1,
    screenXXXL: px(xxxl),
    screenXXXLMin: px(xxxl),
  } as const;
}

export const ANTD_SCREEN_TOKEN = antdScreenToken();
