/**
 * `@easy-enterprise/ui/testing/playwright` 的类型声明(实现是同目录的纯 ES 模块 .mjs,见 index.mjs)。
 * 不依赖 `@playwright/test`:宿主的 Playwright `Page` 结构上满足 `AuditPage` 即可。
 * 方法写成方法签名(参数双变),`evaluate` / `waitForFunction` 的函数参数故意放宽成 `unknown`:
 * Playwright 的 `PageFunction<Arg, R>` 是带条件类型的重载,写窄了宿主升级后会对不上。
 */

/** 巡检需要的 Playwright Locator 子集。 */
export interface AuditLocator {
  first(): AuditLocator;
  count(): Promise<number>;
  click(): Promise<void>;
  waitFor(options?: { state?: "attached"; timeout?: number }): Promise<void>;
}

/** `seedLocalStorage` 需要的 Playwright Page 子集(单独的结构类型:不给 `AuditPage` 加必填方法,免得破坏宿主已有的替身)。 */
export interface InitScriptPage {
  addInitScript(script: unknown, arg?: unknown): Promise<unknown>;
}

/** 巡检需要的 Playwright Page 子集(结构类型)。 */
export interface AuditPage {
  evaluate(pageFunction: unknown, arg?: unknown): Promise<unknown>;
  waitForFunction(pageFunction: unknown): Promise<unknown>;
  goto(url: string, options?: { waitUntil?: "networkidle"; timeout?: number }): Promise<unknown>;
  locator(selector: string): AuditLocator;
  viewportSize(): { width: number; height: number } | null;
  clock: { setFixedTime(time: Date): Promise<void> };
}

export interface AlignmentViolation {
  /**
   * 不变量名:card-row-surface / card-row-header / card-row-footer / list-title-left / list-leading-centre / list-row-height / split-pane-equal / split-pane-cap /
   * horizontal-scroll / overflow-x / topbar-overflow / topbar-fit / expand-icon-centre / card-child-indent /
   * control-height / control-radius / control-font-size / control-size-tier / field-label-centre / field-control-top / button-icon-size /
   * badge-row-height / stat-baseline / stat-value-height / surface-coherence / list-flush-edge / list-filter-left / list-views-edge / list-flush-cell-inset / list-flush-body-text /
   * header-content-gap / page-header-facts / gutter-square / gutter-template / card-stack-gap /
   * form-grid-lines / form-lone-row / control-text-truncated / url-truncated / field-row-align / repeatable-row-align / section-title-redundant / field-label-truncated / field-label-unit / field-start-control / field-action-gap / block-title-gap / toggle-list-wide / page-save-buttons / card-in-card / settings-width /
   * table-header-truncated / table-cell-overflow / table-cell-clipped-control /
   * control-clipped / control-text-vertical / fact-grid-gap / stat-footer-bottom
   */
  rule: string;
  /** 违规元素的可读选择器(带序号)。 */
  selector: string;
  /** 偏差像素(绝对值)。 */
  delta: number;
  detail: string;
}

/**
 * 人工复核提示(0.45,`collectAlignmentNotes`):不判失败,同样尊重 `data-align-ignore`;可直接 `JSON.stringify`。
 * 规则:`form-min-span`(上一行的 2 列单值控件没声明 `minSpan`,声明后单字段行可收上去)/ `form-wide-short`(跨 2 列 / 整行的单行控件文字不到半列宽)。
 */
export interface AlignmentNote {
  rule: string;
  /** 元素的可读选择器(带序号)。 */
  selector: string;
  detail: string;
  /** 相关几何(px / 列数),只含数字。 */
  geometry: Record<string, number>;
}

export interface AlignmentContext {
  /** 被测页面(陈列站 hash 或宿主路由)。 */
  route: string;
  viewport: string;
  /** 宿主按角色巡检时填写;陈列站不用。 */
  role?: string;
}

/** 控件类审计的子工具箱,经 `installControlKit` 挂到 `AlignKit.controls`。 */
export interface ControlKit {
  /** 容器内最外层、可见、高于 24px 的控件(原生与 antd 壳)及其盒高。 */
  controlsIn: (container: Element) => Array<{ el: Element; height: number }>;
  /** 真正画边框那层的圆角(px);百分比圆角返回 null。 */
  radiusOf: (el: Element) => number | null;
  /** 真正显示文字那层的字号(px);按钮与分段轨道返回 null。 */
  fontOf: (el: Element) => number | null;
  /** 与 `AlignKit.spread` 同形,阈值 `eps` 可调。 */
  spreadStrict: (out: AlignmentViolation[], rule: string, items: Array<{ el: Element; value: number | null }>, opts: { eps: number; what: string }) => void;
  /** 文字按元素计算字体的渲染宽(canvas);拿不到 2d 上下文时为 0。 */
  textWidth: (el: Element, text: string) => number;
  /** 内容盒宽(盒宽减边框与内边距)。 */
  contentWidth: (el: Element) => number;
  /** 控件的可读名称:字段标签 → aria-label / aria-labelledby / `<label for>` → 占位;都没有为空串。 */
  labelOf: (el: Element) => string;
  /** 盒高 → 档位(28 sm / 36 md / 44 lg);其余为 null。 */
  tierOf: (height: number) => "sm" | "md" | "lg" | null;
}

/** 列线网格的几何(`FormKit.geometryOf`):内容盒左缘 / 宽度、列最小宽 C(`--form-col`,未设置为 null)、列缝 G、步长(列宽 + G)、列数、是否手机宽度(< 30rem)。 */
export interface FormGridGeometry {
  x0: number;
  width: number;
  unit: number | null;
  gap: number;
  step: number;
  tracks: number;
  phone: boolean;
}

/** 表单类审计的子工具箱,经 `installFormKit` 挂到 `AlignKit.forms`。 */
export interface FormKit {
  px: (value: string) => number;
  /** 根字号(px)。 */
  remPx: () => number;
  /** 自定义属性(如 `--form-col`)在该元素处的像素值;未设置为 null。 */
  lengthVar: (el: Element, name: string) => number | null;
  /** 可见的列线网格根(form-grid / form-grid-body / form-section-grid-body / form-layout-body / toggle-grid / `[data-form-grid]`,display 为 grid)。 */
  gridRoots: () => Element[];
  geometryOf: (grid: Element) => FormGridGeometry;
  /** 网格格子(`display: contents` 展开,不含不可见与绝对定位)。 */
  cellsOf: (grid: Element) => Element[];
  /** 左缘到最近列线的偏差(px)。 */
  lineOffset: (geo: FormGridGeometry, left: number) => number;
  /** 宽度到最近合法宽度(整列宽 / 整行)的偏差(px)。 */
  widthOffset: (geo: FormGridGeometry, width: number) => number;
  /** 这个宽度跨了几列(按步长取整,≥ 1)。 */
  columnsOf: (geo: FormGridGeometry, width: number) => number;
  /** 字段所在行容器(跳过 form-grid-item 与 display: contents 包装层)。 */
  rowParentOf: (field: Element) => Element | null;
}

/** 页内度量工具,经 `installKit` 挂到 window,供各个审计函数共用。 */
export interface AlignKit {
  tolerance: number;
  label: (el: Element) => string;
  visible: (el: Element) => boolean;
  push: (out: AlignmentViolation[], v: { rule: string; el: Element; delta: number; detail: string }) => void;
  /** 不过容差直接记一条(结构性违规,如 data-depth 缺失,没有「偏差像素」可比)。 */
  report: (out: AlignmentViolation[], v: { rule: string; el: Element; delta: number; detail: string }) => void;
  spread: (out: AlignmentViolation[], rule: string, items: Array<{ el: Element; value: number }>, what: string) => void;
  /** 记一条提示(`AlignmentNote`),尊重 `data-align-ignore`。 */
  note: (out: AlignmentNote[], v: { rule: string; el: Element; detail: string; geometry?: Record<string, number> }) => void;
  /** 元素或其祖先的 `data-align-ignore`(空格分隔的规则名,`*` = 全部)是否豁免该规则;`push` / `report` 已自动套用。 */
  ignored: (el: Element, rule: string) => boolean;
  /** 控件类审计用;`installControlKit` 之后才有。 */
  controls?: ControlKit;
  /** 表单类审计用;`installFormKit` 之后才有。 */
  forms?: FormKit;
  /** 表单版式审计用(视觉行、单行控件识别);`installFormLayoutKit` 之后才有,结构不对外承诺。 */
  formLayout?: unknown;
  /** 表格审计用(表头标题 / 可见文字 / 冻结列阴影的量法,0.49);`installTableKit` 之后才有,结构不对外承诺。 */
  table?: unknown;
}

/** 页内审计函数读取工具箱用的 window 形状(只是类型,不污染全局声明)。 */
export interface AlignKitWindow extends Window {
  __easyAlignKit?: AlignKit;
}

export interface OpenStableOptions {
  /** 固定 `Date` 的时刻;传 `null` 不固定。默认 2026-10-15 10:30(+08:00)。 */
  fixedTime?: Date | null;
  /** 页面挂载的标记选择器;默认陈列站的 `[data-gallery-page]`,宿主传自己的页面根。 */
  readySelector?: string;
  /** 每一步(`goto` / 等 `readySelector` 挂载)的超时(毫秒),不是总时限;默认 60000(`DEFAULT_OPEN_TIMEOUT_MS`,只用于 `goto`);开发服务器冷编译可能更久时调大。显式传入时两步各用该值。 */
  timeout?: number;
}

export interface SeedLocalStorageOptions {
  /** 只在该源的文档里播种,跳过其他源的 iframe;按 `new URL(origin).origin` 归一(带路径 / 末尾斜杠也行),不是合法 URL 时抛 `TypeError`。默认不限(localStorage 本身按源隔离)。 */
  origin?: string;
  /**
   * 只写当前不存在的键(默认 false)。初始化脚本每次导航 / 刷新都会重跑:默认**覆盖**这些键,页面自己改过的值会被还原;
   * 设为 true 则保留已有的值,适合「首次预置、之后由应用接管」。
   */
  onlyIfAbsent?: boolean;
}

/** `seedLocalStorage` 的条目:`{ 键: 字符串值 }` 或 `[键, 值][]`(即 `alignmentStorageSeed` 的返回值)。 */
export type LocalStorageEntries = Readonly<Record<string, string>> | ReadonlyArray<readonly [string, string]>;

export interface CollectOptions {
  /** 是否跑手机专属审计;默认按视口宽度判断(≤ 767)。 */
  phone?: boolean;
  /** `full`(默认)= 全部审计;`core` = 只跑几何类新不变量 + 横向滚动(+ 手机项),给中间宽度用。 */
  audits?: "full" | "core";
  /** 追加的控件行容器选择器(筛选控件行 / 页头动作 / 字段控件 / 工具条已内置;元素也可标 `data-control-row`)。 */
  controlRows?: readonly string[];
  /** 页头下方没有栈 gap(块级容器)时的期望间距,默认 16。 */
  headerGap?: number;
  /** 卡片树缩进(px),默认库的 16;宿主改了 `indentSize` 时传自己的值。 */
  cardIndent?: number;
  /**
   * 是否跑 `page-width`(0.70:页面占满工作区、显式窄档、页级吸底条与页头同宽);默认按视口宽度判断(≥ `PAGE_WIDTH_MIN_VIEWPORT_PX` = 1024),
   * `full` / `core` 两档都跑。
   */
  pageWidth?: boolean;
  /**
   * @deprecated 0.70 起 `settings-width` 不再由 `collectAlignmentViolations` 跑(由 `page-width` 取代),本选项无效;
   * 仍要量时自己调 `auditSettingsWidthInPage({ maxRem })`。
   */
  settingsMaxRem?: number;
}

export const ALIGNMENT_TOLERANCE_PX: number;
/** 一个巡检视口。`audits` 见 `CollectOptions.audits`;`touch` = 触屏手机;`sidebar: "pinned"` = 窄档下侧栏钉成展开。 */
export interface AlignmentViewport {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly audits: "full" | "core";
  readonly touch?: boolean;
  readonly sidebar?: "pinned";
}
/** 视口矩阵:desktop-1440 / desktop-1024 / desktop-1024-pinned / tablet-720 / phone-600(触屏) / mobile-390。 */
export const ALIGNMENT_VIEWPORTS: readonly AlignmentViewport[];
/** 给 `test.use()` 的上下文选项:视口尺寸,触屏视口另带 `hasTouch` / `isMobile`。 */
export function alignmentViewportOptions(viewport: AlignmentViewport): {
  viewport: { width: number; height: number };
  hasTouch?: boolean;
  isMobile?: boolean;
};
/** 该视口要在页面脚本之前写入 localStorage 的 [键, 值](`page.addInitScript` 用)。 */
export function alignmentStorageSeed(viewport: AlignmentViewport): Array<[string, string]>;
/** 手机专属审计的视口宽度上限(px):手机断点 48rem 按 16px 根字号换算后 - 1(= 767);断点表见库的 `BREAKPOINTS_REM.viewport.md`。 */
export const PHONE_MAX_WIDTH_PX: number;
export const CARD_EXPAND_TOLERANCE_PX: number;
export const CARD_CHILD_INDENT_PX: number;
/** `openStable` 的默认超时(毫秒):60000。 */
export const DEFAULT_OPEN_TIMEOUT_MS: number;
export const PHONE_FIT_TOPBAR_ID: string;

/** 打开页面并等它稳定;页面本身返回 HTTP ≥ 400(如开发服务器编译失败)时抛错,不去巡检错误页。 */
export function openStable(page: AuditPage, target: string, options?: OpenStableOptions): Promise<void>;
/**
 * 在任何页面脚本之前把条目写进该页面所在源的 localStorage(`page.addInitScript`);每次导航 / 刷新都重跑:默认覆盖这些键(应用在两次导航之间写的值会被还原),`onlyIfAbsent: true` 则只补缺。
 * 要在 `openStable` / `page.goto` 之前调用。
 */
export function seedLocalStorage(page: InitScriptPage, entries: LocalStorageEntries, options?: SeedLocalStorageOptions): Promise<void>;
export function settle(page: AuditPage): Promise<void>;
export function installKit(tolerance: number): void;
/** 在 `installKit` 之后调用:挂上 `AlignKit.controls`。 */
export function installControlKit(): void;
/** 在 `installKit` 之后调用:挂上 `AlignKit.forms`。 */
export function installFormKit(): void;
/** 在 `installKit` 之后调用:挂上 `AlignKit.table`(0.49;表格审计 `auditTable*InPage` 依赖它)。 */
export function installTableKit(): void;
/** 在 `installControlKit` + `installFormKit` 之后调用:挂上 `AlignKit.formLayout`(0.45)。 */
export function installFormLayoutKit(): void;
export * from "./platform-mocks.d.mts";
export function expandFirstToggle(page: AuditPage): Promise<boolean>;
export function collectAlignmentViolations(page: AuditPage, options?: CollectOptions): Promise<AlignmentViolation[]>;
export function formatViolations(ctx: AlignmentContext, violations: AlignmentViolation[]): string;
/**
 * 人工复核提示(0.45,不判失败):`form-min-span` / `form-wide-short`;与 `collectAlignmentViolations` 同一套工具箱与豁免,全部视口都跑。
 * 宿主按需打印 / 附进报告,不要 `expect(...).toEqual([])`。
 */
export function collectAlignmentNotes(page: AuditPage): Promise<AlignmentNote[]>;
export function formatNotes(ctx: AlignmentContext, notes: AlignmentNote[]): string;

export function auditCardRowsInPage(): AlignmentViolation[];
export function auditListsInPage(): AlignmentViolation[];
export function auditSplitPanesInPage(): AlignmentViolation[];
export function auditHorizontalScrollInPage(): AlignmentViolation[];
export function auditControlRowsInPage(opts?: { rows?: readonly string[] }): AlignmentViolation[];
export function auditFieldLabelsInPage(): AlignmentViolation[];
export function auditButtonIconsInPage(): AlignmentViolation[];
export function auditBadgesInPage(): AlignmentViolation[];
export function auditStatCardsInPage(): AlignmentViolation[];
export function auditListSurfacesInPage(): AlignmentViolation[];
/**
 * 贴边列表表面(0.87,core):`list-flush-cell-inset` = 正文第一张 `.eui-table` 的首个数据表头格 / 数据格内容左缘 ≥ 卡片内缘 + `--eui-table-edge`
 * (`onCell` 里写 padding 压掉表格边距时报);`list-flush-body-text` = `template-body` 里表格 / 卡片列表 / 嵌套卡片 / 绝对定位之外直接含文字的元素
 * 内容左缘 ≥ 卡片内缘 + `--ui-card-pad`。只报太靠边,允差与 `data-align-ignore` 同其他规则。
 */
export function auditListFlushInsetsInPage(): AlignmentViolation[];
export function auditHeaderGapsInPage(opts?: { fallback?: number }): AlignmentViolation[];
/** `page-header-facts`(0.76):页头事实行(`data-part="page-header-fact-list"`)里的 `dl[data-layout]` 必须是 `inline`,且每项名(dt)与值(dd)计算字号相等(`data-emphasize` 的项不比);违规指向该 `dl`。 */
export function auditPageHeaderFactsInPage(): AlignmentViolation[];
export function auditGuttersInPage(): AlignmentViolation[];
export function auditCardStackGapsInPage(): AlignmentViolation[];
/** `form-grid-lines`:列线网格(`--form-col` / `--form-gap`)里格子左缘在列线上、宽度为整列宽或整行(按解析后的拉伸列宽,列数须 = floor((W+G)/(C+G))),声明 `data-form-span="1"|"2"` 的格子不宽过跨度;手机宽度(< 30rem)整行。 */
export function auditFormGridLinesInPage(): AlignmentViolation[];
/**
 * `form-lone-row`(0.45):库的表单栅格(`[data-form-grid-body]`,≥ 2 列)里一行只有一个非整行字段,而上一行的空列 +
 * 上一行未收窄、带 `data-form-span-min` 的格子可让出的列 ≥ 它的跨度 —— 弹性跨度没生效。
 */
export function auditFormLoneRowsInPage(): AlignmentViolation[];
/**
 * `control-text-truncated`(0.45):全页可见控件的显示文字被截断 —— antd 单选已选值 / 占位(scrollWidth > clientWidth + 1),
 * 文字 / 日期 / 数字输入框的值(空时占位,canvas 按计算字体量)宽过内容盒 + 1px。豁免:`data-form-span-shrunk` 格子里的已选值 / 输入值(占位照量)、多选标签溢出、`-customize` 选择、密码框、地址值(归 `url-truncated`)、`UrlField` 里有值的输入框(占位照量)。
 */
export function auditControlTextTruncationInPage(): AlignmentViolation[];
/**
 * `url-truncated`(0.72):地址被末尾省略吃掉最后一段 —— 地址输入框(`input[type=url]` 有值或值以 `http(s)://` 开头,`UrlField` 里的除外)的值宽过内容盒 + 1px;
 * `[data-truncated]` / `.ant-table-cell-ellipsis` 里的 `http(s)://` 文字真被截断;`UrlText` 撑出父容器。收窄格子(`data-form-span-shrunk`)里的地址照报。改法:`UrlField` / `UrlText`(表格里带 `base`)。
 * 0.72.1 起另报:`UrlField` / `UrlInput` 显示态叠层(`[data-part="url-field-display"]`)的字号 / 行高(差过 0.5px)/ 字体族 / 字重 / 字距与输入框不同,
 * 或叠层文字起点 / 行盒中线偏离输入框文字超过容差(聚焦时文字会跳)。
 */
export function auditUrlTruncationInPage(): AlignmentViolation[];
/**
 * `control-clipped`(0.50):控件被削掉一截 —— 祖先的 `overflow-x: hidden | clip`(`clip` 计入 `overflow-clip-margin`)把控件边框盒的左 / 右裁掉 1px 以上
 * (可横向滚动的祖先不算裁剪,但滚动口里看得见的那一段仍过更外层的裁剪;整个在裁剪盒 / 滚动口外的不算),
 * 或筛选控件行(`filter-controls`)里的控件独占一行放得下、却在自己里面横向滚动(控件本身比整行宽时不报)。
 * 量:分段轨道、antd 日期框 / 选择框 / 数字框 / 带前后缀输入框、带 `data-size` 的原生输入与下拉、筛选开关芯片、筛选控件行的直接子节点;表格单元格里的归 `table-cell-clipped-control`。
 */
export function auditControlClippingInPage(): AlignmentViolation[];
/**
 * `control-text-vertical`(0.50):antd 日期框 / 数字框输入、单选 Select 已选值或占位、带 `data-size` 的原生输入,显示文字的字形中线与控件盒中线相差 2px 以上
 * (字形中线 = 行盒中线 + 字体度量修正,canvas 按计算字体量;拿不到度量时只比行盒中线)。密码框与其它密文输入不量,值不读取、不进报告。
 */
export function auditControlTextVerticalInPage(): AlignmentViolation[];
/** `fact-grid-gap`(0.50):要素格(`data-part="fact-grid"`)相邻两行的间距大于 `--ui-desc-row-gap` + 1px(变量没定义时不判)。 */
export function auditFactGridGapsInPage(): AlignmentViolation[];
/** `stat-footer-bottom`(0.50):同一 `StatGrid` 行里各指标卡页脚(`stat-card > footer`)的底边不相同。 */
export function auditStatFootersInPage(): AlignmentViolation[];
/** `tile-grid-equal-height`(0.104):每个 `data-part="tile-grid"` 里同一行(含窄屏换行后的每一行)的相邻 `data-part="tile"` 块高度相差超过容差(1px)。自动发现,不按页面登记。 */
export function auditTileGridsInPage(): AlignmentViolation[];
/** 提示 `form-min-span`(0.45):见 `AlignmentNote`。 */
export function noteFormMinSpanInPage(): AlignmentNote[];
/** 提示 `form-wide-short`(0.45):见 `AlignmentNote`。 */
export function noteFormWideShortInPage(): AlignmentNote[];
/** `field-row-align`:标签带同一行的字段,控件槽(`data-part="field-control"`)顶边 / 底边相同;库栅格(`data-form-grid-body`)里可见的空标签带(`field-label-band`)所在视觉行须有显示上方标签的格子(否则空带白占一行高)。 */
export function auditFieldRowsInPage(): AlignmentViolation[];
/** `repeatable-row-align`(0.39):RepeatableRows 同一视觉行里各格主控件(输入框 / 选择 / 日期 / 数字 / 实体选择的最外层根)顶边相同。 */
export function auditRepeatableRowAlignInPage(): AlignmentViolation[];
/** `section-title-redundant`(0.39):FormSection 标题与段内唯一字段的标签、或所在抽屉 / 对话框的标题相同。 */
export function auditSectionTitleRedundantInPage(): AlignmentViolation[];
/** `field-label-truncated`:字段标签被截断。 */
export function auditFieldLabelTruncationInPage(): AlignmentViolation[];
/** `field-label-unit`:标签以括号单位结尾(（毫秒）(%)(MB)…或「（占…%）」)。 */
export function auditFieldLabelUnitsInPage(): AlignmentViolation[];
/** `field-start-control`:标签在左的字段,控件列窄于 6.5rem 或控件溢出控件列。 */
export function auditFieldStartControlsInPage(): AlignmentViolation[];
/** `field-action-gap`:字段 / 表单栅格 / 表单分区正下方、在流内的下一个可见兄弟是动作行或按钮 / 链接行(自己是或含 `button` / `[role=button]` / `a[href]` / `[data-part=button]`;普通输入框、包着别的字段 / 栅格 / 分区的、页脚里的不量),与字段的间距小于分组间距(`--ui-gap-lg`,读不到按 8px),或与上方同列重叠。 */
export function auditFieldActionGapsInPage(): AlignmentViolation[];
/** `block-title-gap`:画分隔线的块标题带(form-section / section / card)里,标题离自己分隔线的距离大于离上方相邻块的距离 + 1px(标题读起来属于上面那块)。 */
export function auditBlockTitleGapsInPage(): AlignmentViolation[];
/** `toggle-list-wide`:≥ 4 个兄弟行只有行尾一个开关且行宽 > 40rem。 */
export function auditToggleListsInPage(): AlignmentViolation[];
/** `page-save-buttons`:同一页面(`[data-align-scope="page"]` → main → 文档)里多于一个可见「保存 / Save」按钮(浮层内不算)。 */
export function auditSaveButtonsInPage(): AlignmentViolation[];
/** `card-in-card`:卡片 / 面板表面套在另一个卡片里。 */
export function auditCardNestingInPage(): AlignmentViolation[];
/**
 * @deprecated 0.70 起不再默认跑(与「页面占满工作区」相反,由 `page-width` 取代)。
 * `settings-width`:设置页模板的设置分组栏(`template-body`)宽于上限(默认 64rem)。
 */
export function auditSettingsWidthInPage(opts?: { maxRem?: number }): AlignmentViolation[];
/** `page-width` 只在不窄于它(px)的视口上跑:1024。 */
export const PAGE_WIDTH_MIN_VIEWPORT_PX: number;
/**
 * `page-width`(先装 `installKit` / `installPageWidthKit` / `installPageWidthPages` / `installPageWidthChecks`,不收参数,容差由 `installPageWidthKit(tolerance)` 给):每个 `main.easy-workspace` 里页的顶层盒
 * (页头,没有时取模板根 `data-template`)及其到 `main` 的每层包裹左右边 = 工作区内容盒(±1px;`width="full"` 宽幅模板可更宽),只报最里面限宽的一层;页里标了 `data-page-width="narrow"` 的显式窄档
 * (表单页 sm / md / lg、设置页 md / lg、设置框架 readable)要有 `data-width-reason`(模板的 `narrowReason`);页级吸底条
 * (`form-footer[data-placement=page]`、非 card 的 `save-bar`,卡片 / 浮层里的除外)左右边 = 顶层盒;最外层卡片 / 分区盒(不在多栏里)右边 = 顶层盒右边。豁免 `data-align-ignore~="page-width"`。
 */
export function auditPageWidthInPage(): AlignmentViolation[];
/** 页宽基础工具(`window.__easyPageWidthKit`,依赖 `installKit`);`tolerance`(左右边容差)缺省 1px。`collectAlignmentViolations` 自动装。 */
export function installPageWidthKit(tolerance?: number): void;
/** 找页与限宽层(并入 `window.__easyPageWidthKit`,依赖 `installPageWidthKit`)。 */
export function installPageWidthPages(): void;
/** 页宽的四项检查(`window.__easyPageWidthChecks`,依赖 `installPageWidthPages`)。 */
export function installPageWidthChecks(): void;
/** `table-header-truncated`(0.45):可见表头 `th`(豁免 `data-header-resized="true"`)标题 `scrollWidth > clientWidth + 1` 或标题盒与同格图标盒相交。 */
export function auditTableHeadersInPage(): AlignmentViolation[];
/** `table-cell-overflow`(0.45):可见表体单元格 `td` 内容超出单元格右缘且未被 `overflow: hidden/clip` 裁剪。 */
export function auditTableCellsInPage(): AlignmentViolation[];
/** `table-cell-clipped-control`(0.46):表体单元格里的控件(按钮 / 开关 / 勾选框 / 输入框)伸出单元格内容盒且被 `<td>` 或其间祖先裁掉。 */
export function auditTableCellControlsInPage(): AlignmentViolation[];
/** 顶栏类横条的选择器:`[data-part="topbar"]`(库 Topbar)、`[data-align-role="topbar"]`(宿主自绘顶栏主动纳入)、陈列站工具条。 */
export const TOPBAR_BARS: string;
/** 顶栏类审计的参数:`bars` 覆盖顶栏选择器,默认 `TOPBAR_BARS`。 */
export interface TopbarAuditOptions {
  bars?: string;
}
export function auditOverflowXInPage(opts?: TopbarAuditOptions): AlignmentViolation[];
export function auditTopbarBarsInPage(opts?: TopbarAuditOptions): AlignmentViolation[];
export function auditTopbarSlotsInPage(opts?: TopbarAuditOptions): AlignmentViolation[];
export function auditExpandIconsInPage(opts: { cardTolerance: number }): AlignmentViolation[];
export function auditCardChildrenInPage(opts: { indent: number }): AlignmentViolation[];
export function auditTopbarFitInPage(testId: string): AlignmentViolation[];
