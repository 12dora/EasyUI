import { GALLERY_GROUPS, type GalleryGroup, type GalleryPage } from "./types";

export { GALLERY_GROUPS, type GalleryGroup, type GalleryPage } from "./types";

export const GITHUB_REPO_URL = "https://github.com/12dora/EasyUI";
const GITHUB_BLOB_BASE = `${GITHUB_REPO_URL}/blob/main/`;
const DEFAULT_DOC_PATH = "docs/COMPONENTS.md";

/** 默认首屏页面(无 hash 时打开)。 */
export const DEFAULT_PAGE_ID = "showcase";

/**
 * 陈列站页面注册表。新增页面 = 在下面数组里加一项(同组内按 id 字母序)并新建 `pages/<id>.tsx`。
 *
 * 本文件只放元数据:不 import 任何组件,`load` 一律动态 import。
 * 覆盖率单测(coverage.test.ts)与 Playwright 用例都直接 import 它,不能把页面代码拖进来。
 */
export const GALLERY_PAGES: readonly GalleryPage[] = [
  // 概览(首项是默认页)
  { id: "showcase", title: "示例应用", group: "概览", summary: "完整的后台首页示例。", covers: [], fullViewport: true, load: () => import("./pages/showcase") },
  { id: "templates", title: "页面模板", group: "概览", summary: "列表、详情、表单、设置和工作台整页布局。", doc: "#页面模板", covers: ["ListPageTemplate", "CardBleed", "DetailPageTemplate", "WorkbenchTemplate", "SettingsPageTemplate", "SettingsGroup", "FormPageTemplate"], load: () => import("./pages/templates") },

  // 应用外壳
  { id: "compact", title: "紧凑移动外壳", group: "应用外壳", summary: "手机端页面框架与底部导航。", doc: "docs/COMPACT.md", covers: ["CompactAppFrame", "BottomTabBar", "NavIntentLink"], load: () => import("./pages/compact") },
  { id: "enterprise-chrome", title: "企业应用外壳", group: "应用外壳", summary: "品牌、页脚、服务状态和无权限页面。", doc: "docs/enterprise.md#8-通用设置品牌与应用框架", covers: ["EnterpriseAppFrame", "EnterpriseBrandSlot", "EnterpriseTopbarActions", "EnterpriseFooter", "EnterpriseConfiguredFooter", "EnterpriseUpstreamHealth", "EnterpriseAppAccessState", "EnterprisePermissionDeniedPage", "EnterprisePermissionDeniedState", "EnterprisePermissionOnboarding"], load: () => import("./pages/enterprise-chrome") },
  { id: "floating-bar", title: "可收起悬浮条", group: "应用外壳", summary: "固定在页面顶部或底部，可收起到边缘。", covers: ["FloatingBar"], load: () => import("./pages/floating-bar") },
  { id: "page-header", title: "页头", group: "应用外壳", summary: "标题、状态、关键信息与操作按钮。", doc: "#pageheader", covers: ["PageHeader", "PageBackLink"], load: () => import("./pages/page-header") },
  { id: "record-navigator", title: "逐条导航条", group: "应用外壳", summary: "在详情页切换上一条和下一条。", doc: "#toaster--inlinenotice", covers: ["RecordNavigator", "RecordNavigatorPosition"], load: () => import("./pages/record-navigator") },
  { id: "row-spacing", title: "行距", group: "应用外壳", doc: "#竖向行距", maintainer: true, covers: ["RowSpacingProvider"], load: () => import("./pages/row-spacing") },
  { id: "section-nav", title: "页内目录", group: "应用外壳", summary: "长页面的章节导航。", doc: "#sectionnav--usescrollspy", covers: ["SectionNav"], load: () => import("./pages/section-nav") },
  { id: "segmented", title: "分段切换", group: "应用外壳", summary: "在几个视图或选项之间切换。", doc: "#segmentedtoggle", covers: ["SegmentedToggle"], load: () => import("./pages/segmented") },
  { id: "shell", title: "应用外壳", group: "应用外壳", summary: "后台应用的侧栏、顶栏与手机导航。", doc: "#appshell-与导航模型", covers: ["AppShell", "Sidebar", "Topbar", "MobileNav", "NavigationProgress", "NavIntentProvider"], load: () => import("./pages/shell") },
  { id: "tabs", title: "标签页", group: "应用外壳", summary: "在同一页面内切换内容。", doc: "#tablist--tabpanel--tabswitch", covers: ["TabList", "TabPanel", "TabSwitch", "TabSwitchPanel"], load: () => import("./pages/tabs") },
  { id: "workspace", title: "无外框工作区", group: "应用外壳", summary: "不带侧栏和顶栏的整页内容。", doc: "docs/WORKSPACE.md", covers: ["WorkspaceFrame"], load: () => import("./pages/workspace") },

  // 布局
  { id: "card", title: "卡片", group: "布局", summary: "承载一组相关内容。", doc: "#card-家族", covers: ["Card", "BlockHeader", "CardHeader", "CardBody", "CardFooter", "CardAction", "CardTitleLink", "CardGrid", "CardInset", "CardInsetScope", "CardHeaderActions", "SourceLine"], load: () => import("./pages/card") },
  { id: "canvas-zoom", title: "画布缩放", group: "布局", summary: "放大、缩小或适配整张画布。", doc: "#重界面仅子路径", covers: ["CanvasZoomViewport", "CanvasZoomBar"], load: () => import("./pages/canvas-zoom") },
  { id: "designer", title: "设计器工作区", group: "布局", summary: "工具栏、画布与属性面板。", doc: "#重界面仅子路径", covers: ["DesignerWorkspace", "InspectorSection", "IssueList"], load: () => import("./pages/designer") },
  { id: "flow-tree", title: "流程画布", group: "布局", summary: "设计带分支的流程。", doc: "#重界面仅子路径", covers: ["FlowTreeCanvas"], load: () => import("./pages/flow-tree") },
  { id: "list", title: "列表", group: "布局", summary: "逐行展示记录与操作。", doc: "#详情与指标", covers: ["List", "ListRow"], load: () => import("./pages/list") },
  { id: "split-pane", title: "主从布局", group: "布局", summary: "左侧选择，右侧查看详情。", doc: "#splitpane", covers: ["SplitPane"], load: () => import("./pages/split-pane") },
  { id: "splitter", title: "可拖动分栏", group: "布局", summary: "拖动分隔线调整两侧宽度。", doc: "#splitter", covers: ["Splitter"], load: () => import("./pages/splitter") },
  { id: "surfaces", title: "面板与分区", group: "布局", summary: "划分页面内容区域。", doc: "#section--blockheader", covers: ["PanelSurface", "Section", "GatedBody"], load: () => import("./pages/surfaces") },
  { id: "tile-grid", title: "小卡片网格", group: "布局", summary: "等高小卡片排列。", doc: "#详情与指标", covers: ["TileGrid", "Tile"], load: () => import("./pages/tile-grid") },
  { id: "viewport-panel", title: "拖动浮窗", group: "布局", summary: "可拖动并停靠在页面边缘。", covers: ["ViewportPanel"], load: () => import("./pages/viewport-panel") },

  // 表单
  { id: "address-picker", title: "地址选择器", group: "表单", summary: "搜索地址或在地图上选点。", doc: "#field-适配件", covers: ["AddressPicker"], load: () => import("./pages/address-picker") },
  { id: "attachment", title: "附件", group: "表单", summary: "上传、预览与裁剪文件。", doc: "#附件图片与富文本", covers: ["AttachmentField", "ProtectedImage", "ImagePreview", "ProtectedImageGallery", "ImageCropDialog"], load: () => import("./pages/attachment") },
  { id: "entity-picker", title: "实体选择器", group: "表单", summary: "搜索并选择客户、人员等业务对象。", doc: "#field-适配件", covers: ["EntityPicker", "HighlightText", "PERSON_PICKER_DISPLAY", "personSubjectOf", "renderPersonOption"], load: () => import("./pages/entity-picker") },
  { id: "fields", title: "字段", group: "表单", summary: "文本、下拉、日期等常用输入控件。", doc: "#field-与原生控件", covers: ["Field", "FieldLabel", "FieldHelp", "Input", "Textarea", "Select", "Checkbox", "Switch", "FieldControlProvider", "FieldInput", "FieldTextArea", "FieldInputNumber", "FieldSelect", "FieldDatePicker", "FieldRangePicker", "FieldSegmented", "FieldSwitch", "FormField", "ChoiceList", "ChoiceRow", "FieldAutoComplete", "FieldTagInput", "FieldTimePicker", "FieldSlider", "FieldColorPicker", "FieldChoiceList", "FieldLabelPlacementProvider", "FieldTransfer", "FieldCheckbox", "FieldCheckboxGroup", "FieldFilePicker", "FormFieldGroup", "FieldStack", "FieldStackRow", "FieldCascader", "FieldMentions", "FieldTimeRangePicker", "FieldGroup"], load: () => import("./pages/fields") },
  { id: "form", title: "表单", group: "表单", summary: "多列布局、分组与错误提示。", doc: "#表单版面formlayout--formgrid--formsection", covers: ["Form", "FormGrid", "FormGridItem", "FormSection", "FormulaRow", "FormLayout", "FormErrorSummary", "FormFooter", "UnsavedChangesProvider", "UnsavedChangesDialog"], load: () => import("./pages/form") },
  { id: "form-slide-over", title: "滑窗表单", group: "表单", summary: "在侧滑面板或弹窗中填写表单。", doc: "#formslideover--formdialog--stepsform", covers: ["FormSlideOver", "FormDialog"], load: () => import("./pages/form-slide-over") },
  { id: "geolocation", title: "定位", group: "表单", summary: "获取当前位置。", doc: "#格式化时间与测量", covers: [], load: () => import("./pages/geolocation") },
  { id: "period-picker", title: "期间选择器", group: "表单", summary: "按年、季、月、周选择统计期间。", doc: "#筛选与检索", covers: ["PeriodPicker"], load: () => import("./pages/period-picker") },
  { id: "plate-input", title: "车牌", group: "表单", summary: "输入车牌，支持挂车与新能源。", doc: "#plateinput--fieldplate车牌", covers: ["PlateInput", "FieldPlate"], load: () => import("./pages/plate-input") },
  { id: "query-input", title: "高级检索框", group: "表单", summary: "输入带条件的检索语句。", doc: "#筛选与检索", covers: ["QueryInput"], load: () => import("./pages/query-input") },
  { id: "region-cascader", title: "地区选择器", group: "表单", summary: "选择省、市、区县。", doc: "#field-适配件", covers: ["RegionCascader"], load: () => import("./pages/region-cascader") },
  { id: "repeatable-rows", title: "可增删条件行", group: "表单", summary: "按需增加或删除一行内容。", doc: "#field-适配件", covers: ["RepeatableRows"], load: () => import("./pages/repeatable-rows") },
  { id: "rich-text", title: "富文本编辑器", group: "表单", summary: "编辑带格式的文字、图片与表格。", doc: "#附件图片与富文本", covers: ["RichMarkdownEditor"], load: () => import("./pages/rich-text") },
  { id: "save-bar", title: "保存栏", group: "表单", summary: "有未保存的修改时显示。", doc: "#未保存修改守卫", covers: ["SaveBar"], load: () => import("./pages/save-bar") },
  { id: "search-input", title: "搜索框", group: "表单", summary: "输入关键词搜索。", doc: "#筛选与检索", covers: ["SearchInput"], load: () => import("./pages/search-input") },
  { id: "star-rating", title: "星级评分", group: "表单", summary: "展示或填写评分。", doc: "#其他通用件", covers: ["StarRating"], load: () => import("./pages/star-rating") },
  { id: "steps-form", title: "分步表单", group: "表单", summary: "分多步填写并提交。", doc: "#formslideover--formdialog--stepsform", covers: ["StepsForm"], load: () => import("./pages/steps-form") },
  { id: "toggle-grid", title: "开关栅格", group: "表单", summary: "集中排列多个开关。", doc: "#field-适配件", covers: ["ToggleGrid"], load: () => import("./pages/toggle-grid") },
  { id: "tree-picker", title: "树选择器", group: "表单", summary: "从层级结构中选择。", doc: "#field-适配件", covers: ["TreePicker"], load: () => import("./pages/tree-picker") },
  { id: "url-field", title: "地址", group: "表单", summary: "展示与输入网址。", doc: "#urltext--urlfield地址", covers: ["UrlText", "UrlField"], load: () => import("./pages/url-field") },

  // 表格
  { id: "client-table", title: "本地表格", group: "表格", summary: "数据一次加载，在页面内筛选排序。", doc: "#表格table", covers: ["ClientTable", "TableCards", "DataTableShell", "TableDensityProvider"], load: () => import("./pages/client-table") },
  { id: "column-presets", title: "常用列样式", group: "表格", summary: "金额、日期、状态等常用列样式。", doc: "#表格table", covers: ["TableDefaultsProvider"], load: () => import("./pages/column-presets") },
  { id: "data-table", title: "服务端表格", group: "表格", summary: "分页加载，支持筛选、排序与合计。", doc: "#表格table", covers: ["DataTable", "TableExpandIcon", "ExpandCellContent", "ExpandColumnContent", "CompactLayoutProvider", "RowActionText"], load: () => import("./pages/data-table") },
  { id: "data-table-columns", title: "列设置与列宽", group: "表格", summary: "选择显示的列，调整顺序与宽度。", doc: "#表格table", covers: ["ColumnSettings", "TableColumnDefaultsProvider"], load: () => import("./pages/data-table-columns") },
  { id: "density-table", title: "紧凑表格", group: "表格", summary: "在有限空间内展示更多数据。", doc: "#表格table", covers: ["DensityTable", "StackedCell"], load: () => import("./pages/density-table") },
  { id: "editable-table", title: "可编辑表格", group: "表格", summary: "直接在表格中录入与修改。", doc: "#表格table", covers: ["EditableTable", "ControlText"], load: () => import("./pages/editable-table") },
  { id: "facet-panel", title: "分类筛选", group: "表格", summary: "按类别筛选，并显示每类数量。", doc: "#筛选与检索", covers: ["FacetPanel"], load: () => import("./pages/facet-panel") },
  { id: "filter-bar", title: "筛选栏", group: "表格", summary: "组合多个筛选条件。", doc: "#筛选与检索", covers: ["FilterBar", "FilterChip", "FilterMergeScope", "FilterToggleChip", "TrailingSlot", "TrailingSlotBoundary", "TrailingSlotConsume", "TrailingSlotScope", "RemovablePill", "SavedFilterBar", "useSavedFilters"], load: () => import("./pages/filter-bar") },
  { id: "inline-edit-cell", title: "单元格编辑", group: "表格", summary: "直接修改单个单元格。", doc: "#表格table", covers: ["InlineEditCell", "InlineEditScope"], load: () => import("./pages/inline-edit-cell") },
  { id: "list-pagination", title: "列表分页", group: "表格", summary: "切换页码与每页条数。", doc: "#listpagination", covers: ["ListPagination"], load: () => import("./pages/list-pagination") },
  { id: "load-more", title: "加载更多", group: "表格", summary: "逐页加载后续内容。", doc: "#加载态与数据区", covers: ["LoadMore"], load: () => import("./pages/load-more") },
  { id: "search-history", title: "检索记录", group: "表格", summary: "查看并重新使用历史检索。", doc: "#筛选与检索", covers: ["SearchHistoryPopover"], load: () => import("./pages/search-history") },
  { id: "table-summary", title: "表格汇总行", group: "表格", summary: "在表格底部显示合计。", doc: "#表格table", covers: ["TableSummary", "TableSummaryRow", "TableSummaryCell"], load: () => import("./pages/table-summary") },
  { id: "toolbar", title: "工具栏", group: "表格", summary: "排列筛选条件与操作按钮。", doc: "#筛选与检索", covers: ["Toolbar", "ToolbarField", "focusToolbarStart"], load: () => import("./pages/toolbar") },

  // 数据展示
  { id: "async-data", title: "数据加载与预取", group: "数据展示", maintainer: true, covers: [], load: () => import("./pages/async-data") },
  { id: "calendar", title: "日历", group: "数据展示", summary: "按月或按周查看日程。", doc: "#日期日历", covers: ["DateCalendar", "CalendarViewSwitch", "ScheduleCalendar"], load: () => import("./pages/calendar") },
  { id: "clock", title: "应用时钟", group: "数据展示", doc: "#格式化时间与测量", maintainer: true, covers: ["AppClockProvider"], load: () => import("./pages/clock") },
  { id: "data-as-of", title: "数据时间", group: "数据展示", summary: "标明数据的截止时间。", doc: "#详情与指标", covers: ["DataAsOf"], load: () => import("./pages/data-as-of") },
  { id: "description-list", title: "信息清单", group: "数据展示", summary: "展示记录的各项信息。", doc: "#详情与指标", covers: ["DescriptionList", "CaptionLink"], load: () => import("./pages/description-list") },
  { id: "diff-rows", title: "变更对照", group: "数据展示", summary: "对比修改前后的内容。", doc: "#其他通用件", covers: ["DiffRows"], load: () => import("./pages/diff-rows") },
  { id: "freshness-badge", title: "数据时效", group: "数据展示", summary: "提示数据是否为最新。", doc: "#badge--statusbadge", covers: ["FreshnessBadge"], load: () => import("./pages/freshness-badge") },
  { id: "money", title: "金额", group: "数据展示", summary: "显示金额、币种与万亿换算。", doc: "#其他通用件", covers: ["Money"], load: () => import("./pages/money") },
  { id: "quantity", title: "数量", group: "数据展示", summary: "显示数量、单位与吨位换算。", doc: "#其他通用件", covers: ["Quantity"], load: () => import("./pages/quantity") },
  { id: "remote-screen", title: "远程画面", group: "数据展示", summary: "查看并操作远程桌面。", doc: "#重界面仅子路径", covers: ["RemoteScreen"], load: () => import("./pages/remote-screen") },
  { id: "sortable-list", title: "排序列表", group: "数据展示", summary: "拖动调整顺序。", doc: "#拖动排序列表", covers: ["SortableList", "SortableScope", "SortHandle", "SortMoveButtons"], load: () => import("./pages/sortable-list") },
  { id: "status-badge", title: "状态徽标", group: "数据展示", summary: "用颜色区分业务状态。", doc: "#badge--statusbadge", covers: ["StatusBadge"], load: () => import("./pages/status-badge") },
  { id: "stepper", title: "步骤条", group: "数据展示", summary: "展示流程当前进度。", doc: "#详情与指标", covers: ["Stepper"], load: () => import("./pages/stepper") },
  { id: "timeline", title: "时间线", group: "数据展示", summary: "按时间展示动态与审批记录。", doc: "#详情与指标", covers: ["Timeline"], load: () => import("./pages/timeline") },
  { id: "timeline-fold", title: "折叠步骤", group: "数据展示", summary: "步骤较多时自动折叠。", doc: "#详情与指标", covers: ["foldSteps", "stepFoldBudget"], load: () => import("./pages/timeline-fold") },
  { id: "tree", title: "树", group: "数据展示", summary: "展示层级结构。", doc: "#tree", covers: ["Tree"], load: () => import("./pages/tree") },

  // 图表
  { id: "chart-card", title: "图表卡", group: "图表", summary: "带标题与操作的图表容器。", doc: "docs/CHARTS.md", covers: ["ChartCard"], load: () => import("./pages/chart-card") },
  { id: "chart-format", title: "图表格式化", group: "图表", summary: "统一坐标轴的单位与小数位。", doc: "docs/CHARTS.md#小工具", covers: [], load: () => import("./pages/chart-format") },
  { id: "chart-palette", title: "图表色板", group: "图表", summary: "图表使用的配色。", doc: "docs/CHARTS.md#颜色", covers: [], load: () => import("./pages/chart-palette") },
  { id: "charts", title: "图表", group: "图表", summary: "折线、柱状、条形、环形等图表。", doc: "docs/CHARTS.md", covers: ["LineChart", "ColumnChart", "BarChart", "PieChart", "ComboChart", "ChartLegendRow", "ChartTooltip", "ChartUnitCaption", "AxisX", "AxisY"], load: () => import("./pages/charts") },
  { id: "composition-bars", title: "构成条与计数条", group: "图表", summary: "用一条线展示占比。", doc: "docs/CHARTS.md#构成条--计数条", covers: ["CompositionBar", "CountSegmentBar"], load: () => import("./pages/composition-bars") },
  { id: "heatmap", title: "热力格", group: "图表", summary: "用颜色深浅表示数值大小。", doc: "docs/CHARTS.md#热力格", covers: ["HeatmapChart"], load: () => import("./pages/heatmap") },
  { id: "progress", title: "进度条", group: "图表", summary: "展示完成进度。", doc: "#详情与指标", covers: ["ProgressBar", "StackBar", "MetricValue"], load: () => import("./pages/progress") },
  { id: "progress-list", title: "多阶段进度", group: "图表", summary: "展示多个阶段各自的进度。", doc: "#详情与指标", covers: ["ProgressList"], load: () => import("./pages/progress-list") },
  { id: "stat", title: "指标卡", group: "图表", summary: "展示关键数据与变化趋势。", doc: "#详情与指标", covers: ["StatCard", "StatGrid", "FactGrid", "Delta", "Sparkline", "AnimatedNumber"], load: () => import("./pages/stat") },

  // 反馈
  { id: "confirm-action", title: "危险操作确认", group: "反馈", summary: "执行前再次确认。", doc: "#dialog--slideover--actionrow--dialogformactions--confirmaction", covers: ["ConfirmAction", "ConfirmFacts", "ConfirmLines"], load: () => import("./pages/confirm-action") },
  { id: "dialog", title: "对话框", group: "反馈", summary: "在当前页面上弹出内容。", doc: "#dialog--slideover--actionrow--dialogformactions--confirmaction", covers: ["Dialog", "DialogHeaderAside", "DialogFormActions"], load: () => import("./pages/dialog") },
  { id: "empty-state", title: "空状态与页面状态", group: "反馈", summary: "无数据、无结果或加载失败时的提示。", doc: "#emptystate--apperrorstate--pagestate", covers: ["EmptyState", "EmptyIllustration", "AppErrorState", "PageState", "PageLoadingSkeleton", "SuccessCheck"], load: () => import("./pages/empty-state") },
  { id: "errors", title: "错误页与上报", group: "反馈", summary: "页面出错时的提示与上报。", doc: "#emptystate--apperrorstate--pagestate", covers: ["AppErrorPage", "ErrorBoundary", "ErrorReporterProvider"], load: () => import("./pages/errors") },
  { id: "notice", title: "提示条", group: "反馈", summary: "在页面内显示提示、警告或错误。", doc: "#toaster--inlinenotice", covers: ["InlineNotice", "InlineErrorBanner"], load: () => import("./pages/notice") },
  { id: "popover", title: "浮层", group: "反馈", summary: "悬停或点击后显示的补充信息。", doc: "#其他通用件", covers: ["PopoverSurface", "InfoTooltip", "TruncatedText", "HoverCard"], load: () => import("./pages/popover") },
  { id: "skeleton", title: "骨架屏", group: "反馈", summary: "内容加载完成前的占位。", doc: "#加载态与数据区", covers: ["Skeleton", "PendingLabel", "usePendingLabelRender"], load: () => import("./pages/skeleton") },
  { id: "slide-over", title: "侧滑面板", group: "反馈", summary: "从侧边滑出，查看或编辑详情。", doc: "#dialog--slideover--actionrow--dialogformactions--confirmaction", covers: ["SlideOver", "useGuardedClose", "SlideOverHost", "useSlideOverSelection", "SlideOverBodySkeleton"], load: () => import("./pages/slide-over") },
  { id: "toast", title: "轻提示", group: "反馈", summary: "操作完成后的短暂提示。", doc: "#toaster--inlinenotice", covers: ["Toaster"], load: () => import("./pages/toast") },

  // 文档与文件
  { id: "code-block", title: "代码块", group: "文档与文件", summary: "展示并复制代码。", doc: "#其他通用件", covers: ["CodeBlock"], load: () => import("./pages/code-block") },
  { id: "document-reader", title: "长文阅读", group: "文档与文件", summary: "分章节阅读，支持双语对照。", doc: "docs/READER.md", covers: ["DocumentReader"], load: () => import("./pages/document-reader") },
  { id: "export", title: "导出", group: "文档与文件", summary: "选择导出范围与格式。", doc: "#文档文件与导出", covers: ["ExportChooser", "DownloadLinkDialog"], load: () => import("./pages/export") },
  { id: "file-browser", title: "文件浏览", group: "文档与文件", summary: "浏览、上传与管理文件。", doc: "#文档文件与导出", covers: ["FileBrowser"], load: () => import("./pages/file-browser") },
  { id: "pdf-preview", title: "PDF 预览", group: "文档与文件", summary: "在线查看与查找 PDF 内容。", doc: "docs/PDF.md", covers: ["PdfPreview"], load: () => import("./pages/pdf-preview") },
  { id: "print", title: "打印文档", group: "文档与文件", summary: "预览并打印单据。", doc: "#工作区紧凑外壳与打印", covers: ["PrintDocument", "PrintToolbar"], load: () => import("./pages/print") },
  { id: "version-history", title: "版本历史", group: "文档与文件", summary: "查看每次修改的内容。", doc: "#重界面仅子路径", covers: ["VersionHistoryDrawer"], load: () => import("./pages/version-history") },

  // 企业功能
  { id: "ai-assistant", title: "智能识别", group: "企业功能", summary: "从邮件和文件中提取信息并核对。", doc: "#企业面", covers: ["AiAssistantSurface"], load: () => import("./pages/ai-assistant") },
  { id: "ai-proposal-card", title: "识别结果卡片", group: "企业功能", summary: "逐条核对识别结果。", doc: "#企业面", covers: ["AiProposalCard", "AiConnectPanel"], load: () => import("./pages/ai-proposal-card") },
  { id: "ai-settings", title: "智能识别设置", group: "企业功能", summary: "配置模型、任务与用量限制。", doc: "#企业面", covers: ["AiSettingsSurface"], load: () => import("./pages/ai-settings") },
  { id: "dingtalk", title: "钉钉免登", group: "企业功能", summary: "在钉钉内自动登录。", doc: "docs/DINGTALK.md", covers: ["DingTalkH5AuthGate", "DingTalkH5LoginLanding", "DingTalkH5LoginFailure"], load: () => import("./pages/dingtalk") },
  { id: "enterprise-auth", title: "登录与公开页", group: "企业功能", summary: "登录、退出与修改密码。", doc: "docs/enterprise.md#4-登录页", covers: ["EnterpriseCredentialLoginSurface", "EnterpriseLoginSurfaceSkeleton", "SignedOutSurface", "EnterprisePublicShell", "EnterpriseChangePasswordForm", "EnterprisePasswordRecoverySurface"], load: () => import("./pages/enterprise-auth") },
  { id: "enterprise-authz", title: "授权工作台", group: "企业功能", summary: "管理角色、成员与权限。", doc: "docs/enterprise.md#7-授权设置", covers: ["EnterpriseAuthorizationWorkspace", "EnterpriseAuthorizationWorkspaceSkeleton", "EnterpriseDescriptorKeysTable"], load: () => import("./pages/enterprise-authz") },
  { id: "enterprise-calendar", title: "公司日历", group: "企业功能", summary: "维护放假与调休安排。", doc: "#企业面", covers: ["CompanyCalendarSurface", "CompanyCalendarYear", "CompanyCalendarDayEditor"], load: () => import("./pages/enterprise-calendar") },
  { id: "enterprise-integrations", title: "登录与权限", group: "企业功能", summary: "配置登录方式与权限服务。", doc: "docs/enterprise.md#7-授权设置", covers: ["EnterpriseAccessSettingsSurface", "EnterpriseOidcConfigurationForm", "EnterpriseEasyAuthConfigurationForm", "EnterpriseDirectorySettingsForm", "EnterpriseDirectorySyncStatusBlock", "EnterpriseIntegrationFactGrid", "EnterpriseDependencyCard", "EnterpriseSecretField"], load: () => import("./pages/enterprise-integrations") },
  { id: "enterprise-notifications", title: "通知", group: "企业功能", summary: "查看通知，设置通知方式。", doc: "docs/enterprise.md#9-通知设置", covers: ["EnterpriseNotificationCenter", "EnterpriseNotificationList", "EnterpriseNotificationListSkeleton", "EnterpriseNotificationSettingsSurface", "NotificationChannelPanel", "EnterpriseDeliveryStatusBadge", "EnterpriseDeliveryStatusDetail", "RelativeTimestamp"], load: () => import("./pages/enterprise-notifications") },
  { id: "enterprise-security", title: "账号安全", group: "企业功能", summary: "修改密码，设置两步验证。", covers: ["EnterpriseAccountSecuritySurface", "EnterpriseSecurityMethodRow"], load: () => import("./pages/enterprise-security") },
  { id: "enterprise-session", title: "会话与登录失效", group: "企业功能", summary: "登录失效或服务不可用时的页面。", doc: "docs/enterprise.md#1-外壳会话", covers: ["AccountPreferenceProvider", "EnterpriseOidcCompletePage", "EnterprisePasswordPage", "EnterpriseShellUnavailable", "EnterpriseShellGate"], load: () => import("./pages/enterprise-session") },
  { id: "enterprise-settings", title: "通用与外观", group: "企业功能", summary: "设置名称、标志与界面外观。", doc: "docs/enterprise.md#8-通用设置品牌与应用框架", covers: ["EnterpriseGeneralSettingsSurface", "EnterpriseGeneralLogoControl", "EnterpriseAppearanceSettingsSurface", "AppearanceProvider", "EnterpriseSettingsFormSkeleton", "EnterpriseSettingsPageFrame"], load: () => import("./pages/enterprise-settings") },
  { id: "enterprise-usage", title: "运营数据", group: "企业功能", summary: "查看应用的使用情况。", doc: "docs/USAGE.md", covers: ["EnterpriseUsageSurface", "UsagePeriodHeader"], load: () => import("./pages/enterprise-usage") },
  { id: "enterprise-usage-host-tab", title: "运营数据页签", group: "企业功能", summary: "在运营数据中加入自定义内容。", doc: "docs/USAGE.md", covers: [], load: () => import("./pages/enterprise-usage-host-tab") },
  { id: "local-accounts", title: "本地账户", group: "企业功能", summary: "创建与管理本地账户。", doc: "#企业面", covers: ["EnterpriseLocalAccountsSurface"], load: () => import("./pages/local-accounts") },
  { id: "permission", title: "权限控件", group: "企业功能", summary: "按权限显示或禁用操作。", doc: "docs/permission.md", covers: ["PermissionProvider", "GuardedButton", "GuardedLink"], load: () => import("./pages/permission") },
  { id: "public-zone", title: "外网模式", group: "企业功能", summary: "外网访问时限制部分功能。", doc: "docs/enterprise.md#6-外网模式", covers: ["PublicZoneState", "PublicZoneProvider"], load: () => import("./pages/public-zone") },
  { id: "watermark", title: "水印", group: "企业功能", summary: "在页面上显示明水印或隐水印。", doc: "docs/WATERMARK.md", covers: ["EasyWatermark", "WatermarkSettingsCard", "SiteWatermark"], load: () => import("./pages/watermark") },
  { id: "watermark-lab", title: "水印实验室", group: "企业功能", doc: "docs/WATERMARK.md", maintainer: true, covers: ["WatermarkDecoder"], load: () => import("./pages/watermark-lab") },

  // 基础
  { id: "action-menu", title: "操作菜单", group: "基础", summary: "集中展示更多操作。", doc: "#button--menubutton--splitbutton", covers: ["ActionMenu", "MenuButton", "SplitButton", "AnchoredPopover", "Portal", "PortalContainerProvider"], load: () => import("./pages/action-menu") },
  { id: "alignment-audits", title: "巡检反例", group: "基础", maintainer: true, covers: [], load: () => import("./pages/alignment-audits") },
  { id: "avatar", title: "头像", group: "基础", summary: "显示人员照片或姓名。", doc: "#其他通用件", covers: ["UserAvatar"], load: () => import("./pages/avatar") },
  { id: "badge", title: "徽标", group: "基础", summary: "标记状态与数量。", doc: "#badge--statusbadge", covers: ["Badge", "ActiveBadge", "EnabledBadge"], load: () => import("./pages/badge") },
  { id: "button", title: "按钮", group: "基础", summary: "触发一项操作。", doc: "#button--menubutton--splitbutton", covers: ["Button", "ActionRow"], load: () => import("./pages/button") },
  { id: "copy-button", title: "复制按钮", group: "基础", summary: "一键复制文本。", doc: "#其他通用件", covers: ["CopyButton", "CopySelectDialog"], load: () => import("./pages/copy-button") },
  { id: "demo", title: "演示层", group: "基础", doc: "#权限测试与演示", maintainer: true, covers: ["DemoRoleSwitch"], load: () => import("./pages/demo") },
  { id: "entity-avatar", title: "实体头像", group: "基础", summary: "用文字与颜色区分客户、项目等。", doc: "#其他通用件", covers: ["EntityAvatar"], load: () => import("./pages/entity-avatar") },
  { id: "foundations", title: "设计令牌", group: "基础", summary: "统一的颜色、字号与间距。", doc: "#令牌与外观", covers: [], load: () => import("./pages/foundations") },
  { id: "hotkeys", title: "快捷键", group: "基础", summary: "用键盘完成常用操作。", doc: "#快捷键", covers: ["HotkeyProvider", "HotkeyKeys"], load: () => import("./pages/hotkeys") },
  { id: "icon", title: "图标", group: "基础", summary: "内置图标一览。", doc: "#icon", covers: ["Icon"], load: () => import("./pages/icon") },
  { id: "layers-probe", title: "级联层", group: "基础", maintainer: true, covers: [], load: () => import("./pages/layers-probe") },
  { id: "misc-widgets", title: "其他组件", group: "基础", summary: "面包屑、二维码、轮播与新手引导。", doc: "#breadcrumb", covers: ["BackToTop", "FloatAction", "GuideTour", "QrCode", "Breadcrumb", "Carousel"], load: () => import("./pages/misc-widgets") },
  { id: "motion", title: "动效", group: "基础", summary: "展开、收起与切换的过渡效果。", doc: "#动效与-esc-层栈", covers: ["Reveal", "CollapseReveal", "ConditionalReveal", "CollapsibleRail", "Disclosure", "ExpandableList", "ExpandableListToggle", "AppendedList", "AsyncStateTransition", "KeepPreviousFrame", "ValueSwap", "KeyedCrossfade"], load: () => import("./pages/motion") },
  { id: "motion-policy", title: "动效策略", group: "基础", summary: "统一开启、减弱或关闭动效。", doc: "#动效与-esc-层栈", covers: ["MotionPolicy", "DataRegion", "DataRegionSkeleton", "CardGridItem"], load: () => import("./pages/motion-policy") },
  { id: "motion-presence", title: "增删动效", group: "基础", summary: "增加、删除和移动内容时的过渡。", doc: "#动效与-esc-层栈", covers: ["ExitCollapse"], load: () => import("./pages/motion-presence") },
  { id: "person-tag", title: "人员标签", group: "基础", summary: "显示人员及其状态，人数较多时折叠。", doc: "#其他通用件", covers: ["PersonTag", "PersonTagGroup"], load: () => import("./pages/person-tag") },
  { id: "provider", title: "应用级 Provider", group: "基础", maintainer: true, covers: ["EasyUIProvider", "EasyRouterProvider", "RouterLink", "ControlSizeProvider"], load: () => import("./pages/provider") },
];

/**
 * 不需要陈列页的组件导出:名称 → 原因(写清楚为什么,评审时核对)。
 * 例如纯上下文 Provider、仅供宿主内部接线的组件。
 */
export const GALLERY_EXEMPT: Readonly<Record<string, string>> = {
  SimulatedViewportProvider: "预览用上下文(模拟手机宽度),无可陈列的界面",
  AmountScaleProvider: "「万/亿换算显示」账号偏好的 Provider,没有画面;只开关 Money readable 的提示",
  AmountScaleGate: "按「万/亿换算显示」偏好二选一的内部门,没有画面;Money readable 自动使用",
  WeightScaleProvider: "「重量换算显示」账号偏好的 Provider,没有画面;只开关 Quantity readable 的提示",
  WeightScaleGate: "按「重量换算显示」偏好二选一的内部门,没有画面;Quantity readable 自动使用",
  EasyAntdConfig: "antd 主题配置,陈列站 App 已全局挂载",
  EasyAntdProvider: "陈列站 App 已全局挂载",
  App: "antd App 原样再导出(供 App.useApp()),无自有界面",
  EasyAntdProviderZh: "语言预设 Provider,陈列站 App 已全局挂载",
  EasyAntdProviderEn: "语言预设 Provider,陈列站 App 已全局挂载",
  EnterpriseLoginController: "登录编排控制器:只调用登录适配器与跳转,画面即 EnterpriseCredentialLoginSurface",
  EnterpriseOidcCompleteController: "工作账号登录回调:只交换授权码并跳转,没有独立画面",
  EnterpriseOidcSilentCompleteController: "静默身份检查回调:在隐藏 iframe 中回传结果,没有可见画面",
  EnterpriseUpstreamHealthController: "系统服务轮询控制器:只做网络编排,画面即 EnterpriseUpstreamHealth",
  FakeClockProvider: "测试入口 @easy-enterprise/ui/testing:只供 Vitest,没有画面",
  PermissionTestProvider: "测试入口 @easy-enterprise/ui/testing:只供 Vitest,没有画面",
  TableWidthBudgetProvider: "列宽预算的全局默认值 Provider,没有画面;效果见服务端表格开发期提示",
  MotionEntryScope: "入场作用域 Provider,没有画面;效果见工作台模板换视图(StatGrid 不重放错峰)",
  SkeletonDelayProvider: "骨架缺省延迟的 Provider,没有画面;效果见骨架屏页「延迟」说明",
  FormGridScope: "栅格上下文 Provider,没有画面;效果见对齐巡检页「明细行」(RepeatableRows 放进 FormSection,行内 Field 不留空标签带)",
  ContentSizedScope: "按内容定宽的控件区 Provider,没有画面;FilterBar 控件行与 CardHeader 工具条自动开启,效果见筛选栏页的期间 / 选择框",
  WorkspaceOwnerScope: "工作区所有者作用域 Provider,没有画面;效果见紧凑外壳 / 无外框工作区页的嵌套演示",
  UiLocaleProvider: "应用级界面语言 Provider,没有画面;陈列站经 EasyAntdProvider 已挂载",
  ControlSizeBridgeProvider: "尺寸桥 Provider,没有画面;效果见筛选栏页里 antd 控件随 sm 变小",
  SizedControls: "尺寸桥的内部包装,没有画面;效果见筛选栏页",
  AntdControlSizeScope: "antd 尺寸作用域,EasyAntdConfig 已自动挂载,没有画面",
  LayerBoundary: "浮层边界,Portal / Dialog / SlideOver / PopoverSurface 已内置,没有画面",
  ControlSizeBoundary: "尺寸边界(回到应用级尺寸),浮层已内置,没有画面",
  NextEasyUIProvider: "Next 适配入口 @easy-enterprise/ui/next:陈列站是 Vite,不引 next;没有画面,行为见 next-router 行为测试",
  NextNavLink: "Next 导航链接 @easy-enterprise/ui/next:陈列站是 Vite,不引 next;没有画面,行为见 next-nav-link 行为测试",
  NextEasyAntdProvider: "Next 版 antd 环境 @easy-enterprise/ui/next/antd:陈列站是 Vite,经 EasyAntdProvider 已挂载;行为见 next-antd-provider 行为测试",
};

export function findGalleryPage(id: string): GalleryPage | undefined {
  return GALLERY_PAGES.find((page) => page.id === id);
}

/** 文档相对路径 / `#锚点` → GitHub 文档地址。 */
export function resolveDocUrl(doc: string): string {
  const path = doc.startsWith("#") ? `${DEFAULT_DOC_PATH}${doc}` : doc;
  return `${GITHUB_BLOB_BASE}${path}`;
}

/** 页面 id → GitHub 陈列页源码地址。 */
export function resolveSourceUrl(id: string): string {
  return `${GITHUB_BLOB_BASE}gallery/src/pages/${id}.tsx`;
}

/** 按导航分组顺序归组;缺省隐藏维护者页(`?dev=1` 时传 `includeMaintainer: true`),空组不返回。 */
export function galleryPagesByGroup(options?: { includeMaintainer?: boolean }): Array<{ group: GalleryGroup; pages: GalleryPage[] }> {
  const includeMaintainer = options?.includeMaintainer ?? false;
  return GALLERY_GROUPS.map((group) => ({
    group,
    pages: GALLERY_PAGES.filter((page) => page.group === group && (includeMaintainer || !page.maintainer)),
  })).filter((entry) => entry.pages.length > 0);
}
