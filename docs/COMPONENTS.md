# 组件参考

`@easy-enterprise/ui` 的组件、钩子与入口速查。页面怎么写见 [`UI-RULES.md`](../UI-RULES.md);令牌、尺寸表与组件契约见 [`DESIGN-SPEC.md`](./DESIGN-SPEC.md);安装、升级与 `@source` 见 [`DISTRIBUTION.md`](./DISTRIBUTION.md)。各入口的导出名以 `package.json` 的 `exports` 与 `api-surface.json` 为准。

分类:[通用](#通用) · [布局](#布局) · [导航](#导航) · [数据录入](#数据录入) · [数据展示](#数据展示) · [反馈](#反馈) · [其他](#其他) · [企业面](#企业面)

## 引入与通用约定

- **子路径引入**:新代码一律从最具体的子路径入口导入(`@easy-enterprise/ui/primitives/button`、`@easy-enterprise/ui/table`……)。**根入口**重新导出布局 / 外壳 / 企业面 / 数据 / 模板;`./antd` / `./table` / `./charts` 与重界面只走子路径。`easyui-codemod subpath-imports` 可批量改写。根 Provider 与基础钩子(`EasyUIProvider`、`MotionPolicy`、`UiLocaleProvider`、`useDefaultLabels`、`mergeLabels`、`ControlSizeProvider`……)在 `@easy-enterprise/ui/core`。
- **重界面只走各自子路径**,不在根入口与 `./primitives`:`DateCalendar` / `CalendarViewSwitch`(`./primitives/date-calendar`)、`ScheduleCalendar`(`./primitives/schedule-calendar`)、`RemoteScreen`(`./primitives/remote-screen`)、`SavedFilterBar` / `useSavedFilters`(`./primitives/saved-filters`)、`DesignerWorkspace`(`./primitives/designer-workspace`)、`VersionHistoryDrawer`(`./primitives/version-history-drawer`)、`CanvasZoomViewport` / `CanvasZoomBar` / `useCanvasZoom`(`./primitives/canvas-zoom`)、`FlowTreeCanvas`(`./flow-tree`)。文案目录从各组件子路径取:`DATE_CALENDAR_LABEL_CATALOG`(`./primitives/date-calendar`)、`ATTACHMENT_FIELD_LABEL_CATALOG`(`./primitives/attachment-field`)、`SAVED_FILTER_BAR_LABEL_CATALOG`(`./primitives/saved-filters`)、`DESIGNER_WORKSPACE_LABEL_CATALOG`(`./primitives/designer-workspace`)、`CANVAS_ZOOM_LABEL_CATALOG`(`./primitives/canvas-zoom`)、`FLOW_TREE_LABEL_CATALOG`(`./flow-tree`)。
- **antd 入口**:`./antd`、`./table`、`./enterprise-local-accounts`、`./enterprise-usage`、`./ai-assistant`、`./upload/preview`、`./watermark/react` 依赖 antd(可选 peer)。`./antd` 的深层子路径:`./antd/config`、`./antd/form-overlay`、`./antd/guide-tour`、`./antd/provider-en`、`./antd/provider-zh`、`./antd/theme`,以及单个控件的轻入口 `./antd/form-field`(`Form` / `FormField` / `withFormFieldDefaultSpan` / `useServerErrors`)、`./antd/field-input`(`FieldInput` / `FieldTextArea` / `FieldInputNumber`)、`./antd/field-select`、`./antd/field-date`(`FieldDatePicker` / `FieldRangePicker`)、`./antd/entity-picker`(`EntityPicker` / `PERSON_PICKER_DISPLAY` / `useEntitySearch`)、`./antd/period-picker`、`./antd/field-segmented`(`FieldSegmented`),以及纯数据的 `./antd/china-regions`(行政区划查询 `findChina*` / `listChina*` / `chinaRegionNames`,不加载 React 与 antd);其余从 `./antd` 取(它同名再导出上面全部)。只用一两个控件的模块从轻入口引入:宿主测试内联本包时,`./antd` 整桶约 330 个模块,轻入口 20–85 个。`./antd/config` 只导出 `EasyAntdConfig` / `EasyAntdThemeProps`(无语言包的 antd `ConfigProvider`):宿主只要主题与 `App.useApp()` 上下文、自己提供语言包时从它引入,不会把选择器、表单浮层等拉进首包。再导出 antd `App`(用于 `App.useApp()`)。点击水波纹全局关闭(`EASY_ANTD_WAVE`);缩放 / 滑入曲线对齐原生弹层。类型再导出(antd 原样,未加 `Antd` 前缀):`./antd` 的 `FormListOperation` / `FormProps` / `TextAreaRef` / `DefaultOptionType`;`./table` 的 `ColumnsType` / `ColumnType` / `ColumnGroupType` / `ExpandableConfig` / `TableProps`。
- **统一属性**:`testId` 写成 `data-test-id`,子部件为 `${testId}-<part>`;文案用 `labels?: Partial<Labels>` 逐键覆盖 + `locale?`(缺省跟随 `UiLocaleProvider`),缺省文案目录导出为 `*_LABEL_CATALOG`(zh-CN / en);`useDefaultLabels` 在目录与语言不变且 `labels` 浅相等时返回同一对象;`motion?` 单件覆盖动效档;带链接的组件接受 `RouterLinkBehavior`(`prefetch` / `scroll` / `replace` / `target` / `rel`)与 `renderLink`,原样转交宿主 Link。
- **尺寸词汇**:控件 `ControlSize` = `2xs | sm | md | lg`(高度见 DESIGN-SPEC §2.1,缺省读 `ControlSizeProvider`,没有则 `md`),`Field*` 适配件、`Toolbar`、`FilterBar`、`SegmentedToggle` 共用;`Button` / `ProgressBar` 为 `xs | sm | md | lg`;`ProgressList` / `DescriptionList` 为 `md | sm`;`TabList` 为 `sm | md`。色调词汇为状态词(`success` / `warning` / `danger` / `info` / `neutral` / `progress` / `muted` / `action`),进度与趋势类用 `success` / `danger`。
- **根 Provider**:应用根挂一次 `EasyUIProvider({ locale, router, clock, motionLevel, size, tableDefaults, skeletonDelayMs, appearance })`;Next 宿主用 `./next` 的 `NextEasyUIProvider`([NEXT.md](./NEXT.md);无 Server Component 读 `searchParams` 时开 `shallowQuery`)。用到 antd 的页面再包一次 `EasyAntdProvider`(见 [表格 · 宿主接线](#表格table));宿主内嵌自己的 antd `App`(如第三方规则编辑器)时 `EasyAntdConfig withApp` 提供 `App.useApp()` 上下文,不必再自建 `App`。`<Toaster />` 在根挂一次。

## 通用

### `Button` / `MenuButton` / `SplitButton`

何时使用:所有动作触发。

- **引入**:`./primitives/button`;菜单类在 `./primitives/action-menu`。
- **属性**:`variant`(`primary | ghost | ghost-danger | danger | secondary | outline | link`)、`size`(`xs | sm | md | lg`,缺省跟随 `ControlSizeProvider`)、`iconOnly`(方形图标钮,必须给 `aria-label`)、`inline`(只配 `variant="link"`:行内链接,无内边距、悬停只下划线、焦点环内缩,表格 / 卡片里可点的名称用它)、`busy`、`blockedReason` / `blockedToastVariant` / `onBlockedClick`、`href`(+ `target` / `rel` / `replace` / `prefetch` / `scroll`)、`testId`。
- **注意**:
  - `busy` = 这个控件的动作进行中,含用户点的刷新 / 重试(文案不变,转圈即信号;保留焦点,点击 / Enter / 表单隐式提交都被拦下);`loading` 只给容器(`DataTable` / `ChartCard` / `DataRegion`)的被动取数。
  - 显式 `aria-disabled` 与 `busy` 同一条拦截:保留焦点、点击无效、不转圈。
  - 给 `href` 渲染成链接(经 `RouterLink`,`ref` 转交到 `<a>`;禁用 / 进行中 / 受阻不导航)。宿主自建链接用 `buttonClasses()` 取同款类名。
  - `MenuButton` / `SplitButton` / `ActionMenu`:`items: ActionMenuItem[]`(`key` / `label` / `onSelect` / `href` / `danger` / `disabled` / `reason` / `hint` / `icon`;`permission` / `action` / `denied` 接权限守卫:无权限且有原因 = 置灰并说明,无原因 = 隐藏)。导航项(`href`)点击时 `onSelect` 收到点击事件(`(event?) => void`,无参回调仍可用)。

### `Icon`

- **引入**:`./icons`。
- **属性**:`glyph`(`IconGlyph`,字形来自 Lucide)、`size`(`14 | 16 | 20`,缺省 16)、`label`(给了才是 `role="img"`,否则对读屏隐藏)、`strokeWidth`、`testId`。

### `Card` 家族

何时使用:内容卡片;标题带、正文、页脚、网格。

- **引入**:`./primitives/card`、`./primitives/card-header`、`./primitives/card-body`、`./primitives/card-grid`。
- **`Card`**:`size`(`sm | md | lg`)、`flush`(贴边内容)、`tone`(`default | attention`,强调线)、`overflow`(`clip | hidden | visible`,缺省 `clip`,不是横向溢出的兜底)、`interactive`(悬停上浮)、`phoneSurface`(`card | plain`)、`as`。
- **`CardHeader`**:`title` / `titleAs` / `description` / `count` / `badge` / `icon` / `meta` / `toolbar`(常驻筛选 / 切换控件)/ `actions`(`{ key, label, onSelect?, href?, danger?, disabled?, variant? }[]`,折进「更多」;`variant: "outline"` = 白底描边的「新建」类主入口,缺省 `link`,同高)/ `empty` / `divider`。与 `Section` / `FormSection` 共用 `BlockHeader` 的规格。
- **`CardBody`**:`flush` / `scroll`;**`CardFooter`**:`align`(`start | between | end`);**`CardGrid`** + `CardGridItem`:`columns`(数字或响应式表)、`gap`(`md | lg`)。
- **`CardInset`**:贴边卡片(`Card flush`)里需要内边距的一块(`axes` 缺省 `"x"`);子孙按不贴边处理。不在贴边卡片里时只是普通 `div`。名值清单 / 表单用缺省 `CardBody`(已补水平内边距),贴边表格 / 列表用 `CardBody flush`;只有页签条时用 `TabList inset`。
- **整卡可点**,两种:
  - 整块包成链接:`StatCard` / `ListRow` 的 `href` / `onClick`(里面不能再放链接或按钮)。
  - 拉伸链接:`Card` 的 `href`(+ `renderLink`)/ `onClick`。标题渲染成链接(无 `href` 时是 `<button>`),`::after` 铺满整卡;`CardHeader toolbar` / `actions`、`CardFooter` 的可交互后代自动抬到拉伸层之上,正文里的操作包 `<CardAction>`(`as="span"` 可放进行内)。
- **注意**:
  - 可点的 Card 里必须有 `CardHeader` 或 `CardTitleLink`,否则没有点击目标(焦点环也不出现);标题不是 `CardHeader` 时写 `<h3><CardTitleLink>…</CardTitleLink></h3>`。
  - 截断在标题内层 span 上,链接本身不能 `overflow: hidden`(会裁掉 `::after`)。
  - `renderLink` 的参数 `CardLinkArgs`(`href` / `className` / `children` / `testId` + 链接行为字段):`className` 必须原样给到唯一的根 `<a>`。标题目标的 test id 是 `${testId}-link`。

### `Section` / `BlockHeader`

- **引入**:`./primitives/section`;`BlockHeader` 从 `./primitives` 取。
- **属性**:`title` / `description` / `index` / `badge`(只放状态或计数)/ `toolbar` / `actions` / `empty` / `flush` / `bodyFlush`。`BlockHeader` 是 `CardHeader` / `Section` / `FormSection` 共用的标题带(`size` / `divider` / `hasBody` / `titleAs`)。

### `Badge` / `StatusBadge`

何时使用:状态、计数、异常。类型、来源、角色这类属性用 `text-ink-soft` 文字,不用徽标。

- **引入**:`./primitives/badge`、`./primitives/status-badge`、`./primitives/active-badge`、`./primitives/freshness-badge`。
- **`Badge`**:`tone`(`BadgeTone`:`success | warning | danger | info | neutral | progress | muted | action`)。
- **`StatusBadge`**:`status` + `map={defineStatusMap({...})}`(一处定义文案与色调),或 `labels` + `kindOf`。内置状态词(approved / active / paid / archived …)渲染纯文字不画徽标;`registerStatusCatalog` 只能在模块作用域、首次渲染之前调用。
- **`ActiveBadge` / `EnabledBadge`**:启用 / 停用的纯文字,两者只是属性命名不同。**`FreshnessBadge`**:实时 / 缓存 / 过期 / 部分(`status` / `at` / `showAge`)。

### `TruncatedText`

- **引入**:`./primitives/truncated-text`。
- **属性**:`lines`(`1 | 2 | 3`)、`focusable`、`container`。
- **注意**:真被截断时浮层给全文(只在 hover / focus,`role="tooltip"`);被截断且可聚焦时是 `role="group"`(宿主传 `role` 优先);放进可交互父级里传 `focusable={false}`。

### `UrlText` / `UrlField`(地址)

- **引入**:`UrlText` 走 `./primitives/url-text`(在 `./primitives` 桶);`UrlField` 走 `./antd`。纯函数 `splitUrl(value, { base?, scheme? })`(按去首尾空白后的串拆)/ `isHttpUrl(value)` / `maskUserinfo(value)`(显示用,口令遮成 `***`)随 `UrlText` 导出。
- **`UrlText`**(只读):`value`(必填,原样显示,不规范化)、`base`(同源只显示路径,同一应用的一串地址 / 表格列用)、`scheme`(`auto` 缺省隐去 `https://`、`http://` 照显 / `always`)、`copyable`(尾随只图标的 `CopyButton`,复制完整原值)、`focusable` / `container`(同 `TruncatedText`)、`testId`(浮层 `-tooltip`,复制 `-copy`)。来源淡色、路径正文色;放不下时**先省略路径中段**(最后一段保留,查询串次之),认不出的串单行末尾省略;中段、来源收到底各留一个省略号宽,很长的最后一段也有省略号、不溢出。只有真被截断时可聚焦(`role="group"`,名字经 `aria-labelledby` 取隐藏全文)、出全文浮层。根 `inline-flex min-w-0 max-w-full`,永不撑出容器;截断时根带 `data-truncated`。值节点 `dir="ltr"`。读屏读完整原值(视觉段 `aria-hidden` + 隐藏全文);地址里的口令在显示 / 浮层 / 读屏里遮成 `user:***@`,复制仍是原值。`data-part="url-text"`。
- **`UrlField`**(表单控件,接 `FormField` / `Field`,缺省跨度 `full`):值是完整地址串,`onChange(value: string)`;未聚焦且有值时控件里显示来源 + 路径(输入框值仍是原串,显示态带 `title`),聚焦编辑原串;输入框是 `type="text"` + `inputMode="url"`(不用 `type="url"`:原生校验会静默拦下 antd 表单提交);`actions`(发送测试 / 自动发现…)排在**控件下方一行**,永不与输入框同排(按钮不写 `size`,跟随 Field,巡检 `control-height` 拿它与输入框比);`base` / `scheme` 同 `UrlText`;`placeholder` / `disabled` / `readOnly`(无边框,聚焦时显示完整原值)/ `maxLength` / `size` / `status` / `ref`(`FieldFocusHandle`)。`testId` 在 `<input>` 上,显示层 `-display`,动作行 `-actions`。校验留给宿主(`FormField rules`)。
- 库的企业面(登录与权限的 OIDC / EasyAuth 地址、钉钉渠道地址、用户目录地址、授权概览的地址事实)已改用同一套行为(原生版,不依赖 antd)。

### `PlateInput` / `FieldPlate`(车牌)

- **引入**:`PlateInput` / `FieldPlate` 走 `./antd`;纯规则走 `./plate`(不含 React):`plateText`(规范写法:NFKC、去空白与 `·` `・` `-` `.`、大写;空为 `""`)、`isPlate` / `plateInvalid`(空不算不合格)/ `plateProblem(value, message?)` / `plateRule(message?)`(antd 表单规则,缺省「车牌格式不正确」)/ `prefillPlate`(合格才带规范写法)/ `plateKey`(同车键,去 `/`,不足 7 字为 undefined)/ `isNewEnergyPlate` / `splitPlate`(省份 + 其余)/ `isPlateProvince` / `orderedProvinces(frequent?)`,常量 `PLATE_PROVINCES`、`DEFAULT_FREQUENT_PROVINCES`、`PLATE_MAX_LENGTH`(20)、`PLATE_MIN_LENGTH`(7)、`PLATE_REST_MAX`(7)、`PLATE_TRAILER_BODY_MAX`(5)、`PLATE_INVALID_MESSAGE`。共用用例 `./plate/cases.json`(`{ message, cases: [{ plate, valid, normalised }] }`,宿主后端可直接逐条跑)。
- **`PlateInput`**:外观是一个标准输入框;框内左侧紧凑的省份格(点开省份面板,常用在前,没选时显示「省」),其余在同一输入框里打。直接打 / 粘贴带省份的整串,开头的省份自动落进省份格;空输入框里退格清掉省份;新能源按位数自动认,挂车(`/` 或相连)写在同一串。值是规范写法(`onChange(value: string)`,组字中不回调;打字时即时把英文字母转大写(等长,光标不动),输入法组字中不处理、上屏后生效;所有编辑经同一入口按 `PLATE_REST_MAX`(主框)/ `PLATE_TRAILER_BODY_MAX`(挂车框)/ `maxLength` 检查,超限的一次编辑整次不收、保留原值,删短总是允许;失焦后显示规范写法);外部改值(如选司机带出车牌)即按新值重拆。`options`(候选,字符串):聚焦列出全部,打字后按规范写法筛(已选省份只留同省),↑ / ↓ / 回车选(不提交表单),Esc 关;`onSelect(value)`。`frequentProvinces`、`placeholder` / `disabled` / `readOnly`(无边框,省份格不可点)/ `maxLength`(含省份的整值上限,缺省 20,只能调低)/ `size`(含半高 2xs,与 `FieldInput` 同盒)/ `status` / `ref`(`FieldFocusHandle`)/ `labels`(`PLATE_INPUT_LABEL_CATALOG`)/ `locale`。值的规范写法只认 `./plate` 的 `plateText`(不接受宿主另给)。键盘:省份格可 Tab 到(回车 / 空格打开,焦点进面板),输入框里 Alt+↓ 打开;面板是 `listbox`,漫游焦点,方向键按排版移动、Home / End、回车选中,选中或 Esc 后焦点回到输入框,Tab 离开或输入框失焦即关闭;输入法组字中(含 Safari 上屏后 keyCode 229)的回车 / 方向键 / 退格不处理;`autoCapitalize="characters"`;触屏下省份格 ≥ 44px。`testId` 在 `<input>` 上;省份格 `-province`,省份面板 `-provinces`,每个省份 `-province-<字>`,候选浮层 `-options`,每条候选 `-option`。手机上省份面板同为锚定浮层。
- **`FieldPlate`**:同 `PlateInput`,在 `FormField` 里缺省跨度 1。

### 其他通用件

| 组件 | 引入 | 说明 |
| --- | --- | --- |
| `CodeBlock` | `./primitives/code-block`(在 `./primitives` 桶) | 只读等宽文本(curl 示例、一次性密钥):`code`、`overflow`(`wrap` 缺省,任意字符处换行 / `scroll` 保留原样的行横向滚动)、`maxHeight`(块内纵向滚动)、`copy`(`true` 或 `CopyButton` 属性:右上角仅图标复制)、`label`(可滚动时块可聚焦,给了即 `role="region"`)、`language`(只写 `data-language`,不高亮);`data-part="code-block"` / `code-block-pre`。宿主不再手写 `<pre className="font-mono …">` |
| `CopyButton` / `useCopyText` / `copyText` | `./primitives/copy-button`、`./primitives/use-copy-text`、`./primitives/copy-text`(三者均在 `./primitives` 桶) | `text`(字符串或异步函数)、`iconOnly`、`resetMs`、`onCopied`;复制失败时 `fallback` 弹手动复制对话框(`CopySelectDialog`,按需加载) |
| `UserAvatar` / `EntityAvatar` | `./primitives/avatar`、`./primitives/entity-avatar` | `size`(`UserAvatar` 含 `2xs` 24px 单字缩写,以及 `xs`、`sm`、`md`、`lg`);`EntityAvatar` 按名称哈希取固定 8 色(与主色无关);无头像图的文字圆圈为 `role="img"` + `aria-label={name}` |
| `PersonTag` / `PersonTagGroup` | `./primitives/person-tag`(在 `./primitives` 桶) | 24px 人员标签(`name` / `avatarUrl` / `status`,复用 `UserAvatar 2xs`、`TruncatedText` 与 `StatusBadge`);`PersonTagGroup` 多人换行列表,`max`(缺省 3,仅超 1 人不折)、`overflow`(`"popover"` 缺省浮层 / `"text"` 纯文字,供可点卡片内使用且隐藏人名对读屏可见),文案目录 `PERSON_TAG_LABEL_CATALOG` |
| `HighlightText` | `./primitives/highlight-text` | `text` / `query`(字符串或数组)/ `subject`(含拼音列)/ `caseSensitive`;命中段 `<mark data-part="hit">`,支持全角折叠、首字母、全拼;`EntityPicker`、`TreePicker`、`searchColumn` 文字单元格自动接入 |
| `Money` / `Quantity` / `Delta` | `./primitives/money`、`./primitives/quantity`、`./primitives/stat-card` | `Money`:`value` / `currency` / `compact` / `decimals` / `sign` / `fxNote` / `primary`(`"exact" \| "readable"`) / `readable`(`"below" \| "title" \| "inline"`,见表下);`Quantity`:`value` / `unit` / `decimals` / `weight` / `primary` / `readable`(吨 / 万吨换算,见 `Quantity readable`);`Delta`:增减**必须带基线** `caption`(「较上月」),`invert` 反色 |
| `StarRating` / `DiffRows` / `SourceLine` | `./primitives/star-rating` 等 | `StarRating` 展示(半星)或输入(`onChange`,必须给 `aria-label`);`DiffRows`:字段 / 原值 / 新值,`hideUnchanged` |
| `HoverCard` / `InfoTooltip` / `FieldHelp` | `./primitives/hover-card` 等 | `HoverCard`:`content` / `title` / `interactive` / `disabledReason`;内容为空时只渲染触发元素,不挂开合接线与浮层。`InfoTooltip` 与 `FieldHelp`(`Field` / `Checkbox` / `Switch` 的 `help` 同源)按披露模式:按钮带 `aria-expanded` / `aria-controls`(`${descriptionId}-panel`),浮层不是 `role="tooltip"`,说明正文由 `aria-describedby` 指向常驻 `hidden` 节点;测试按 `data-test-id="${testId}-content"` 取浮层 |

`Money readable`(0.105.0,「万/亿换算显示」;0.118.0 新增 `primary` 与 `readable="inline"`):在金额上配对显示万 / 亿量级与精确值(`formatReadableMoney`,`./format`;仅中文环境、绝对值 ≥ 1万)。`primary` 缺省 `"exact"`(主文精确值,次要为量级提示:1–100 万至多 1 位小数,100 万–1 亿取整万带千分位,1 亿以上至多 2 位小数,与金额按分不等时加「≈」,不带货币符号);`primary="readable"` 时主文按主值精度(万至多 1 位小数不补 `.0`,如 `1,250.5万`;亿至多 2 位小数,如 `1.25亿`;带货币符号、不加「≈」),次要文字为精确值。`readable`:`"below"` 用于单值处(详情字段、合计、小型表单表格),次要文字在主值下方一行小字弱化色,对齐跟随所在单元格(`data-part="money-readable"`);`"inline"` 用于宽行内槽,次要文字同基线紧跟主值之后,放不下时折到下方;`"title"` 用于长列表与指标卡主值,次要文字放进悬停 title(未传 `readable` 而传了 `primary="readable"` 时也按 `"title"` 处理);单价一律不用。读屏与拖选复制始终只取精确值一次(约数文本带 `aria-hidden="true"` 与 `select-none`)。指标卡(`StatCard`)配对写法:`value` 放 `<Money primary="readable" readable="title" />`,精确值放标题行右侧 `hint`(等宽数字,放不下时自动省略并悬停显示全文,不撑高卡片)。开了 `compact` 时不生效;不足 1万 时只显示精确值(不出空第二行)。这是账号偏好 `amountScale`(缺省开,「外观」页开关,见 [APPEARANCE.md](./APPEARANCE.md) §0):关掉后一律只显示精确值;`Money` 本身不读上下文(服务端组件可用),由 `AmountScaleGate` 按 `AmountScaleProvider` 二选一,没挂 Provider 时按开。表格里用 `moneyColumn` 的 `primary` / `readable`(单元格)与 `totalPrimary`(缺省跟随 `primary`)/ `totalReadable`(合计格)。提示判断按显示出来的金额(已按小数位舍入);`sign="always"` 时同样带 `+`。外观页的开关只在中文界面出现。

- 提示行 `money-readable` 固定常规字重(`font-normal`),外层加粗(`className="font-semibold"`、合计行)不传给它。
- `readable="below"` / `"inline"` 且有次要文字时,`testId` / `className` 落在外层 `data-part="money-group"` 上(同带 `fxNote` 时),不再在 `data-part="money"` 上。
- 账号关掉换算时,首屏在身份落定前按缺省(开)渲染,可能先闪一下提示再消失 —— 与行距偏好相同。
- `Money` 不传 `locale` 时提示跟随 `UiLocaleProvider`(英文界面只显示精确值;没挂时按中文);显式 `locale` 优先。偏好读写的轻量入口是 `./amount-scale`(`AmountScaleProvider` / `useAmountScale` / `AmountScaleGate`)。

`Quantity readable`(0.108.0,「重量换算显示」;0.118.0 新增 `primary` 与 `readable="inline"`):重量配对显示吨 / 万吨与精确值(`formatReadableWeight(value, { from })`,`./format`;仅中文环境)。**显示千克**:不足 1,000 kg 只显示精确值;`primary="exact"`(缺省)次要提示沿用旧精度(1–100 吨至多 2 位小数 `≈ 12.50 吨`,100 吨–1 万吨取整吨 `≈ 2,500 吨`,1 万吨以上万吨至多 2 位小数 `≈ 1.23 万吨`,与显示值按 3 位小数不等时加「≈ 」,负号在「≈」后);`primary="readable"` 时主文 ≥ 1 吨均保留至多 2 位小数(`1,200.50 吨`,不加「≈」),次要文字为精确值(含原单位,未传 `unit` 时默认补上 `weight`)。**显示吨**:只在 ≥ 1 万吨时换算(万吨至多 2 位小数),不重复换算。读屏与拖选复制始终只取精确值一次。
- 只改显示:输入、存储、排序、导出、复制都不变;是否换算按显示出来的数量(已按小数位舍入)判断。
- **按调用逐个开启**:`weight?: "kg" | "t"` 传**显示出来的**单位(千克合计显示成吨就传 `"t"`);不传 `weight`(件数、体积、里程、百分比)永远只显示精确值。`readable` 的 `"below"` / `"inline"` / `"title"` 放法、字重、`testId` / `className` 落在外层 `data-part="quantity-group"` 的规则与 `Money readable` 相同,次要行 `data-part="quantity-readable"`。
- 表格里用 `quantityColumn` 的 `weight`(定值或按行取,混合单位的列按行判断)、`primary` / `readable`(单元格)与 `totalPrimary`(缺省跟随 `primary`)/ `totalReadable`(合计格);合计只认定值的 `weight`。库默认不加,由宿主决定放法。
- 这是账号偏好 `weightScale`(缺省开,「外观」页「显示」卡片紧跟「万/亿换算显示」一行,与它各存各的,见 [APPEARANCE.md](./APPEARANCE.md) §0):关掉后一律只显示精确值;`Quantity` 本身不读上下文,由 `WeightScaleGate` 按 `WeightScaleProvider` 二选一,没挂 Provider 时按开。轻量入口 `./weight-scale`(`WeightScaleProvider` / `useWeightScale` / `WeightScaleGate`)。
- 万/亿与重量两项的开关判定与 Provider 共用 `display-scale` 一份实现(`DisplayScaleGate` / `DisplayScaleProvider`),各自只带自己的上下文。

## 布局

### `PageHeader`

- **引入**:`./primitives/page-header`。
- **属性**:`title` / `status`(状态徽标放这里)/ `titleExtra`(标题行末尾的属性文字)/ `dataAsOf` / `eyebrow` / `subtitle` / `actions` / `facts`(`DescriptionList`:页头内缺省 `layout="inline"` + `size="sm"`,名与值同为 13px 常规字重,不必再写这两个属性)/ `tabs`(分区页签)/ `views` / `sticky` / `bleed` / `density`(`regular | compact`)/ `spaced` / `back` / `renderLink`。
- **注意**:
  - `back={{ href, label, testId? }}` 在标题左边内联一个圆形返回钮(文案落 `aria-label` 与 `title`,不占独立一行);`renderLink` 可选,缺省普通 `<a>`;同一控件可单独用 `PageBackLink`。有 `back` 时 h1 `truncate`。
  - **`DataAsOf`**(`./primitives/data-as-of`):页头 `dataAsOf` 槽的数据时间。`at` 未到或无法解析时渲染隐形占位,页头高度不变;要显示数据时间的页面无条件写 `<DataAsOf at={maybe} />`,不要 `maybe ? <DataAsOf /> : null`。不用 hook,服务端可渲染;客户端处于 `AppClockProvider` 下时传 `clock={useAppClock()}`。
  - `actions` 里不放页签 / 切换 / 筛选控件。
  - `titleExtra`:分类 / 类型等短属性文字跟在标题与状态之后(同副标题字号、字色),放不下时整组落到标题下一行;不占一行 `subtitle`,不放按钮 / 页签 / 切换(lint `page-header-slots`)。

### 表单版面:`FormLayout` / `FormGrid` / `FormSection`

- **引入**:`./primitives/form-layout`、`./primitives/form-grid`。
- **`FormLayout`**:`labelPlacement` / `labelWidth` / `gap` / `footer`(吸底 `FormFooter`)。
- **`FormGrid`**:只有 `gap` / `className` / `style` / `testId`。列数由容器宽度与 `Field` 的 `span` / `minSpan` 决定,不要写 `columns` / `pack`。
- **`FormGridItem`**:栅格里非 Field 的子项(提示条、段内小标题、明细表)。`span` 同 Field(`1` / `2` / `"full"`,缺省 `"full"`),可选 `minSpan`。里面的 Field 不再是格子;要再排字段就嵌一个 `FormGrid`。
- **`FormulaRow`**(只从 `./primitives/formula-row` 引入,不进桶):`operators`(项间算子字形,个数 = 项数 − 1)、`children`(每项一个 `Field` / `FormField`)、`aria-label`(整组读屏名)、`testId`(算子 `${testId}-op-<n>`)。一张栅格:项等分、算子列窄,行轨道 = 标签 / 间距 / 控件 / 消息,各项经 subgrid 共享,算子与输入框同一条控件轨道,报错不推动邻项;栅格里整行,里面的字段不是格子、标签在上。
- **`FormSection`**:`title` / `description` / `actions` / `surface` / `collapsible` / `open` / `defaultOpen` / `onOpenChange`;段体与 FormGrid 同一套列线栅格(`FormGridFrame`),字段按 `span` 排。

### `SplitPane`

固定比例的主栏 + 侧栏;要拖动改尺寸用 `Splitter`(见[数据录入](#数据录入))。

- **引入**:`./primitives/split-pane`。
- **属性**:`side` / `main` / `sideWidth` / `sidePosition` / `mode`(`document`:主栏随页面滚动、侧栏吸顶,配 `useMainBand`)/ `sideStickyTop` / `height` / `stackBelow`(`ws-md | ws-lg`,窄屏堆叠)/ `gap`。

### 页面模板

- **引入**:`./templates`。
- **`ListPageTemplate`**:`header` / `notice` / `stats` / `views` / `filters` / `children` / `footer` / `framed` / `surface` / `stale`;手机自动把表面内的筛选并成一个「筛选」。
- **`DetailPageTemplate`**:`header` / `side` / `sideWidth` / `fill` / `width`。**`FormPageTemplate`**:`header` / `footer` / `notice` / `width`(缺省 `full`,0.70)/ `constrain` / `narrowReason`。
- **`SettingsPageTemplate`** + `SettingsGroup`:`nav` / `maxWidth`(缺省 `full`,0.70)/ `constrain` / `narrowReason` / `footer`(整页 SaveBar)/ `navLabel`。**`WorkbenchTemplate`**:`kpis` / `main` / `side` / `view` / `loading` / `skeleton` / `error`。
- 模板自带卡片 / 提示条之间的纵向间距,直接平铺,不再包 `ui-stack-*` 或手写 `mt-*`。

### 工作区、紧凑外壳与打印

- **`WorkspaceFrame kind="fill" | "print"`**(`./workspace`):无侧栏 / 顶栏的已认证页与打印纸面([WORKSPACE.md](./WORKSPACE.md))。
- **`CompactAppFrame` + `BottomTabBar`**(`./compact`):手机 H5 外壳([COMPACT.md](./COMPACT.md))。
- **`PrintDocument` / `PrintToolbar` / `useAutoPrint`**(`./print` + `print.css`):A4 纸面。`printWhenReady(sheet, signal)` 按纸面并入等待(同一纸面只弹一个打印框;单个调用方中止只退出自己,全部中止才不打印);必需部件(`data-print-required` / `data-print-blocked`)按整页查,`data-print-hide` 区域内的不拦;`waitForPrintable` 仍只查传入纸面。工具栏「加载中 / 未就绪」提示按纸面记。标 `data-print-blocked` 的部件立即拦下打印(`PrintBlockedError`)。
- 窄容器适配靠 `ws-*` 容器断点与 `CompactLayoutProvider` / `useCompactLayout()`,不靠视口媒体查询。宿主自拼 `<main>` 时抄 `APP_SHELL_MAIN_PADDING`;吸顶元素读 `--app-shell-main-pt`,出血读 `--app-shell-main-px` / `--app-shell-main-pb`。

### 竖向行距

整套只有一把竖向刻度,跟随「行距」偏好(`compact` / `cozy` / `comfortable`):`--ui-field-gap`(标签 → 控件)、`--ui-gap-sm`(同组更紧的行)、`--ui-gap-md`(字段之间)、`--ui-gap-lg`(卡片之间)、`--ui-section-gap`(`Section` 之间)。

| 写这个 | 替代 | 步长 |
| --- | --- | --- |
| `ui-stack` / `ui-stack-md` | `space-y-4` | `--ui-gap-md` |
| `ui-stack-sm` | `space-y-3` | `--ui-gap-sm` |
| `ui-stack-lg` | `space-y-5` / `space-y-6` | `--ui-gap-lg` |

- 竖向 flex 容器写 `gap-[var(--ui-gap-md,16px)]`;隔开表单行 / 卡片的 `mt` / `mb` 写 `mt-[var(--ui-gap-md,16px)]`。`FormGrid`、`Field`、`Dialog` 正文、`Section` 已接好,调用方什么都不传。
- 不写不存在的 `ui-*` / `eui-*` 类(`easy-ui/no-unknown-class`),不在 Field / 表单容器 / 模板区块上手写 `space-y` / `gap` / `mt` / `mb` / `py`(`easy-ui/no-adhoc-form-spacing`,见 DESIGN-SPEC §1.8a)。
- 刻度不管:`space-y-1` / `space-y-2`(排版)、所有横向间距、padding、控件高度与圆角、表格内部。

## 导航

### `AppShell` 与导航模型

何时使用:应用外壳。桌面侧栏(200px,可收起成 64px 窄轨,Ctrl+\ / ⌘\),手机一条 48px 顶栏 + 抽屉。

- **引入**:`./shell`(`AppShell`、`Sidebar`、`MobileNav`、`Topbar`、`NavIntentProvider`、`useNavIntent`、`NavigationProgress`)。
- **`AppShell` 属性**:`brand` / `renderActions(placement)`(`"sidebar" | "rail" | "topbar"`,同一时刻只为一个落点调用)/ `nav: { model, openPanelId, onOpenPanel, onBack, renderLink, pathKey }` / `labels` / `footer`(md+,排在 `<main>` 内容末尾)/ `drawerFooter`(手机,进抽屉)/ `pending`(导航等待,驱动顶边进度条与 `aria-busy`)/ `busy`(只挂 `aria-busy`)/ `mainOverlay` / `mainRef` / `contentTransition` / `testId`。`pending` / `busy` 只驱动进度条与 aria-busy;侧栏 / 手机顶栏 memo,宿主保持 brand、renderActions、nav 各字段身份稳定即可避免导航时重渲。`MobileNav`(`variant="bar" | "trigger"`)与侧栏共用同一份抽屉实现。
- **`NavModel`**:`groups: NavGroup[]`。`NavGroup { key, nodes, label?, divider?, testId? }`:有名字的分区用 `label`(小标题,`role="group"` + `aria-labelledby`,分隔线画在标题之上;窄轨里仍有 sr-only 标题),`divider` 只用于「同一类里再断一下」。`NavNode` = `{ kind: "link", link }` 或 `{ kind: "panel", panel }`;`NavLink { key, label, href, active, icon?, badge?, badgeLabel?, badgeMax?, testId? }`(number 型 `badge` 超过 `badgeMax`,缺省 99,显示「99+」,≤ 0 不画;读屏 `badgeLabel` 照写真实数字;`NavPanel` 同);`NavPanel`(下钻面板)的链接二选一:`items`(一列)或 `groups: NavPanelGroup[]`(`{ key, label, items }`,每节一个标题)。`navPanelLinks(panel)` 取全部链接,`findNavPanel(model, id)` 按 id 找。当前项统一用链接档 `bg-nav-active-soft text-nav-active`。
- **注意**:
  - `nav.pathKey` 只关抽屉:要让头像菜单 / 通知弹层随导航收起,宿主须把同一个真实 `pathname` 也传给 `EnterpriseTopbarActions`。
  - 页脚两个落点:md+ 用 `footer`,手机用 `drawerFooter`(加 `bare`,避免多一个 `contentinfo`;test id 变成 `…-inline`,便于分别断言)。
  - 手机判定:`useIsPhone()`(`PHONE_MEDIA_QUERY`,首帧恒为桌面形态,水合后才切,SSR 不闪);表格的卡片 / 表格切换与 `Card phoneSurface` 按容器宽度走 `useCompactLayout()`。

### 导航即时反馈:`useNavIntent` + `NavigationProgress`

App Router 的 `usePathname()` 在导航提交之后才翻页,远端访问时侧栏标记不跟手。`useNavIntent(pathname, options?)` 记下目标路径:`nav.path` 在路由提交前就能算选中态,`nav.pending` 驱动 `AppShell pending`,`nav.onIntent(href, fallbackHref?)` 记意图(第一参是应用内路径,第二参是卡住兜底整页加载用的浏览器地址;不给时用 `href`)。不要为此加 route 级 `loading.tsx` / `<Suspense>`。

```tsx
const pathname = usePathname();
const nav = useNavIntent(pathname);   // 选中态用 nav.path;身份刷新、请求、MobileNav pathKey 仍用真实 pathname
<NavIntentProvider onIntent={nav.onIntent} onPrefetch={(href) => router.prefetch(href)}>
  <AppShell nav={{ model, openPanelId, onOpenPanel, onBack, renderLink: renderNextNavLink, pathKey: pathname }} pending={nav.pending} …>…</AppShell>
</NavIntentProvider>
```

- **卡住兜底**:软导航超过 `NAV_INTENT_TIMEOUT_MS`(8 s)仍未落地,缺省 `window.location.assign` 整页加载 `fallbackHref ?? href`(`options.stuckFallback`:`"fullLoad"` | `"clear"`;`timeoutMs`;`assign`)。`onIntent(href, fallbackHref?)` 只能在**将要导航**的普通左键点击上调用(修饰键 / 中键 / `target=_blank` 不记),否则超时会错误地整页跳走。自己实现 `onIntent` 时须接第二参:只转发第一参会在 `basePath` 下把应用内路径交给 `location.assign`。
- `NavigationProgress` 迟到 `NAV_PROGRESS_DELAY_MS`(150 ms)才显形;`onPrefetch` 须幂等。
- 链接:Next 宿主用 `./next` 的 `renderNextNavLink`(链接自己接预取 + 意图);其它路由不传 `renderLink`(缺省 `NavIntentLink` = `RouterLink` + 意图通道)。自写 `renderLink` 时先取出非 DOM 字段,其余展开到 `<a>`(`data-nav-replace` / `data-nav-scroll` 在里面),`onNavigate(event)` 最先调,`isPlainNavClick` 判断是否由自己接管。抽屉 / 面板项在 `router.push` 之前先 `nav.onIntent(href)`。
- 未保存守卫由 `UnsavedChangesProvider`(挂在 `NavIntentProvider` 里面)自己拦下链接点击,确认后记意图再跳转,不用包链接。

### `TabList` / `TabPanel` / `TabSwitch`

- **引入**:`./primitives/tabs`、`./primitives/tab-switch`。
- **`TabList` 属性**:`idBase` / `tabs: TabDefinition[]`(`key` / `label` / `count` / `href` / `disabled` / `testId`)/ `activeKey` / `onSelect`(`(key: string) => unknown`;同步返回 `false` 时不进入待定态。Promise 返回 `false` 或被拒绝时撤销本次待定选中)/ `variant`(`underline | pill | plain`)/ `size`(`sm | md`)/ `overflow`(`scroll | menu`,溢出收进「+N」;`labels.moreTabsFailed?(count)` 可选,覆盖菜单分包失败文案,目录仍完整)/ `layout`(`start | fill`)/ `inset`(卡片顶部,下划线到卡片边)/ `anchor` / `bleed` / `trailing`(同行靠右的短切换)/ `ref`(指向 `role="tablist"` 元素)。
- **行为**:点选当帧乐观选中(样式 / ARIA / 指示条),宿主 `activeKey` 变化即让位,`NAV_INTENT_TIMEOUT_MS`(8 s)未变则弹回;`confirmLeave` 被「留下」时不先行选中;链接页签(含「+N」菜单)的点击被未保存守卫截下时,按这次点击的总结果:「留下」不选中,「离开」随即选中;Ctrl / ⌘ / Shift / Alt / 中键 / 非左键 / `target="_blank"` 不先行选中。宿主不要在 `onSelect` 里另设先行选中状态。页签条须作为面板的稳定兄弟挂载,不要放进按当前页签切换的子组件里。`overflow="menu"` 的「+N」菜单分包加载失败时触发器变为可点的重试入口。
- **`onTabIntent(key)`**:指针移入 / 聚焦到未选中页签时调一次(一次接触一次,须幂等),宿主在这里预取;`SegmentedToggle` 同一套规则。
- **`TabPanel`**:同 `idBase` 的页签有待定选择时面板代表所选页签(id / `aria-labelledby`)、`aria-busy`;150 ms 后顶边进度条(`${testId}-pending`,`data-part="tab-pending-bar"`)+ 调暗旧内容,秒切不显示。
- **`TabSwitch` + `TabSwitchPanel`**(`idBase` / `activeKey` / `order`):常驻页签正文,切换时新面板淡入(`order` 决定方向),不重挂子树,未选中 `hidden` + `inert`,`keepMounted` 为假时卸载。待定选择时同 `TabPanel`。页签切换一律用它,不要给面板配 `key` 重挂(`no-container-key-remount`)。

### `SegmentedToggle`

- **引入**:`./primitives/segmented-toggle`。
- **属性**:`value` / `options` / `onChange`(`(value: T) => unknown`;同 TabList `onSelect`)/ `aria-label`(必填)/ `size` / `block` / `disabled` / `idBase`(带了即 tablist,联动同名面板待定态)/ `motion`(navigation 类动效覆盖,与 TabList `motion` 同义;`FieldSegmented` 同样可传)。选中滑块滑动(同 TabList pill)。
- **注意**:点选后先显示所点项,`value` 变化或超时后以 `value` 为准;tablist 模式方向键从焦点所在选项出发。宿主不要在 `onChange` 里另设先行选中状态。

### `SectionNav` / `useScrollSpy`

何时使用:长设置页 / 长详情页的分节跳转 + 滚动高亮。

- **引入**:`./primitives`(`SectionNav`、`useScrollSpy`)。
- **`SectionNav` 属性**:`items: { id, label, key? }[]`(只列会渲染的分区,保持稳定引用)、`layout`(`auto | rail | pills`,紧凑版式是胶囊条)、`header`(吸顶页眉选择器,缺省 `PageHeader sticky`,`null` 不让开)、`onActiveChange`、`aria-label`。
- **注意**:
  - 每项是真锚点,当前项 `aria-current="location"`;当前项 = 跨过判定线(吸顶页眉下沿 + 16px)的最靠下分节;分节列末尾放 `<SectionNav.Tail />` 补足空白。
  - 放进 `SplitPane` 侧栏时侧栏吸顶,`layout="auto"` 跟分栏的 `stackBelow` 走;侧栏传 `sideStickyTop="var(--easy-section-nav-top, 0px)"`。
  - 自绘逐项卡片列用 `useScrollSpy({ ids, active, onActiveChange, activationRatio, header, judgeOnMount, motion })` → `{ active, jumpTo, scrollTo, metrics }`。

### `Breadcrumb`

- **引入**:`./antd`。
- **属性**:`items: { key, title, href?, textValue? }[]`。只用于 ≥ 3 层、需要跳回任意上级的深层级页面;普通详情页用 `PageHeader back`。链接走 `RouterLink`,手机上超过 4 层时中间层级收进「⋯」。

### `BottomTabBar` / `CompactAppFrame`

- **引入**:`./compact`。
- **属性**:`BottomTabBar`:`items: { key, href, label, icon?, badge? }[]` + `activeKey`;`CompactAppFrame`:`tabBar` / `maxWidth`。不自写 `fixed bottom-0` 导航;`BackToTop` / `FloatAction` 自动抬到底栏之上。

### 路由、地址栏与语言

- **引入**:`./router`、`./url`。库不 import 任何路由。
- **`EasyRouterProvider({ Link, navigate, useLocation })`** 注入宿主路由;`RouterLink` 与所有带 `href` 的组件走它。宿主 `Link` 适配器写成 `{ testId, ...props }` 透传;不要在适配器里一刀切 `prefetch = false`,在密集列表的链接上逐个传 `prefetch={false}`。
- **`NextEasyUIProvider` / `useNextEasyRouter`**(`./next`):`basePath` 用于浅跳转判断、`navigate` 交给 `fullLoad` 的当前路径(去掉 basePath,与 `usePathname()` 同一口径),以及整页加载目标补前缀;`navigate` 接受同源绝对地址(去掉源与 basePath 后按应用内地址处理,不在 basePath 之下则整页打开)。`shallowQuery` 缺省关;开启条件与浅跳转范围见 [NEXT.md](./NEXT.md)。
- **`useUrlState(schema)`** 读写地址栏参数(`urlParam` 声明;`mergeUrlState` / `parseUrlState` / `urlStateHref` 是纯函数);`localeHref` / `switchLocaleHref` / `stripLocale` / `createLocaleHref` 处理语言前缀。

## 数据录入

### `Field` 与原生控件

- **引入**:`./primitives/field`(`Field`、`Input`、`Textarea`、`Select`)、`./primitives/checkbox`、`./primitives/switch`、`./primitives/choice-list`、`./primitives/segmented-toggle`。
- **`Field` 属性**:`label` / `help`(? 按钮里的说明)/ `info` / `hint` / `description` / `warning` / `error` / `errorDisplay` / `required` / `htmlFor` / `labelPlacement` / `span` / `minSpan` / `size` / `labels` / `locale`。`locale` 决定 ? 按钮读屏名与必填读屏文字的中 / 英。
- **注意**:
  - `labelPlacement="hidden"`:标签只给读屏(仍关联控件、必填照样读出),用在表头已是标签的地方(表格单元格);容器可用 `FieldLabelPlacementProvider` 让区内 Field 一起换版式。
  - 自写控件接入 Field 连线:`useFieldControl` / `FieldControlProvider`(分组类控件登记 `labelable: false`,Field 把标签画成纯文字、名字只走 `aria-labelledby`)。
  - 同族控件:`Checkbox` / `Switch`(都有 `help`)、`ChoiceList`(单选行,`layout="grid" columns` / `variant="compact"` 无框单行 / `variant="button"`)、`SegmentedToggle`(见[导航](#segmentedtoggle))、`ToggleGrid`、`Stepper`;`FieldStack` / `FieldStackRow` 是表格单元格里上下叠放的两个半高小设置。`ControlText`(`./primitives/control-text`)是与控件同高、垂直居中的只读文字,文字起点对齐控件内文字(`size` 缺省跟随 Field / `ControlSizeProvider`,长文字在里面放 `<TruncatedText>`);可放进 `FormField` / `Field` 控件槽与 `Toolbar` 行。

### `FormField` 与 antd `Form`

何时使用:要校验的表单。值、规则、联动、服务端报错归 antd `Form`,标签 / 必填星号 / `help` / 错误文字归库的 `Field`。

- **引入**:`./antd`(`Form`、`FormField`、`FormFieldGroup`、`useServerErrors`、`useFormErrorSummary`;同时导出 `FormInstance` / `FormItemProps` / `FormListFieldData` / `FormListOperation` / `FormProps` / `FormRule` / `TextAreaRef` / `DefaultOptionType`)。
- **`FormField` 属性**:`name` / `rules` / `dependencies` / `label` / `help` / `messageLabel` / `span` / `hidden` 等;包任一 `Field*` 适配件。星号缺省由 `rules` 推出,显式 `required` 只是标记。
- **注意**:
  - `hidden`:只登记不渲染(无任何 DOM),取值进 `getFieldsValue` / `onFinish`。
  - 裸 antd 控件自动补错误态只限 Input 一族 / Select / AutoComplete / Cascader / TreeSelect / Mentions / DatePicker / TimePicker;其余用对应 Field*。
  - `FormFieldGroup`:一个标签管多个 `FormField`,`columns` 等分一行,成员错误按文档顺序显示在整组下面。
  - Form 无 `name` 时控件 id 拼唯一后缀;同页两张表单请给 `name`。校验文案随 `EasyAntdProvider` 语言(`FORM_VALIDATE_MESSAGES_CATALOG`)。
  - 服务端报错:`useServerErrors(form).setErrors(apiErrors)` 回填并聚焦第一个出错字段,返回 `unmatched`;`useFormErrorSummary(form)` 给 `FormErrorSummary`(列出各字段错误,含隐藏字段;不要再写 `scrollToFirstError`)。
  - 新表单不要手写校验状态(`useState` 存错误再传 `Field error`),也不要用带样式的 `Form.Item label / tooltip / extra`。

### `FormSlideOver` / `FormDialog` / `StepsForm`

- **引入**:`./antd`(`useFormOverlay` 在 `./antd/form-overlay`)。
- **`FormSlideOver` / `FormDialog` 属性**:`open` / `onClose` / `title` / `form` / `initialValues` / `onSubmit(values)` / `mode`(`create | edit | action`)/ `submitLabel` / `readOnly` / `dirty` / `closeGuard` / `submitDisabled` / `submitBlockedReason` / `footerStart` / `errorFor` / `fieldOf`。表单、底栏、关闭确认、保存中锁定、顶部与字段报错、成功提示都在里面,宿主只写字段与 `onSubmit`。
- **尺寸**:`FormSlideOver size`:`sm`(28rem)1 列、`md`(36rem)2 列、`lg`(42rem)约 3 列(正文出现常规滚动条时 2 列)、`xl`(46rem)3 列、`2xl`(60rem)4 列(带明细表);≤ 3 个短字段的动作用 `FormDialog`(`size` `sm | md`)。
- **`StepsForm`**:每步一个 antd Form(`<StepsForm.Step name title initialValues onFinish>`);「下一步」校验本步,最后「提交」再校验全部并以各步值的深合并调 `onFinish(values, { setErrors })`(服务端报错按字段所属步骤回填并跳到最靠前的出错步)。`current` / `defaultCurrent` / `onCurrentChange` / `orientation` / `footerPlacement` / `leave`。

### `FieldGroup`

边框相接的横排控件组(`Space.Compact`),如金额输入 + 币种下拉。

- **引入**:`./antd`。**属性**:`size` / `block` / `aria-label`。
- **注意**:放在一个 `FormField` / `Field` 里,第一个成员接 Field 连线(id、标签点击聚焦、错误态),其余成员不认领同一个 id;第一个成员须是 `Field*` 适配件(裸 antd 控件先 `withField(...)` 包一层);组的 `size` 优先于 Field 的 `size`。

### `Field*` 适配件

全部接入 `FormField`(id / aria / 错误态 / `size` / `testId` / `ref`),下拉 / 面板展开期间进 Esc 层栈。

- **共同规则**:`size` 为 `ControlSize`(经 `ANTD_CONTROL_SIZE` 映射成 antd 尺寸,`2xs` 半高);`disabled` 只在为 `true` 时下发,不写时跟随 antd `Form disabled`(`FormSlideOver` 保存中 / 只读即真正禁用);`withField(原 antd 控件)` 是接任意 antd 控件的逃生口(按 antd 自己的 `size`);`FormField` 里单行字段缺省占 1 列。
- **文本与数字**:`FieldInput`(含 `.Password` / `.Search`)、`FieldTextArea`(多行文本,缺省随内容撑高 2–8 行(`rows` 作下限),`autoSize={false}` 固定行数;给了 `maxLength` 缺省显示计数)、`FieldInputNumber`(`kind` 金额 / 数量 / 百分比预设)、`FieldTagInput`(`string[]`,回车 / 分隔符落成标签;`max` / `maxLength` / `suggestions` / `maxTagCount`)、`FieldAutoComplete`(自由输入建议,值是字符串;静态 `options` 缺省走 `matchesChineseQuery`,远程 `suggest(query, { signal })` 防抖并中止旧请求,输入法组字中不请求,上屏后请求一次)、`FieldMentions`(`@` 提及,值为带提及的原文字符串;`options` / `prefix` / `split` / `filterOption` / `onSearch` / `onSelect`,`labels` / `locale` 覆盖占位(`FIELD_MENTIONS_LABEL_CATALOG`);缺省过滤走中文匹配(同 `FieldSelect`),候选可带 `subject` 按拼音 / 首字母检索;`getMentions(text, { prefix, split })` 从原文取出提及;候选展开期间 Esc 先收候选)。
- **日期与时间**:`FieldDatePicker`、`FieldRangePicker`(`quickRanges` / `quickRangesPlacement` 快捷区间,预设 `DEFAULT_DATE_RANGE_PRESETS` / `FILTER_DATE_RANGE_PRESETS`)、`FieldTimePicker` / `FieldTimeRangePicker`(`format` 缺省 `"HH:mm"`,带秒 `"HH:mm:ss"`;`hourStep` / `secondStep` / `disabledTime`;区间另有 `order`,两端选好才回调、清空为 `null`,`testId` 落成 `-start` / `-end`)、`PeriodPicker`(统计周期:年 / 季 / 月 / 周 / 日期区间,值 `{ granularity, from, to }`,`granularities` / `max` / `disabledDate`;要选 ISO 周用它的 `granularities`)。公开的 `parseTimeString` / `toTimeString` 仍是单参数。类型 `FieldTimeFormat` / `FieldDisabledTimes` 从 `./antd` 导出。
- **选择类**:`FieldSelect`、`EntityPicker`、`TreePicker`、`FieldCascader`、`RegionCascader`、`FieldTransfer`、`FieldChoiceList`、`FieldSegmented`、`FieldSwitch`、`FieldCheckbox` / `FieldCheckboxGroup`(见下)。
- **其他**:`FieldSlider`、`FieldColorPicker`(`null` / `""` 是受控空,不传 `value` 才非受控)、`FieldFilePicker`、`AddressPicker`、`QrCode`、`Carousel`(切换时长跟随 MotionPolicy)、`BackToTop`(回顶时长跟随 MotionPolicy) / `FloatAction` / `GuideTour`。`FieldTimePicker` / `FieldColorPicker` / `TreePicker` / `FieldSlider` / `FieldTransfer` 的 `disabled` 只在 true 时下发。

**`FieldSelect`**

- props 是显式清单(`options` / `fieldNames` / `value` / `mode` / `labelInValue` / `showSearch` / `filterOption` / `loading` / `allowClear` / `maxTagCount` / `virtual` / `open` / `onChange(value, option, meta)` 等,完整清单见类型 `FieldSelectProps<V, O>`)。清单外的 antd 属性(`popupRender`、`variant`、`dropdownStyle`……)类型与运行时都不生效,改用 `withField(Select)`。包一层下拉时用 `FieldSelectProps` 类型。
- 库扩展:`createAction`(`{ label, onClick(query) }`,点击时传入搜索框文字;下拉开着时 Tab 到入口,不选中高亮项)、`parentValue` / `parentPlaceholder`(父值为空 → 禁用 + 占位「请先选择…」、不加载;父值换成另一个值 → 清空当前值并作废在途加载;从空变成有值不清,编辑表单可异步回填)、`autoSelect`、`readOnly`、`valueLabel`、`labels`(`FIELD_SELECT_LABEL_CATALOG`)。

**`EntityPicker`**:远程实体选择(值是 id)。`load(query, { signal })` / `getLabel` / `getSubject`(拼音)/ `renderOption(item, { query })` / `groupOf` / `selectedItems` / `resolveLabels` / `excludeIds` / `allowText` / `recent` / `parentValue` / `autoSelect` / `createAction`(同 FieldSelect,下拉底部「新建」入口);`multiple` 切多选;选项超过 100 条自动虚拟滚动。输入法组字中不搜,上屏后搜一次;宿主重渲染而输入不变时传给 antd 的 props 身份不变(`getLabel` / `getSubject` / `renderOption` / `groupOf` 请保持稳定)。手机多选首选它,不用 `FieldTransfer`。

**`TreePicker` / `RegionCascader` / `FieldCascader` / `FieldTransfer`**

- `TreePicker`:部门 / 地区树选,`data` 或 `load` + `getLabel` / `getChildren` / `getSubject`,`multiple` / `checkable`;有 `root` 时「全部」单选是 `null`、多选是 `[]`(选中根绝不展开成全部子节点 id)。`disabled` 只在 true 时下发。
- `RegionCascader`:省 → 市(`levels={3}` 再加区县,懒加载),值是 GB/T 2260 代码数组;直辖市 / 港澳台是单级地区(`isSingleLevelRegion`)。
- `FieldCascader`:通用级联,`options` / `loadData` / `showSearch`(`boolean | { filter, limit, render, sort }`,签名同 antd;为 true 时中文匹配路径标签或任一节点自身 `subject`,并高亮)/ `changeOnSelect` / `multiple` / `showCheckedStrategy`(`child` / `parent`,仅多选)/ `displayRender`(`labels: ReactNode[]`,节点参数可为空)/ `expandTrigger` / `fieldNames`;任一级节点带 `subject` 时按该节点自己的拼音 / 首字母 / 别名 / 编码匹配,不跨级拼接;单选值为路径数组、空为 `null`,多选为路径数组的数组;`value={null}` 即受控且为空。类型 `FieldCascaderSearch` / `FieldCascaderSubject` / `FieldCascaderDisplayOption` 从 `./antd` 导出。
- `FieldTransfer`:穿梭框(桌面;md 以下上下堆叠),值 = 已选 key 数组,搜索走 `matchesChineseQuery`;根是带名字的 `role="group"`。

**`FieldCheckbox` / `FieldFilePicker` / `AddressPicker`**

- `FieldCheckbox` 值在 `checked` 上,`FormField` 自动按 `checked` 注入,不要写 `valuePropName`;自写控件用 `withFormFieldValueProp(MyControl, "checked")`。`FieldCheckboxGroup` 值为 `string[]`(`options`、`layout`)。
- `FieldFilePicker`:单文件 `File | null`;`accept` / `maxBytes` 选择时校验(0 字节也拒绝),不合规的文件不写进表单,原因写成字段错误;`clearable`。
- `AddressPicker`:`mode`(`place | address | city`);`search` / `reverse` / `staticMap` 由宿主注入(库不读 token / 接口地址),选择器产生的坐标一律 WGS-84。

### `Tree`

直接摆在页面上的整棵树(权限、目录、分类);下拉里选节点用 `TreePicker`。

- **引入**:`./antd`。
- **属性**:`treeData` / `loadData` / `checkable` / `checkedKeys` / `checkStrictly` / `selectedKeys` / `selectable` / `multiple` / `expandedKeys` / `defaultExpandAll` / `filterValue` / `filterMode` / `getSubject` / `titleRender(node, title)` / `virtual` / `height` / `blockNode`(缺省整行可点)/ `showLine` / `showIcon` / `icon` / `switcherIcon` / `onRightClick` / `disabled`。类型 `TreeTitleRender` / `TreeFilterMode` / `TreeSubject` 从 `./antd` 导出。
- **注意**:`filterValue` 命中节点用 `HighlightText` 标出、祖先自动展开(拼音 / 首字母仅当 `getSubject` 返回拼音列时);缺省 `filterMode="highlight"` 不隐藏其余节点,`"hide"` 隐藏未命中节点并保留命中节点的祖先与子树;自定义标题需 `getSubject` 才能被检索;`hide` + `checkable` 时勾选按完整树传导;`titleRender` 可内联,换引用不重建树,第二个参数是已带高亮的默认标题。非受控 `defaultExpandAll` 随异步 `treeData` 重新展开,直到用户手动展开 / 折叠。`virtual` 缺省 `"auto"`,给了 `height` 且节点超过 `TREE_VIRTUAL_THRESHOLD`(200)才虚拟滚动;只转发上面列出的属性与 `aria-*` / `data-*`。

### `Splitter`

可拖动改尺寸的分栏(`SplitPane` 是不可拖动的固定比例版面)。

- **引入**:`./antd`。
- **属性**:`panels: { key, content, defaultSize, min, max, collapsible, resizable }[]` / `layout`(`horizontal | vertical`)/ `onResize` / `onResizeEnd` / `onCollapse` / `persistKey`(尺寸按比例存 localStorage,折叠状态不存)/ `labels`。
- **注意**:分隔条是 tab 停靠点(本件补 `tabIndex` 与 `aria-label`;`role="separator"`、`aria-orientation`、`aria-valuenow / min / max` 由 antd 分隔条提供;方向键 2%,Shift 10%,Home / End);父级须给确定高度。

### `ListPagination`

卡片列表 / 搜索结果等非表格列表的分页器,与表格同一套配置(页容量选择、「条/页」)。

- **引入**:`./antd`。**属性**:`page` / `pageSize` / `total` / `onChange(page, pageSize)` / `pageSizeOptions` / `size`(`"2xs"` 给分页器加 `easy-size-2xs` 根类)/ `hideOnSinglePage`(缺省真,一页放得下不渲染)/ `disabled`(根带 `aria-disabled` 与 `inert`)/ `showTotal`(`true` 显示「共 N 条」/ `N items`,或 `(total, range) => ReactNode`)/ `simple` / `showSizeChanger`(缺省 true)/ `showQuickJumper`(缺省 false)/ `labels` / `locale`。根为 `<nav>`,可访问名称取 `labels.navigation`(zh「分页」/ en `Pagination`)。`labels` 键:`pageSize`(与表格同源)/ `total` / `navigation` / `jumpTo` / `jumpPage` / `jumpConfirm` / `prevPage` / `nextPage` / `prev5` / `next5` / `prev3` / `next3` / `pageSizeSelect`。靠右放置。

### 筛选与检索

- **`FilterBar` / `FilterChip` / `FilterToggleChip` / `FilterMergeScope`**(`./primitives/filter-bar`):列表上方筛选行。`children`(控件)+ `chips: FilterBarChip[]`(`key` / `label` / `textValue?` / `onClear`;`label` 非字符串时须给 `textValue`)+ `trailing`(靠右操作)+ `onClearAll`;`size` 缺省 `sm`。`collapsible`:查询表单折叠(按容器宽度 1–4 列,`visibleCount` / `collapsed` / `defaultCollapsed` / `activeKeys`);`form`(antd `Form.useForm()` 实例)回车提交并出「查询」「重置」(`onReset`)。手机上紧凑 FilterBar 只留第一项,其余进「筛选」开关;`FilterMergeScope` 让一个列表表面只有一个「筛选」(`ListPageTemplate` 已内置)。
- **`ContentSizedScope` / `useContentSizedControls`**(`./primitives`):区内、且不在 Field / 表单栅格里的单选 `FieldSelect` 与单个 `PeriodPicker` 按最宽内容定宽。`FilterBar` 控件行与 `BlockHeader` / `CardHeader` 工具条已开启;宿主自排工具条根上包 `<ContentSizedScope value>`。
- **`Toolbar` / `ToolbarField` / `SearchInput`**:行内标签筛选行(`size` 缺省跟随上下文,`ref` 指向工具栏根 `div`)、带防抖的搜索框(`debounceMs` / `submitButton`)。
- **`SearchHistoryPopover` / `QueryInput` / `FacetPanel`**(`./search-ui`,客户端组件):检索工作台三件;同口径纯函数(`matchesChineseQuery` / `rankChineseHits` / `chineseHitRank` / `highlightRanges` / `filterFacetOptions` / `toggleFacetValue` / `applyFieldSuggestion`)在 `./search`。
  - `FacetPanel`:`groups: { key, label, options: { value, label, count, disabled? }[], selected, searchable?, collapseAfter?, loading? }[]` / `onChange(groupKey, selected)` / `onClearGroup` / `onClearAll` / `size` / `headingLevel`。已选项总是可见;选中值受控,与 `FilterBar chips` 从同一份状态派生。
  - `SearchHistoryPopover`:`load(cursor, { signal })` → `{ items: { id, summary, at }[], nextCursor }` / `onPick` / `trigger` / `repeatKey` / `resetKey`;只在打开时取数,关闭即中止在途请求。
  - `QueryInput`:检索式输入框,`value` / `onSubmit(text)` / `tokenize`(按区间着色)/ `fields`(字段建议)/ `helpContent` / `error: { message, range? }` / `expandable` / `busy`;检索语法留在宿主。
- **`RepeatableRows`**:可增删的条件行(筛选条件、规则编辑器),只用于**不绑 antd Form** 的轻量重复。`items` / `getKey` / `onChange` / `renderRow` / `createItem` / `min` / `max` / `columns` / `wrapAt` / `minRowWidth` / `layout` / `columnLabels` / `labelMode` / `rowMotion`。绑 antd Form 的明细行用 `EditableTable`。
  - `minRowWidth`(px):列有各自下限(`columns` 里 `minmax(Npx, …)`)、下限之和超过 `wrapAt` 档时用,宿主**只填各列下限之和**。本行**字段区**(行内排版已扣行尾删除位,卡片排版已扣卡片内边距与边框)窄于「它 + 列间距」时叠成单列,不论 `wrapAt` 档;不窄于时仍按 `wrapAt` 档。列间距由组件按真实计算样式(`gap-x-3`)× (列数 − 1) 补上,删除位 / 卡片内边距在量字段区时自然扣掉,宿主不用算也不依赖根字号。行内 / 卡片排版、`columns` / 等分、`renderRow` 都适用;`labelMode` 的 `first` / `narrow` 标签按叠成单列处理(可见)。首帧未量到(含服务端渲染)先按单列排,首次绘制前切换,不会先画出被裁的一行;缺省 = 只按 `wrapAt` 档,行为不变。字段区带 `data-min-stacked="true"` 表示正按 `minRowWidth` 叠着。
- **`SavedFilterBar` / `useSavedFilters` / `RemovablePill`**(`./primitives/saved-filters`):已保存搜索胶囊。`save(label, query, { collapsed })` 记下 FilterBar 收起状态,`placement="inline"`,服务端条目乐观更新与撤销,`scope` 变化撤掉撤销提示,`nameMaxLength`,`saveErrorMessage`;删除后焦点交给相邻胶囊。`RemovablePill`:`exiting` / `onExited` / `motion`(配合 `usePresenceList`,被删胶囊先收起淡出再移除;不传则行为不变)。

### 日期日历

- **引入**:`./primitives/date-calendar`、`./primitives/schedule-calendar`。
- **`DateCalendar`**:周 / 月骨架(`minDate` / `maxDate` / `isDisabled`);`viewSwitch={false}` 时把 `CalendarViewSwitch` 放进 `FilterBar trailing`。选中底色为 token 补间。
- **`ScheduleCalendar`**:在其上加事项 `{ id, start, end?, title, tone? }`。`start` / `end` 为 `YYYY-MM-DD`、墙上时间或带偏移的时刻(按 `timeZone` 归日);`end` 含当天;`maxEventsPerDay` / `onEventClick(event, date)` / `onRangeChange({ start, end, view })` / `renderEvent`。事项不是状态,只用 `tone` 圆点,不用徽标;紧凑布局缺省周议程。选中底色为 token 补间。

### 附件、图片与富文本

- **`AttachmentField`**(只从 `./primitives/attachment-field` 引入,不在 `./primitives` 与根入口;`ATTACHMENT_FIELD_LABEL_CATALOG` 从该子路径取):`items` / `onChange` / `onUpload(file, { signal, onProgress })` / `accept` / `maxBytes` / `maxCount` / `size` / `paste` / `uploadErrorMessage` / `id`。行内进度、取消、失败重试(失败行占名额);`paste`:字段有焦点时 Ctrl / ⌘+V 粘贴剪贴板文件,`paste={false}` 关闭;只读且无附件显示「无附件」。
- **上传与图片**(`./upload`,不牵连 antd;`./upload/preview` 含 antd):
  - `ProtectedImage` / `ImagePreview` / `ProtectedImageGallery`:`load(idOrSrc, signal)` 取鉴权图片的 Blob(请把 `signal` 传给 `fetch`),经 `DisplayUrlCache`(引用计数;`resolve` / `acquire` 的第三参数 `{ signal }`;`drop` / `clear` 中止在途取图;类型 `BlobLoader` / `DisplayUrlRequestOptions`)。
  - `ImageCropDialog`:`aspect`(`"16:9" | "4:3" | "1:1" | "free"` 或数字,给数组即出比例切换)、`cropShape`、`output`、`onCropped(blob)`。
  - `inspectFile`(accept / 大小校验,结果类型 `UploadRejection`)、`uploadChunked` / `uploadMultipart`、`createDisplayUrlCache` / `resolveStoredSrc`。
- **`RichMarkdownEditor`**(`./rich-text`,需 `@tiptap/*`):`value` / `onChange`(Markdown 字符串)/ `placeholder` / `disabled` / `readOnly` / `hiddenControls` / `height`(`auto | fill`)/ `minHeight` / `maxHeight` / `onUploadImage` / `allowedImageSchemes` / `resolveImageSrc(src, { signal? })` / `labels` / `locale` / `testId`。`testId` 写 `data-test-id` 属性,没有同名 prop;图片卸载或来源变化时中止 `signal`,可直接传给 `resolveStoredSrc` 或 `fetch`。

## 数据展示

### 表格(`./table`)

列表页需要的一切都在 `@easy-enterprise/ui/table`,主题在 `@easy-enterprise/ui/antd`(均为 antd 入口)。宿主页面**不自己接** antd `Table`、`ConfigProvider`、URL 查询状态或列约定,只提供路由、文案与行操作。

轻入口(`./table` 同名再导出):不加载 antd 与表格组件的 `./table/query`(查询状态的解析 / 序列化 / 合并与 `useTableQueryWith` / `useLocalTableQuery`)、`./table/value-columns`(`dateColumn` / `moneyColumn` / `quantityColumn` / `numericColumn` / `COLUMN_WIDTH`)、`./table/columns`(全部列预设、列装饰器 `searchColumn` / `filterColumn` / `sortColumn` / `withClientSort` / `withEllipsis`……与列宽工具;依赖 antd 的 `dateRangeColumn` / `entityColumn` 除外);以及只含两张表格的 `./table/data-table`(`DataTable` / `ClientTable` 与汇总行,不含 `EditableTable` / `DensityTable`);以及只含表格列缺省的 `./table/column-defaults`(`TableColumnDefaultsProvider` / `useTableColumnDefaults` 与 `ColumnState` / `ColumnStateStore` / `TableColumnDefaults` 类型,只依赖 React,0.96.1),宿主外壳挂 Provider、实现账号存储时从这里引入。API 层、列定义文件、列表页从它们引入,宿主测试不必为此加载整个表格桶。

| 组件 | 何时使用 |
| --- | --- |
| `DataTable` | 服务端分页 / 排序 / 筛选:`page: Page<T>` + `query: TableQuery`(或 `state` 直接交 `useAsyncData` 的结果),总是分页 |
| `ClientTable` | 本地数据:`rows`(或 `state`);本地分页缺省 `{ pageSize: 20, showSizeChanger: true }`,单页隐藏;`pagination={false}` 渲染全部行 |
| `DataTableShell` | 只要服务端分页边界、自己写 `columns` / `dataSource`(`pagination` / `onPageChange` / `onSortChange(sort)`(排序串或 `null`)) |
| `DensityTable` | 只需要 antd `Table` 本身(自带分页、展开、`components`):行高跟随密度偏好,`currentRowKey` 标当前行,`highlightRowKey` 行定位 |
| `TableCards` | 手机卡片形态,三张表在紧凑布局下自动切换;顶层行数 > `AUTO_VIRTUAL_ROWS` 时窗口渲染(滚动口 = 最近滚动祖先;打印整表挂出) |
| `EditableTable` | 表单里的明细表(见下) |

**共同属性**

- `testId`(必填)、`columns`、`rowKey`、`labels`、`locale`、`empty`(缺省 `EmptyState` + `labels.empty`,testId `${testId}-empty`)。
- **加载**:`DataTable` / `ClientTable` / `DataTableShell` 首次加载(无行)的 antd 遮罩按 `EasyUIProvider.skeletonDelayMs`(缺省 200ms,与 Skeleton / DataRegion 同源)延迟出现,宿主 `loading={{ delay }}` 优先;有行的刷新态(调暗 + 顶边进度条)不变。首次加载期间(含延迟内)隐藏 antd 缺省空态。
- `actions: { title, width?, render(row), testId? }`:固定右侧操作列,库不带行菜单;`width` 可写 `COLUMN_WIDTH.actions` 的档位名(`one` / `oneMenu` / `two` / `twoPlusMenu`)。`ClientTable` 与 `DataTable` 同形。
- `cellsVersion?: unknown`(`ClientTable` / `DataTable` / `TableCards`):渲染函数读了列身份之外的状态(ref、可变 store、只建一次的列里读到的权限 / 提交中)时交进来,一变手机卡片重画;`actions.items` / `actions.note` 自动计入。换了渲染函数(新列数组)的宿主不需要它。
- `rowSelection` / `density` / `expandable` / `summary`(汇总行用再导出的 `TableSummary` / `TableSummaryRow` / `TableSummaryCell`)/ `sticky` / `scroll` / `rowClassName` / `onRow` / `antdProps`。
- `rowHref(row)` + `onRowActivate(row, event)`:整行可点;带 `rowHref` 的行加 `aria-roledescription="链接"`,回车激活、空格不激活。
- `useRowPrefetch(prefetch)`(`./table`):悬停意图预取,返回值直接作 `onRow`(与整行激活属性自动合并)。指针 / 焦点停留满 `ROW_PREFETCH_DWELL_MS`(150 ms)才调 `prefetch(row)`,离开 / 失焦 / 换行即取消,整张表一个计时器;`onRow` 只随 `prefetch` 变(请传稳定函数),不给 `prefetch` 返回 `undefined`。预取只负责先取数据,新鲜期由宿主查询层决定。
- `highlightRowKey`(四张表格同名,含手机卡片):从详情逐条浏览回到列表时,把该行滚进视野(最近的滚动容器,表格自己的滚动区、树形已展开的子行都算)并闪一下底色(`data-row-locate`,`table.css`);行不在 DOM 里(翻页没翻到、父行没展开、虚拟表体滚出)不动,数据变了自动再试,找到后同一个 key 不重复滚动;减少动态时直接跳到该行、保持底色。命令式版本 `locateTableRow(root, key)` / `useRowLocate(ref, key, rows)` / `findTableRow` 同在 `./table`。
- 框选外轮廓(`./table`,0.88):`rangeSelectionEdges(isSelected, row, col)` 按同行相邻列 / 同列相邻行算该格哪几边是选区外沿(不在选区返回 `null`),`rangeSelectionCellProps(edges)` 转成 `onCell` 属性(`className: "easy-range-cell"` + `data-range-edges="top left …"`,内部格为空串,不在选区为 `{}`);常量 `RANGE_SELECTION_CELL_CLASS` / `RANGE_SELECTION_EDGES_ATTR`,类型 `RangeSelectionEdges` / `RangeSelectionCellProps`。颜色令牌 `--easy-range-selection`(缺省 `--amber`),样式见 DESIGN-SPEC「少用边框」。宿主只管选区状态与 `onCell`,不要手写 `outline` / `box-shadow`。
- `rowMotion`(`true` 或 `{ enter, exit, reorder, flash }`,缺省关;翻页 / 换筛选 / 加载中不播,跟随 `MotionPolicy`)、`sortable`、`virtual`、`columnSettings`(按需加载;加载期间入口可点,到达后打开)等列布局属性、`widthBudget`、`scrollShadow`、`hideEmptyFields`、`mobile`(只有 `"auto"` 与 `"table"`;宽处也要卡片用 `<CompactLayoutProvider compact>` 包住)。
- 排序状态(`ClientTable`、`TableCards`):`sort` / `defaultSort` / `onSortChange(TableSort | null)`,只支持单列,`null` = 未排序,`key` = 列的 `dataIndex`(没有时取列 `key`);`DataTable` 的排序只在 `query`(`setSort` / `apply({ sort })`,初始排序 `defaults.sort`)。
- `DensityTable` 直接给的只有 `columns` / `dataSource` / `rowKey` / `loading` / `pagination` / `onChange` / `locale` / `rowSelection` / `rowClassName` / `onRow` / `scroll` / `sticky` / `summary` / `expandable` / `virtual`(语义同 ClientTable,含自动虚拟;虚拟模式下行动画与展开动效关闭) / `density`(同 ClientTable:压过 `TableDensityProvider`;弹层 / 滑窗 / 嵌套表写 `"compact"`) / `expandToggleTestId`(作用于 EasyUI 箭头) / `currentRowKey` / `rowMotion` / `scrollShadow` / `testId`,其余(`bordered`、`title`、`components`、`showHeader`……)经 `antdProps`。`scroll` 缺省 `{ x: "max-content" }`(同 DataTable / ClientTable,窄容器里横向滚动)。有右固定列(含 `actionsColumn` 钉右的操作列;只有左固定列的表不变)且列宽合计(含实测操作列宽)超出容器时,同 DataTable / ClientTable 用 `useWidthBudget` + `tableScrollOf`:`scroll.x` 换成含固定列的总宽、根节点加 `.eui-table-overflow-x`,末列数据不被操作列盖住;放得下就不滚动;`widthBudget` 同 ClientTable(0.103.0)。两行单元格(名称 + 次行)用 `StackedCell`:次行不参与列宽。类型 `TableVirtual`(`true` / `{ height }` / `false`)与 `TableVirtualConfig` 从 `./table` 导出。

**约定,不是选项**

- **筛选 / 搜索 / 排序只在列头**,表头上方不放工具条;漏斗只在选择与默认值不同时点亮。表头第三次点击翻向(升 ↔ 降),不清空排序;要清空用受控 `sort={null}` 或卡片排序下拉的「未排序」。
- **状态在 URL**:`TableQueryConfig { keys, defaults, sortKeys, filterOptions, dateKeys }` 声明表自己的参数,地址栏其余参数(`?tab=`)不受影响;等于默认值的参数不进地址栏但照常发给后端;多选是重复参数,`toListParams()` 逗号拼接;排序是 `sort=<key>:<asc|desc>`(`parseSort` / `formatSort`)。`sortKeys` / `filterOptions` 白名单在请求前丢弃旧书签里的野值。
- **`config` 必须稳定**(模块常量或 `useMemo`),列也放进 `useMemo`:否则每次渲染重建列,打开的漏斗被关掉。
- **合计与分面随分页信封**:`Page.totals`(`{ [列 key]: "1234.50" | { CNY, USD } }`)让 `DataTable` 自己画合计行(格式同该列单元格,按币种分开不跨币种相加,宿主 `summary` 优先);`ClientTable` 只对列上 `aggregate: "sum"` 的列求和(十进制精确,`aggregateCurrency` 分币种);手机卡片显示一张「合计」卡。分页时合计分两行(手机两张卡):`Page.pageTotals`(本页的行之和,与 `totals` 同形态、同口径;服务端在一页放得下时不给)且 `total` 多于本页行数 →「本页合计」在上、「全部合计」在下;`ClientTable` 本地分页同样两行(本页 = antd 当前页的行之和)。一页放得下只一行「合计」。行名经 `labels.total` / `pageTotal` / `allTotal` 覆盖(行 `data-part="total-row"`,`data-total="page" | "all" | "only"`;本页那行的 test id 为 `<testId>-page-total-<列>`,手机卡 `<testId>-cards-page-totals`)。`Page.facets` + `facetOptions(facets, key)` 喂给 `filterColumn({ options })`。
- **页码**:`DataTable` 页码越界(书签 `?page=99`、删光末页)拉回末页之前显示加载态;`ClientTable` 的页码在列头筛选值变化、或新 `rows` 与旧 `rows` 没有共同 `rowKey` 时回到 1,同一批行(原地改、删、追加)保持页码并夹到末页。
- **合并单元格**:列上 `merge: true`(按 `dataIndex` 的值)或 `merge: (row) => 键`,相邻行同键合成一格;`mergeWithin: "<上级列 key>"` 只在上级列的合并范围内合并(客户 → 合同)。按屏幕顺序算(筛选、排序后,只在当前页内);空键(`null` / `undefined` / `""`)不合并;宿主 `onCell` 照常生效,宿主给了 `rowSpan` 以宿主为准;跨行的格子带 `data-merged="true"`。`DataTable` / `ClientTable` / `DensityTable` 支持(`DataTableShell` / `EditableTable` 不支持);虚拟滚动、可展开 / 树形、手机卡片、行拖拽生效时、非受控表头筛选 / 多列排序下不合并;有合并列的表格不自动虚拟、不做行动画。悬停合并格高亮它跨的所有行,点击只激活首行(antd 行为)。类型 `ColumnMerge` 从 `./table` 导出。
- **自动虚拟滚动**:`ClientTable pagination={false}` / `DataTableShell` 不分页 / `DensityTable pagination={false}` 时,行数超过 `AUTO_VIRTUAL_ROWS`(200)且没用挡住自动虚拟的属性、宿主又没给 `virtual`,就按 `virtual` 打开(填满父容器;父容器没有确定高度时表体 `VIRTUAL_FALLBACK_HEIGHT` = 480px)。`ClientTable` / `DataTableShell` 挡住它的是 `sortable` / `rowMotion` / `expandable` / `antdProps.components` / 宿主 `summary` / 按序号取 key 的函数 `rowKey`(`ClientTable` 另加合并列 `merge`);`DensityTable` 挡住它的是 `rowMotion` / `expandable` / `antdProps.components` / `summary` / 可拖宽列(`resizable`,含列组内) / 合并列(`merge`) / 函数 `rowKey`。`virtual={false}` 关闭,`virtual` / `{ height }` 强制打开;必须随页面增长的表(打印、整页截图、外层已有滚动容器)显式 `virtual={false}`。`DataTable` 总是分页,不自动。虚拟模式下行动画、表头测宽静默化、单元格悬停补 `title`、行拖拽排序不生效(与 `sortable` 同用开发期抛错),列宽按 `width` 定死,需要 `columns` 属性(JSX 子元素写列开发期抛错);手机卡片顶层行数超过 `AUTO_VIRTUAL_ROWS` 时窗口渲染(打印整表挂出;`sortable` 卡片列表不窗口渲染)。

**树形、展开与排序**

- `expandPlacement`:`"inline"`(缺省,箭头与首列内容同格)/ `"column"`(32px 窄箭头列;插列后 `Summary.Cell index` 按含箭头列计,列一律给 `key` 或 `dataIndex`)。
- 箭头只画在 `expandable.rowExpandable` 为真(或带 `children` / `expandedRowRender`)的行上;`expandable.toggleOnRowClick`(`true` 或 `(row) => boolean`)点行切换展开;`expandedRowRender` 的箭头同样画进首个数据格。`expandToggleTestId: (row) => string`(`ClientTable` / `DataTable` / `DensityTable`)把按行 `data-test-id` 交给 `TableExpandIcon`(默认箭头、展开列 / 明细行版式都带上,叶子行占位同样带上;`ClientTable` / `DataTable` / `TableCards` 的手机卡片开关同样带上;桌面表格上宿主自定义 `expandIcon` 不带(手机卡片开关照样带);`DensityTable` 没有卡片形态);自己拼 antd Table 时用 `withExpandToggleTestId(expandable, testIdOf)`。`TableExpandable` 没有 `columnTitle` / `columnWidth` / `fixed`。`DataTable` / `ClientTable` / `DataTableShell` / `DensityTable` 与 `TableCards` 树形已内置展开 / 收起动效(宿主直接传 `expandable`,无需额外钩子;行立即进出 DOM,遵循 `MotionPolicy` 与减少动态)。
- 行拖拽排序 `sortable`:`{ onReorder(fromKey, toKey, position), disabled?, disabledReason?, constrain? }`,最前注入 40px 拖柄列(`SORT_COLUMN_KEY`);键盘空格 / 回车拿起、↑↓ 移动、Esc 取消;紧凑版式换成上移 / 下移钮。表格不自己改顺序,宿主用 `reorderKeys(ids, fromKey, toKey)` 算新顺序;列排序生效时自动停用(切 `disabled` 开关,不要去掉 `sortable`)。

**列设置、密度与默认值**

- **列设置与列宽**:`useColumnSettings({ columns, columnStorageKey, testId })` 返回的 `trigger` 放进 `FilterBar trailing`,同一个返回值交给表格的 `columnSettings`;钉住 / `required` / 动作列、有筛选值的列不能隐藏。列上 `resizable: true` 出表头列宽拖柄(←/→ 16px,Shift 64px)。状态 `{ order, hidden, widths }` 按列 key 合并;非受控时给 `columnStorageKey`(带账号,如 `${accountId}:orders`)存 localStorage,存服务端用 `columnState` + `onColumnStateChange`(受控宿主请乐观更新)。
- **全应用列缺省(0.96)**:外壳挂 `<TableColumnDefaultsProvider resizable store={…} scope="web">`(从轻入口 `./table/column-defaults` 引入):三张表格每个叶子数据列都可拖宽(列 `resizable: false`、操作列、工具列、虚拟表除外),列状态读写宿主的 `ColumnStateStore`(`read` 同步读缓存、`write` 同步改缓存并在后台存服务端、空状态 = 删除、可选 `subscribe`);没写 `columnStorageKey` 的表按 `${scope}|${testId}` 自动存。受控 `columnState` 仍优先。几何要对齐的表写 `resizableColumns={false}`;双击拖柄恢复该列宽度,列设置的「恢复默认」恢复全部。
- **密度**:`TableDensityProvider({ value, onChange, saving })` 在外壳挂一次(行高是跨页面的账号偏好,套件不碰存储);`useTableDensity()`、`tableSizeOf(density)`;缺省与没挂 Provider 时都是 `DEFAULT_TABLE_DENSITY`(`"comfortable"`),`density` 属性压过上下文(对账矩阵这类必须固定一档的表;弹层 / 滑窗 / 嵌套表固定 `"compact"`,`ClientTable` / `DataTable` / `DensityTable` 都有)。设置页用 `EnterpriseAppearanceSettingsSurface`(`./enterprise`)读写同一份上下文,外观页 `visualTitle` 缺省「显示」(卡片里还有「万/亿换算显示」开关)。
- **默认值**:`TableDefaultsProvider`(或 `EasyUIProvider tableDefaults`)设 `ellipsisLines` / `emptyPlaceholder`(「—」)/ `hideEmptyFields`,单列 / 单表参数优先。

**人员与拼音检索**:内存列表用 `matchesChineseQuery(keyword, subject)`(`./search`,纯函数:NFKC 折叠全角,撇号 / 连字符走拼音通道,「wxm」「wangxiaoming」「小明」都命中王小明;类型 `PersonQuerySubject`)。`clientSearchColumn` 给 `subject` 映射即带 `onFilter`;关键词激活时文字单元格用 `HighlightText` 标出命中(含拼音命中);`withEllipsis` 可按任一顺序组合。

**列工厂**

- 表头:`searchColumn` / `controlledSearchColumn` / `filterColumn`(缺省多选,互斥范围写 `multiple: false`)/ `sortColumn`(服务端排序,翻向与表格级一致)/ `withClientSort` / `clientSearchColumn` / `clientQueryState` / `entityColumn`(实体选择筛选)/ `dateRangeColumn` / `withEllipsis`(真被截断时给全文浮层:纯文本悬停 / 触屏,不加 Tab 停顿,不挡行点击;富节点 `HoverCard`;不用原生 `title`)/ `facetOptions`。排序 key 三张表同一口径:`dataIndex` 优先(路径写法拼成 `a.b`),再列 `key`。
- 检索列三选一:有 `TableQuery` 的列表页 `searchColumn`;全量在内存 `clientSearchColumn`(宿主从 `onChange` 读关键词,或给 `subject` 由 antd 本地筛);没有查询信封却要服务端检索(滑窗里经受控 `pagination` 服务端分页的 `DensityTable`)用 `controlledSearchColumn(column, { param, value, onSearch })`:同一个漏斗,`value` 决定 `filteredValue` / 图标高亮 / 命中高亮,「搜索」/ 回车把去掉首尾空白的关键词、「重置」把空串交给 `onSearch`(宿主回第一页再取数),不经 antd 筛选通道(`onChange` 不再报这一列),与当前 `value` 相同的提交不调用、输入法组字中的回车不提交;改别的筛选时这一列的值不进 `DataTable` 的 `TableQuery` / URL、也不进 `ClientTable` 的 `onFilters`;回调用 `useCallback` 稳住;手机卡片(`ClientTable` / `DataTable` 卡片形态)的检索框提交同样交给 `onSearch`(列上的 `searchSubmit` 标记)。不要在表格上方另摆 `SearchInput`。
- `searchColumn({ suggest })` 的 `labels`(`SearchSuggestLabels`,缺省 `SEARCH_SUGGEST_LABEL_CATALOG`):完整自写该对象时 `search` 必填(输入框读屏名,无占位时用);`implied` 为多选时上级已勾、下级禁用的提示。
- 类型化预设:`dateColumn` / `moneyColumn` / `quantityColumn` / `numericColumn` / `metricColumn` / `statusColumn` / `personColumn` / `actionsColumn`:对齐、宽度(`COLUMN_WIDTH`)、格式、手机卡片(`mobile` 角色)都由预设统一。`actionsColumn` 的单元格带 `<div data-part="row-actions">`(`testId` 落在它上面),整块与表头居中;各行动作按列对齐:从右数第 k 个动作在各行同一列,列宽 = 本页该列最宽的动作,随列宽每表量一次(换页、增减行、动作变化、虚拟滚动后重算;虚拟滚动只加宽),`note` 不计入动作列宽;格子只由结构化动作画:`actionsColumn(col, { items: (row, index) => RowAction[], note? })` / `actions={{ title, items, note? }}`(库画 xs 文字链接,`danger` → `ghost-danger`,最多露出 `maxInline`(缺省 2,可写 3)个、其余进「⋯」;`items` 为空时显示 `note` 字符串,画成弱化的 `RowActionText`,test id `${testId}-note`)。列定义(第一个实参)没有 `render` / `dataIndex`,宿主不自画操作格。
  - `metricColumn` 的 `fitRows?: readonly T[]`:按这些行里最宽的一格(当前点 + 数字 + 单位 + 最优勾 + 单元格内边距,开细条时不小于轨道 64px + 内边距)定宽,只升不降(`width` / 缺省宽、表头需求、内容宽取最大);数字右对齐,放不下会向左溢出被裁成错数,所以带单位 / 当前点 / 最优勾、数值可能很大的列要传(全量行或含最大值的行)。只估数字主行,`meta="caption"` 说明行与宿主改写的 `--easy-metric-bar-width` 不计入(这些情况自己给 `width`)。不传只按表头定宽。
  - `RowActionText`(`./table`):操作列里代替按钮的非交互文字(「当前选用」`tone="default"`、「已停用」`tone="muted"`,`testId`);盒与 xs `Button` 同高同内边距同描边宽,不要自己写 `<span className="text-caption">`。不可聚焦、无角色。`wrap`:允许换成多行(窄列里的原因说明),每行右缘仍与按钮标签对齐。
  - `InlineEditCell`(`./table/inline-edit-cell`,不在 `./table` 里):只读表格里一格的就地编辑(值 + 行尾「修改」→ 原位输入框 +「保存」「取消」,行高不跳;Enter 存、Esc 只取消这一格、失焦不存;`onSave` reject 留在编辑态,错误挂在输入框上)。`label` = 格名(输入框读屏名、入口读屏名「修改<格名>」),`validate` / `errorText` / `maxLength` / `renderControl`,空值时 `labels={{ edit: "补填" }}`。一张表外包 `InlineEditScope`(同入口再导出):同一时间只有一格在编辑。只编辑一个文本值时用它,不要在格子里放 `Form` + 动作行、也不要为一个值弹对话框;整表编辑用 `EditableTable`。
- `withControls(column)` — 控件格(按钮组)不被表格裁剪;`actionsColumn` / `EditableTable` 已带。
- 按内容定宽 / 余量(`ClientTable` / `DataTable`,与 `EditableTable` 同一套词):列上 `fit?: boolean | { min?, max? }` = 列宽跟着**本页渲染出的行**里最宽的单元格文字(+ 单元格内边距),夹在 [max(`min`, 表头所需, 列最小宽 64px / 预设宽), `max` ?? `FIT_MAX_WIDTH`(320)];显式数字 `width` 优先、不量。`grow?: number` = 余量权重(列表表格缺省 0)。任一列写了 `fit` / `grow`,表格改按权重定宽(定宽布局,不再被 rc-table 的 `min-width: 100%` 按比例拉宽各列):各列取基础宽(数字 `width` > 量出的宽 > 列最小宽),容器多出的宽度只给 `grow > 0` 的列(数字宽 + `grow` 也算,如 `actionsColumn(col, { grow: 1 })` / `actions={{ …, grow: 1 }}`,按钮仍居中);**没有 `grow` 列时余量留在表格右侧空白**,各列保持自己的宽。容器放不下时,省略的 `fit` 列(`withEllipsis(col, { fit: { max } })`)先往下限收窄(省略 + 悬停全文),再不够才横向滚动;别的列不收。行变了(刷新、翻页、排序、展开子行 / 本地筛选使表体行增减)、行高档位 / `cellPaddingInline` 变了、表格从隐藏变为显示、字体加载完时重量(布局阶段、首帧绘制前;一次重排;量值没变不重渲染);变窄不超过 8px 不收。量的是格内文字与 `svg` / `img` 图标的单行宽(含前导的展开箭头 / 树缩进 / 图标与末尾的外链图标)+ 包装与格的内边距和边框;量时格内强制不折行、起始对齐(含 flex `justify-content`)。`flex` 里会被压缩的兄弟元素不保证量全,这种格给 `fit.min` 或数字宽;只支持从左到右排版(RTL 不支持)。按内容定宽在列状态之后算:列设置里隐藏的列不计;用户拖过列宽后整张表按用户列宽(不再按内容定宽);拖宽下限仍是列自己的 `minWidth` / 预设宽。放得下时按真实容量判断(不留死区),最后一个 `grow` 列不写宽、表格正好撑满。虚拟滚动(含 `ClientTable` 不分页超过 200 行时的自动虚拟)只量视口里渲染出的行,滚进视口的新行不重量;没有 `grow` 列时 antd 虚拟表会把余量按比例摊给各列(虚拟表请给一列 `grow`)。没写宽也没写 `fit` / `grow` 的列在这种表格里停在最小宽,要伸展就给 `grow`。手机卡片不适用;`DataTableShell` / `DensityTable` 不支持。长文本名称列:`withEllipsis(col, { fit: { max: 220 } })`(不写数字宽,钳位宽跟随实际列宽);传数字的写法不变。
- 列工厂参数与本列查询切片不变时复用同一份表头部件,但仍应把列放在 `useMemo` 里;表头检索框与建议框带 `aria-label`。

**`EditableTable`**:表单里的明细表,行值在 `Form.List name` 里。

- 列上 `editor: (field, index) => <FormField name={[field.name, key]}><FieldInput /></FormField>`(单元格里 Field 自动 `labelPlacement="hidden"`),不给 `editor` 是只读列(`render(value, row, index)`);`mode`(`cell | row`,`row` 一次编辑一行、保存只校验这一行)、`newRow()` / `max` / `minRows` / `removeConfirm` / `sortable`。
- 表格上方 `FormErrorSummary` 汇总提交时的各行错误(`errorSummary={false}` 去掉);手机卡片显示值,「编辑」打开这一行的编辑面板。
- 行身份是 `Form.List` 的 `key`;列请定义在组件外或记忆化;约 200 行 × 5 列以内输入流畅。绑 antd Form 的明细行一律用它。
- 混合列(同一列有的行是控件、有的行是固定文字):编辑器对固定文字的行返回 `<ControlText>`,与同列控件同高、文字起点对齐;不要为此把整列设成 `cell: "display"`。
- 表格式编辑 `variant="sheet"`:网格线、无边框控件(焦点 / 错误画在格上)、行高 = 控件高、表头吸顶、行动作悬停显示、添加是末尾一条安静的行;↑↓ 换到上 / 下一行同一列,输入框里回车下移,展开的下拉里 Esc 只收起下拉;从 Excel 粘贴多格向右向下填(行不够加到 `max`)。列 `paste(text, row, { index, form })` 把一格文字换成值,返回 `PASTE_REJECT` 拒收(保留原值、格上「无匹配选项」),或 `pasteResult(value, patch)` 连同这一行的联动字段一起写(粘贴不经编辑器 `onChange`);缺省数字类解析数字、`text` / `code` 取文字,选项类列一律拒收 —— 选项列请给 `paste` 按名字找选项。
- 分组合计 `summary={{ groupBy, label, cells, total }}`:每段连续同组的行后一条只读合计行,多于一组(或没给 `groupBy`)时末尾总计行;不能拖、方向键跳过、手机卡片不显示。列 `repeat: false`:与上一行(同组)值相同时平时留空,悬停 / 焦点在行内时显示。
- 插入:`insertBelow`(`true` 或按钮文字)在行上加「在下方插入」,`newRow(anchor)` 拿到锚点行 / 分组键,新行留在同一组;宿主自己的入口在编辑器 / `render` 里用 `useEditableTableActions().insertBelow(index, values)`。
- 列宽:按值类型 `kind` 定宽(`money` / `quantity` / `date` / `code` / `select` 等定宽,`picker` / `text` 弹性、均分余量)。`fit?: boolean | { min?, max? }`:按格里实际显示的内容定宽 —— 下拉 / 选择器取已选值与选项里最宽的一项(`FieldSelect` / `EntityPicker` 报给表格,自写控件用 `useReportContentTexts`),输入框取值,只读 / 显示格取渲染出的文字;夹在 [max(`min` ?? 值类型下限 / 定宽, 表头所需), `max` ?? `FIT_MAX_WIDTH`(320)];显式 `width` 优先。`grow?: number`:余量权重,缺省弹性类型 1、定宽类型 0,`grow: 0` 让弹性列停在下限 / 量出的宽。任一列写了 `fit` / `grow` 才按权重分(最后一个可伸展列吸收剩余宽度,不横向滚动、右侧不留白);放不下时各列停在基础宽、横向滚动。首帧绘制前量好,行 / 选项变化重量,变窄超过几像素且焦点不在这一列才收窄。计算与列表表格共用(`width-budget` 的 `weightedSizesOfSpecs`),但 `EditableTable` 放不下时不收窄。

**宿主接线**

1. `globals.css`,顺序固定:`@import "@easy-enterprise/ui/layers.css";`(第一行,声明含 `antd` 的层序)→ `@import "tailwindcss";` → `@source "../node_modules/@easy-enterprise/ui/src";`(路径随宿主目录而定,见 DISTRIBUTION)→ `@import "@easy-enterprise/ui/theme.css";` → `@import "@easy-enterprise/ui/table.css";` → 宿主覆盖。
2. 应用内容外挂一次 `<EasyAntdProvider locale={locale === "en" ? "en" : "zh-CN"}>`(`createEasyAntdTheme` 调几何);**不要嵌套第二个 `cssVar` 的 `ConfigProvider`**,页面级主题走 `token` / `components`;只要单语言包时按 `provider-zh` / `provider-en` 分包动态引入。点击水波纹全局关闭(`EASY_ANTD_WAVE`);缩放 / 滑入曲线对齐原生弹层;自建 `ConfigProvider` 传 `wave={EASY_ANTD_WAVE}`。宿主内嵌自己的 antd `App`(如第三方规则编辑器)时 `EasyAntdConfig withApp` 提供 `App.useApp()` 上下文,不必再自建 `App`。`button`(`EasyAntdConfig` / `EasyAntdProvider*`,与 antd `ConfigProvider button` 同形):`autoInsertSpace` 缺省保持 antd 原生(两个汉字之间插空格「确 定」);传 `{ autoInsertSpace: false }` 与原生 `Button` 一致,不要为这一个开关再嵌 antd `ConfigProvider`。
3. 路由适配:库不 import 路由,URL 钩子接 `TableHistory { pathname, search, replace }`。Next 下用 `useRouterHistory().replace(href)` 写回(配合 `shallowQuery`,见 [NEXT.md](./NEXT.md)),不要 `router.replace(href, { scroll: false })`:
   ```tsx
   "use client";
   import { useTableQueryWith, type TableQueryConfig, type TableQuery } from "@easy-enterprise/ui/table";

   export function useHostTableQuery(config: TableQueryConfig): TableQuery {
     return useTableQueryWith(config);
   }
   ```
   省略 `history` 时钩子自己走 `useRouterHistory()`。没有地址栏的内存表用 `useLocalTableQuery(config)`。
4. 页面:`columns` 在 `useMemo(…, [table])` 里用 `searchColumn(col, { param, query: table.query, labels })` / `filterColumn` / `sortColumn` 构造;`<DataTable testId rowKey columns page={page} query={table} labels actions />`。

### 详情与指标

- **`DescriptionList`**(`./primitives/description-list`):详情页名值清单(`<dl>`)。
  - 属性:`items: { key, label, value, span?, emphasize?, hideOnPhone? }[]` 或 `sections`;`layout`(`horizontal` 缺省,`grid | stack | inline | pairs`;放进 `PageHeader facts` 时缺省 `inline`)、`size`(`md | sm`;页头 `facts` 里缺省 `sm`,名 / 值同为 13px 常规字重,页头之外名 caption、值 body 不变)、`variant="bordered"`(规格表)、`divided`(plain 的行间发丝线,多列每行分隔,首末不画;bordered / inline / pairs 忽略)、`surface="inset"`、`title` / `headingLevel`、`columns`、`fallback`。
  - 空值(`null` / `undefined` / `""`)占位跟随 `TableDefaultsProvider` 的 `emptyPlaceholder`,`0` / `false` 算值。名列宽在清单或祖先上设 `--description-label-width`(缺省 8rem)。不自拼 `<dl>` / 两列表格。
- **`FactGrid`**(`./primitives/fact-grid`):卡片里固定多列的「名上值下」数字事实(`items` / `columns` 缺省 2,3 / 4 列手机退回 2;`span="full"` / `emphasize`;空值跟随 `TableDefaultsProvider`)。KPI 卡仍用 `StatCard` + `StatGrid`。
- **`TileGrid` / `Tile`**(`./primitives/tile-grid`,0.104):一排小块(材料清单、环节状态、小指标),**同一行的块同高**。`TileGrid` 是 CSS 网格:按 `minTileWidth`(缺省 `10rem`)`auto-fit` 分列、放不下换行,列缝行缝 `--ui-gap-lg`,同行块拉伸等高;行与行之间不强求等高。`Tile` 固定三格 —— `title` / `status` / `action`(`data-part` 为 `tile-title` / `tile-status` / `tile-action`),缺省的 `status` / `action` 也照样留一行高,没有动作的块不比有动作的块矮;认 `subgrid` 的浏览器里三格是网格行轨道,标题折行时同行其他块的状态格、动作格仍在同一水平线,不认的退回纵向弹性排列(块仍同高、动作格贴底)。三格最小高度与行高都取紧凑行高 `--ui-compact-row-h`(1.5rem = 24px = xs 行内链接按钮盒高 = `CONTROL.heightXS`,`COMPACT_ROW_PX`,不随密度档变;xs 按钮与 `RowActionText` 的盒高也读它):文字、`Badge`(盒高 20px,居中)与 xs 链接按钮同一基线。根 `role="list"`、块 `role="listitem"`。通用件,不带业务变体;内容由宿主放进三格。几何审计 `tile-grid-equal-height` 自动找每个 `data-part="tile-grid"`,量同行块高差(≤ 1px),含窄屏换行后各行,不用登记。
- **`StatCard` / `StatGrid` / `Sparkline` / `MetricValue`**:
  - `StatCard`:独立 KPI 卡(`label` / `value` / `format` / `unit` / `delta` / `trend` + `trendTone` / `progress` / `href` / `onClick` / `loading`);`tone`(`default | attention | positive`)是强调线。
  - `Sparkline`:`values`(`null` 为缺口)/ `domain` / `tone`(`neutral | success | danger | accent`,`trendTone` 同)/ `area`。
  - `MetricValue`:同一指标在多个对象间比较的数字 + 可选细条 + 样本量 `n` 与日期(`format` / `sense` / `bar` / `thresholds` / `best` / `sample` / `asOf`);表格里用 `metricColumn`。
- **`ProgressBar` / `StackBar` / `ProgressList`**:
  - `ProgressBar`:`value` / `max` / `tone`(`neutral | success | warning | danger | accent`)/ `segments` / `markers` / `size`(`xs | sm | md | lg`,轨道 2 / 4 / 6 / 8px,缺省 `lg`)/ `completeTone` / `valueLabel` / `showPercent`(数值槽显示向下取整的百分比;`formatProgressPercent` 可自用)/ `indeterminate`(进度未知:游动条、无 `aria-valuenow`;可带 `value` 画已填部分)/ `active`(运行中:已填部分扫淡色光带)/ `tween`(`"state"` 缺省短缓出;`"stream"` 线性约 0.9 s,给 1–2 s 轮询来的进度);首次生长后数值变化按 state 档补间 transform;系统减少动态 / 级别 `none` 时静态(游动条退为静态三分之一条)。`StackBar` 是纯分段版。
  - `ProgressList`:多阶段进度,一项一行。`items: { key, label, done, total, indeterminate?, segments?, rate?, etaSeconds?, status?, reason?, hint?, action? }[]` + `summary`(总体行)/ `size`(`md` 轨道 6px,缺省;`sm` 轨道 2px,给侧栏 / 表格展开行)。`valueDisplay="percent"` 数值槽只显示百分比;`tween="stream"` 给轮询数据;`animateRunning`(缺省开)运行中且进度已知的行扫柔光;总数未知且运行中(或 `indeterminate`)的行画游动条。每行是 `progressbar`;容器宽 ≥ 42rem 时各行按子网格列对齐。
- **`Timeline` / `Stepper` / `List` / `ListRow`**:`Timeline`:`variant`(`activity | steps`)、`items: TimelineItem[]`(`key` / `at?` / `title` / `description?` / `actor?` / `tone?` / `state?` / `href?`,可带链接行为字段)、`groupByDay`;`Stepper`:步骤指示,`size="md" | "sm"`(`sm` = 20px 标记 + `text-label` 常规字重标题 + `text-caption` 说明,嵌在详情滑窗 / 卡片里的紧凑流程线;横纵向同字号);`List` + `ListRow`:`leading` / `title` / `meta` / `trailing` / `trailingMeta` / `href` / `onClick` / `below` / `actions`(`RowAction[]`:xs 文字链接,没有 `variant`,在共享列宽里居中)。标题首行与 `trailing` 首行盒高都 = 标题行高:放 xs / sm 按钮 / 链接不撑高行(巡检 `list-row-height`:全页同尺寸档的单行行等高,并排列表逐行对齐)。
- **折叠步骤**(`Timeline variant="steps"` 的 `fold` 模式,不另起组件):长流程链 / 并行在办 / 按车明细都用它,订单进度、跟进看板、台账一票流程共用。
  - 每步 `state`:`done` ✓ / `current` ●(可多个,并行各占一行;开 `fold` 且 ≥ 2 个在办时顶部「当前 N 个环节在办理」)/ `blocked` ✕ / `upcoming` ○ / `skipped`(开 `fold` 时不显示、不计数)。`current` / `blocked` 步在标题下画子状态行:`status`(短句)+ `action`(动作槽);责任角色仍放 `actor`。
  - `fold`:`true` = 按**容器**宽度(ResizeObserver)取可见步数:≤ 30rem(sm 侧滑)5 步,更宽 7 步,手机视口(< 40rem)3 步;`{ budget }` 固定。当前 / 受阻永不折叠;保留第一个在办之后的下一步与最后完成的一步;先折最早完成的,再折远处未开始的;总步数 ≤ 预算 + 1 不折。折叠行「已完成 N 步 · 最近：<名称> <日期>」▸ /「后续 N 步：<a>、<b>、<c>」▸(`aria-expanded` + `aria-controls`,点开只展开这一段),底部「展开全部 N 步 / 收起」。`keep: true` 的步骤(宿主的旁注步骤)同样永不折叠。名称取 `label`,缺省取字符串 `title`;日期取字符串 `meta`,缺省 `at` 的 MM-DD。
  - 明细:`parts: { key, title, state?, status?, meta? }[]` + `partsSummary`(宿主写汇总,如「2 车：已发货 1 · 发货中 1」)+ `partsMore`(宿主「更多」链接)。收起一行,点开至多 3 项(在办在前,再最近完成);有 `blocked` 的项时步骤标记取受阻并展开(后来出现的也自动展开)。
  - 规则只有一份:`foldSteps(items, budget)`(纯函数,`./primitives` 导出,宿主要在别处显示同样的「已折 N 步」时调它,不要自己再写);`stepFoldBudget(width, { phone })` 宽度 → 预算;`pickStepParts` / `stepStateWithParts` 明细规则。横排 `Stepper` 不折叠。陈列页 `#/timeline-fold`。
- **图表**(`./charts`):自绘 `LineChart`(`area`)/ `ColumnChart` / `BarChart`(`stacked` / `ramp`)/ `PieChart` / `ComboChart`、`ChartLegendRow`、`CompositionBar` / `CountSegmentBar`(`size` `xs | sm | md`);`ChartCard`(`./primitives/chart-card`,`below` / `footer` 做「图表 + 明细表」面板)。颜色与色阶见 `./chart-theme` 的 `CHART_TOKENS`。选项、参考线、刻度与自绘见 [CHARTS.md](./CHARTS.md)。

### 文档、文件与导出

- **`PdfPreview`**(`./pdf`):宿主注入 pdf.js 的预览。`page` / `onPageChange`、`fill`、`textLayer` / `find` / `initialQuery`(换词后重新定位到新词的第 1 处)、`fullscreen`、`onReachedEnd`、`renderActions`;纯函数 `findInDocument` / `findInPage` / `swipeDirection` 同入口导出。详见 [PDF.md](./PDF.md)。
- **`DocumentReader`**(`./reader`):分节目录、原文 / 译文 / 对照、命中导航、权利要求缩进、段落标注与动作。详见 [READER.md](./READER.md)。
- **`FileBrowser`**(`./file-browser`):Finder 式文件面板。组件不碰 I/O,列目录、上传、下载都由宿主回调。
  - 数据:`path` + `crumbs` + `entries: FileEntry[]`。**文件夹的 `key` 即其路径**:打开调 `onNavigate(entry.key)`,文件与链接调 `onOpenFile(entry)`;`parentPath` 给了才有「上一级」;超过 100 项自动只渲染可见行(列表与图标视图),宿主仍可用 `truncatedNotice` 提示截断。`loading` / `error` / `emptyText`。`FileEntry` 可选 `namePinyin` / `namePinyinInitials`(宿主提供,库内无拼音字典);文件夹内搜索走中文检索(全角折叠、拼音 / 首字母)。
  - `disabled`:锁定面板(如宿主请求目录期间)。路径栏、打开文件夹 / 文件(双击、回车、触屏点按)、上一级 / 前进 / 后退(按钮与 Backspace、⌘↑、Alt+← / →)、刷新按钮、视图切换、上传按钮与「更多」里的上传项、拖放上传、文件夹内搜索均不可用;整个面板拒收文件拖放(不论是否传 `onUpload`);锁定前已放下、仍在展开的文件夹不再上传;尚未生效的搜索输入作废;触屏点按名称改为选择该行。选择与宿主动作保持可用。根节点带 `data-disabled`。
  - 视图与选择:`view`(`list | icons`,受控 `onViewChange`);选择同 Finder(单击 / ⌘ / Shift / 框选 / ⌘A / Esc;受控 `selectedKeys` + `onSelectionChange`)。触屏(`touch` 或粗指针)每项有带名称的勾选标记:没有已选项时点按文件 = 双击(调 `onOpenFile`),点勾选标记、已有选择后点行、点文件夹行仍是切换选择。键入文件名开头跳到匹配项(输入法组字不触发)。
  - 动作:`actions: FileBrowserAction[]`(`primary` 进工具栏,其余进「更多」,`context` 进右键菜单;`enabled(selection)` 返回字符串 = 受阻并说明原因;`onRun` 返回 Promise 时显示进行中)。
  - 上传:给了 `onUpload(files: DroppedFile[])` 才出现上传按钮与拖放区(`relativeDir` 含文件夹名);`uploadLimits`(`maxFiles` 缺省 5000、`maxDepth` 缺省 32)超限或条目读不出时调 `onUploadRejected(reason: FileBrowserUploadRejection)`(`"too_many_files" | "too_deep" | "read_failed"`),不给则组件自己弹提示(`uploadRejectionText`)。
  - 辅助:`expandDataTransfer` / `expandEntries`(可选第三参 `signal`)、`filesFromInput`、`checkUploadLimits`、`formatFileSize`、`sortEntries` / `filterEntries`。
- **导出**(`./export` 纯函数,`./export-ui` 组件):
  - `rowsToCsv(rows, columns, { bom, header, delimiter })`:RFC 4180;UTF-8 BOM 缺省开(Excel 才能正确打开中文);`= + - @` 开头的文本补 `'` 防公式注入,`numeric` 列的数字串不加前缀。
  - `triggerBrowserDownload(data, filename, mime?)` → `"started" | "unsupported" | "failed"`:服务端、无 `download` 属性、钉钉 / 微信 / 飞书内嵌 WebView 返回 `"unsupported"`(不碰任何东西),宿主改展示服务端签名链接 `DownloadLinkDialog({ url, onClose, openExternal })`;另有 `parseContentDisposition`、`downloadFromUrl`。
  - `ExportChooser`:「导出 ▾ → 当前页(客户端 CSV)/ 全部(服务端)」菜单;`scopes` 列出要显示的项(缺省 `["page", "all"]`,只剩一项时是普通按钮)、`pageCount` / `total` 给行数提示、`busy` 进行中。

## 反馈

### `Dialog` / `SlideOver` / `ActionRow` / `DialogFormActions` / `ConfirmAction`

- **`Dialog`**(`./primitives/dialog`):`open` / `onClose` / `title` / `eyebrow` / `footer` / `size`(`sm | md | lg | xl`,缺省 `md`)/ `busy`(接住 Esc 但不关;右上角 × 为 `aria-disabled`,保留焦点、点击忽略)/ `dismissible` / `initialFocusRef` / `labels`。手机一律整屏 sheet;焦点陷阱、关闭还焦点、背景滚动锁与 `SlideOver` 共用计数。退场期间不拦截指针,可重新打开。正文滚动节点(`data-part="dialog-body"`)不带内边距,内边距在内层包裹(`dialog-body-inner`);`sticky top-0` 子节点静止时与同行兄弟对齐。
- **`SlideOver`**(`./primitives/slide-over`):盖在页面上的左 / 右滑出面板。`side` / `size`(`sm | md | lg | xl | 2xl`,`widthClass` 任意宽度)/ `title` / `description` / `actions` / `footer` / `busy` / `confirmClose`(`GuardedCloseOptions`:`when` 为真时关闭前弹确认)/ `initialFocusRef`。关闭时 `inert` 并播退场;Esc 只归栈顶一层。退场期间不拦截指针,可重新打开。`useGuardedClose` 给自写浮层同款关闭确认。**入场结束信号**:`onEntered`(每次打开、面板入场动画结束时调一次)、正文里 `useSlideOverEntered()`(入场期间 false,之后 true,退场期间保持;不在 SlideOver 里恒为 true)、`deferBody`(`true` 或 `{ minHeight }`:正文延后到入场后挂载,之前画固定最小高度的骨架 `data-part="slide-over-body-skeleton"`,缺省 16rem,读屏名 `labels.loading`;标题栏 / 底栏不延后)。入场结束 = 面板自己的入场关键帧 animationend 或兜底计时(max(动效时长 token, 面板计算出的 `animation-duration`) + 50ms),先到者为准;退场途中重新打开时保持「已入场」,正文是同一棵树(不换回骨架、状态不丢);`initialFocusRef` 指向延后正文里的控件时,正文挂上后焦点若仍在面板上就移过去;无动效(级别 none、`motion="none"`、系统减少动态)打开即入场;宿主不要再嗅探 `.easy-drawer-panel-enter*` 类名或关键帧名。数据请求不跟着延后(打开 / 悬停时就取),延后的只是渲染。宿主单元测试在 setup 里调 `setSlideOverDeferral(false)`(`./testing`)保持同步。正文滚动节点(`data-part="slide-over-body"`)不带内边距,内边距在内层包裹(`slide-over-body-inner`);`sticky top-0` 子节点静止时与同行兄弟对齐。
- **`SlideOverBodySkeleton`**(`./primitives/slide-over`):正文加载占位(`deferBody` 入场期间用的就是它,可单独用)。`minHeight` 画同高骨架块,不给画 `lines` 行文字条;`role="status"`,读屏名缺省「加载中」(`label` / `locale` 覆盖)。
- **`useSlideOverSelection` / `SlideOverHost`**(`./primitives/slide-over`):「打开哪一行」放进外部 store,行点击不重渲染整页。`const selection = useSlideOverSelection<Row>()`(引用恒定);`<DataTable onRowActivate={selection.show} />`;`<SlideOverHost selection={selection}>{({ value, open }, close) => <SlideOver open={open} onClose={close} … />}</SlideOverHost>`。`close` 只翻 `open`,`value` 保留到下一次打开(退场期间内容不塌);`clear()` 连 `value` 一起清(对象已被删除),`update(fn)` 改写当前状态(打开后切子视图),`get()` 在事件处理里读快照。组件外建用 `createSlideOverSelection`,宿主内小组件要随开合变化用 `useSlideOverState(selection)`。
- **`ActionRow`**(`./primitives/action-row`):表单 / 页脚动作行。`align`(`right` 缺省 / `between`)、可选 `left`。直接放在 `<form>` 里、紧跟字段 / `FormGrid` / `FormSection` 时上方自动留分组间距(`--ui-gap-lg`)。
- **`DialogFormActions`**(`./primitives/action-row`):底栏的「取消 / 提交」,内部是 `ActionRow`。
  - 属性:`cancelLabel` / `submitLabel` / `onCancel` / `onSubmit` / `busy` / `cancelDisabled` / `blockedReason` / `submitVariant`(`primary | danger`)/ `submitType` / `submitFormId` / `error`。
  - `error`:提交失败的就地提示,渲染在取消 / 提交左侧(`role="alert"`,错误图标 + 文字,testId `${testId}-error`);窄屏独占一行排在按钮之上。显示时提交按钮带 `aria-describedby` 指向它(与宿主 `submitButtonProps["aria-describedby"]` 合并)。
  - `busy` 时取消按钮是 `aria-disabled`(仍是 tab 停靠点、点击无效);`cancelDisabled` 才是原生 `disabled`。`SaveBar` 的放弃按钮、`ConfirmAction`、通行密钥新增 / 删除对话框的「取消」同理;通行密钥对话框进行中除取消外,标题行 × 也走 `Dialog busy`。
  - 表单与底栏分处 `Dialog` 的 `children` / `footer` 时,给表单 id、把同一 id 传 `submitFormId`,`submitType="submit"` 才能让「最后一个字段按回车」生效:
  ```tsx
  <Dialog open={open} onClose={close} title={t("newTask")}
    footer={<DialogFormActions submitType="submit" submitFormId="task-form" cancelLabel={t("cancel")} submitLabel={t("save")} onCancel={close} onSubmit={save} busy={saving} error={saveError} />}>
    <Form id="task-form" onSubmit={save} busy={saving}>…</Form>
  </Dialog>
  ```
- **`ConfirmAction`**:不可撤销、影响他人或批量操作的确认。`title`(写动作对象)/ `consequences`(后果列表)/ `tone`(`danger | primary`)/ `confirmText`(高风险要求输入名称确认;输入框在确认中是 `readOnly` + `aria-busy`)/ `blockedReason` / `onConfirm`(返回 Promise 时自动进行中)/ `size`(同 `Dialog`,缺省 `sm`)/ `footerStart`。影响面需查询时传 `load(signal)` + `present(data)`(计数 + 关联记录;评估中 / 失败 / 阻断均禁止确认;评估部件按需加载;评估部件分包加载失败同样显示失败提示与重试,确认保持阻断)。

### 未保存修改守卫

何时使用:任何持有草稿的页面、对话框与表单。类型与实现见 `./primitives/unsaved-changes`。保存顺序、`discard: false`、守卫选项与自绘见 [DESIGN-SPEC.md](./DESIGN-SPEC.md) §5.6 `UnsavedChangesProvider`。

- **引入**:`UnsavedChangesProvider`、`useUnsavedChanges`、`useLeaveConfirmation`、`useDirtyState`、`structuralEqual`、`UnsavedChangesDialog`(`./primitives/unsaved-changes`);`useFormGuard` / `usePersistedDraft` 从 `./primitives` 取。
- **接线**:Provider 在 shell 挂一次(`NavIntentProvider` 与 `EasyRouterProvider` 之内)。页面 `useUnsavedChanges(useDirtyState(initial, draft), { save, discard, … })`;代码导航 / 关对话框 / 页签切换前 `await confirmLeave()`(「留下」不先行选中)。脏时拦 `beforeunload`、返回键、站内链接;站内链接确认后由守卫把被点链接解析后的同源绝对地址交给 `navigate`(`navigate` 属性或路由适配器;`useNextEasyRouter` 会去掉源与 `basePath` 换回应用内地址)。
- **确认 / 返回**:无脏源立即 `true`;Esc / 遮罩 / 关闭 = 留下。脏时压入同 URL 历史;变干净后等 `HISTORY_GUARD_RELEASE_MS`(100 ms)再核对。并发确认共用同一对话框,卸载时未结算的询问 resolve `false`;`labels` 与 `locale` 都未给时以英文为底;对话框 `testId` 子部件 `-stay` / `-leave` / `-save` / `-description`。`useFormGuard` 把脏状态与提交阻断合一;`usePersistedDraft` 把草稿存 `localStorage`。

### `Toaster` / `InlineNotice`

- **`Toaster` + `toast`**(`./primitives/toaster`、`./toast`):根挂一次 `<Toaster />`,任意处 `toast.success / error / warning / info(message, { duration, id, action })`、`toast.undo(message, onUndo, { label })`、`toast.dismiss(id)` / `toast.clear()`。结果的短反馈;`error` 是 assertive + 15 s 可暂停倒计时,只给真正的系统级失败,**纯前端表单校验不要用**(用字段错误或 `Button blockedReason`)。同屏上限 `MAX_VISIBLE_TOASTS`;悬停暂停整个通知栈只挂一个 passive `pointermove`;新卡进入或旧卡移走时其余通知 FLIP 平移。
- **`InlineNotice`**(带动作提示条的标准件):页内提示、局部失败。`tone` / `title` / `message` / `actionLabel` + `onAction`(渲染白色描边小按钮)或 `action` 节点(自定义,传 Fragment / 多个按钮即多个动作)/ `open`(`false` 时先淡出收起再卸载);重试按钮只出现在这里,不堆叠 3 条以上。版式:[色条][图标][文字列][动作列(`data-part="notice-actions"`)],动作列在条内最右、整条垂直居中;文字列不足约 16rem 时动作列折到下一行并靠右(`layout="stack"` 缺省,纯 CSS flex-wrap,无量宽;窄容器里短消息也可能折行是预期取舍)。按内容收缩的短横幅(`w-fit` / `inline-flex` / 绝对定位 / 吸顶的「正在以…身份查看」条)传 `layout="inline"`:不换行,动作列始终同行最右;`stack` 在这类宿主里会多出一行。动作渲染为空时动作列自动隐藏(`empty:hidden`)。提示里的动作一律描边(`variant="outline"`),不放主按钮;不在提示外另起一排按钮。首屏已在的不播入场,稍后出现的展开。
- **`SaveBar`**(`./primitives/save-bar`):整页吸底保存栏,仅 `dirtyCount > 0` 时渲染。放弃 / 保存后先淡出再卸载,计数换值。
- **`RecordNavigator`**(`./primitives/record-navigator`):逐条导航条(详情页上一条 / 下一条),只呈现不碰路由;唯一存储是收起状态。`counter`(必填,如「47 / 412」)、`position`、`label`(队列名)、`caption`(记录名,超出截断并带 `title`)、`onPrev` / `onNext`(不给或 `prevDisabled` / `nextDisabled` = 置灰,`aria-disabled`,焦点不丢)、`onReturn`(文字取 `labels.back`)、`actions`(第 2 行右端、返回之前)、`keyboard`(缺省开,← / →)、`placement`(`fixed` 缺省:Portal 到 body、视口底部居中、按几何让开 `[data-easy-float-avoid]` 障碍物(吸底 FormFooter / SaveBar、AppShell 版权页脚;滚到底脱离吸附时同样按实测顶边)并在手机底栏 / 安全区之上、z 档低于模态层;`inline`:原位)、`collapsible`(悬浮版缺省 true:第 1 行最右收起按钮,停靠到视口右边缘成小标签,点标签还原;`inline` 忽略)、`collapsed` / `onCollapsedChange`(受控,可选)、`storageKey`(非受控状态存 localStorage `easyui.recordNav.collapsed[.storageKey]`)、`size`(`standard` 缺省 / `compact`)、`layout`(`auto` 缺省 / `single` / `stacked`)、`counterReserve` / `positionReserve`(占位,缺省由字符串推出)、`resetKey`(换队列的标识,变了从头排版)、`labels` / `locale`。版式:主组 =〔上一条〕〔下一条〕计数 位置(组内不折行,永远第 1 行最左);副组 = 记录名(定宽槽:标准 12rem、紧凑 8rem 且只在给了 `caption` 时出现;超出截断)· 队列名 · `actions` · 返回,整组同进退;收起按钮钉在第 1 行最右。宽度随内容,上限 `standard` = `min(40rem, 视口 − 2rem)`、`compact` = `min(32rem, 视口 − 2rem)`(原位以容器为准)。`auto`:放得下一行,放不下副组整组换到第 2 行;第 1 行仍放不下时位置收进读屏文字(计数悬停 `title` 可见)、再把按钮收成图标;第 2 行仍放不下先收队列名、再收动作。`single`:始终一行,依次收队列名 → 位置 → 截断记录名 → 收记录名 → 按钮收图标 → 收动作。`stacked`:始终两行。稳定:计数按最长数字段占位(「47 / 412」→「999 / 999」,等宽数字)、位置每段按 `reserve` 或至少 2 位占位,翻到 10 / 100 时宽度、行数、按钮位置不变;同一队列里内容引起的重算从当前状态单向增长(只会变宽 / 变两行 / 多收一项),视口 / 容器宽度变化、换队列(`resetKey` 或队列名 / 占位变化)时从头算。原位版的父元素须是块级宽度(不能是 `inline-flex` / `w-max` 这类随内容收缩的盒)。收起按钮 DOM 在两组之间(两行时 Tab 顺序 = 视觉顺序),一行时视觉上排最后。排版状态写在根节点 `data-fit`(`single` / `stacked`)与 `data-drop-label` / `data-drop-position` / `data-shrink-caption` / `data-drop-caption` / `data-icon-buttons` / `data-drop-actions`。`position` 要结构化时传 `<RecordNavigatorPosition segments={[{ prefix: "第", value: 1, suffix: "页", reserve: 21 }, { prefix: "第", value: 4, suffix: "条", reserve: 20 }]} />`:数字墨色 + 等宽数字 + 中粗,词弱化,段间「·」。`recordNavigatorCounterReserve(text)` 给出计数占位。同导出 `useRecordNavKeys({ onPrev, onNext, enabled })` 与 `recordNavKeyYields(event)`(输入框 / 方向键部件 / 弹层 / 模态层 / 修饰键 / 输入法组字时让路)。

### `EmptyState` / `AppErrorState` / `PageState`

- **`EmptyState`**:`kind`(`empty | noResults | notFound | prerequisite`)/ `title` / `description` / `actions` / `illustration`(`size="page"` 缺省按 `kind` 配图:empty → inbox、noResults / notFound → search、prerequisite → locked;`null` 不配图;section / compact 不配图)/ `size`(`compact | section | page`,缺省 `section`)/ `headingLevel` / `surface` / `align`。标题是标题元素(`page` = h2,`section` = h3,`compact` 与 `align="start"` 内联行 = `p`),`page` / `section` 带 `role="status"`;缺省居中,`start` 只给一行内联空文案。表格自带空态,直接传 `empty`。
- **`AppErrorState`**:`kind`(`notFound | forbidden | auth | resourceUnavailable | unreachable | unexpected`)/ `title` / `description` / `requestId` / `actions` / `retry: { label, onRetry, busy? }` / `size`(`page | section | compact`,**缺省 `section`**)/ `headingLevel` / `hideCode`。整页的全局 / 路由级错误页必须显式 `size="page"`(h1 + 360px 最小高)。
- **`AppErrorPage`**(`./app-error-page`):现成的错误页(404、路由级错误、`global-error`),即 `AppErrorState size="page"` + 「返回上一页」「返回首页」。`kind` / `locale`(缺省取 `UiLocaleProvider`)/ `homeHref`(缺省 `/<locale>/app`,真链接)/ `inShell`(块级容器代替 `<main>`)/ `requestId` / `retry: { onRetry, busy?, label? }` / `title` / `description` / `testId`(派生 `-state` / `-back` / `-home`)。中英文案按 `kind` 内置。主按钮只有一个:给了 `retry` 是重试,否则是「返回首页」。「返回上一页」只在有上一页时出现(服务端渲染时先不画,水合后补上),走 `EasyRouter.back`,没挂适配器时走 `window.history.back()`。不依赖任何 Provider,不牵连 antd 与外壳。Next 接法见 `NEXT.md`「错误页与 404」。
- **`PageState`**:整页三态包装。优先级 `error` > `kind` > `loading`;已有错误时重新请求不遮住错误,错误清除后才显示骨架。状态间淡入淡出;骨架延迟 200ms(`useSkeletonDelay`),快速返回不闪。`loading` → `PageLoadingSkeleton`(`loadingVariant?: PageLoadingVariant` 透传);`error` → `unexpected` 整页错误;`kind: AppErrorKind`(+ `title` / `description`)→ 对应整页错误,无权限写 `kind="forbidden"`,不要冒充 `notFound`;`fallbackActions` 排在兜底态之上。
- **`ErrorBoundary` + `ErrorReporterProvider`**(`./errors`):
  - `ErrorBoundary({ fallback, onError, shouldCatch, resetKeys })` 捕获渲染崩溃(区块内 fallback 用 `AppErrorState size="section" | "compact"`);整站只有一个上报边界。
  - `ErrorReporterProvider({ appVersion, sink, user, page, scrub, beforeSend })` **总是**先过 `scrubErrorReport` 再交 `beforeSend`(返回 `null` 丢弃,无法关闭):任何字符串字段里敏感 `?query` / `#hash` 参数(`token`、`code`、`state`、`key`、`auth*`、`sig*`,以及含 `token` / `secret` / `passw` / `signature` / `session` / `credential` 的名字)与 `user:pass@host` 凭据变成 `[redacted]`,嵌套的百分号编码 URL 解码后同样处理。非敏感参数保留,要丢整个查询尾部在自己的 `beforeSend` 里做;额外参数名走 `scrub={{ extraParams: [...] }}`。

### 加载态与数据区

- **`DataRegion`**(`./primitives/data-region`):数据区四态(首载 / 刷新 / 空 / 出错),直接传 `useAsyncData` 的结果。`state` / `empty` / `skeleton` / `emptyView` / `errorView` / `slowHint` + `slowHintAfterMs`(上游可能很慢时的「仍在加载」)/ `dim`。不包页头或筛选栏;不要自写 loading 分支。
- **`KeepPreviousFrame` / `AsyncStateTransition` / `KeyedCrossfade`**:刷新时保留旧内容(变淡 + 拦截,`stale` / `interaction` / `dim`),不要手写「半透明遮罩 + 转圈」。`AsyncStateTransition` 管非数据请求的加载 / 就绪 / 空 / 失败切换(`error` 插槽只放可恢复的失败,状态连发总收敛到最新);内容身份也会变(页签 / 视图)时外包 `KeyedCrossfade activeKey`(`lockHeight`)。
- **`Skeleton` / `PageLoadingSkeleton` / `PendingLabel`**:骨架默认延迟 200 ms(`SkeletonDelayProvider` / `EasyUIProvider skeletonDelayMs`;测试里用 `skeletonDelayMs={0}`,不要逐个改 `delayMs`)。`PageLoadingSkeleton` 增 `variant?: PageLoadingVariant`(`"list"` 缺省 / `"detail"` / `"form"` / `"split"`;类型从 `./primitives/page-loading` 与根入口导出)。`PendingLabel` 是手里只有 id、名字异步取回前的行内占位,绝不露出原始 id(antd Select 用 `usePendingLabelRender`)。`useDelayedFlag(active, delay)` 做「超过阈值才出现」;`useDebouncedValue(value, delayMs = SEARCH_INPUT_DEBOUNCE_MS)`(`./primitives/use-debounced-value`,也在 `./primitives` 桶)做「停止变化后才生效」的值(候选人搜索、联想取数;输入框本身用 `SearchInput`)。
- **`LoadMore` + `useCursorList`**(`./primitives/load-more`、`./data`):键集分页列表。
  - `useCursorList({ load(cursor, { signal }), getKey, resetKey, enabled, cacheKey })` 管条目 / `hasMore` / `total` / `pagesLoaded` / `loading`(第一页或刷新)/ `loadingMore` / `error` / `loadMoreFailed`。`refresh()` 保留旧条目到新页落地;`reset()` 清空重拉(第一页失败后的重试用它);换 `resetKey` 同 `reset`;刷新 / 换键 / 卸载作废在途答复并中止 `signal`。
  - `cacheKey` 把第一页放进 `useAsyncData` 的同一份缓存(键须包含决定内容的全部条件,筛选、账号……)。
  - `LoadMore`:`hasMore` / `loading`(只接 `loadingMore`)/ `failed`(按钮换成「加载失败，重试」)/ `loaded` / `pagesLoaded` / `total` / `onLoadMore` / `auto`(哨兵滚到底自动加载,取最近滚动容器,自建滚动区标 `data-scroll-root`)。
  ```tsx
  const list = useCursorList({ load: (cursor, { signal }) => api.orders({ cursor, signal }), getKey: (o) => o.id, resetKey: filterKey });
  <LoadMore hasMore={list.hasMore} loading={list.loadingMore} failed={list.loadMoreFailed} loaded={list.items.length} pagesLoaded={list.pagesLoaded} total={list.total} onLoadMore={list.loadMore} />
  ```
- **`useAsyncData(load, enabled?, options?)`**(`./data`):缓存、竞态、轮询、刷新态。
  - 返回 `{ data, loading, refreshing, stale, error, failure, reload }`;`options`:`key`(缓存键;`""` 与其他字符串一样是普通键,**不缓存传 `null` / 不给**)/ `keepPrevious` / `initialData` / `pollMs` / `pauseWhenHidden` / `refetchOnFocus` / `staleAfterMs` / `isRevoked`。
  - `load` 的 `signal` 必须传给请求;写操作后 `invalidateAsyncData(前缀)` 失效,登出 / 换人 `clearAsyncDataCache()`;`prefetchAsyncData` / `readAsyncData` / `replaceAsyncData` 直接操作缓存。`useLongTask`(长任务,可中止)、`useOptimisticList`(乐观增删改)同入口。

## 其他

### 动效与 Esc 层栈

- **动效**(`./motion-policy`、`./motion`):`MotionPolicy({ level })`(`"default" | "subtle" | "none"`)管整棵树并镜像到 `<html>`;组件用 `useMotion(category, motion)` 取规格,CSS 里只用 `var(--duration-*)` / `--ease-*`。系统「减少动态」媒体查询全进程只挂一个监听(`usePrefersReducedMotion`)。
- **进出场预设**(`./primitives`,纯 CSS,不走 `motion/react`):`CollapsibleRail`(左 / 右停靠侧栏,宽度 0 ↔ `width`,两个方向都有动画,收起后 `inert`,`keepMounted` 保留子树)、`SlideOver`、`TabSwitch`;另有 `Reveal` / `CollapseReveal` / `ExitCollapse` / `ValueSwap` / `AnimatedNumber` / `useFlipLayout` / `useOverlayMotion`。减少动态时全部同步切换(收起立即卸载)。
- **Esc 层栈 `useEscapeCapture(active, onEscape, { root? })`**(`./primitives/escape-capture`):全库只有一套 Esc,文档级捕获阶段一个监听 + 层栈。
  - `Dialog`、`SlideOver`、手机抽屉、`AnchoredPopover`(给了 `onDismiss`)、图表提示框、日期面板等打开期间入栈;按 Esc 只交给栈顶并消费。图表放在对话框里,第一次 Esc 收提示框,第二次才关对话框。
  - 不消费:输入法组字中、焦点在展开的 `role="combobox"` 上、模态层(传了 `root`)上盖着别家模态(antd Modal / Drawer)。入栈 / 出栈只随 `active` 变化,回调走 ref(内联箭头函数不改变层序)。
  - 宿主自绘浮层、以及放在对话框 / 侧滑里的 antd 弹层(DatePicker、Dropdown、Popconfirm、ColorPicker……)改成受控开合再登记:`useEscapeCapture(open, () => setOpen(false))`;不要在 `onKeyDown` 或 document 冒泡监听里自己处理 Esc。

### 快捷键

- **引入**:`./hotkeys`。`useHotkey(keys, handler, { description, scope, enabled, enableOnFormTags, preventDefault })`;`mod` = Mac ⌘ / 其它 Ctrl(`HotkeyKeys` / `formatHotkey()` 按平台显示)。
- **规则**:不能绑 Esc(归 `useEscapeCapture`,开发环境抛错);输入法组字中忽略;输入框内缺省不触发;`scope` 缺省 `PAGE_SCOPE`,模态层打开时挂起,`GLOBAL_SCOPE` 始终生效;触屏专用设备与钉钉内整体关闭。`HotkeyProvider({ helpDialog, scopeLabels, labels })` 收集带 `description` 的快捷键,内置「?」帮助对话框。

### 水印

- **引入**:`./watermark/react`(`EasyWatermark`)、`./watermark`(`watermarkLines` 等纯函数)、`./watermark/settings`(`WatermarkSettingsCard`,antd)、`./watermark/decoder`(`WatermarkDecoder`,懒加载)。
- `EasyWatermark({ settings, identity, session, onNeedSession, … })` 包住外壳或打印纸面:明水印(antd `Watermark` 适配,打开才加载;多实例共用一次在途导入与一轮退避重试,全部卸载才取消;仍失败则拦下打印并提示「水印加载失败」,`onLayerError({ code: "load" })`)与隐水印(固定铺满视口的编码底纹,按需分包,打印不印)。篡改看门狗由 MutationObserver + `visibilitychange` 触发并有 30 s 兜底,经 `onTamper` 报一次。外壳 / 打印入口本身不认识水印。
- `WatermarkDecoder` 的 `resolve(digits)` 转发服务端;浏览器不持有站点密钥。详见 [WATERMARK.md](./WATERMARK.md)。

### 重界面(仅子路径)

- **`CanvasZoomViewport` / `CanvasZoomBar` / `useCanvasZoom`**(`./primitives/canvas-zoom`):可滚动画布缩放。`useCanvasZoom({ min, max, defaultScale })` 提供档位步进(`zoom`)、一次性适配(`fit`)、最小滚动定位(`reveal`)与 Ctrl / ⌘ + 滚轮锚点缩放;`CanvasZoomViewport` 按自然尺寸 × 比例撑开滚动范围(窄于视口水平居中、矮于视口顶端对齐);`CanvasZoomBar` 浮层缩放条(文案目录 `CANVAS_ZOOM_LABEL_CATALOG`),由宿主通过 `className` 定位。
- **`FlowTreeCanvas`**(`./flow-tree`):自顶向下流程树画布(步骤、并排胶囊分支表头、嵌套分叉与汇合)。宿主提供 `steps`(卡片可带 `icon` / `typeLabel` 由库绘制标题区,分叉可设 `ordered` 在非固定分支表头显示 1、2、… 顺位号)、可选 `renderStep`(卡片正文,缺省或返回空时仅显示标题区)、`renderBranch`(两者内容均为非交互元素)、可选 `endLabel`(主干末步与终结卡片下方绘制终点标记)、`selectedId` / `onSelect`、`issues`、`highlightedIds`(非 `null` 时同只读隐藏全部编辑控件)与可选编辑回调(`insertItems` / `onAddBranch` / `onMoveBranch` / `onRemove`,缺省即隐藏对应控件);内置缩放条与视口定位(首显按宽度适配且不低于 67%,低于 60% 隐藏插入「⊕」且不改布局),改变 `selectedId` 自动展开所在分支并滚入视野,紧凑视口自动切为只读;文案目录 `FLOW_TREE_LABEL_CATALOG`。
- **`DesignerWorkspace`**(`./primitives/designer-workspace`):全屏设计器壳。`bar` + 三栏 `palette` / `canvas` / `inspector`,或 `view` 单栏(预览 / 加载 / 错误时三栏保持挂载、inert);窄屏 `paletteCompact`。
- **`RemoteScreen`**(`./primitives/remote-screen`):远程画面。宿主推 `frame`(地址或 Blob)+ `viewport`;指针 / 滚轮 / 键盘经回调交出,组件内无连接;`disabled` 只看不操作;`overlay` 放连接态。
- **`VersionHistoryDrawer`**(`./primitives/version-history-drawer`):版本化配置的只读历史。新版本在前,每版与上一版 `DiffRows`;`versions` / `fields` / `loading` / `error` + `onRetry`。

### 拖动排序列表

- **引入**:`./sortable`。
- **`SortableList` 属性**:`items` / `itemKey` / `renderItem(item, { index, state })` / `onReorder(fromKey, toKey, position)` / `constrain` / `disabled` / `disabledReason` / `compact` / `aria-label`。
- **行为**:不引第三方拖拽库,与表格 `sortable` 同一套模型。拖柄指针越过 4px 才开始拖,触屏只能从拖柄开始;键盘空格 / 回车拿起、↑↓ 移动、Esc 取消并读屏播报(`SORTABLE_LABEL_CATALOG`);紧凑版式换成上移 / 下移。动效全开时其余项让位,`subtle` / `none` / 系统减少动态时只淡出被拖项、落点画插入线。
- **注意**:`disabled` + `disabledReason` 用 `aria-disabled`(仍可聚焦),切开关别去掉整个列表。列表不自己改顺序:`reorderKeys(ids, fromKey, toKey)` 算新顺序。自绘行用 `SortableScope` + `useSortableRow(key)`(`rowProps` / `handleProps`)或 `SortHandle` / `SortMoveButtons`。

### 格式化、时间与测量

- **`./format`**:`formatMoney` / `formatNumber` / `formatQuantity` / `formatPercent` / `formatDate` / `formatDateTime` / `formatApproxDuration` / `formatDuration`(`durationParts`:一位小数的「45 分钟」「12.5 小时」) / `formatBadgeCount(count, max = BADGE_COUNT_MAX)`(计数角标「99+」,≤ 0 为空串)/ `joinLabels(values, { empty, separator, locale })`(多值拼接:丢掉空值,中文「、」英文「, 」,全空给 `—`)等纯函数(不依赖 React / antd);期间函数 `periodOf` / `parsePeriodToken` / `formatPeriodToken` / `periodStartsAfter` / `switchPeriodGranularity` 与类型 `PeriodValue` / `PeriodGranularity` 也在这里。
- **`./clock`**:`AppClockProvider` / `useAppClock()` / `useNow()` 提供应用时钟与业务时区(`APP_TIME_ZONE`);测试用 `./testing` 的假时钟。
- **`useElementSize`**:全库唯一的元素尺寸钩子,新代码不要再写 `ResizeObserver`。`axis: "width"` 只量宽;`select(size, previous)` 只在派生值变化时重渲染;`shared: true` 挂在全库共用的一个观察器上(同屏大量小元素)。
- 其他:`useMediaQuery`(同一查询串共用一个 `MediaQueryList` 与一个 change 监听,服务端快照恒为 `false`)/ `useIsPhone` / `useStickyStuck` / `nearestScrollContainer`(自建滚动容器标 `data-scroll-root`)/ `useGeolocation` / `markSiblingsInert`。

### 令牌与外观

- `theme.css` 的令牌以空格分隔的 RGB 通道存储(`rgb(var(--ink) / 0.06)`):表面 `--paper*`、文字 `--ink*`、边线 `--hairline*`、操作色 `--amber*`、危险 `--signal*`、成功 `--evergreen*`、状态 `--status-*`、进行中 `--bond`、间距 `--ui-*`、动效 `--duration-*` / `--ease-*`。承载文字的颜色必须用 `-ink` 变体。
- TS 镜像在 `./tokens`、`./motion`;控件几何 `CONTROL` 在 `./control-tokens`;图表色 `CHART_TOKENS` 在 `./chart-theme`;主题 / 主色 / 密度 / 首屏脚本见 [APPEARANCE.md](./APPEARANCE.md),完整令牌表见 [DESIGN-SPEC.md](./DESIGN-SPEC.md)。

### 权限、测试与演示

- **权限守卫**(`./permission`):`PermissionProvider({ has })` + `GuardedButton` / `GuardedLink`(`permission` / `action` / `denied`)+ `useHasPermission`,见 [permission.md](./permission.md)。
- **测试**(`./testing`、`./testing/playwright`):见 [testing.md](./testing.md)。
- **演示数据层**(`./demo`):`createDemoStore({ initial, persist?, storageKey?, version?, validate? })`。默认仅内存;`persist: "session"` 同时写 `sessionStorage`(同标签页内整页刷新不丢,关闭即丢,标签页之间互不影响);fixture 结构变化时递增 `version`,版本不符或损坏的存档丢弃;存储不可用 / 满时静默退回内存。同入口还有 `isDemoMode()`、`createDemoServer`、`playwrightRoute`、`DemoRoleSwitch`。
  ```ts
  const prefs = createDemoStore({ initial: () => ({ density: "comfortable" }), persist: "session", storageKey: "demo:prefs" });
  const snapshot = useSyncExternalStore(prefs.subscribe, prefs.get);
  ```
- **其他入口**:`./next`(Next 适配,[NEXT.md](./NEXT.md);`shallowQuery` 见上)、`./dingtalk`(钉钉 H5 免登与外部浏览器,[DINGTALK.md](./DINGTALK.md);`loadDingTalkJsapi` 复用宿主同地址 `<script>` 时,页面已加载完最多等 2 秒(`no_dd_global`),页面还在加载时等满 `loadTimeoutMs`(`load_timeout`);旧 WebView 另以 `script.readyState` 为 `loaded` / `complete` 判定已执行完)、`./public-zone`(外网模式)、`./icons`、`./print`、`./workspace`、`./compact`。

## 企业面

登录、会话、登出、设置与权限引导等整页界面在 `@easy-enterprise/ui/enterprise`(及 `./enterprise/authorization`、`./enterprise-local-accounts`、`./enterprise-usage`、`./enterprise-calendar`、`./ai-assistant`),由宿主经适配器注入 API / 会话操作,不得在宿主里 fork 页面结构。共享文案只有一套业务口径:`createEnterpriseLabelCatalog(locale, brand)`;宿主文案层从 `./enterprise/labels`(本地账户文案 `LOCAL_ACCOUNTS_LABEL_CATALOG` 从 `./enterprise-local-accounts/labels`)引入,会话层(`createEnterpriseShellSession`、`resolveEnterpriseIdentityLabel` 与会话类型)从 `./enterprise/session` 引入,都不加载界面组件。顶栏通知:未读角标数值变化弹一下,忽略条目收起后移除,加载中为延迟骨架。`useEnterpriseIdentityCheck` 只在宿主 401 后调 `runCheck()` 时复查,不在后台跑;登出闩只有换成另一个账号才自动解开;SPA 内同账号重登需显式调 `resetEnterpriseIdentityCheckAbort()`;登出作废已回来但未交付的结论。`EnterpriseDependencyCard` 摘要与状态芯片同文时不画摘要行。用户目录 `unmappedHint`「已建档，可担任负责人或审批人，但不能登录。」(en: Has a record and can own or approve work, but cannot sign in);`statusExplanations.completed` en「The full directory was read and its changes applied.」;`not_configured` en「Sync requires a configured user directory.」。接线、适配器契约与 `data-test-id` 见 [enterprise.md](./enterprise.md):

公司日历(`./enterprise-calendar`,不依赖 antd):`CompanyCalendarSurface` 是页体(页头、年份切换、全年天数、图例、`status` / `actions` 槽、骨架 / 重试 / 空态),`CompanyCalendarYear` 是 12 个月的月卡(按容器宽度 4 / 3 / 2 / 1 列)与「放假安排」清单(点一行跳到那个月;窄时排在年历上方),`CompanyCalendarDayEditor` 是点一天的浮层编辑器,`companyCalendarMarker` 给日期选择器标放假(绿点)与调休上班(琥珀点)。数据(`days` 可稀疏 + `restWeekdays` + 可选 `national`)与回调全部经 props,库内不取数、不带权限:EasyAuth 传 `renderDayPopover`(可编辑),其余应用什么都不传(只读,格子不是按钮)。文案 `ENTERPRISE_CALENDAR_LABEL_CATALOG` 从 `./enterprise-calendar/labels` 引入。陈列页 `enterprise-calendar`。 年历只给例外的日子上色:放假绿底连成一条(角标「休」,首日写节日名)、休息日上班琥珀底(角标「班」),今天实心圆;来源名只在悬停提示、读屏名与放假安排(厂休)里。

智能识别(`./ai-assistant`,依赖 antd):从邮件、文件、文字里识别出要登记的内容,对照原文核对后逐条确认写入。库内不取数、不判权限、不调用模型。

- **`AiAssistantSurface`**:整页。左栏页签(邮件 / 待确认 / 已处理)、搜索、列表、文件与文字入口;右边原文(`detail.source`)与识别结果(`detail.proposals`)。按**自身**宽度分档(`BREAKPOINTS_REM.aiAssistant`):≥ 73.5rem 三栏并排(1440 视口带侧栏时),≥ 48rem 列表 + 「识别结果 / 原文」页签,更窄单栏。列表与内容都受控:`segment` / `query` / `items` / `selectedId` / `detail`(`undefined` = 加载中)。`connection` 不是 `ready` 时邮件列表换成 `AiConnectPanel`,文件与文字入口照常;`limit.reason` 有值时不能识别并写明原因。高度取视口减 `--easy-shell-chrome`(缺省 12rem)。
- **`AiProposalCard`**:一条登记内容。字段种类 `text` / `textarea` / `number` / `money` / `date`(`YYYY-MM-DD`)/ `select` / `entity`(值 `{ id, label }`,`id: null` = 新建)/ `bool` / `table`;`readOnly` 只显示文字(单个字段与表格列都可用),不算修改与缺项,值取自 `values`;`decimals` 是数字与金额最多几位小数,`money` 不写时取两位,单价须写;`existing` 与识别值不同时写在字段下;`matches` 写明已匹配 / 将新建 / 有几个候选要选。错误(`level: "error"`、必填为空、候选未选)拦住「确认写入」,提醒不拦;`onCheck(id, values, edited, signal, tables)` 在停止输入 0.6 秒后调用(改 `reload` 字段时立即调用),确认前必先完成。写入 / 忽略后收成一行。没有批量确认。
- 路径:`issues[].field` 与 `evidence` 的键写 `price`、`rates.0`、`rates.0.price`。取消勾选的表格行不提交,宿主按**收到的**行号报问题,库换算回原来的行。
- 更换目标(客户、发货单等):字段写 `reload: true`,`onCheck` 返回的 `values`(重算后的全部值)换掉本人没改过的字段,并在卡片下方写明「已更新：币种、目的港」;本人改过的保留,表格细到单元格。`tables` 写明改过的表格里保留了哪些行、改了哪些格(行号按界面上的行);返回的 `baseline` 是当前目标下没有本人修改时的值:与它不同的才算改过,改回它即取消修改。`tables`、`baseline` 与 `unaligned`(行数对不上重算结果的表格)一起原样往返于服务端;此时保留本人的行,请其核对后再确认。`edited` 是本人改过的键(取消勾选过行的表格也算),不含换上的值,原样交给服务端。
- `issues[].href`:本应用内的路径(以一个 `/` 开头),说明文字成为链接,在当前页打开;其他地址只显示文字。表格单元格的浮层里不放链接,表格下方的问题清单里有。
- `renderEntity(field, value, onChange, { label, size, testId })` 放宿主的选择器(在 `Field` 里,`Field*` 适配件自动接标签与错误)。
- 原文一律按纯文字显示,不解析 HTML,链接不可点;依据按「忽略空白、全半角、大小写」在原文里定位,定位不到(扫描件)时直接显示引用的原话与页码。
- `onApply(id, values, edited, tables)` 返回 `{ ok: true, target? }` 或 `{ ok: false, changed?, message?, issues? }`;`changed: true`(将写入的值与界面不同,如内核的 `PROPOSAL_CHANGED`)时库自己再调用一次 `onCheck`,显示新值并提示「内容已更新，请核对后再确认」;`message` 会原样给人看,不要放技术信息;抛错显示通用提示。
- 键盘:列表 ↑ / ↓ 移动、Enter 打开;卡片里 Ctrl(⌘)+ Enter 确认当前卡片。
- **`AiSettingsSurface`**:管理设置(连接、默认模型、各任务、限制、保留、用量)。未启用时可先保存连接,取到模型后再选默认模型;启用时连接与默认模型必填。令牌只写不读:`settings.tokenSaved` 表示已保存,`onSave` 只在重新填写时带 `token`。
- 文案 `AI_ASSISTANT_LABEL_CATALOG` / `AI_SETTINGS_LABEL_CATALOG` 从 `./ai-assistant/labels` 引入(不加载 React 与 antd)。

| 内容 | 章节 |
| --- | --- |
| 外壳会话、身份复查时机、失败分流 | §1 |
| 静默身份复查 | §2 |
| 登出 | §3 |
| 登录页(二次验证挑战过期:`mapLoginError` 返回 `{ message, resetChallenge: true }` 回到口令一步) | §4 |
| 无业务权限引导、应用停用 | §5 |
| 外网模式(`./public-zone`) | §6 |
| 授权设置、系统服务 | §7 |
| 通用设置、品牌、应用框架、外观 | §8 |
| 通知设置 | §9 |
