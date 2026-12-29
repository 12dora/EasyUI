# 图表（`@easy-enterprise/ui/charts`）

自绘 SVG 图表与图表小工具，**不依赖任何图表库**（bundle 门禁禁止本入口引入 recharts / d3 / antd / next）。`./charts` 不进根入口（根入口规则见 [COMPONENTS.md](./COMPONENTS.md)）；Next 宿主在客户端组件里 import。令牌（`CHART_TOKENS` / `CHART_HEIGHT`）从 `@easy-enterprise/ui/chart-theme` 取；`ChartCard` / `Sparkline` 在 `./primitives`。

## 选哪个

| 需要 | 用 |
|---|---|
| 时间序趋势（单指标） | `LineChart`；累计量 / 规模感用 `area` |
| 同量纲的几个指标一起看趋势（开票与回款、计划与实际） | `LineChart` 多序列：每点带 `series`，一条序列一条线 |
| 当月 / 本季还没过完 | 任一时间序图加 `incompleteFrom="2025-06"`（虚线 / 浅色 + 图例与提示框标注「未完成期」） |
| 分类对比（单指标，可按 `series` 给柱取色） | `ColumnChart` |
| 同一分类里的构成（渠道、产品线） | `ColumnChart stacked` / `BarChart stacked` |
| 盈亏、增减、偏差（有负值） | `ColumnChart` / `BarChart` 直接传负值；要按正负分色加 `ramp="diverging"` |
| 按大小着色（积压、密度、分级） | `ramp="sequential"` |
| 有序分档（账龄 0-30 / 31-60 / …、等级、阶段） | `ramp="ordinal"`：按分类先后由浅到深，与值大小无关 |
| 两个量纲不同的指标（金额 + 比率） | `ComboChart`（柱 + 右侧副轴折线） |
| 排名 / 分布（TOP N，标签长） | `BarChart`（横向，自适应高度） |
| 占比 | `PieChart`（缺省环形） |
| 构成比例 / 互斥计数 | `CompositionBar` / `CountSegmentBar` |
| 行 × 列强度（周几 × 小时、班次 × 日期） | `HeatmapChart`：`cells` + `rowLabels`，0 值中性底色，7 档顺序色阶 |
| 统计卡里的迷你趋势 | 根入口 `Sparkline` |
| 目标线、及格线、均值、事件标记 | `LineChart` / `ColumnChart` / `BarChart` 的 `references` |
| 比率 / 分数轴固定范围，刻度带 % / 时长 | `valueDomain={[0, 100]}` + `formatTick` |
| 分组柱、散点、参考区间 | 宿主图表库；入场动画交给 `useChartMountAnimation(ready)` |

## 用法

```tsx
import { ChartCard } from "@easy-enterprise/ui/primitives/chart-card";
import { SegmentedToggle } from "@easy-enterprise/ui/primitives/segmented-toggle";
import { LineChart, BarChart, barChartHeight } from "@easy-enterprise/ui/charts";

<ChartCard title="月度趋势" actions={<SegmentedToggle value={metric} options={METRICS} onChange={setMetric} aria-label="指标" />}
  loading={q.loading} error={q.error} empty={rows.length === 0} onRetry={q.reload}>
  <LineChart data={rows} metricKey={metric} valueScale="money" unitLabel="元" formatValue={formatWan} aria-label="月度趋势" />
</ChartCard>

<ChartCard title="地区排名" height={barChartHeight(regions.length)}>
  <BarChart data={regions} aria-label="地区排名" />
</ChartCard>
```

「图表 + 明细表」分析面板用同一个 `ChartCard`:明细表放 `below`(图区下方、分隔线之后,不受图区三态影响,表格自带加载 / 空态),口径 / 更新时间 / 「查看全部」放 `footer`。数据加载用 `loading`(不是 `busy`)。

- 数据点：点间距 ≥ `DOT_MIN_SPACING`（24px）时折线每点画常驻圆点；更密（日序列等）只画线，悬停 / 键盘聚焦的点才出圆点，孤点（前后缺失）仍常驻；组合图的折线同理（按分类间距）。`data-point-*` 组每点都在。
- 数据：`{ label, value: number | null, series? }`（折线按 `series` 分成多条线，见「多序列折线」）。数值轴缺省含 0 线（`valueDomain` 见下）；`null` / NaN / ±Infinity 是缺失：折线断开（`connectNulls` 连线），柱 / 条 / 饼按 0。负值真实绘制：柱向 0 线下、条向 0 线左、折线到 0 线以下，0 线加深（`data-part="chart-zero"`），提示框报原值，读屏摘要追加「N 项为负值」；只有饼图（份额不能为负）按 0。
- 尺寸：宽度用 `useElementSize` 实测（SSR / 首帧 640），`viewBox` 与像素 1:1；高度缺省 `CHART_HEIGHT`（240，与 `ChartCard` 一致），`BarChart` 缺省 `barChartHeight(行数)`（120–360）。条图行高 = clamp(图区高 / 行数, 18, 28)，总高 = max(容器高, 行数 × 行高 + 边距)：行多到 18px 也放不下时图区在容器内纵向滚动（`data-part="chart-scroll"`），不会画到容器外。
- 刻度：`valueScale` = `money`（一根轴一个单位，万 / 亿 · K / M）、`integer`（整数刻度）、`number`；`formatTick`（折线 / 柱）覆盖刻度文字（`mm:ss` 时长、`%`），左侧留白按格式化后的宽度算，提示框 / 摘要仍用 `formatValue`；分类轴（折线 / 柱 / 组合图）按估算文字宽度抽样：相邻显示的标签间距 ≥ 较宽者 + 6px，从不因拥挤截断成「…」，首尾放得下时总保留；`YYYY-MM-DD` 写 `M/D`（首个与元旦写 `YYYY/M/D`）、`YYYY-MM` / `YYYY-Qn` 紧凑书写（年初写年份），并优先落在换月 / 季度起点；首尾标签夹在图区内、不伸出画布；只有超过 6em 的长分类名截断到 6em。`categoryTick={(label, index, labels) => 文字 | null}` 自定刻度文字（`null` = 该处不写，如日序列只在月初写 `10月`），选出的标签仍会自动抽样防重叠；提示框总给完整标签。
- 提示框：HTML 浮层，夹在图内，靠边翻到光标另一侧；高亮时其余标记调暗；`unitLabel` 显示在右上角并拼进数值。光标在同一项上移动只移动提示框，不重画整张图。
- 触屏：点按（`pointerdown`）即显示，手指抬起不收起，点图外收起；折线 `touch-action: pan-y`，横向拖动逐点查看、纵向仍滚页面。
- 键盘：有数据的图可聚焦（`tabIndex=0`），←/→（↑/↓）逐项、Home / End 首尾，提示框落在标记中心，内容经 `aria-live` 播报；提示框开着时在全库 Esc 层栈里（第一次 Esc 只收提示框，所在的对话框等下一次）；失焦收起。
- 换指标：传 `metricKey`。指标或数据变了，旧图淡出、新图淡入，容器高度取两者较大值，提示框清空。`motion="none"` / 系统减少动态 / `MotionPolicy level="none"` 直接替换。
- 颜色：`colors`（色板）/ `color`（单色：折线、柱、条全部同色；饼图不认 `color`，扇区必须可区分），一律写 CSS 变量串（`rgb(var(--action))`），主题 / 明暗 / 主色切换时实时跟随；不要传 `resolveChartColor` 的快照值;缺省色板 = `CHART_TOKENS.series`,取色规则见下文「颜色」。
- 空：`data` 为空（饼图合计为 0）只画一张空 SVG（`data-part="chart-empty"`）；卡片里的空态用 `ChartCard empty`。
- 无障碍：SVG `role="img"`，名称取 `aria-label` → `unitLabel` → 图类型；`aria-describedby` 指向自动摘要（「共 12 项，最高 …，最低 …」，有负值 / 未完成期 / 副序列时依次追加分句）与键盘提示，文案在 `CHART_LABEL_CATALOG`，`labels` + `locale` 逐键覆盖。
- 测试：`testId` 落在量宽容器上，交叉淡入淡出层为 `${testId}-frames`（过渡中舞台带 `data-crossfading`），提示框 `${testId}-tooltip`、单位标注 `${testId}-unit`（组合图左上主轴单位 `${testId}-unit-start`）、序列图例 `${testId}-legend`（项带 `data-legend-label`）；堆叠段另带 `data-point-series`，未完成期标记带 `data-incomplete`；数据点带 `data-point-label` / `data-point-value`，提示框 `data-part="chart-tooltip"`，播报区 `data-part="chart-announce"`；饼图图例放不下时末行 `data-part="chart-legend-more"`（「+N 项」）。

### 图型扩展（同一套轴、提示框、键盘、触屏与淡入淡出）

- **多序列折线**：`LineChart` 的 `data` 里有两个及以上 `series` 就是多序列，宿主把每个分类按序列摊成多个点：`[{ label: "2025-06", value: 120, series: "开票" }, { label: "2025-06", value: 95, series: "回款" }, …]`。分类次序 = 各序列标签次序的稳定合并（每条序列内的先后都保留，互不约束的按首次出现；按月 × 序列或按序列 × 月、某序列缺月都得到时间顺序），序列按 `series` 首次出现顺序（同一序列同一分类重复时取第一个点）；有两个及以上有名序列时，没写 `series` 的点被忽略（开发期 `console.warn`），不生成无名序列；某序列缺某分类就在那里断开（`connectNulls` 同单序列）。各线依次取线条档色板（`colors` 给了按它取；不认 `color`，各线必须可区分），上方单行图例（线段色块，放不下省略为「+N 项」，有未完成期再追加虚线色块），明暗 / 主题切换实时跟随。悬停 / 键盘按分类吸附，同一分类上各序列的点一起高亮，提示框逐行列出「色块 序列 数值 单位」（`data-part="chart-tooltip-row"`，缺值的序列不列），播报逐个读出；读屏摘要为「共 12 项，2 条折线，开票最高 …，最低 …，回款最高 …，最低 …」。未完成期每条线各自虚线、空心点；多序列不画面积（`area` 只用于单序列）。线组 `data-part="chart-line"` 与数据点带 `data-series` / `data-point-series`。只有一个序列（或都不写 `series`）时与单指标折线完全相同。量纲不同（金额 + 比率）仍用 `ComboChart`。
- **面积**：`LineChart area`（仅单序列）。与折线共用布局、吸附、键盘与参考线；填色是线色的低不透明度，网格线仍可见。
- **未完成期**：`LineChart` / `ColumnChart` / `ComboChart` 的 `incompleteFrom`（分类标签，含该期）。折线从前一个有值点起画虚线、点空心；柱浅填充 + 同色虚线描边；图例追加虚线色块「未完成期」（三种图统一用轴色 `CHART_TOKENS.axis`，表示「虚线 = 未完成」，不代表某个序列），提示框副标题行标「未完成期」，读屏摘要追加「2025-06 起为未完成期」。标签找不到时不标注。按「截至今日」判断当月用 `isPartialMonth(month, asOf)`。
- **堆叠**：`ColumnChart stacked` / `BarChart stacked`。同 `label` 的点按 `series` 首次出现顺序叠成一根柱 / 一行条；正值向上（右）、负值向下（左）各自成堆，不互相抵消。各段按序列取色板色，图上方单行图例（放不下省略为「+N 项」）；悬停 / 键盘逐段查看（分类优先），提示框次要行给「合计 …」；读屏摘要按分类合计报最高 / 最低。堆叠时不认 `ramp` / `color`。条图高度按分类数算：`barChartHeight(分类数)`。
- **柱线双轴**：`ComboChart`。`data` + `seriesLabel` + `unitLabel` 是柱（左轴，单位在左上）；`line: { data, label, unitLabel?, valueScale?, formatValue?, color?, valueDomain?, formatTick? }` 是折线（右侧副轴，单位在右上，按 `label` 对到柱的分类上，缺的分类断开）。分类只由柱 `data` 定义：`label` 不在柱数据里的折线点不画；柱 `data` 为空时整张图按空图处理（读屏「暂无数据」），即使折线有值。副轴刻度与主轴网格同格数、0 线同位（主轴 0 线以下没有格子而折线有负值时退回副轴自己的刻度）；给了 `line.valueDomain` 时副轴按折线规则（可不含 0，如比率 `[0, 100]`、分数 `[60, 100]`），不再对齐主轴网格。主轴 `valueDomain` / `formatTick` 同柱图（总含 0），副轴刻度文字用 `line.formatTick`。每个分类整列是热区，提示框同时给柱值与折线值，摘要追加「<折线名>最高 …，最低 …」。
- **色阶填充**：`ColumnChart` / `BarChart` 的 `ramp`。`sequential` 按值在 [最小, 最大] 等分 7 档取 `CHART_TOKENS.sequential`；`ordinal` 按分类在 `data` 里的先后均匀铺满同一组 7 档（首个最浅、末个最深，只有一个分类时取最深档），用于账龄、等级这类有序分档 —— 「越靠后越深」由顺序决定，不随值大小跳色；`diverging` 以 0 为中点，|值| / 最大 |值| 分 3 档取 `negative` / `positive`，0 取 `mid`。色阶是第二通道之外的强调，数值仍靠轴与提示框读。
- **参考线**：`LineChart` / `ColumnChart` / `BarChart` 的 `references`，可多条：`{ value, label? }` 是数值参考线（折线 / 柱水平、条竖直），`{ category, label? }` 落在该分类中心（折线 / 柱竖直、条横穿该行；分类找不到不画）。虚线、`CHART_TOKENS.reference` 色、标签在线端，`data-part="chart-reference"`；数值参考线总在轴范围内（轴为它延伸）；读屏摘要逐条追加「及格线 60」（无标签时「参考线 60」，数值经 `formatValue`）。
- **数值轴范围**：`valueDomain={[下限, 上限]}`（折线 / 柱 / 条同一个属性；组合图主轴 `valueDomain`、副轴 `line.valueDomain`）。轴恰好是该范围，刻度取范围内的「好看」步长整倍数（`domainTicks`）；数据 / 参考线超出时超出的一侧延伸到下一个整倍数，不裁数据。折线可不含 0（分数轴 `[60, 100]`，面积填到轴下沿）；柱 / 条从 0 起画，范围总含 0。条图没有刻度文字，`valueDomain` 只定条长的比例。
- 纯函数（可单测，自绘也能用）：`categoryStacks`、`alignedTicks`、`sequentialIndex` / `ordinalIndex` / `divergingIndex`、`areaPath`、`splitIncomplete` / `incompleteIndex`、`legendRow`、`restingDots`（`series-geometry.ts`）；`categoryTicks(labels, centers, [左, 右], tick?)` / `defaultCategoryTick`（`category-ticks.ts`，分类轴抽样与夹边）；`niceTicks(max, { min })` 给出含 0、可向下延伸的刻度；`domainTicks(domain, dataMin, dataMax)` 给出固定范围的刻度；`valueAxis(max, scale, locale, min, { domain, formatTick })` 组装数值轴。

### 构成条 / 计数条

`CompositionBar`(按 |value| 占比)与 `CountSegmentBar`(按计数 `flex-grow`)共用同一套属性:

- 分段 `segments`:`{ key, value, color?, label? }`;`color` 缺省按数组位置取 `CHART_TOKENS.series`,状态类计数用 `CHART_TOKENS.semantic.{success,warning,danger}`;`label` 缺省用 `key`。0 值段不进轨道。
- 尺寸 `size`:`xs` 6px / `sm` 8px / `md` 12px;构成条默认 `md`,计数条默认 `sm`。
- 动效 `motion`:首帧(含 SSR 输出)直接是最终比例,不从 0 生长;之后数据刷新才过渡尺寸(state 档);`"none"` / MotionPolicy none / 系统减少动态时直接到位。
- 图例 `legend`:`true` 默认图例(色块 + 名称 + 数值),`false` 不显示,节点替换,函数拿到原始分段(含 0 值,颜色已补全);构成条默认不显示,计数条默认显示可见段。
- 全 0 / 空:只画中性轨道,根节点 `data-empty="true"`,读屏名取 `labels.empty`;计数条的**默认图例**换成同一文案,宿主传的节点 / 函数照常渲染(函数拿到含 0 值的分段)。
- 文案 `labels` + `locale`;读屏名 `aria-label` 覆盖;`testId` 落根节点,轨道 / 图例为 `${testId}-track` / `${testId}-legend`。

### 热力格

`HeatmapChart`:`cells: { row, col, value }[]`(缺的格子 0)+ `rowLabels`(行数)+ 可选 `colLabels` / `cols`(缺省 24)/ `colTickStep`(缺省 3)。

- 色阶:`heatmapLevel(value, max, steps)` 0 = 中性底色(`bg-paper-deep`,不是最浅一档),1…`steps` 取 `CHART_TOKENS.sequential`;任何正值至少是最弱一档。
- 尺寸:格子随容器宽度伸缩,窄于每格 14px(`compact` 10px)横向滚动;行高缺省 22px(`compact` 16px),给 `height`(总高,含列标签与图例)时按它撑满(18–40px;`compact` 12–24px),行放不下时网格在框内纵向滚动(`heatmap-scroll`),图例留在框底。
- 提示框 / 键盘:`formatTooltip` 给 `{ title, value }`(缺省「行标签 列标签」+ 千分位数值);指针、触屏、方向键 / Home / End 同一个 `ChartTooltip`,Esc 先收提示框。`summary` 是 `role="img"` 的读屏名。
- 图例 `legend`:缺省「少 / 多」两端 + 色阶(`compact` 缺省不画),`false` 不画,`{ less, more }` 自定;`labels` + `locale` 覆盖默认文案;`testId` 落根节点,另有 `${testId}-grid` / `-cell` / `-legend` / `-tooltip`。
- `data-part`:`heatmap-chart` / `heatmap-scroll`(网格的滚动框)/ `heatmap-grid` / `heatmap-col-label` / `heatmap-row-label` / `heatmap-cell`(`data-row` / `data-col` / `data-value` / `data-level`)/ `heatmap-legend`。

## 颜色

图表有**独立的色系**(`--chart-*`),不借用状态色、也不借用弱化灰。由外观解析器按 主题 × 主色 × 明暗 生成并写进 `theme.css`,`CHART_TOKENS`(`@easy-enterprise/ui/chart-theme`)只是它们的 `rgb(var(--…))` 引用,切换主题 / 主色 / 明暗实时跟随。

| 种类 | 令牌 | 什么时候用 |
|---|---|---|
| 分类色·面积档 | `CHART_TOKENS.series[0…9]` = `--chart-1 … --chart-10`;浅底 `CHART_TOKENS.seriesSoft` | **面积**:柱、饼 / 环片、面积、构成条。无顺序、无好坏的类别(地区、产品线、部门),按下标顺序取色:第 1 个 = 主色色相(蓝)、冷暖交替,相邻序列互相易区分(含色弱);10 个以内不会重复,超过 10 类请合并成「其他」。舒适偏浅,对底色只有 ≥ 1.5:1,所以必须配白色分隔线 / 图例 / tooltip / 直接标签读数 |
| 分类色·线条档 | `CHART_TOKENS.seriesStrong[0…9]` = `--chart-1-strong … --chart-10-strong` | **线、点、小标记、迷你图描边、用序列色写的图表文字**。与面积档一一对应、同色相(金色朝橙偏几度),浅色下更深 / 深色下更亮,对底色 ≥ 3:1(深色 ≥ 4.5:1);第 1 个 = 主色链接档 |
| 语义色 | `CHART_TOKENS.semantic.success / warning / danger` | 只给**有好坏含义**的序列(达成 / 预警 / 逾期、通过 / 驳回)。沿用状态色的文字档(`--evergreen-ink` / `--status-pending-ink` / `--signal-ink`),不进分类色列表,分类色里也不会出现红 / 绿 / 琥珀的状态色值 |
| 顺序色阶 | `CHART_TOKENS.sequential[0…6]` = `--chart-seq-1 … -7` | 单一指标的强弱(热力、分级着色、密度)。主色单色相;浅色下由浅到深,深色下由暗到亮 —— **下标越大越醒目**,两种明暗读法一致 |
| 发散色阶 | `CHART_TOKENS.diverging` = `{ negative[0…2], mid, positive[0…2] }` | 以某个基准为中点的正 / 负、增 / 减。`negative` / `positive` 都**由弱到强**(`[0]` 紧挨中值,`[2]` 最强);整条色阶从小到大 = `[...negative].reverse()`、`mid`、`...positive`。负向恒为暖色(橙红),正向取主色色相(主色是暖 / 绿 / 洋红 / 雅灰时改用蓝),保证红绿色弱下仍可分;发散色阶不借用 `semantic` |
| 主色家族(界面色) | `CHART_ACTION_VARS` = `--action` / `--action-hover` / `--action-soft` / `--action-ink` / `--on-action`,写 `rgb(var(--action))` | 标记要和**界面主色**一致时(与主按钮、选中行同色,表示「这就是主色」而不是「第 1 个序列」)。它是界面色,不是分类色阶:不能按下标当序列取色。`--chart-1-strong` 是主色**链接档**,`--action` 是**按钮填充**,二者不可互换 |

规则:

- 同一张图只用一种种类;颜色之外**必须有第二通道**(图例、数据标签、位置),不要只靠颜色传达信息。
- 单序列图(只有一条线 / 一组柱)缺省用 `--chart-1` / `--chart-1-strong`(`CHART_TOKENS.series[0]` / `seriesStrong[0]`,与第 2 个序列出现时同一套色板;`--chart-1` 是由主色派生的舒适面积色,不等于 `--action`),不要为了「好看」轮流上色。只有标记必须和主按钮同色时才用主色家族 `CHART_ACTION_VARS`(`rgb(var(--action))`);好坏用 `semantic`,既不用分类色也不用 `--action`;canvas 读不到变量时 `resolveChartColor("--chart-2" | "--action" | …)` 取当下快照,外观变化后重新调用。
- 好坏含义用 `semantic`,不要用分类色表示好坏,也不要拿状态色当分类色。
- **面积用 `series`,线 / 点 / 小标记 / 系列色文字用 `seriesStrong`**:同一个序列在同一张图里下标一致,同一图元只用一档(折线与它的图例色块 / 端点圆点用 `seriesStrong[i]`,柱与它的图例色块用 `series[i]`)。不要用面积档画细线(对底色只有 1.5–3:1,线会发虚),也不要用线条档铺大面积(整张图发暗发闷)。
- 对比度分两档:面积档对底色(`paper` / `paper-deep`)≥ 1.5:1(浅色),面积的可读性靠白色分隔线、图例、tooltip、直接标签;线条档 ≥ 3:1(WCAG 非文字对比度),深色下两档都 ≥ 4.5:1,可直接承载数据标签。文字标签仍用 `--ink` / `--ink-soft`,序列色只用于「与某一序列对应」的小字(如端点标签)。
- 图表组件已按两档取色:`LineChart` 描边 / 数据点 / 悬停点、`ComboChart` 的折线 / 圆点 / 折线图例用 `seriesStrong`;柱、条、扇区、堆叠、构成条与面积填充用 `series`(面积图的顶线用 `seriesStrong`)。宿主传 `colors` / `color` 时两档共用宿主色,细线对比度由宿主负责。
- 色相集合固定:蓝(主色)、橙、青绿、浅金、紫(唯一的紫)、灰蓝、珊瑚红、天蓝、玫瑰粉、黄绿;参考 AntV G2 5 / Tableau 10 / Observable 10 与 Datawrapper 的配色规则(浅色降彩度、不用霓虹、绿偏离纯绿、相邻明度错开)。
- 相邻序列的区分度(面积档 ΔE OK ≥ 0.08;色弱模拟后 ≥ 0.025)、两档的对比度由 `src/appearance/chart-palette.test.ts` 对全部 主题 × 主色 × 明暗锁定;陈列站「图表色板」页可按当前外观查看全部令牌和示例。
- canvas 库读不到 CSS 变量时用 `resolveChartColor(变量名, alpha?)`(只取调用当下的值);JS 侧要整组色值用 `appearanceTokens(theme, scheme, accent).chart`。

实体头像(`EntityAvatar`)使用另一组固定的 `--avatar-N` 令牌,不随主色变化,与图表色系互不共用。

## 小工具

自己画图时复用同一套：量尺寸用 `useElementSize`（`@easy-enterprise/ui/primitives`），`useMergedChartRefs`、`useChartTooltip` + `ChartTooltip`（内容 `content` 与坐标仓库 `position` 分开；自绘时用 `createChartTooltipPosition()`）、`KeyedCrossfade lockHeight`(换指标交叉淡入淡出、锁高)、`AxisX` / `AxisY`（`side="end"` 副轴）/ `valueAxis` / `axisFromTicks`、`ChartLegendRow`，以及 `geometry` 的纯函数（`niceTicks`、`categoryTicks`、`bandLayout`、`pieSlices`、`clampTooltipPosition` 等）。
