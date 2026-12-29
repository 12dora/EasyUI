# 更新记录

格式:每个版本分「新增 / 变更 / 修复 / 破坏性变更」。**破坏性变更**附升级步骤(搜索什么、替换成什么)。
0.x 次版本号可以含破坏性变更,一律写在「破坏性变更」里。
宿主以 `vendor/easy-enterprise-ui-X.Y.Z.tgz` + `file:` 引用,安装见 `docs/DISTRIBUTION.md`。更早版本的记录未收录。

## 0.119.0

宿主无需改动即可升级。可见变化:姓名带括号备注时,文字头像改取姓名里的字。

### 新增

- `FlowTreeCanvas`(新入口 `@easy-enterprise/ui/flow-tree`):自上而下的树形流程画布。分支并排展开后自动汇合,支持嵌套、提前结束的分支、终点标记(`endLabel`)与判断次序(`ordered`);卡片标题区(`icon` / `label` / `typeLabel`)由库绘制,正文(`renderStep`)可选且为空时不占位;可插入步骤(缩放低于 60% 时隐藏「⊕」不改布局)、新增 / 左右移动 / 删除分支、收起分支、标记问题、高亮路径;只读、窄屏与高亮路径时不显示编辑控件。首次显示适配画布宽度且不低于 67%,宿主改 `selectedId` 即展开所在分支并滚动到该项。键盘可完成选中、移动、插入与删除。
- `useCanvasZoom`、`CanvasZoomViewport`、`CanvasZoomBar`(新入口 `@easy-enterprise/ui/primitives/canvas-zoom`):任意可滚动画布的缩放。按档缩放、适配画布、Ctrl / ⌘ + 滚轮以指针为中心缩放、`reveal(element)` 只滚动画布自身。
- `PersonTag`、`PersonTagGroup`(`@easy-enterprise/ui/primitives/person-tag`,同时从 `@easy-enterprise/ui/primitives` 导出):头像 + 姓名 + 可选状态;多人时折叠为「+N」,可展开浮层或以纯文字显示(`overflow="text"`,用于可点卡片内)。
- `UserAvatar` 新增 `size="2xs"`(24px,单字)。

### 修复

- `UserAvatar` 与 `avatarInitials` 取字时忽略姓名后的括号备注:「王小明（北区）」显示「小明」,不再取到备注或括号。

## 0.118.3

宿主无需改动即可升级。

### 变更

- 在线演示：精简全部说明文字，导航按用途分组，各页增加文档与源码链接。

## 0.118.2

宿主无需改动即可升级。

### 新增

- 在线演示与示例应用页；README 增加安装步骤、示例代码和界面截图。
- 支持从 GitHub 按版本标签安装：`pnpm add "github:12dora/EasyUI#v0.118.2"`。

## 0.118.1

宿主无需改动即可升级。

### 变更

- 陈列站、测试与文档的示例数据整理;组件行为与公共接口不变。

## 0.118.0

可见变化:可展开表格、树形表与卡片树展开 / 收起时下方内容平滑移动;局部展开、「查看全部」与随选项出现的表单段使用同一套过渡。关闭动效或系统设为减少动态时,行为与 0.117 相同。

### 新增

- 表格与卡片树内置无状态展开 / 收起动效：`DataTable`、`ClientTable`、`DataTableShell`、`DensityTable` 与 `TableCards` 树形无需额外状态即可由逻辑展开态变化直接驱动平滑过渡（下方行平移、新增行淡入、内容盒高度过渡，采用 `--duration-base` 与 `--ease-out-paper` 令牌，结束后释放引用且不留内联样式）；支持按分支跟踪的懒加载子行（含 `bigint` 行键与卡片空分支）、动效途中连续切换、嵌套表外层盒高按自然目标差值动态重定与横向滚动固定列，移动与新增合计超过 60 行时仅动画视口内行；`prefers-reduced-motion`、`MotionPolicy level="none"`、`virtual`、卡片自动窗口化、首屏、数据刷新、翻页、排序、筛选（含列受控 `filteredValue` 直接变更）与打印不播并立即取消进行中动效，`scroll.y` 下跳过盒高动画但行照旧平移（含 `scrollTop` 补偿）；关闭动效时在键集合、键类型（含 `bigint`）、上报顺序、箭头与首列布局、回调上与原生 Ant Design / 0.117 完全一致。
- `Disclosure` 与无头 `useDisclosure`（`@easy-enterprise/ui/primitives/disclosure`，同时从 `@easy-enterprise/ui` / `@easy-enterprise/ui/primitives` 导出）：统一局部展开 / 收起原语，内置旋转箭头、`CollapseReveal` 动画、受控 / 非受控、`summary` / `extra` / `trailing`（均支持数字 `0`）、`keepMounted`、尺寸档（`sm` / `md`）与 `aria-expanded` / `aria-controls`。
- `ConditionalReveal`（`@easy-enterprise/ui/primitives/collapse-reveal`，同时从 `@easy-enterprise/ui` / `@easy-enterprise/ui/primitives` 导出）：等同 `<CollapseReveal closing="space" />`，供按值显隐的条件表单段使用——关闭时立即卸载子节点（隐藏字段既不参与校验也不随表单提交），仅将释放的高度平滑收起到 0。
- `ExpandableList`、`ExpandableListToggle`、`AppendedList`、`useExpandableList`、`useExpandableTableTail` 与双语目录 `EXPANDABLE_LIST_LABEL_CATALOG`（`@easy-enterprise/ui/primitives/expandable-list`）：前 `limit` 项常显、尾段经 `CollapseReveal` 展开并提供标准「查看全部 N 项 / 收起」控制，支持任意行结构（`ol` 自动续接 `start` 编号）与原生 `<tbody>` 表格尾部（`rowProps` 在退场期附加 `inert` / `aria-hidden` 并与动效规格同步）；`AppendedList` 与 `LoadMore`（互斥联合类型 `LoadMoreFooterProps | LoadMoreListProps<T>`）扁平按传入顺序渲染所有行，翻页追加的新 key 行按 `Reveal` / 错峰规则播一次入场动画。
- ESLint 规则 `easy-ui/no-raw-disclosure`（禁止 `<details>` 与手写 `aria-expanded` + 裸条件渲染，排除弹层 / 菜单 / 组合框）与 `easy-ui/no-raw-motion-duration`（禁止宿主原始 `duration-*` 与 `transition-all` 类名），随 `@easy-enterprise/ui/eslint-smells` 与 `easyui-check-smells` 棘轮基线生效。
- `Money` / `Quantity`、`moneyColumn` / `quantityColumn` 新增 `primary: "exact" | "readable"`（表格列另支持 `totalPrimary`，缺省跟随 `primary`）与 `readable="inline"` 放法：`primary="readable"` 时主文按主值精度显示万 / 亿或吨 / 万吨（万至多 1 位小数不补 `.0` 如 `1,250.5万`，亿至多 2 位小数如 `1.25亿`，≥ 1 吨至多 2 位小数如 `1,200.50吨`，不带「≈」），次要文字显示精确值，读屏与拖选复制均只取精确值一次；不足阈值、英文界面或账号关闭换算偏好时自动退回精确值。
- `formatReadableMoney` 新增可选 `currency`、`primary` 与 `approx` 参数，`formatReadableWeight` 新增可选 `primary` 与 `approx` 参数；主值精度与次要提示精度（含既有 99,995,000 进位规则）由同一格式化器统一管理。
- `easyui-doctor --suggest` 新增 `suggest-readable-scale`（0.118.0 起启用）：提示在 `万` / `亿` / `吨` / `万吨` 附近手写 `toFixed` / `Intl.NumberFormat` 的代码改用 `Money` / `Quantity` 的 `primary="readable"`。

### 变更

- 非受控展开键在桌面表格与手机卡片分支之上统一托管（兼容 `antdProps` 传统受控展开与回调，纯 `children` 隐式树保留原生箭头与未包装首列，`defaultExpandAllRows` 按当前显示页与前序深度优先序初始化，索引 `rowKey` 排序后按当前渲染序号解析），桌面表格 ↔ 手机卡片形态切换不再丢失已展开状态且统一保留 `bigint` 行键类型。
- `TableCards` 树形展开 / 收起改为与桌面表格共用的无状态动效机制，收起时子卡片立即从 DOM 移除（不再经 `CollapseReveal` 延迟卸载），懒加载空分支（`children: []`）在子行到达前不再渲染空容器。
- `rowMotion` 入场关键帧名由 `eui-tree-row-enter` 更名为 `eui-row-enter`（类名 `eui-row-enter` 与 `rowMotion` 行为不变）；仅在本次提交由展开动效接管时抑制 `rowMotion` 重排 FLIP，已展开父行下的子行重排照常播 FLIP。
- `CollapseReveal` 新增 `closing?: "content" | "space"`（默认 `"content"`）、`as?: "div" | "li"`、`animateOnMount` 与 `CollapseRevealProps` / `CollapseRevealClosing` / `CollapseRevealTag` 导出：默认 `"content"` 退场期间保留最后一次打开的 React 子树（`inert` + `aria-hidden`，宿主传 `null` 亦保留），退场途中重开从当前高度无缝反转、不重挂载；`"space"` 立即卸载子节点仅收起释放的高度。
- `InspectorSection`、`StepsTimeline`（步骤明细、折叠行与「展开全部」）及 `FacetPanel` 分面「更多」改用 `useDisclosure` / `CollapseReveal` 与共用旋转箭头（通过 `useMotion("state", motion)` 同步时长与缓动）；`InspectorSection` 面板容器常驻以保证收起态 `aria-controls` 始终有效。
- `StatCard` 标题行右侧 `hint` 增加 `tabular-nums`（等宽数字）：大额指标卡的推荐配对写法为 `value` 放 `<Money primary="readable" readable="title" />` / `<Quantity primary="readable" readable="title" />`、精确值放 `hint`（1280px 五列与 390px 两列下 4 字标签配 `123,456,789.00` 不截断，超长时省略并悬停显示全文，`StatCard` 保持原有高度规则不裁切）。

### 破坏性变更

- **移除 `useAnimatedExpand` 及相关导出与样式**：`@easy-enterprise/ui/table` 不再导出 `useAnimatedExpand`、`ANIMATED_EXPAND_DURATION_MS`、`AnimatedExpand`、`UseAnimatedExpandOptions`，`TableExpandable` 移除 `rootStyle`，`table.css` 移除 `.eui-tree-row-*` / `.eui-expanded-row-*` / `--eui-expand-*`。
  - **升级步骤（搜索替换）**：
    1. 全局搜索 `useAnimatedExpand`，删除其导入与调用；
    2. 原先传给表格的 `expandable={tree.expandable}` / `rowClassName={tree.rowClassName}` / `onRow={tree.onRow}`：移除 `rowClassName={tree.rowClassName}` 与 `onRow={tree.onRow}`，将 `expandable` 改为直接传入所需的 `expandedRowKeys` / `onExpand` / `rowExpandable`（原 `isParent` 对应 `expandable.rowExpandable`）、`expandedRowRender`；
    3. 原 `expandLabel` / `collapseLabel` 改传表格 `labels={{ expandRow, collapseRow }}`(`DensityTable` 没有 `labels`,用 `withDefaultExpandIcon(expandable, { expandRow, collapseRow })`)，原 `expandToggleLabel` 改传表格顶层 `expandToggleLabel` 属性；
    4. 若宿主测试或样式引用了 `eui-tree-row-enter` / `eui-tree-row-leave` / `eui-expanded-row-enter` / `eui-expanded-row-leave` / `--eui-expand-*`，删除相应断言与样式。
- 宿主自建的 `Disclosure` 改用库组件:把 `onToggle` 改为 `onOpenChange`、`badge` 改为 `extra`。升级后跑一次 `easyui-check-smells --update`,把 `easy-ui/no-raw-disclosure` 与 `easy-ui/no-raw-motion-duration` 纳入基线,再逐个替换裸切换;`duration-150|200|300` 改为 `duration-[var(--duration-fast|base|page)]`。

## 0.117.0

可见变化:没有行点击 / 行跳转动作的可展开表格与树形表(含仅含 `children` 行的表与手机卡片)现在缺省点行即可展开 / 收起,需要保留旧行为的表传 `expandable={{ toggleOnRowClick: false }}`;悬浮的 `RecordNavigator` 在触屏上现已支持向右滑动停靠到视口右边缘。

### 新增

- `FloatingBar`(`@easy-enterprise/ui/primitives/floating-bar`):顶边 / 底边居中可收起悬浮条,与 `RecordNavigator` 共用同一套右边缘停靠原语(受控与 `storageKey` 持久化、焦点双向交接、动效令牌、触屏向右滑动收起、底边障碍物让位)。不占文档流高度,顶边位于安全区下方,窄屏自动换行(含长无空格文本折行)且宽不超过 `视口 − 2rem`;支持 `tone`(`neutral` / `warning` / `info` / `error` / `success`)、`dockIcon`、`dockLabel` 与中英默认文案目录 `FLOATING_BAR_LABEL_CATALOG`,停靠标签保留对应色调,无障碍名称与悬停 `title` 均取 `dockLabel`(缺省退回 `labels.expand`)。

### 变更

- `RecordNavigator` 悬浮版接入共用停靠原语,支持触屏单指向右滑动超过阈值收起到右边缘(鼠标与触控笔使用收起按钮;低于阈值、纵向滚动、双指手势或 `pointercancel` 时弹回 / 取消,条内按钮点击照常,遵守减少动态);对外行为与 `data-test-id` 保持不变。
- `DataTable`、`ClientTable`、`DataTableShell`、`DensityTable` 与 `TableCards`:未显式传 `expandable.toggleOnRowClick` 且行无其它点击动作(无 `rowHref` / `onRowActivate` / 宿主 `onRow.onClick` / antd `expandRowByClick`)时,点可展开的行缺省切换展开状态(仅含 `children` 且未传 `expandable` 的树形表同理);不可展开的行及无展开按钮的配置(`showExpandColumn: false` 或宿主自定义 `expandIcon`)不带手形指针也不触发整行切换,行内交互控件、拖选文字与嵌套表格点击不触发;显式 `true` / `false` / 谓词始终优先(含 `useAnimatedExpand` 与 `expandRowByClick` 组合场景);手机卡片受控展开同时回调 `onExpand` 与 `onExpandedRowsChange`。

### 破坏性变更

- 表格的 `expandable` 与 `antdProps` 不再接受 antd 的 `expandRowByClick`:整行点击只由 `toggleOnRowClick` 决定(缺省已开启)。升级:搜索 `expandRowByClick` 并删除;要关闭整行点击的写 `toggleOnRowClick: false`。现有宿主均未使用。

## 0.116.0

宿主无需改动即可升级。

### 变更

- 文件大小统一一种写法:一位小数,支持 GB 及以上;智能识别的附件大小随之改变(如 `2 KB` → `1.5 KB`),附件字段 1 GB 以上不再写成 MB。
- 智能识别的数字按十进制四舍五入,负号用 `−`,数值与单位之间不断行。
- `ListAvatar`、`EntityAvatar` 与 `UserAvatar` 使用同一套图片地址检查:`http:` 绝对地址(含同源)、`//`、`javascript:` 等改为显示首字;图片加载失败时也显示首字。`safeAvatarUrl` 另接受 `blob:`、`./`、`../` 与内联 SVG。

### 修复

- 输入法确认时的回车不再触发提交或快捷键(Safari 与 iOS 内嵌页面),涉及确认框、行激活、导览与侧栏快捷键。
- 本地账号的密码复制在钉钉内嵌页面与非 HTTPS 环境可用。
- 授权清单导出沿用统一的下载方式:清理文件名中的非法字符,Safari 与 Firefox 不再中断;当前环境无法下载或下载失败时给出提示。
- 界面语言判断不区分大小写(`ZH-CN`、`EN-US`)。

## 0.115.1

宿主无需改动即可升级;用到 `./ai-assistant` 的,把 `onCheck` / `onApply` 新增的 `tables` 参数与检查结果的 `baseline`、`unaligned` 接到服务端(三样一起接),单价字段写上 `decimals`。

### 新增

- 智能识别的数字、金额字段(含表格列)可写 `decimals`(最多几位小数):按这个位数显示与录入,末尾不补 0(金额至少两位)。不写时不变:`money` 两位,`number` 照原值。
- 智能识别的字段与表格列可写 `readOnly`:显示为可选中的文字,长文字换行,不算修改与缺项。
- `onCheck` / `onApply` 增加最后一个参数 `tables`(`AiTableEdits`):改过的表格里保留了哪些行、改了哪些格。检查结果可带 `baseline`(没有本人修改时的值):与它不同的才算本人改过,改回它即取消修改。

### 修复

- 改过表格的一格后再换客户等目标字段:其余格换成重算的值,原来整张表都停在上一个目标的内容。取消勾选的行保留;行数与重算结果不同时保留本人的行,核对后才能写入。
- 宿主刷新登记内容后,旧的检查结果作废,留有修改的重新检查;检查时新出现的字段、列有值时,先请本人核对再写入。
- 智能识别设置:未启用时没有默认模型也能保存连接;启用时服务地址、应用标识、令牌、默认模型必填。
- 识别值提示里的数字不再四舍五入到两位;文字形式的数字同样带单位。

## 0.115.0

宿主无需改动即可升级。

### 新增

- `@easy-enterprise/ui/ai-assistant`:智能识别(从邮件、文件、文字识别出要登记的内容,对照原文核对后逐条确认写入)。`AiAssistantSurface`(整页,按自身宽度分三栏 / 列表 + 页签 / 单栏)、`AiProposalCard`(一条登记内容:按种类的可编辑字段、匹配状态、与现有值的差异、问题、确认 / 忽略)、`AiConnectPanel`(未授权 / 未连接邮箱 / 登录过期)、`AiSettingsSurface`(连接、模型、任务、限制、保留、用量)。数据与回调全部经 props,宿主选择器经 `renderEntity`;`onCheck` / `onApply` 同时给出本人改过的键,更换目标字段(`reload`)后立即检查并换上宿主重算的值,本人的修改保留;问题可带本应用内的链接(`href`)。原文只按纯文字显示。需要 antd。
- `@easy-enterprise/ui/ai-assistant/labels`:上述界面的双语文案目录 `AI_ASSISTANT_LABEL_CATALOG` / `AI_SETTINGS_LABEL_CATALOG`(纯数据)。
- 行内动作(`InlineAction`,含标题带、列表行与表格行动作)可带 `target` / `rel`:外部链接在新窗口打开,收进「⋯」菜单后同样生效。

### 修复

- 外观设置:「显示」卡片的内边距与圆角和「个人外观」「全站外观」一致(紧凑档标题原来偏 8px)。
- 操作列的 `note`(没有动作时的说明)在列宽封顶(`maxWidth`)时换行,不再撑宽表格或被截断。

## 0.114.0

宿主无需改代码即可升级(props 只增不改)。公司日历版式与用词变了:断言格内文字(「上班」「休息」「放假」、来源名)、图例内容或「对调」「休息日上班」的用例与截图要更新;负数约数金额的写法也变了。

### 新增

- 公司日历多了「放假安排」清单:一段假期一行(节日名、起止日期、天数、归在它名下的调休上班日),点一行跳到那个月;年份切换旁写全年的工作日、放假与调休上班天数。
- `EnterpriseCalendarLabels` 新增 `marks`(格子角标)、`summary`(全年天数)与 `holidayList`(清单文案)。

### 变更

- 公司日历改版:月卡按容器宽度排 4 / 3 / 2 / 1 列、同高;只有例外的日子上色 —— 放假绿底连成一条(角标「休」,首日写节日名)、休息日上班琥珀底(角标「班」)、今天实心圆,上班与每周休息日只写数字;与国家安排不同、手工指定的日子另有一个小点。
- 来源名不再写在格子和图例里(悬停提示、读屏名与清单里的厂休仍写);图例固定三项:放假、调休上班、休息。
- 用词:来源 `swap` 由「对调」改为「调休」,「休息日上班」改为「调休上班」;英文为 `Shifted`、`Make-up workday`,来源 `shift` 为 `In lieu`。
- `companyCalendarMarker` 的放假点由红色改为绿色。

### 修复

- 负数的约数提示写作「≈−2.2万」「≈ −12.50 吨」(此前负号在「≈」前);`Money readable`、`Quantity readable` 与 `formatReadableMoney` / `formatReadableWeight` 同步。

## 0.113.0

宿主无需改动即可升级;锁定操作列按钮像素位置或「每行各自居中」的截图、几何断言要更新。操作列手写的 `maxWidth` 若小于整块动作的宽度,改为删掉。

### 新增

- `actions` / `actionsColumn` 新增 `maxInline`(缺省 2,可写 3):每行直接露出的动作数,其余进「⋯」。三个动作都要直接看到的表格(单证清单)写 3。
- `@easy-enterprise/ui/antd/guide-tour` 导出 `isCoveredByModal(element)` 与 `topmostModal()`:自己决定下一步指哪里的宿主,用与 `GuideTour` 相同的「最上层模态」判断。
- `PdfPreview` 新增 `onReady`:打开的文档第一次画出页面时调一次(重试重开后重新计),用于「看到内容才能确认」;之后的失败仍走 `onError`。

### 变更

- 表格操作列按列对齐:从右数第 k 个动作在各行落在同一列,只有一个动作的行落在最右一列,有「⋯」时它在最右列;列宽取本页该列最宽的动作,表头标题对着整块居中。全部操作列缺省如此,换页、增减行、动作变化、虚拟滚动后自动重算。手机卡片的操作区不变。
- 表格操作列与 `ListRow` 操作条的动作更紧凑:相邻动作的文字间距由 26px 收为 14px,点击区高度仍为 24px。
- 操作列里进行中的动作把转圈画在自己的文字上,宽度不变,同列其余行不移动。
- 选择类字段(`FieldSelect`、`FieldAutoComplete`、`EntityPicker`、`TreePicker` 等)与 `PlateInput` 是块级盒:直接放在普通块容器里时铺满一行;要窄用 `w-*`。弹性 / 栅格容器与 `Field` 里的外观不变,裸 antd `Select` 不受影响。

### 修复

- 选择类字段与 `PlateInput` 放在块容器(如 `ui-stack` 的一行)里,聚焦时不再上下移动几像素。
- 一页有大量表单栅格时打开更快:所有栅格的排版读写合成一批,没有可收格子或空标签带的栅格不再读排版,挂载后宽度没变不重算。
- `ui-stack*` 里排在第一行的可搜索选择框,聚焦时不再下移一档行距(antd 聚焦时在它前面插入朗读节点,被当成了第一行)。
- `GuideTour` 的目标在叠开的第二层侧滑或对话框里时不再一打开就结束:只看最上层模态是否盖住目标。
