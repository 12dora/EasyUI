# EasyUI 设计规范

适用范围：所有接入 `@easy-enterprise/ui` 的企业内部应用。页面编写规则见 [`UI-RULES.md`](../UI-RULES.md)，本文只给令牌、尺寸与组件契约。
本规范是新组件评审与宿主页面验收的依据；与代码冲突时以本规范为准并修正代码。

- 令牌真值：`src/theme.css`（CSS）与 `src/tokens.ts`（TS，供 antd 与 JS 使用），二者由测试锁定一致。
- 本文出现的每个 CSS 变量都必须在 `theme.css` 中声明，`src/design-spec.test.ts` 自动核对。

---

## 1. 令牌

### 1.1 颜色语义

颜色变量存 RGB 通道（如 `31 35 41`），用法 `rgb(var(--ink))` 或 Tailwind 类 `text-ink`、`bg-paper`、`bg-action`。
下表的值是默认预设 `navy`（海军蓝）浅色；其他预设、主色与深色见 1.1a。

| 角色 | 令牌 | 值 | 用途 | 不要 |
|---|---|---|---|---|
| 操作色 | `--action`（`bg-action`） | #0F172A | 主按钮、开关开、勾选框 / 单选、进度填充、滑块、页签下划线、步骤条当前步、日历选中日 | 承载大段文字 |
| 操作悬停 | `--action-hover`（`hover:bg-action-hover`） | #1C2639 | 主按钮悬停 | 静态填充 |
| 选中浅底 | `--action-soft`（`bg-action-soft`） | #EEEFF0 | 选中筛选、分页当前、表格选中行 | 大面积背景；导航当前项（用 `--nav-active-soft`） |
| 选中文字 | `--action-ink`（`text-action-ink`） | #0F172A | 选中浅底上的文字 | 填充 |
| 操作色上的文字 | `--on-action`（`text-on-action`） | #FFFFFF | 主按钮等操作色填充上的文字与图标（深色下为深色字） | 写在别的底上 |
| 链接 / 焦点色 | `--amber` | #1B4CCA | 链接、焦点环、`::selection`、信息状态 | 任何填充（信息浅底除外） |
| 信息浅底 | `--amber-soft` | #EBF1FF | 信息提示 / 徽标浅底 | 选中态（用 `--action-soft`） |
| 次级按钮浅底 | `--secondary-fill` / `--secondary-fill-hover` / `--secondary-ink`（`bg-secondary-fill` / `text-secondary-ink`） | #E8EDFA / #DBE2F7 / #1B4CCA | `Button variant="secondary"`：链接档叠在卡片底上 10% / 16%（深色 20% / 25%，文字取链接亮一档保证 AA） | 信息提示浅底（用 `--amber-soft`）；选中态 |
| 导航选中 | `--nav-active`（`text-nav-active` / `bg-nav-active`） | #1B4CCA | 侧栏 / 窄轨 / 移动导航当前项的指示条、文字与图标（= 链接档，深色下是它的亮档） | 按钮、开关等填充（用 `--action`） |
| 导航选中浅底 | `--nav-active-soft`（`bg-nav-active-soft`） | #EDF1FB | 导航当前项底：`--nav-active` 叠在卡片底上的实色浅底（浅色 8%、深色 14%），随主色变化 | 大面积背景；表格选中行（用 `--row-selected`） |
| 图表色 | `--chart-1 … -10`、`--chart-1-strong … -10-strong`、`--chart-*-soft`、`--chart-seq-1 … -7`、`--chart-div-*` | 见 1.1b | 图表的分类 / 顺序 / 发散色系，独立于状态色，随主色 × 明暗生成 | 当按钮 / 文字色；表示状态 |
| 头像色 | `--avatar-1 … -8`、`--avatar-*-soft` | 见 1.1b | `EntityAvatar` 的固定分类色，不随主色变化 | 当图表色 |
| 链接按下 | `--amber-active` | #1740AA | 链接按下态（antd `colorLinkActive`） | 静态文字 |
| 遮罩 | `--overlay-scrim` | #1F2329 | 对话框 / 侧滑面板遮罩，配合透明度（`bg-overlay-scrim/45`，不加 backdrop-blur） | 用 `--ink` 做遮罩（深色下会变白雾） |
| 阴影墨色 | `--shadow-ink` | #1F2329 | 三档阴影的颜色（深色下为纯黑） | 手写阴影颜色 |
| 危险 | `--signal` | #E5484D | 删除类操作填充、必填星号、错误图标、未读圆点 | 承载文字 |
| 危险文字 | `--signal-ink` | #CB2634 | 字段错误、加载失败、危险菜单项文字 | 填充 |
| 危险浅底 | `--signal-soft` | #FDECEE | 错误提示条 / 徽标底 | 承载文字以外的强调 |
| 成功 | `--evergreen` | #16A34A | 成功填充、图标 | 承载文字 |
| 成功文字 | `--evergreen-ink` | #0B7A45 | 成功提示、启用徽标文字 | 填充 |
| 成功浅底 | `--evergreen-soft` | #E7F6EE | 成功提示条 / 徽标底 | — |
| 靛蓝 | `--bond` | #4F46E5 | 「进行中」状态（`Badge` / `defineStatusMap` 的 `tone: "progress"`）；属性（题型、来源、角色…）一律用文字，不进徽标。填充与文字共用，已过 AA | 与操作色混用；当信息色用（信息用 `--amber-soft` 浅底，即 `Badge tone="info"`） |
| 品红 | `--plum` / `--plum-ink` | #C026D3 / #A21CAF | 品红填充 / 文字，无状态含义；`Badge` 没有对应色调，组件不使用 | 表示成功 / 失败；当徽标色 |

规则：

1. 「深色统一」：凡是「已选中 / 开启 / 主操作」都用操作色族（`--action*`），亮色主色不做填充；唯一例外是导航当前项（侧栏 / 窄轨 / 移动导航 / 底栏）用 `--nav-active*`。`--amber` 是链接 / 焦点色（主色压深 25%），随主色变化。
2. 颜色一旦承载文字，必须用 `-ink` 变体（`--signal-ink`、`--evergreen-ink`、`--status-pending-ink`）；
   填充、边框、图标用基础色。所有 `-ink` 均在 `--paper` 与 `--paper-deep` 上达到 WCAG AA 4.5:1。
3. 提示条 / 徽标的浅底用实色 `-soft`（`--signal-soft`、`--evergreen-soft`、`--status-pending-soft`、信息 `--amber-soft`），
   不要用 `rgb(var(--signal) / 0.08)` 这类透明叠色：叠在灰画布上会变暗，文字掉到 AA 以下。
4. 颜色不是唯一信号：状态同时有文字或图形（徽标文字、▲▼）；图表同样要有图例 / 数据标签 / 位置这第二通道。

### 1.1a 外观：主题预设、主色、深色

`<html>` 上三个属性重指上面的颜色令牌：`data-theme`（预设，缺省 = `navy`）、`data-color-scheme`（解析后的 `light` / `dark`）、
`data-accent`（主色，缺省 = 预设自带）。不带属性时就是 `navy` 浅色。用户只看到「主题 / 主色 / 模式」三项（另有跟随全站、管理员锁定）。

- 预设：`navy` 海军蓝（默认）、`cloud` 云白、`gray` 雅灰、`corporate` 商务蓝、`indigo` 靛紫、`jade` 松石绿、`orange` 活力橙。
  主色：`sky` 晴空蓝、`corporate` 商务蓝、`indigo` 靛紫、`grape` 葡萄紫、`jade` 松石绿、`forest` 森林绿、`orange` 活力橙、`rouge` 胭脂红、`gray` 雅灰。
- 派生规则（`src/appearance/palette.ts`，与定稿预览页一致）：
  - `--action` = 主色的深色版：晴空蓝 → 恰好 #0F172A；雅灰预设 → #18181B；活力橙预设混向暖黑 #1C1917 68%；其余混向 #0F172A 68%；
    深色下 = 主色混白 62%。`--action-hover` 浅色混 #334155 35%、深色混白 30%。
  - `--action-soft` = 白底上 7% 操作色（深色：卡片底上 16%）；`--action-ink` = 操作色（深色：混白 25%）；`--on-action` = 白（深色 #141518）。
  - `--amber` = 主色混 #0F172A 25%（深色混白 20%）；`--amber-soft` = 白底上 9% 主色（深色：卡片底上 18%）。
  - `--nav-active` = `--amber`；`--nav-active-soft` = 卡片底上 8% `--nav-active`（深色 14%）。`--chart-*` 图表色系由 `--amber` 推出（1.1b）。
- 单一来源：`src/appearance/`。`pnpm theme:css` 生成 `theme.css` 里 `<easy-appearance:generated>` 标记之间的选择器块；
  `src/appearance/theme-css.test.ts` 核对不许漂移，并模拟层叠核对每个「预设 × 明暗 × 主色」组合与 JS 侧
  `appearanceTokens(theme, scheme, accent)`（antd：`colorPrimary` = action，`colorLink` = amber）逐项相等。改色值只改 TS，再运行脚本。
- 深色只有一套：底面、文字、语义色、遮罩、阴影墨色共用；预设在深色下只贡献主色。深色下卡片有一档极弱纯黑投影，层级主要靠卡片对画布 ≥ 1.2:1；遮罩与阴影墨色纯黑。
- `cloud`（云白）：画布与卡片同为白色，卡片靠发丝线分隔、无阴影。
- 对比度：`src/appearance/contrast.test.ts` 对 7 预设 × 2 明暗 × 10 种主色（含预设自带）逐项计算 WCAG：`--ink*` 在 paper / paper-deep /
  paper-subtle 上 ≥ 4.5:1；`-ink` 文字在底面、白底透明色洗与实色 `-soft` 浅底上 ≥ 4.5:1；`--on-action` 在 `--action` 上、
  `--action-ink` 在 `--action-soft` 上 ≥ 4.5:1；链接色在 paper / paper-deep 上 ≥ 4.5:1、焦点环 ≥ 3:1；`--nav-active` 在 `--nav-active-soft` 与 paper 上 ≥ 4.5:1。目前没有 3:1 大字例外；
  唯一不保证的是「透明色洗叠在灰画布上」（定稿语义文字色在那里只有 4.3–4.5:1），所以规则 3 要求实色浅底。

浅色(其余令牌各预设相同，见 1.1 / 1.3):

| 令牌 | `navy` | `cloud` | `gray` | `corporate` | `indigo` | `jade` | `orange` |
|---|---|---|---|---|---|---|---|
| `--paper-deep` | #F4F5F7 | #FFFFFF | #F5F5F4 | #F2F5F9 | #F4F4F8 | #F2F6F5 | #F6F4F1 |
| `--paper-subtle` | #F7F8FA | #F7F8FA | #F8F8F7 | #F6F8FB | #F8F8FB | #F6F9F8 | #F9F7F5 |
| `--amber` | #1B4CCA | #1B4CCA | #41434F | #0C50A5 | #4A55A8 | #0E6362 | #953714 |
| `--amber-soft` | #EBF1FF | #EBF1FF | #EFEFF0 | #E9F1FB | #F1F2FB | #E9F3F2 | #FAEEE9 |
| `--action` | #0F172A | #0F172A | #18181B | #0E2F5E | #283260 | #0F3742 | #512613 |
| `--action-hover` | #1C2639 | #1C2639 | #21262F | #1B355B | #2C375C | #1C3B49 | #472F2A |
| `--action-soft` | #EEEFF0 | #EEEFF0 | #EFEFEF | #EEF0F4 | #F0F1F4 | #EEF1F2 | #F3F0EE |
| `--on-action` | #FFFFFF | #FFFFFF | #FFFFFF | #FFFFFF | #FFFFFF | #FFFFFF | #FFFFFF |

深色(底面、文字、语义色所有预设共用，见下表):

| 令牌 | `navy` | `cloud` | `gray` | `corporate` | `indigo` | `jade` | `orange` |
|---|---|---|---|---|---|---|---|
| `--paper-deep` | #0D0E10 | #0D0E10 | #0D0E10 | #0D0E10 | #0D0E10 | #0D0E10 | #0D0E10 |
| `--paper-subtle` | #282A30 | #282A30 | #282A30 | #282A30 | #282A30 | #282A30 | #282A30 |
| `--amber` | #7CA2FF | #7CA2FF | #B4B4BB | #7BB5F5 | #A5ADF3 | #63D0C5 | #F5A77B |
| `--amber-soft` | #2B354E | #2B354E | #37393F | #2A394C | #34374B | #253F41 | #463630 |
| `--action` | #C1D3FF | #C1D3FF | #DBDBDF | #C0DCFA | #D4D8F9 | #B5E9E3 | #FAD5C0 |
| `--action-hover` | #D4E0FF | #D4E0FF | #E6E6E9 | #D3E7FC | #E1E4FB | #CBF0EB | #FCE2D3 |
| `--action-soft` | #3A3E4A | #3A3E4A | #3E4044 | #3A4049 | #3D3F49 | #384245 | #433F3F |
| `--on-action` | #141518 | #141518 | #141518 | #141518 | #141518 | #141518 | #141518 |

共享令牌(浅色 = 默认预设 navy;深色所有预设共用):

| 令牌 | 浅色 | 深色 |
|---|---|---|
| `--paper` | #FFFFFF | #202227 |
| `--paper-deep` | #F4F5F7 | #0D0E10 |
| `--paper-soft` | #FFFFFF | #282A30 |
| `--paper-subtle` | #F7F8FA | #282A30 |
| `--ink` | #1F2329 | #E8EAED |
| `--ink-soft` | #4E5969 | #A8ADB5 |
| `--ink-faint` | #646A73 | #9198A1 |
| `--hairline` | #E3E6EB | #34373E |
| `--hairline-strong` | #CDD2D9 | #43464E |
| `--hairline-soft` | #EEF0F3 | #2B2D33 |
| `--signal` | #E5484D | #FF6B6B |
| `--signal-ink` | #CB2634 | #FF8A8A |
| `--signal-soft` | #FDECEE | #3D1E21 |
| `--evergreen` | #16A34A | #3DD68C |
| `--evergreen-ink` | #0B7A45 | #5BE0A0 |
| `--evergreen-soft` | #E7F6EE | #17342A |
| `--status-pending` | #E8920C | #F5B342 |
| `--status-pending-ink` | #A35C00 | #F5C066 |
| `--status-pending-soft` | #FFF3E0 | #3A2E14 |
| `--bond` | #4F46E5 | #8F98F0 |
| `--plum` | #C026D3 | #D946EF |
| `--plum-ink` | #A21CAF | #E879F9 |
| `--status-draft` | #838B97 | #6B7079 |
| `--status-archive` | #4E5969 | #A8ADB5 |
| `--overlay-scrim` | #1F2329 | #000000 |
| `--shadow-ink` | #1F2329 | #000000 |

主色色板(`data-accent`;基色浅 / 深 → 链接色 `--amber` 浅 / 深 → 操作色 `--action` 浅(默认规则) / 深):

| id | 基色 | `--amber` | `--action` |
|---|---|---|---|
| `sky` | #1F5EFF / #5B8BFF | #1B4CCA / #7CA2FF | #0F172A / #C1D3FF |
| `corporate` | #0B63CE / #5AA2F2 | #0C50A5 / #7BB5F5 | #0E2F5E / #C0DCFA |
| `indigo` | #5E6AD2 / #8F98F0 | #4A55A8 / #A5ADF3 | #283260 / #D4D8F9 |
| `grape` | #7C3AED / #A78BFA | #6131BC / #B9A2FB | #322268 / #DED3FD |
| `jade` | #0E7C74 / #3CC4B6 | #0E6362 / #63D0C5 | #0F3742 / #B5E9E3 |
| `forest` | #1A7F37 / #4CC870 | #176534 / #70D38D | #13382E / #BBEAC9 |
| `orange` | #C2410C / #F2915A | #953714 / #F5A77B | #482420 / #FAD5C0 |
| `rouge` | #C2255C / #FF7AA2 | #952250 / #FF95B5 | #481B3A / #FFCCDC |
| `gray` | #52525B / #A1A1AA | #41434F / #B4B4BB | #242A3A / #DBDBDF |

### 1.1b 图表色系与头像色

图表色系由 `resolvePalette` 随 主题 × 主色 × 明暗 生成（`src/appearance/chart-palette.ts`），**不借用状态色，也不借用弱化灰**；`@easy-enterprise/ui/charts`、`CompositionBar`、`CountSegmentBar`、`ChartCard` 与宿主 recharts 共用 `CHART_TOKENS`（`chart-theme`）这一个来源。使用规则见 [CHARTS.md](./CHARTS.md) 的「颜色」。

| 种类 | 令牌 | 规则 |
|---|---|---|
| 分类色·面积档 | `--chart-1 … -10`（浅底 `--chart-*-soft`） | 柱 / 饼环片 / 面积 / 构成条用。第 1 色 = 主色色相的蓝；其余 9 个是手选色相锚点（橙 / 青绿 / 浅金 / 紫 / 灰蓝 / 珊瑚红 / 天蓝 / 玫瑰粉 / 黄绿，紫只有一个），冷暖交替，与主色最近的一个让位给蓝；舒适偏浅（OKLCH 明度浅色 ≈ 0.65–0.84，越浅彩度越低；深色 ≈ 0.70–0.88）。对 paper / paper-deep 只要求 ≥ 1.5:1（深色 ≥ 4.5:1）——面积靠白色分隔线、图例、tooltip、直接标签读数；相邻序列（含第 10 与第 1）ΔE OK ≥ 0.08，色弱模拟（protan / deutan / tritan）后 ≥ 0.025 |
| 分类色·线条档 | `--chart-1-strong … -10-strong` | 折线 / 点 / 小标记 / 迷你图描边 / 序列色文字用。同色相，浅色下压低明度（深色下抬高）到对 paper / paper-deep ≥ 3:1（深色 ≥ 4.5:1），彩度保持干净；第 1 色 = 主色链接档。**面积用面积档，线 / 点 / 小标记 / 系列色文字用线条档，同一图元不混用** |
| 顺序色阶 | `--chart-seq-1 … -7` | 主色单色相；浅色下浅 → 深，深色下暗 → 亮，下标越大越醒目；相邻档 ΔE ≥ 0.05，明度严格单调 |
| 发散色阶 | `--chart-div-neg-3 … -1`、`--chart-div-mid`、`--chart-div-pos-1 … -3` | 按数值从小到大排列；负向恒为暖色，正向取主色色相（主色是暖 / 绿 / 洋红 / 雅灰时改用蓝）；同强度正 / 负色弱模拟后仍可分 |
| 语义序列 | `CHART_TOKENS.semantic`：`--evergreen-ink` / `--status-pending-ink` / `--signal-ink` | 只给有好坏含义的序列；不进分类色 |
| 头像色 | `--avatar-1 … -8` 与 `--avatar-*-soft`（文字 + 实色浅底） | 静态：浅色 / 深色各一套，不随主题 / 主色变化，不与图表共用；文字对自己的浅底 ≥ 5:1 |

规则：图表颜色一律写 CSS 变量串（`CHART_TOKENS.*`）；单序列用 `--chart-1`（面积）/ `--chart-1-strong`（线，= 主色链接档）或 `--action`；类别超过 10 个合并为「其他」；好坏含义用 `semantic`，不要用分类色表示好坏。所有对比度与区分度阈值写成测试（`chart-palette.test.ts`、`avatar-palette.test.ts`、`contrast.test.ts`），全部 主题 × 主色 × 明暗逐项核对。

### 1.2 状态色

| 状态 | 令牌 | 典型业务状态 |
|---|---|---|
| 草稿 | `--status-draft` | 草稿、未提交（只做圆点 / 轨道，非文字 ≥ 3:1；文字用 `--ink-faint`） |
| 待处理 | `--status-pending` | 待审批、待确认、即将逾期 |
| 待处理文字 | `--status-pending-ink` | 警告提示文字、待处理徽标文字 |
| 待处理浅底 | `--status-pending-soft` | 警告提示条 / 待处理徽标底 |
| 进行中 / 正常 | `--status-active` | 已生效、进行中、已启用 |
| 终止 / 异常 | `--status-stop` | 已驳回、已停用、逾期 |
| 归档 | `--status-archive` | 已归档、已关闭 |

状态色**只**表示状态，不用于按钮、链接等装饰。图表里只有「有好坏含义的序列」（达成 / 预警 / 逾期）可以用状态色（`CHART_TOKENS.semantic`），类别序列用独立的图表色系（1.1b）。后端状态枚举映射用 `defineStatusMap` + `StatusBadge`；正常态与终态是 `none` 纯文字。

### 1.3 文字、底面与分隔线

| 类别 | 令牌 | 值 | 用途 |
|---|---|---|---|
| 主文字 | `--ink` | #1F2329 | 标题、正文、数值 |
| 次文字 | `--ink-soft` | #4E5969 | 标签、说明、次要信息 |
| 弱文字 | `--ink-faint` | #646A73 | 时间、计量单位、占位（不得再调浅） |
| 主底 | `--paper` | #FFFFFF | 卡片、对话框 |
| 画布 | `--paper-deep` | #F4F5F7 | 页面工作区底色 |
| 弱底面 | `--paper-subtle` | #F7F8FA | 表头、行悬停、卡片内的内嵌面板（代替内层边框） |
| 输入框底 | `--paper-soft` | #FFFFFF | 原生输入框填充 |
| 分隔线 | `--hairline` | #E3E6EB | 卡片边框 |
| 强分隔线 | `--hairline-strong` | #CDD2D9 | 需要强调的边界（输入框悬停除外） |
| 弱分隔线 | `--hairline-soft` | #EEF0F3 | 表格行线、卡片内部细分 |

少用边框：卡片保留 1px `--hairline`；卡片里的内层面板用 `--paper-subtle` 底色而不是再套边框；表格行线用 `--hairline-soft`，不画竖线；分组边界（日历按周、列组之间）例外，用表格的 `rowDivider` / 列 `divider`：2px `--hairline-strong`（0.87）。框选（类 Excel 块选）的选区外轮廓：`--easy-range-selection`（RGB 三元组，`theme.css` 缺省 `var(--amber)`，随主题 / 强调色走）2px 描边 + 约 10% 淡底，只画选区外沿（矩形一个大框，Ctrl 并集各自轮廓，内部不画线）；`table.css` 的 `.easy-range-cell` 全用内阴影（不占布局、不盖住固定列底色；淡底放最后一层阴影而不是背景图，因为 antd 固定列 / 悬停规则用 `background` 简写会抹掉背景图），放在 `@layer components`（压过 antd，让得出宿主 `ring-*`；选中格上的分割线被选区描边取代）；强制颜色模式下阴影与渐变都被去掉，改在 `::after` 叠层上画 `Highlight` 实线边框（0.88）。表头列分隔由 antd token `Table.headerSplitColor: "transparent"` 关掉，不要打 `th::before` 补丁。

### 1.4 圆角与阴影

| 令牌 | 值 | 用途 |
|---|---|---|
| `--radius-control` | 6px | 输入框、按钮、分段切换、筛选标签 |
| `--radius-surface` | 8px | 卡片、弹出面板、下拉菜单 |
| `--radius-dialog` | 12px | 对话框、侧滑面板 |
| `--shadow-card` | `0 1px 2px` 5% 墨色 | 页面上静止的卡片（`cloud` 预设为 none；深色为 `0 1px 2px` 40% 纯黑，层级主要靠卡片对画布 ≥ 1.2:1 的明度差） |
| `--shadow-raised` | 中等 | 悬停上浮的可点击卡片、下拉菜单、气泡 |
| `--shadow-overlay` | 最深 | 对话框、侧滑面板、通知浮层（覆盖在页面之上） |

阴影只有三级：静止 → 悬停 / 浮起 → 遮罩之上。不得自定义阴影值。

圆角统一用 `EasyAntdProvider radius={{ control, surface }}` 一处开关：同时写 antd 圆角与 `--radius-control` / `--radius-surface`，不要分别改 antd token 与 CSS 变量。

### 1.5 字号档

Tailwind 类与令牌一一对应，行高成对给出，不得另写 `text-[15px]` 等任意值；库组件里也不写 Tailwind 内置字号 `text-xs` / `text-sm` / `text-base` / `text-lg`（不在档内、行高不成对，`typography.behavior.test.tsx` 扫描整个 src）。正文 14，antd 桥接 `fontSize` 14 / `fontSizeSM` 12、`Form.labelFontSize` 13。Form 间距跟随行距偏好（紧凑 `itemMarginBottom` 8 / `verticalLabelPadding` 4，宽松 16 / 8；`easyAntdFormToken(density)`，`EasyAntdConfig` 经 `useResolvedRowSpacing()` 读取）。`text-body-plus` 是 16/24（lg 控件、lg 列表标题），密排 UI 不要把它当 14px。

| 层级 | 类 | 令牌 | 字号 / 行高（px） | 用途 |
|---|---|---|---|---|
| 页标题 | `text-page-title` | `--text-size-page-title` | 22 / 28 | 每页唯一的 h1 |
| 统计数字 | `text-stat` | `--text-size-stat` | 26 / 32 | 仅 StatCard 主数值 |
| 区块标题 | `text-section-title` | `--text-size-section-title` | 16 / 24 | 页内分区、表单分段、对话框 / 抽屉标题 |
| 卡片标题 | `text-card-title` | `--text-size-card-title` | 16 / 24 | 卡片标题（sm 卡片用 `text-body` 14）、空状态标题 |
| 正文加强 | `text-body-plus` | `--text-size-body-plus` | 16 / 24 | lg 控件与 lg 列表标题、强调段落（表格单元格 / 芯片等密排 UI 用 `text-body`） |
| 长文阅读 | `text-prose` | `--text-size-prose` | 15 / 28 | 公告、帮助、课程等长段落阅读 |
| 正文 | `text-body` | `--text-size-body` | 14 / 22 | 默认正文、表格、表单控件、提示条 |
| 字段标签 | `text-label` | `--text-size-label` | 13 / 20 | 表单字段标签（自带字重 500 `--text-size-label-weight`，不再写 `font-medium`） |
| 说明 | `text-caption` | `--text-size-caption` | 12 / 18 | 辅助说明、时间、徽标；承载意义文字的下限 |

字体：`--font-sans`（中文优先 PingFang SC / 微软雅黑）、`--font-mono`（编号、代码）；宿主可通过 `--font-geist-sans` 注入西文字体。数值列加 `tabular-nums`。

### 1.6 动效

| 令牌 | 时长 | 用途 |
|---|---|---|
| `--duration-fast` | 160ms | 状态淡入淡出、列表增删、标签页内容切换 |
| `--duration-base` | 200ms | 悬停、按下、展开收起 |
| `--duration-dialog` | 280ms | 对话框、侧滑面板出现 |
| `--duration-page` | 300ms | 页面级区块淡入 |
| `--duration-slow` | 400ms | 首次进入的错峰揭示 |

| 缓动 | 用途 |
|---|---|
| `--ease-out-paper` | 默认进入（减速落定） |
| `--ease-press` | 按下、开关、对称切换 |
| `--ease-pop` | 对话框、气泡弹出 |

组件内用 `useMotion(category, motion)` 取规格（见 1.7），CSS 中用 `var(--duration-*)`；不得写死 `0.3s`。

**何时不该动：**

| 场景 | 要求 |
|---|---|
| 数据刷新（轮询、手动刷新、切换筛选） | `DataRegion` 保留旧内容原位变淡，不重放入场、不出骨架 |
| 已在屏上的数字更新 | 直接替换；`AnimatedNumber` 只用于首次出现；要强调「换了一个值」用 `ValueSwap` |
| 页面外壳（侧栏、页头、标签栏） | 首屏与每次页内 / 路由切换都不动（页头、模板页头区域立即满不透明度渲染，页签条选中指示条原地落位），只有内容区过渡 |
| 用户开启减少动态效果 | 一律无动效：`useMotion` 返回 `null`，CSS 动画类同时失效，优先于一切配置 |
| 高频操作（输入、勾选、拖拽） | 无过渡，或 ≤ `--duration-fast` |

### 1.7 动效策略（`src/motion-policy.tsx`）

原则：默认正确、可覆盖、从不强制。结构性组件内置动效；组件不依赖动效才能工作。

| 类别 | 用途 | default 时长 / 位移 | subtle 时长 / 位移 | 缓动 |
|---|---|---|---|---|
| enter | 页面区块、数据区首屏、列表 / 卡片入场（页头与模板页头区域不入场） | 300ms / 8px，错峰 40ms，最多 8 项 | 180ms / 4px，错峰 20ms，最多 4 项 | out-paper |
| exit | 列表行、网格卡片移除 | 200ms / 4px | 120ms / 2px | press |
| state | 刷新结束变亮、加载 ↔ 就绪 ↔ 空 | 160ms / 0 | 96ms / 0 | out-paper |
| feedback | 按下、勾选、成功标记 | 160ms / 0 | 96ms / 0 | pop |
| navigation | 标签页内容切换 | 200ms / 0 | 120ms / 0 | out-paper |

default 时长全部取自 `DURATION`；subtle 由 default 派生（时长 ×0.6、位移与错峰减半）。级别 `none` 不带任何动效。

**规则：**

| 规则 | 说明 |
|---|---|
| 只动 `transform` / `opacity` | 不动宽高、边距、定位；折叠展开用 `CollapseReveal`（门禁 `no-layout-animation`） |
| 刷新不重放入场 | 入场只在组件实例首次挂载时播一次（`useEntryOnce`）；重新取数、换 key 的数据不再入场；内容整体重挂但不算新内容（切换视图、重试）时包 `MotionEntryScope entry={false}`，子树里 StatGrid / CardGrid 等都不播入场（WorkbenchTemplate 换 `view` 已自带） |
| 页面容器不用 `key` 重挂载 | 模板、`AppShell`、`TabSwitch`、`DataRegion`、`KeepPreviousFrame`、`PageHeader` 上不写 `key`（门禁 `no-container-key-remount`） |
| 数据区 = `DataRegion` | 首载骨架 → 内容淡入一次；`refreshing` / `stale` 时原地变淡；有内容时出错保留内容、错误叠在上方；需重演首载（换一批全新数据）时改 `resetKeys`，不挂 `key` |
| 列表 / 卡片增删 | `usePresenceList` 留住已删项，`ListRow` / `CardGridItem` 按 `exiting` 播退场后调 `onExited` 移除 |
| 标签页 | `TabSwitch` 默认只淡入（位移 0），`motion={{ distance: 12 }}` 才按页签方向滑入；`TabSwitchPanel` 默认 `keepMounted` |
| 增删后的位移 | `CardGrid` 默认、`List layout` 打开、表格 `rowMotion`（`reorder`）：其余项 FLIP 平移（state 档），只动 `transform` |
| 表格行动画 | `DensityTable` / `DataTable` / `ClientTable` / `TableCards` 同一个 `rowMotion`（`true` 或 `{ enter, exit, reorder, flash, motion }`，缺省关）：新增行淡入一次（enter 档，`eui-row-enter`）；消失的行原位淡出后移除（exit 档，`eui-row-exit`，受控用 `exit: { rowKeys, onExited }`），树形子行与展开的明细行一起退场（明细行是兄弟行、继承不到退场行的行内变量，退场规格同时写在表格根节点的 `--eui-row-exit-*` 上，时长一致）；`flash` 给状态签名，签名变了的行信息浅底闪一次（state 档，`eui-row-flash`）。首批数据（含空表 → 有数据）与整页替换（翻页 / 换筛选：与上一个非空列表无共同行；多行列表整个清空，如翻页加载中 `page` 先置 `null`、筛选无结果）既不入场也不退场，只剩一行被删空照常退场；动效 none / `motion="none"` / 系统减少动态都不播。宿主不再手写 FLIP CSS 或引动画库 |
| 树形 / 明细展开 | `DataTable` / `ClientTable` / `DataTableShell` / `DensityTable` 与 `TableCards` 树形内置无状态展开动效（宿主直接传 `expandable`，不再需要额外钩子）：表格只保留逻辑展开态（非受控键在桌面 / 卡片分支之上统一托管，切换形态不丢状态），行立即进出 DOM（无离开态、无延迟卸载）；由展开键变化（或已打开空分支首次收到子行，分支收起或翻页 / 排序 / 筛选 / 刷新时自动清除）直接驱动，提交后用 Web Animations API（`--duration-base` + `--ease-out-paper`，跟随 `MotionPolicy`）让下方行从旧顶边平移至新顶边、新增行淡入、内容盒高度从旧到新过渡（`overflow-y: clip`，`scroll.y` 下跳过盒高、行照旧平移；嵌套内层变化同步重定外层进行中的盒高），结束后释放引用且不留任何内联样式；途中再次切换取消进行中动画并从当前视觉位置出发；首屏、数据刷新、翻页、排序、筛选、打印、`virtual`、卡片自动窗口化、动效 `none` 与系统减少动态均不播；移动与新增合计超过 60 行时只动画视口内行。明细行表（`expandedRowRender`）的 EasyUI 箭头与树形行一样画进首个数据格（浮在起始侧、与首行文字垂直居中，邻格折行不影响），`DataTable` / `ClientTable` / `DataTableShell` 不再有 antd 独立展开列 |
| 路由切换 | `AppShell contentTransition="fade"`（不写 `key` 重挂） |
| 不直接引动画库 | 宿主不 import `motion` / `framer-motion`，用 `Reveal`、`DataRegion`、`TabSwitch`、`CollapseReveal`、`List` / `CardGrid`（门禁 `no-direct-motion-import`） |

**换内容选哪个：**

| 场景 | 用 | 行为 |
|---|---|---|
| 同一位置换成另一个值 / 状态文字（KPI 换指标、状态从「审批中」变「已通过」） | `ValueSwap value={key}`（行内文字 `as="span"`） | 先出后入：旧值淡出 → 换新值淡入，不重叠；换值期间只锁高度，高度不跳；行内数字宽度会变时加 `tabular-nums` 并给固定宽度 |
| 换成另一块内容、希望无缝衔接（面板、图表、说明卡按 key 切换） | `KeyedCrossfade activeKey={key}`，`children` 为 `(key) => 内容` | 重叠：新旧两层同时在场交叉淡入淡出，旧层播完卸载；容器只由当前层撑开，交叉期间裁掉比新层高的旧层 |
| 数字首次出现 | `AnimatedNumber` | 从 0 滚到目标值；刷新直接替换（`animateUpdates` 才滚）；观察器两帧内没给初始回调（happy-dom 等不渲染的环境）或环境没有观察器时直接画终值，宿主测试不必包 `MotionPolicy level="none"` |
| 同一份数据重新取数 / 翻页 / 筛选 | `KeepPreviousFrame` / `DataRegion` | 旧内容原位变淡、挡交互，新数据到了直接替换；不是换 key |
| 加载 ↔ 就绪 ↔ 空 ↔ 失败 | `AsyncStateTransition` | 与 `ValueSwap` 同一套先出后入时序；状态在淡出 / 淡入途中再变时总是收敛到最新状态（淡出不重新计时，回到仍在显示的状态直接收住，不会停在透明） |
| 按 key 换内容、每份内容各有加载态（页签 / 视图切换，新页签数据可能还没到） | `KeyedCrossfade activeKey={key}` 包 `AsyncStateTransition`：`{(key) => <AsyncStateTransition state={stateOf(key)} … />}` | 换 key 走重叠交叉（旧页签定格淡出，新页签带自己的加载态淡入）；同一 key 内的加载 → 就绪走先出后入。`AsyncStateTransition` 不带 key 属性，不要自写「key + 状态」的分叉 |
| 自定义元素（ValueSwap 只渲染 div / span，例如 antd 表格 `components.body.wrapper` 的 `<tbody>`） | `useSwapSequence(key, { content, holdAs })` | 与 `ValueSwap` 同一套时序；把返回的 `swapProps`（ref、阶段类、时长与锁高）合并到元素上，用返回的 `content` 渲染；`<tbody>` 用 `holdAs: "height"` |

以上都走 state 档（默认 160ms，淡出取一半），跟随 `MotionPolicy` 与 `motion` 属性；减少动态 / `none` 时立即替换。只用 CSS，不引 `motion/react`。

**配置（优先级从高到低）：**

1. 系统「减少动态效果」：恒为无动效。
2. 组件 `motion` 属性：`"default"` / `"subtle"` / `"none"`、已注册的预设名，或部分规格（如 `{ distance: 0 }`）叠加在当前级别上。
3. 最近的 `<MotionPolicy level>`：可嵌套，内层优先。打印 / 考试 / 大屏用 `none`，钉钉 H5 与低端机用 `subtle`。
4. 默认 `default`。

自定义级别：`registerMotionPreset("brand", table)` 后用 `motion="brand"` 或 `level="brand"`；未注册的名字回退到当前级别。
组件通过 `motionStyle()` 内联写入 `--easy-motion-*` 变量，配合 `.easy-motion-enter` / `.easy-motion-fade` 使用；宿主不手写这些变量。

**逃生口（都要留痕）：**

| 需要 | 做法 |
|---|---|
| 单个组件不动 | `motion="none"` |
| 一片区域或整个应用不动 | `<MotionPolicy level="none">` |
| 标签页每次重新挂载 | `TabSwitchPanel keepMounted={false}`（每次激活都是新 DOM，照常入场） |
| 外壳已带策略 | `AppShell` / `EnterpriseAppFrame` 默认渲染 `MotionPolicy`（`motionLevel`）；宿主不再手写 `MotionConfig` |
| 旧代码暂不迁移 | 门禁规则 `allow` 文件清单；或单行 `eslint-disable-next-line easy-ui/<规则> -- <理由>`，理由必填（见 `docs/GATES.md`「动效类规则」） |

### 1.8 间距

只用 Tailwind 4px 阶梯：

| 类后缀 | 1 | 2 | 3 | 4 | 5 | 6 | 8 |
|---|---|---|---|---|---|---|---|
| px | 4 | 8 | 12 | 16 | 20 | 24 | 32 |

| 用途 | 推荐 |
|---|---|
| 图标与文字、徽标内部 | 1–2 |
| 按钮组、筛选控件之间 | 2 |
| 卡片内槽间距 | 随卡片尺寸（2 / 3 / 4） |
| 页面区块之间 | 4 |
| 页面左右边距 | 由 AppShell 给出（手机 16；md / xl 随行距：紧凑 12 / 16、适中 16 / 24、宽松 24 / 32），页面不再加 |

表单与卡片正文的纵向节奏走「行距」偏好的密度变量，不写死。「行距」有三档：**紧凑**（`compact`，缺省）/ **适中**（`cozy`）/ **宽松**（`comfortable`）。

| 令牌 | 紧凑（默认） | 适中 | 宽松 | 用途 |
|---|---|---|---|---|
| `--ui-gap-sm` | 4px | 4px | 8px | 同组内紧挨的行（`ui-stack-sm`） |
| `--ui-gap-md` | 4px | 8px | 16px | 字段之间，行距 = 列缝（`ui-stack`，与 `FormGrid gap` 的档名对齐写作 `ui-stack-md`，两者等价；表单等宽列栅格的 G；antd `Form.itemMarginBottom` 同值） |
| `--ui-gap-lg` | 8px | 12px | 16px | 卡片之间（`ui-stack-lg`）、模板区域之间 |
| `--ui-field-gap` | 4px | 4px | 8px | 标签到控件（antd `Form.verticalLabelPadding` 同值） |
| `--ui-section-gap` | 12px | 16px | 24px | 分区到分区（`Section` 尾部外边距） |

表面同样跟随行距（紧凑 / 适中 / 宽松，px）：`--ui-card-pad` 8 / 12 / 16（Card md、StatCard）、`--ui-card-header-pb` 4 / 8 / 12、`--ui-list-row-py` 4 / 6 / 10、`--ui-desc-row-gap` 4 / 6 / 10、`--ui-desc-col-gap` 12 / 16 / 24、`--ui-page-header-pb` 4 / 8 / 16、`--ui-page-header-facts-mt` 4 / 8 / 12、`--ui-shell-pb` 12 / 16 / 24、`--ui-shell-px` 12 / 16 / 24、`--ui-shell-px-xl` 16 / 24 / 32、`--ui-dialog-px` 16 / 20 / 24、`--ui-dialog-py` 12 / 16 / 20。控件高度不随档位变（`CONTROL`：24 / 32 / 40）。表格行高是另一份偏好（表格密度，紧凑 / 宽松两档），不在这张表里。

#### 1.8a 表单与内容区纵向间距：唯一来源

缺省（紧凑）档：字段到字段 4px、标签到控件 4px、区块之间 12px；适中档 8 / 4 / 16；宽松档 16 / 8 / 24。这些距离只由下表的组件给出，调用方不写：

| 位置 | 谁给间距 | 读哪个令牌 |
|---|---|---|
| Field 之间（栅格内） | `FormGrid` / `FormLayout` 的 `gap`（sm / md / lg，默认 md） | `--ui-gap-md` |
| Field 之间（分段内直接放 Field） | `FormSection` 段体（与 `FormGrid` 同一套列线栅格，间距读 gap 档） | `--ui-gap-md` |
| 标签到控件 | `Field` | `--ui-field-gap` |
| 分段标题到内容 | `FormSection`（plain）/ `CardHeader`（card） | `--ui-gap-sm` / 卡片槽间距 |
| `Section` 标题、说明到内容 | `Section` | `--ui-gap-md` |
| `Section` 与 `Section` | `Section` 尾部外边距（最后一个传 `flush`） | `--ui-section-gap` |
| 页面模板里的区块之间 | 模板根节点 `TEMPLATE_STACK` | `--ui-gap-lg` |
| 一摞卡片（模板外） | `ui-stack-lg`；多列用 `CardGrid` | `--ui-gap-lg` |

调用方不在 `Field` / `Form` / `FormGrid` / `FormLayout` / `FormSection` 及页面模板区块上自写纵向间距（`mt-*` / `mb-*` / `my-*` / `space-y-*` / 纵向 `gap-*`）；由门禁 `easy-ui/no-adhoc-form-spacing` 检查，存量由 doctor `suggest-adhoc-spacing` 列出。规则细则与例外写法见 [`UI-RULES.md`](../UI-RULES.md) §2。

---

## 2. 尺寸档

同一行只用一种尺寸：同行的按钮、控件、卡片、统计卡尺寸必须一致，否则标题带、页脚带与基线对不齐。

### 2.1 控件高度（`CONTROL`，`src/control-tokens.ts`）

| 档 | 高度 | Tailwind | antd | 用途 |
|---|---|---|---|---|
| 2xs | 16 | `h-4`(粗指针 `h-6`) | small + `easy-size-2xs` | 半高:表格单元格里上下叠放两个设置(`FieldStack`),两行 = 一个 md;仅桌面细指针,触屏按 sm |
| xs | 24 | `h-6` | — | 表格行内操作 |
| sm | 24 | `h-6` | `controlHeightSM` | 工具栏、筛选栏、分段切换、卡片标题带操作(与 xs 同高、内边距更宽) |
| md | 32 | `h-8` | `controlHeight` | 表单控件与表单按钮（默认，= antd 缺省） |
| lg | 40 | `h-10` | `controlHeightLG` | 手机主操作、登录页 |

`Button` 尺寸 `xs / sm / md / lg`；`iconOnly` 为正方形，必须给 `aria-label`。
`Button` 变体层级 `primary`（操作色填充）> `secondary`（链接色浅底 `--secondary-fill` + `--secondary-ink` 字，无描边，悬停 `--secondary-fill-hover`）> `outline`（默认，白底描边）> `ghost`；行内「查看 / 详情」用 `variant="link"`（无盒、动作色字、悬停下划线）；格子里可点的名称用 `variant="link" inline`（无内边距，文字贴盒边与列头对齐，悬停不铺底，焦点环内缩），不用负外边距对齐。同一区域最多一个 `primary`、一个 `secondary`。强调由位置决定:列表与表格的每个行动作是 xs `link`(删除 `ghost-danger`;`RowAction` 没有 `variant`),卡片标题带只有 `outline`(命令)/ `link`(跳转),填充 `primary` 只在页面 / 浮层的提交位(UI-RULES §4)。`iconOnly` 未传 `variant` 时是 `ghost`。`<Button href>` 看起来仍是按钮（缺省描边；图标按钮 ghost）；`href` 只换元素，文字链必须显式 `variant="link"`。按钮盒没有最大宽度：长标签在 `data-part="button-label"`（`BUTTON_LABEL_CLASS`）上省略，`title` 只在真截断或宿主传入时出现；一排按钮在容器上加 `BUTTON_LABEL_CAP_CLASS`（12em），独立 / `w-full` 按钮不要封顶。`SplitButton` / `MenuButton` 同样支持 `secondary`。
与 antd 输入框同一行的按钮用 `md`。

- `FilterBar` 缺省 `sm`，并经 `EasyAntdConfig` 的尺寸桥把 antd 控件设为 `small`，控件行 EasyUI 与 antd 统一 24px；要旧样式传 `size="md"`。并进其「筛选」折叠区的卡片列筛选同用这一档。
- 筛选控件行里的 `FilterToggleChip` 用控件圆角（6px），高度与字号跟随控件尺寸档（筛选栏 sm 24px，`size="md"` 32px），与输入框 / 下拉 / 分段切换同族；全圆角只给可清除的条件胶囊（`FilterChip`）与 `RemovablePill`。
- `Toolbar` 不写 `size` 时跟随最近的 `ControlSizeProvider`（没有则 md）。紧凑筛选行传 `size="sm"`。
- 原生字段（`Input` / `Select` / `Textarea`）`size` 缺省读最近的 `ControlSizeProvider`，再缺省 `md`。
- 半高 `2xs`（`ControlSize`，`CONTROL.height2XS` 16，文字 `text-micro` 12/14、无上下内边距）只由 `FieldStack` 下发，不是一般表单尺寸；`xs` 仍是 Button 的 24px 行内动作档，两者无关。原生支持 2xs：原生 `Input` / `Select`、`Field` 控件槽、`FieldInput`（含 `addonBefore` / `addonAfter` 的标签组与 `FieldInput.Password`）/ `FieldInputNumber`（antd 无 16px 档：以 small 为底，根节点 `easy-size-2xs`，theme.css 压成 16px，数字框不显示增减按钮）；`Textarea`、`FieldInput.Search`（带按钮的组合）按 sm。其余组件（Button、SegmentedToggle、FilterBar、Toolbar、SearchInput、Checkbox / Switch、Tabs、日期 / 期间 / 实体 / 树选择器）的 `size` 照旧接受全部 `ControlSize`，经 `standardControlSize` / `useStandardControlSize` 把 2xs 按 sm。粗指针下 2xs 一律回到 sm（24px，触屏输入 16px 字号不变）。对齐巡检 `control-size-tier` 核对 16（粗指针 24），半高控件不参与同行高度比较，粗指针下另逐个核对 16px 字号（`control-font-size`）。
- 分段切换缺省 `sm`；触屏经 `.easy-hit` 补命中区，视觉高度不变。

### 2.2 Card（`size`，默认 md）

| 档 | 内边距 | 标题带最小高 | 标题字号 | 页脚最小高 / 上距 | 槽间距 |
|---|---|---|---|---|---|
| sm | 12 | 28 | `text-body` | 28 / 8 | 8 |
| md | 16 | 32 | `text-card-title`（16） | 32 / 12 | 12 |
| lg | 20 | 36 | `text-section-title`（16） | 36 / 12 | 16 |

`md` / `lg` 标题带在有正文时下画通栏发丝线（`border-hairline`），说明在标题行之下、线之上；`sm` 标题 14px、不画线；无正文（`empty` 行内空文案或 `hasBody={false}`）时不画线（`CardHeader` 以 `!hasContent(empty)` 作为 `hasBody` 代理，不带 `empty` 的纯标题 `md` / `lg` 卡片传 `divider={false}`）。分隔线判定唯一来源为 `blockHeaderHasDivider(size, divider, hasBody)`（自绘卡头用 `useCardHeaderInset(divider, hasBody)`，位于内部 `./primitives/card-header-inset` 并由 `./primitives/card` 重导出），`Card` / `Section` / `FormSection` 共用 `BlockHeader`。标题旁 `badge`（`CardHeader badge` / `Section badge` / `BlockHeader badge`）紧挨标题右侧；标题行右侧分两槽：`toolbar`（`data-part="card-toolbar"` / `"section-toolbar"`）放常驻内联筛选 / 切换控件（排在 `actions` 之前、`items-center gap-2`、内置 `<ControlSizeProvider size="sm">`、永不折进「⋯」溢出菜单），`actions` 放动作按钮列表（扣除标题与 `toolbar` 宽度后放不下时收进「⋯」；当 `toolbar` 与 `actions` 同时存在且窄卡放不下「12rem 标题下限 + toolbar + ⋯」时，`toolbar` 与「⋯」可换到第二行靠右）；`CardHeader` 没有 `action` prop。

`flush`：卡片外框去掉内边距，标题带、页签条（`TabList inset`）与页脚仍自动补回水平内边距。`<Card flush>` 内的 `<CardBody>` 与 `Section` 正文共用 `./primitives/card-body-frame` 内部 `CardBodyFrame`（`useCardInset("x")` + `CardInsetScope`），**缺省保留卡片左右内边距**（名值清单、表单、说明文字无需再套 `<CardInset>`）；需要贴边铺满的表格 / 列表显式传 `<CardBody flush>` 或 `<Section bodyFlush>`（在 `<Card flush>` 内退出水平内边距，在普通 `<Card>` 内经 `CardBleed` 负外边距出血到卡片边；或直接作为 `<Card flush>` 子节点）。
`ListPageTemplate surface.flush` 的正文区（`template-body`）同一口径（0.87）：卡片表面上补回水平内边距（与筛选条同一判定）+ `CardInsetScope`，正文里的表格 / 卡片列表由 `theme.css` 后代规则（`--eui-list-inset` 负外边距）出血回卡片内缘，汇总行、说明、空状态与筛选条左缘对齐。

整卡可点（`href` / `onClick`）：标题是拉伸链接 / 按钮（`::after` 铺满卡片，截断落在标题内层 span），`CardHeader toolbar`、`CardHeader actions`、`CardFooter` 各子元素、`CardAction` 叠在拉伸层之上；键盘焦点环 2px 操作色、外扩 2px，画在卡片根上，只认标题目标的 `:focus-visible`。`interactive` 只是悬停上浮。

### 2.3 List / ListRow（`size`，默认 md）

| 档 | 行上下内边距 | 标题 | 辅助行 | 前导列宽：控件 / 图标 / 头像 |
|---|---|---|---|---|
| sm | 6 | `text-body` 行高 22 | `text-caption` | 14 / 16 / 20 |
| md | 10 | `text-body` 行高 22 | `text-caption` | 14 / 16 / 24 |
| lg | 12 | `text-body-plus` 行高 24 | `text-body` | 16 / 20 / 32 |

前导列宽由 `List` 统一给出，行不自行决定，保证标题起点一致。右侧首行（`trailing`）与前导格同高（= 标题行高），24px 的 xs / sm 控件居中、上下对称外溢，不撑高单行行。

### 2.4 图标与头像

| 图标尺寸 | 用途 |
|---|---|
| 14 | xs 按钮、说明文字旁（ⓘ） |
| 16 | 默认：按钮、导航、卡片标题、列表前导（sm / md） |
| 20 | lg 列表前导、手机顶部栏 |

线宽统一 1.75；图标与首行文字垂直居中；装饰性图标 `aria-hidden`。插画（`EmptyIllustration`）与 `SuccessCheck` 不受此表约束。

**图标集是封闭的**：`@easy-enterprise/ui/icons` 的 `Icon glyph` 只收库内组件自身要用的图标（chevron、关闭、复制、ⓘ 等），某个库组件需要时才加；业务图标（导航、快捷入口、KPI、规则分组）留在宿主，不并入 `glyphs.tsx`，也不另包 `EasyIcon` 之类的 lucide 外壳。

宿主图标走插槽：`Button` children、`ListRow leading`、`PageHeader actions`、`FilterBar` 等直接接收宿主节点，插槽不加 `glyph` 属性。宿主用 lucide 时推荐 `lucide-react@1.48`（与 `glyphs.tsx` 路径同源，可选，库不依赖也不声明 peer），按下表对齐：

| 宿主 lucide | 写法 |
|---|---|
| 尺寸 | `size={14 \| 16 \| 20}`，用途同上表 |
| 线宽 | `strokeWidth={1.75}` |
| 对齐 | `className="inline-block shrink-0 align-[-0.125em]"`；flex 行里父级 `items-center`，不额外加外边距 |
| 读屏 | 装饰性 `aria-hidden`；纯图标按钮由按钮给 `aria-label` |

| `UserAvatar` | xs | sm（默认） | md | lg |
|---|---|---|---|---|
| px | 32 | 36 | 40 | 56 |

`EntityAvatar`（公司、项目、产品）沿用同一尺寸族（xs 32 / sm 36 默认 / md 40 / lg 56），默认方形（`rounded-md`），`shape="circle"` 仅用于与人物头像并排。取字：首个汉字，否则西文前两段首字母。底色按名称稳定哈希落在 8 色固定色板（静态令牌 `--avatar-*` 文字 + `--avatar-*-soft` 实色浅底，浅色 / 深色各一套，见 1.1b），不随主题 / 主色变化，也不与图表色系共用；字号取字号档（13 / 14 / 15 / 22）；人物一律用 `UserAvatar`。

`StarRating`：sm 14px（表格、列表行内）/ md 20px（默认，表单）；实星 `--status-pending`，空星 `--hairline-strong`。输入态每颗星带 `easy-hit`，粗指针下横向内边距补到 44px 宽，命中区只纵向外扩，相邻星不重叠。`compact` 分值与 `count` 跟随尺寸用 `text-caption`（sm）/ `text-body`（md），等宽数字；分档文案 `text-ink-soft`。

### 2.5 其他尺寸族

尺寸族只有这几套，档名不跨族混用：

- **覆盖层宽度**：`sm / md / lg / xl`，参照族是 `Dialog.size`。基于对话框的组件（`ConfirmAction` 等）直接用同一类型，不另起档名。
- **控件高度**：`xs / sm / md / lg`（§2.1）。`Button` 是 `xs / sm / md / lg`，其余控件只有 `sm / md / lg`。
- **条形高度**：`ProgressBar` 为 `xs / sm / md / lg`（2 / 4 / 6 / 8px）；计数条、构成条为 `xs / sm / md`。
- **内容块**：`compact / section / page`（空态、错误态），按所在容器选，不按数据量选。
- **进行中**：`Button busy` = 这个控件的动作进行中,包括用户点的「刷新」/「重试」/重新加载(文案不变,不换成「刷新中…」,转圈即信号);`loading` 只给容器(`DataTable` / `ChartCard` / `DataRegion` / `TableCards`)的被动取数;刷新按钮可直接绑容器的取数标志,被动取数时同样转圈并防连点;按钮 `busy` 与容器自己的 `loading` 可以同时出现,不需要额外状态。
- **密度**：`regular / compact`（页头）、`compact / comfortable`（表格），只改留白与字号，不改结构；事实清单、进度清单用 `md / sm`。

| 组件 | 属性 | 档位 | 含义 | 缺省 |
|---|---|---|---|---|
| `Dialog` | `size` | sm / md / lg / xl | 最大宽度 448 / 576 / 768 / 1024（28 / 36 / 48 / 64rem）；手机一律全屏 | md |
| `ConfirmAction` | `size` | 同 `Dialog.size` | 确认框宽度 | sm |
| `SlideOver` | `size` | sm / md / lg / xl / 2xl | 宽度 28 / 36 / 42 / 46 / 60rem，sm / md 与 Dialog 同宽（正文左右 1.5rem 内边距，栅格宽 = 面板 − 3rem：sm 里 FormGrid 单列，md 起短字段一行两个、2xl 一行三个选择）；按表单复杂度选：sm 单列短表单（≤ 3 个字段，短字段更多用 md）、lg 带明细表或预览、2xl 带明细表的单据；不超过视口（手机满宽）。任意宽度用 `widthClass` | 不给时 24rem |
| `Button` | `size` | xs / sm / md / lg | 高度 24 / 24 / 32 / 40（§2.1） | md |
| 原生字段、`SearchInput` | `size` | sm / md / lg | 控件高度 24 / 32 / 40；缺省读 `ControlSizeProvider` | md |
| `TabList` | `size` | sm / md | 下划线页签按内边距排版（不是控件盒），sm 约 28；页签不放进筛选行 | md |
| `FilterBar` | `size` | sm / md / lg | 控件行高度，并经尺寸桥带动 antd 控件 | sm |
| `SegmentedToggle` | `size` | sm / md / lg | 同控件高度 | sm |
| `ProgressBar` | `size` | xs / sm / md / lg | 轨道高 2 / 4 / 6 / 8 | lg |
| `ProgressList` | `size` | md / sm | 行距 10 / 6px、正文 / 说明字号、轨道 md（6px）/ xs（2px） | md |
| `CountSegmentBar` | `size` | xs / sm / md | 轨道高 6 / 8 / 12 | sm |
| `CompositionBar` | `size` | xs / sm / md | 轨道高 6 / 8 / 12 | md |
| `StarRating` | `size` | sm / md | 星 14 / 20（§2.4） | md |
| `UserAvatar` / `EntityAvatar` | `size` | 2xs（仅 `UserAvatar`）/ xs / sm / md / lg | 24 / 32 / 36 / 40 / 56（§2.4；2xs 为单字缩写） | sm |
| `Card` / `ChartCard` | `size` | sm / md / lg | 内边距与标题带（§2.2） | md |
| `List` / `ListRow` | `size` | sm / md / lg | 行内边距与前导列（§2.3） | md |
| `EmptyState` | `size` | compact / section / page | 卡片内 / 页面区块 / 整页（page 缺省 `surface="card"`，宿主不再自包卡片） | section |
| `EmptyState` | `align` | center / start | 缺省居中；start 仅用于一行内联空文案（caption、左对齐） | center |
| `AppErrorState` | `size` | compact / section / page | 标题 h3 `text-card-title` / h2 `text-section-title` / h1 `text-page-title`；只有 page 有最小高度 | section |
| `PageHeader` | `density` | regular / compact | regular：`text-page-title` 标题、带底线；compact（紧凑手机外壳）：`text-section-title` 标题、返回是标题上方一行文字链、无底线 | regular |
| `DataTable` / `ClientTable` | `density` | compact / comfortable | 对应 antd `small` / `middle` 行高 | comfortable |
| `DescriptionList` | `size` | md / sm | 行列间距；页头 `facts` 里缺省 sm | md（页头 `facts` 里 sm） |
| `StatGrid` | `columns` | 2–6 | 同行统计卡数量 | 4 |

---

## 3. 分层与 antd 分工

### 3.1 CSS 层序

```
@layer theme, base, antd, components, utilities;
```

antd 的 CSS-in-JS 样式注入 `antd` 层（`EasyAntdConfig` 默认 `layer`），位于 Tailwind 工具类之下：
宿主与库都不再需要 `!` 去压 antd 全局样式（如 `a { color }`）。

宿主 `globals.css` 固定写法（顺序不可调换，层序声明必须在 tailwindcss 之前）：

```css
@import "@easy-enterprise/ui/layers.css";
@import "tailwindcss";
@source "<EasyUI 源码目录>/src";
@import "@easy-enterprise/ui/theme.css";
@import "@easy-enterprise/ui/table.css";
```

漏掉第一行时 `antd` 层会排在最后、压过工具类。暂不能调整 globals.css 的宿主传 `layer={false}` 保持旧的无层注入。

约束:

- 全应用只挂一个 `EasyAntdProvider`;不要用 antd 静态方法(`message.*`、`Modal.confirm`、`notification.*`),改用 `App.useApp()` 或 EasyUI `toast`。
  Provider 之外渲染的 antd 会注入一份无层(且带 hash)的样式,这些组件不受分层约束、重新压过工具类。
- 原生 `input` / `select` / `textarea` 的 reset 与键盘焦点环是无层规则(排除 antd 控件):宿主手写的原生输入框继承容器字号;EasyUI 原生字段(`Input` / `Select` / `Textarea` 等带 `data-size` 的)不吃字号重置,字号归尺寸档 —— sm / md 14、lg 16,与 antd 同档控件相同(antd small / middle 都用 `fontSize`);粗指针下两者一起改 16px(见 §7 输入字号)。antd 控件的外观与聚焦样式全部由 antd 层负责。
- `@ant-design/cssinjs` 必须与宿主 antd 使用同一份实例(版本一致),否则分层静默失效。

### 3.2 分工

| 领域 | 归属 | 说明 |
|---|---|---|
| 日期、时间、区间选择 | antd | `DatePicker`、`RangePicker`；时间区间用 `FieldTimeRangePicker`；统计周期（年 / 季 / 月 / 周 / 日期区间）用 `PeriodPicker`（均在 `/antd` 入口；值 `{ granularity, from, to }`，URL 串经 `./format` 的 `formatPeriodToken` / `parsePeriodToken`） |
| 下拉选择、级联、树选择 | antd | `Select`、`Cascader`、`TreeSelect` |
| 复杂表单控件、上传 | antd | 输入框可用 EasyUI `Input`，同一行不混用 |
| 弹出层（下拉菜单、气泡确认） | antd | 与 antd 控件配套的浮层 |
| 布局、页面模板、卡片、列表 | EasyUI | `templates`、`Card`、`List` |
| 表格外壳 | EasyUI | `DataTable` / `ClientTable` / `DensityTable`（内部用 antd Table） |
| 反馈 | EasyUI | `InlineNotice`、`toast`、`EmptyState`、`AppErrorState`、骨架 |
| 导航与外壳 | EasyUI | `AppShell`、`TabList`、`SegmentedToggle` |
| 对话框、侧滑面板 | EasyUI | `Dialog`、`SlideOver` |

### 3.3 主题单一来源

颜色的唯一来源是 `src/appearance/`（预设、主色、深色与派生规则），它生成 `theme.css` 的外观块，`src/tokens.ts` 给出默认值
（`COLOR` 等）与 `appearanceTokens()`；圆角、阴影、字体、控件高度的 TS 来源是 `src/tokens.ts`。`createEasyAntdTheme()` 由它生成 antd theme token。
不得在宿主或组件中手写 `#1F5EFF` 等色值；需要新令牌先加到 `src/appearance/` 与 `theme.css`，测试会核对两边一致。
宿主不要再嵌套第二个带 `theme` 的 `ConfigProvider`，局部差异通过 `EasyAntdConfig` 的 `components` 传入。库的表面不再嵌套自带字号或表单间距的 ConfigProvider（antd Form 标签 13px / 字重 500，与原生 `text-label` 一致）。

---

## 4. 手机与钉钉

| 项 | 标准 |
|---|---|
| 判定 | 布局用工作区容器断点 `ws-sm / ws-md / ws-lg / ws-xl / ws-2xl`；表格换卡片、卡片表面等按容器宽度分支用 `useCompactLayout()`（工作区或所在容器 < `ws-md`）；仅视口相关的 JS 分支用 `useIsPhone()`（< 768px） |
| 触控区 | 粗指针（`pointer: coarse`）下可点击区域 ≥ 44×44；视觉尺寸不变，用 `.easy-hit` 扩大命中区 |
| 输入字号 | 粗指针下全部文字输入 / 选择控件（原生与 antd，含并进「筛选」折叠区的列筛选）统一 16px（防 iOS 聚焦放大）；antd 单行输入框行高同时钉到 22px（= 正文行高），盒高仍 32px，与按钮同排对齐。细指针下按尺寸档：sm / md 14、lg 16，原生与 antd 同字号。对齐巡检 `control-font-size` 在粗指针下另报行内低于 16px 的文字控件 |
| 视口高度 | 整页最小高度用 `dvh`（如登录页 `min-h-[80dvh]`），不用 `vh`，地址栏收放时不跳 |
| 宽度 | 360–414px 无横向滚动；长文本截断或换行，不撑宽页面 |
| 安全区 | 页面 `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`；贴底元素加 `env(safe-area-inset-bottom)` |
| 底部操作栏 | 统一用 `FormFooter`（粘性、含安全区、手机按钮等分撑满）；不自写 `fixed bottom-0` |
| 底部导航 | 手机 H5 用 `@easy-enterprise/ui/compact` 的 `CompactAppFrame` + `BottomTabBar`（底栏在文档流里、等宽格、每格 56px、含安全区、当前项 `nav-active` 字 + 顶边指示条，与侧栏同一套）；不自写 `fixed bottom-0` 导航，见 [COMPACT.md](./COMPACT.md) |
| 表格 | `DataTable` 默认 `mobile="auto"`：工作区 / 容器 < `ws-md` 时卡片化（与 `Card phoneSurface` 同一判定），含树形子行，空字段隐藏；`mobile="table"` 始终表格 |
| 卡片值对齐 | 卡片里的值一律左对齐；多行值靠右用 `text-right`，不要用 `flex-col items-end`；表格与卡片排法不同（如数字左边的走势按钮）时，列上给 `cardRender`，卡片里改用它 |
| 卡片 | 手机列表 / 表格贴画布：`Card phoneSurface="plain"` |
| 顶部栏 | 只留返回、标题、一个主操作；其余收进菜单 |
| 长表单 | 用 `FormSection` 分段，每段 ≤ 8 个字段 |

钉钉内置浏览器（WebView）：

| 注意 | 原因 / 做法 |
|---|---|
| 无悬停 | 悬停才出现的操作在手机上必须常显或进菜单；提示信息不能只放 tooltip |
| 避免 transform 祖先内的 `position: fixed` | 带 `transform` / `filter` 的祖先会让 fixed 相对它定位；浮层挂到 `body` |
| `100vh` 不可靠 | 用 `100dvh` |
| 输入法顶起 | 底栏用 `sticky` 而非 `fixed`；聚焦字段 `scroll-mb-20` 留出底栏高度 |
| 验收 | iOS 与 Android 钉钉各实机走一遍主路径，截图存档 |

表格展开按钮：24px 按钮 + 16px 箭头，粗指针 `.easy-hit` 补到 44px，展开列整格可点。`TabList`：每个页签（含宿主自带 `className` 的）带 `.easy-hit`；滚动 / 收菜单的条会裁掉纵向外扩的命中区，这类条上的页签粗指针下自身补到 44px 高。`Dialog` 关闭 ×、`Toaster` 关闭、`Checkbox`、`Switch` 均带 `.easy-hit`。

---

## 5. 组件用法

### 5.1 结构

| 组件 | 什么时候用 | 不要 |
|---|---|---|
| `Card` / `CardGrid` | 一组相关信息的容器；同行多卡用 `CardGrid` 等高。`<Card flush>` 下 `<CardBody>` 缺省补回水平内边距（与 `Section` 共用内部 `CardBodyFrame`），贴边表格 / 列表传 `<CardBody flush>`（在 `<Card flush>` 与普通 `<Card>` 内均贴到卡片边）。带 `CardHeader` 的卡片内，1–2 个短筛选 / 切换控件放 `CardHeader toolbar` 与标题同行，不作为 `<CardBody>` / `<CardInset>` 首个子节点独占一行（门禁 `easy-ui/no-lonely-card-filter`）。卡内分区用 `CardInset` / `Section`，不要再套一张 `Card`（开发环境嵌套会 `console.error`，巡检 `card-in-card` 失败）。浮层（`LayerBoundary`：Portal / Dialog / SlideOver）另起一层表面，从卡片打开的浮层里再放 Card 不算卡套卡 | 同行混用尺寸；卡片套卡片；带标题卡片内筛选控件独占正文首行；页脚不用 `CardFooter`；手写 `rounded + border + bg-paper + p-4` 当卡面（选择瓷砖是按钮，不是卡片） |
| `Card overflow="visible"` | 内含粘性底栏或需溢出的弹出层 | 用 `!overflow-visible` 覆盖 |
| `Card href` / `onClick` | 整卡可点且卡内还有独立操作（开始、版本、收藏）：标题成拉伸链接，操作放 `CardHeader toolbar` / `CardHeader actions` / `CardFooter` / `CardAction`；标题不在 `CardHeader` 时用 `CardTitleLink` | 把 `Card` 包进 `<a>`；手写 `after:inset-0` 拉伸层；`focus-within` 焦点环；没有内部操作的指标卡（用 `StatCard href`） |
| `List` / `ListRow` | 同构条目（待办、通知、成员）；前导用 `leading` | 行内自建前导宽度；行下内容另起 `<li>`（用 `below`） |
| `ListRow` / `CardGridItem` 的 `exiting` | 勾选完成、移除时收起；配合 `usePresenceList` | 直接卸载造成跳动 |
| `SplitPane` | 左列表右详情（缺省 `mode="panes"`：两栏同一封顶高度、各自内滚）；长文档配目录 / 题号栏用 `mode="document"`：最近的滚动祖先（AppShell 下为 `<main>`，文档自身滚动时为视口）是唯一滚动根，主栏随页面滚，侧栏吸顶并按可视带封顶、超出部分内部滚动；低于 `stackBelow`（缺省 `ws-lg`）单列堆叠，侧栏按同一个查询容器（最近的 `workspace` 容器，Dialog / Drawer 正文也算）量出堆叠状态告诉其中组件（`SectionNav` 据此换胶囊条）；`sideStickyTop` 从滚动根内容盒顶边起算（`position: sticky` 本身就从上内边距之下开始吸），`0` 即贴在上内边距之下。宿主自己的吸顶侧栏用 `useMainBand(ref, var, { band })`：`content`（缺省）= 滚动口减去上下内边距，配 `top: 0`，侧栏底边停在下内边距之上；`padding` = 整个滚动口高，只在宿主用负 `top`（`-<上内边距>`）贴齐滚动口边缘时用。自建滚动容器（不是 `<main>` / `.easy-workspace`）标 `data-scroll-root`，否则挂载时尚未溢出会被当成视口 | 两侧都无限高（panes 模式侧栏应内部滚动）；document 模式里主栏再自建滚动容器；宿主自量 `<main>` 高度（用 `useMainBand`） |
| `SectionNav` | 长设置页 / 长详情页（五节以上、手机上要拖很久）的页内目录：宽版粘性目录放 `SplitPane mode="document"` 侧栏（`sideStickyTop="var(--easy-section-nav-top, 0px)"`），紧凑版式自动换成正文上方的横向胶囊条（侧栏里跟分栏走：分栏低于 `stackBelow` 单列堆叠时即胶囊条，并排时才是目录）；标题与读屏名同一来源（`aria-label` ?? `labels.title`）；分节列末尾放 `SectionNav.Tail`，短的末节也点得亮。当前项 = 跨过吸顶页眉下沿 + 16px 的最下一节，`aria-current="location"`；逐项卡片列自己展示高亮时用 `useScrollSpy` | 用 `IntersectionObserver`「第一个相交」判当前项；写死页眉高度做 `top` / `scroll-margin-top`；宿主自抄一份滚动跟随；`aria-label` 与可见标题各写一套名字 |
| `StatCard` / `StatGrid` | 顶部关键指标，同行基线对齐；部门、客户名等文本值用 `valueVariant="text"`（16px，单行省略，悬停看全文）；完成率用 `progress`（数值与页脚间 4px 整宽轨道，百分比写 `hint`，不给不占位） | 超过 6 个；放说明长文；文本值自写截断 span；进度条塞进 `hint` |
| `Section` | 页内分区；`actions` 在窄屏换行后仍靠右 | 自写选择器给操作区补 `margin-left: auto` |
| `Badge` | 只表示需要关注的流程状态、计数、少见的异常标记；正常态用文字（`StatusBadge` 的 `none`）；数值列（金额 / 数量 / 计数，`align: "right"` 的列 lint 也按数值列算）**永远不放**徽标；日期这类非数值单元格里确需标记时，徽标放在值的**左侧** | 单独占一行；当分类标签堆叠；表示普通属性；给正常态（已启用 / 已付款 / 已完成）上色 |
| `Delta` | 环比 / 同比变化，必须同时给 `caption`（对比基准，如「较上月」） | 只写「+5.2%」不写基准；越低越好的指标忘记 `invert` |
| `CanvasZoomViewport` / `CanvasZoomBar` / `useCanvasZoom` | 可缩放画布（流程图、平面图等独立于业务内容）：`useCanvasZoom` 管理档位步进、`fit()`（一次性全览且不超 100%，水平居中顶端对齐）、`reveal(el)`（仅滚动视口本身且留 24px 余量）与 Ctrl / ⌘ + 滚轮连续锚点缩放；`CanvasZoomViewport` 按自然尺寸 × 比例撑开滚动盒；`CanvasZoomBar` 为带边框浮层工具栏（`role="toolbar"`，由宿主 `className` 定位） | 缩放时用 `scrollIntoView` 拖滚外层页面；把画布缩放耦合进某一个流程或图表组件；在无缩放需求的长页面滥用 |
| `FlowTreeCanvas` | 自顶向下流程树画布（审批流、报修 / 工单处理流等步骤与并排条件 / 并行分支）：卡片标题区（`icon` / `label` / `typeLabel`）由库绘制，可选 `renderStep` 仅负责正文（为空时不画分隔线与空白），`renderBranch` 定制胶囊分支表头（两者内容均必须非交互）；有序分叉（`ordered`）在非固定分支前标顺位号，可选 `endLabel` 在主干末尾与终结卡片下方画终点标记；选中、折叠、键盘导航与右下角缩放条由画布承接（首显适配宽度且不低于 67%，缩放低于 60% 时隐藏「⊕」而不改布局），`selectedId` 变化时自动展开祖先分支并最小滚动定位；缺失编辑回调、处于只读 / 高亮模式（`highlightedIds` 非 null）或紧凑视口时自动隐藏编辑控件；文案目录 `FLOW_TREE_LABEL_CATALOG`（仅 `./flow-tree` 子路径） | 在 `renderStep` 重复绘制步骤标题；在 `renderStep` / `renderBranch` 内放按钮、链接或输入框；在画布里写死具体审批或表单字段；用 `scrollIntoView` 拖滚宿主页面 |
| `DesignerWorkspace` | 设计器类全屏工作区（表单 / 流程 / 报表设计）：`bar` 顶栏 + `overlay` 细条插槽 + 三栏 `palette` / `canvas` / `inspector` 各自滚动；`view` 非 null / undefined 即单栏（预览 / 加载 / 错误），null / undefined 即三栏（`preview ? <Preview /> : null` 照常回三栏），三栏若同时给出则保持挂载、叠在单栏之下不可见（`inert` + `aria-hidden`，不用 `display:none`），回到编辑时画布滚动位置与分组展开状态还在，三栏都没给时不渲染空栅格；模态层 `role="dialog"` + `aria-modal`，名称取 `aria-label`（缺省文案目录「设计器」，`labels` / `locale`）；经 `Portal` 挂到 `body` 盖住外壳，根节点是工作区容器（`easy-workspace`，层内 `ws-*` 按层宽生效，打开期间是 `useWorkspaceWidth` 的所有者）；挂载期间外壳 `inert`（`keep` 缺省留 `[data-toaster]`），层里打开的弹层保持可交互（层重挂时也不被冻住），卸载还原；Esc 不关闭；窄屏 `56px | 1fr | 320px`、≥ 1280px `248px | 1fr | 360px`，`paletteCompact` 是窄屏图标条（不给则左栏两档都是 248px）；testId：`-overlay` / `-body` / `-panes` / `-palette` / `-canvas` / `-inspector` / `-view` | 宿主为预览 / 加载另留一套外壳；在层里自己再套 `easy-workspace`；把字段类型、画布拖放、校验、保存塞进库；在工作区里再套 AppShell；用 Esc 关掉未保存的设计稿 |
| `InspectorSection` | 属性面板分区：细线分隔 + `text-caption` 小标题；`collapsible` 时标题是折叠按钮（`aria-expanded`），`forceOpen` 在分区有问题时强制展开且点不收起；testId：`-toggle` / `-body` | 有问题的分组仍可折上；手写 `text-[12px]` 小标题与箭头 |
| `IssueList` + `issuesUnder` / `issueAt` / `firstIssue` | 按路径定位的问题（`{ path, message }`，点分前缀，`fields.1` 不匹配 `fields.10`）：画布顶部「N 个问题」按钮，点一下 `onJump(issues[0])`，宿主把路径映射到选区 / 页签；总数只在这一处 `aria-live` 播报；没有问题时不显示按钮；点击不冒泡；testId：`-jump` / `-live` | 逐卡片挂 live region；库里解析宿主的路径语法；问题为 0 时显示「0 个问题」 |

### 5.2 导航与覆盖层

| 组件 | 什么时候用 | 不要 |
|---|---|---|
| `TabList` + `TabSwitch` | 页面级视图切换，内容差异大；状态写进 `?tab=`；面板默认保持挂载。形态见下方「页签条形态」 | 放进路径段；切换时重挂载页头 |
| `SegmentedToggle` | 同一数据的 2–4 种呈现（周 / 月、列表 / 看板）；当前项是白底浮起的胶囊（`bg-paper` + 轻阴影，深色下阴影加深），不用操作色填充；控制面板时给 `idBase` 获得 tab 语义；`disabled` 整组禁用；`block` 撑满一行、选项等分；放进 antd `Form.Item` 用 `FieldSegmented`（`./antd`，取 Form 的值与禁用，尺寸跟随 `ControlSizeProvider`，校验失败与 `FieldSwitch` 一样写 `aria-invalid`、轨道描边转红），开关同理用 `FieldSwitch`；`Checkbox` / `Switch` 都可用 `descriptionId` 指定说明节点 id | 超过 4 项；当导航用；`className` 手写选中填充色；表单里退回 antd `Segmented` / `Switch` |
| `ToggleGrid` | 即时生效的多路开关：名称在左、`Switch` 在右，与 `FormGrid` 同一套等宽列。`busy` = 请求在途：开关保持可聚焦（`aria-busy` + `aria-disabled`，变更被拦住），不要用原生 `disabled` 表示 busy | 通栏「名 \| 开关」长行；与输入框混排；busy 时 `disabled` |
| `ChoiceList` | 需要一句说明的单选(方案 / 模板 / 发货方式):`layout="grid" columns`(2–4)分列(2 列容器 ≥ 28rem、3 / 4 列 ≥ 32rem,更窄单列);`variant="button"` 紧凑描边胶囊、不渲染说明,选中 = `bg-action-soft` + `text-action-ink`(深色统一);原生 radio,方向键切换;可直接放进 antd `Form.Item`(`value` / `onChange` / `id` / `aria-invalid`);antd `Radio.Group optionType="button"` 改 `variant="button"` | 视图切换(用 `SegmentedToggle`);表单里 2–4 个短选项(用 `FieldSegmented`);`className` 手写选中色 |
| `Dialog` | 需要打断的短任务：确认、填写原因、短提示；关闭 × 的读屏名经 `labels={{ close }}` / `locale`；提交进行中传 `busy`（不可关闭，Esc 仍被本层接住） | 长表单；嵌套对话框 |
| `SlideOver` | 不离开列表新建 / 登记记录（新建一律用它），以及查看或编辑详情；宽度按表单复杂度选 `size`（sm…2xl）；表单有改动时 `confirmClose={{ when: dirty }}`：×、Esc、遮罩先问「放弃未保存的修改？」，选「放弃」才 `onClose`，`busy` 时一律不关不问；页脚「取消」用同一个 `useGuardedClose(onClose, guard)` 的 `requestClose`（确认框与页面离开守卫同一个 `UnsavedChangesDialog`、同一份文案） | 新建跳整页（`/new`）或用居中 `Dialog` 承载新建表单；页脚「取消」绕过关闭确认 |
| `FormSlideOver`（`./antd`） | 新增 / 编辑一条记录的滑窗表单：antd Form + `SlideOver` + 底栏「取消 / 保存」（`DialogFormActions`）一体；每次打开换新表单、清掉上次报错；保存中不可关、连点只提交一次；有改动时 × / Esc / 遮罩 / 取消都先问「放弃未保存的修改？」；失败原因（`errorCopy` 同 `errorMessageOf`）放在表单顶部，指向本表单字段的服务端错误挂到字段上；成功缺省提示「已保存」并关闭，`onSubmit` 返回 `{ message, tone, action, then: "stay" }` 改提示或留下，`{ message: null }` 不提示；`footerStart` 放底栏左侧开关 | 宿主各自拼 SlideOver + Form + 底栏 + 脏标记；保存失败只弹 toast；底栏「取消」绕过关闭确认 |
| `useNavIntent` + `NavigationProgress` | 导航即时反馈：点击即把侧栏选中态挪到目标；软导航超过 8 秒仍未落地，缺省整页跳转到该链接兜底（`timeoutMs` 可配；`stuckFallback: "clear"` 改为只清标记，用于不能整页跳走的页面）。意图与预取经外壳外的 `NavIntentProvider`（`onIntent` / `onPrefetch`）：只有普通左键、未被 `preventDefault()` 的点击交给 `onIntent`（同一次点击只记一次），预取由链接自己在移入 / 聚焦时触发、一次接触一次（`onPrefetch` 须幂等），`renderLink` 写成模块级常量；拦截（未保存提示）先 `preventDefault()` 再 `onNavigate(event)`，确认后宿主 `nav.onIntent(href)` + 跳转；面板分小节用 `NavPanel.groups` | 为此加 route 级 `loading.tsx`；修饰键 / 中键点击也记意图；被拦下的点击先记意图（留下后标记停在没去的页、卡住兜底整页跳走）；宿主自己写超时后 `location.assign`；每次渲染重建 `renderLink` |
| `ViewportPanel` / `useViewportPanel` | 主区内可拖动的常驻浮窗（打分、计算器、对照预览）：`Portal` + `fixed z-30`；拖柄行整行可拖（行内按钮照常点），松手吸左 / 右边、离底 64px 内贴底；行首把手按钮 ←/→ 换边、↑/↓ 每次 24px；夹在可用区域内（缺省视口 ∩ 外壳 `<main>` 可视带，各留 8px；吸顶页眉 / 内容栏 / 页脚由宿主 `getBounds` 量），面板高度封顶为可用带高；停靠（不是坐标）按 `storageKey` 存 sessionStorage，坏存档回落 `defaultDock`；过渡跟随 `MotionPolicy`；停靠与面板尺寸对外公开（`useViewportPanel` 返回 `dock` / `size`，`ViewportPanel onLayoutChange`，根节点 `data-dock-x` / `data-dock-bottom`），宿主据此给主区留位（贴底时内容末尾垫 `size.height + PANEL_EDGE_GAP`）；面板卸载时不回调，关闭面板时宿主按自己的 `open` 清掉留位；testId：`-bar` / `-grip` / `-body` | 存绝对坐标；浮窗放进 `.easy-workspace` 内用 `absolute`；拖柄只能用鼠标 |
| `markSiblingsInert(host, { keep })` | 全屏层（挂在 `body` 下）打开期间让同级其余节点 `inert`：跳过自身、脚本 / 样式、宿主已设 inert 的节点与 `keep`（缺省 `INERT_KEEP_SELECTOR` = `[data-toaster]`）；返回的还原函数只摘自己设的，嵌套按计数、重复调用无害；打开期间跟踪背后的 DOM：插到全屏层之前的新节点（外壳重渲染 / 替换）补上 inert，被别处摘掉的 inert 重新设上，追加到层之后的节点算层的弹层、保持可交互，层重挂（先卸后挂）时也不冻它们 | 全屏编辑器只靠 z-index 盖住外壳（Tab 仍进得去）；还原时把宿主自己的 inert 一起摘掉 |

**页签条形态（`TabList`）：** 一条页签条只有一个指示条机制——所有变体、横竖两个方向都由库画，跟随 `MotionPolicy`；宿主不要再用 `motion` / `layoutId` 自绘 marker，也不要复制 `tabIndicatorMetrics`。
- `variant` 一律显式，缺省 `underline`；页签传 `className` 只替换该页签的默认皮肤，不会改变变体。宿主页签类不要再画选中线 / 选中底（库的指示条总在）。紧凑等分条用 `layout="fill"` + 缺省下划线。
- `underline`（缺省）：底线 + 线形指示条（横向底边 2px，竖向起始边 3px）。
- `pill`：指示条就是当前页签的圆角底色块（`bg-action-soft`，文字 `text-action-ink`），在页签间滑动；用于卡片头、工具栏里的分区导航、竖向设置导航的胶囊皮肤。
- `plain`：不加皮肤（底线、默认字色字号），线形指示条照画。胶囊 / 分段外观不要用 `plain` + 自写类（会多出一条线），改 `variant="pill"`；同一数据的 2–4 种呈现用 `SegmentedToggle`。
- 读屏名：`aria-label`（React 标准属性），缺省取文案目录 `labels.list`（「页签」/ "Tabs"）；一页多条页签时各自传名称。
- 预取：`onTabIntent(key)` 在指针移入 / 聚焦未选中页签时调一次（与导航链接预取同一套接触去重，触摸点按不重复；`overflow="menu"` 收进「+N」的页签在菜单项上同样触发，「+N」按钮本身不触发，菜单打开后首项获得焦点即算一次接触；`SegmentedToggle onTabIntent` 同一套规则，group / tablist 都触发），宿主在这里预取页签数据（须幂等）；不要在宿主外层自写事件委托。指示条跟随条上每个页签的尺寸（任一页签自己变宽，例如计数异步到达，指示条随之重量）。

| 形态 | 什么时候用 | 不要 |
|---|---|---|
| 横向（缺省） | 页面 / 卡片内分区，≤ 7 个页签；放不下时缺省 `overflow="scroll"` 横向滚动，滚动条隐藏（宿主不要再加 `scrollbar-hide`） | 用 `flex-wrap` 折行（折行时指示条隐藏） |
| `overflow="menu"` | 页签数随数据增长（动态分组、多语言）或条宽受限的卡片头；放不下的收进条尾「+N」菜单（菜单代码按需加载，加载期间是同尺寸、带读屏名的 `aria-disabled` 占位按钮），当前页签总在条上；文案经 `labels` / `locale` | 页签 ≤ 5 个的固定分区；竖向条 |
| `orientation="vertical"` | 设置页、档案页的分区导航（≥ 5 个分区、分区名较长）；配 `verticalAt="ws-lg"` 让窄工作区回到横排。键盘 ↑/↓ | 内容区只有 2–3 个分区；把整个侧栏导航做成页签 |
| `anchor="header-line"` | 放进 `PageHeader tabs` 槽：去掉自身底线，指示条落在页头分隔线上（一条线） | 独立页签条（会没有底线） |
| `bleed="shell"` | 手机上页签条贴到外壳 `<main>` 左右边缘（与 `PageHeader bleed="phone"` 同一令牌）；宿主不要再写 `-mx-[var(--app-shell-main-px)]` | 卡片 / 浮层内的页签条 |
| `layout="fill"` | 窄屏收件箱、手机分区等 2–4 个页签：等分整行、内容居中、手机上至少 44px 高 | 页签多或标签长（会被截断）；再给每项 `className` 只为等宽 |
| `trailing` | 页签行右端放跨页签共用的短切换控件（`data-part="tab-list-trailing"`，如原币 / 本位币、视图方式、列设置触发器），内置 `<ControlSizeProvider size="sm">`；常规横向条外层 `tab-list-frame` 为 `flex flex-wrap items-end gap-x-0`（无列间空隙），`tab-list-trailing` 带 `ps-3` 与自身 `border-b` 使底线与 `tablist` 无缝衔接不断开，窄容器放不下时整组换到下一行靠右且指示条与底线贴着页签行不悬空；处于 `TrailingSlotScope` 内的横向条常驻 `tab-list-frame` 外壳（无尾槽时 `display: contents`，尾槽出现 / 消失时页签不重挂）；配 `overflow="menu"` 时外层单行不换行、底线画在 `tab-list-frame` 上，且从页签可用宽度中扣除 `trailing` 实测宽度以将溢出页签收进「+N」菜单 | 为单个切换在页签条下方另起一行空 `FilterBar` |

**浮层：** 需要按视口定位的浮层（菜单、提示、自定义锚定浮层）一律经 `Portal` 挂到 `body`，层级 z-1050（`Dialog` 1000 之上、`Toaster` 1100 之下）；不要在 `.easy-workspace` 内用 `absolute` 浮层。`LayerBoundary`（Portal / Dialog / SlideOver）另起一层表面（含 `CardBoundary` 与 `TrailingSlotBoundary`）：从卡片打开的浮层里再放 Card 不算卡套卡，浮层以及未激活的 `TabSwitchPanel`（`<TrailingSlotBoundary blocked={!active}>`）里的 `FilterBar` 也不会把 `trailing` 送进外层页面页签行。菜单用 `ActionMenu` / `MenuButton` / `SplitButton`，自定义浮层用 `AnchoredPopover`。「主动作 + 批量菜单」用 `SplitButton`：`menuLabel` 是下拉半边的可见文案（如「批量操作」，不给则只有箭头、读屏名「更多操作」），`menuTestId` 指定下拉半边 testId（缺省 `${testId}-more`）；主动作隐藏（`action={null}` / 无权限）时自动退化为带文案的菜单按钮，不会只剩裸箭头。

**Esc：** 全库只有一个文档级 Esc 层栈（`useEscapeCapture(active, onEscape, { root? })`）。每次 Esc 只交给最上面一层并消费掉：对话框里的图表提示框 / 菜单 / 键盘拿起的排序项 / 展开的日期面板（`FieldDatePicker`、`FieldRangePicker`、`FieldTimeRangePicker`、`PeriodPicker`）先收，再按一次才关对话框；`busy` 的对话框接住 Esc 但不关；输入法组字中、焦点在展开的 combobox 上时不消费；模态层（传了 `root`）上面盖着别家模态（antd Modal / Drawer，按「文档顺序最后、正显示着的 `aria-modal`」判断，与焦点陷阱同一个判断）时让出 Esc。宿主自绘浮层也登记成一层，不要在 `onKeyDown` 或 document 冒泡监听里自己处理 Esc。宿主直接用的 antd 弹层（DatePicker / Dropdown / Popconfirm / ColorPicker 等）自己的 Esc 靠 window 冒泡监听，在对话框 / 侧滑里收不到：改成受控 `open` + `onOpenChange`，再 `useEscapeCapture(open, () => setOpen(false))` 登记一层；antd Select 已由 combobox 规则覆盖，不用登记。

### 5.3 反馈与状态

| 组件 | 什么时候用 | 不要 |
|---|---|---|
| 骨架（`PageLoadingSkeleton`、各 `*Skeleton`） | 首次加载，形状与最终内容一致；默认延迟 200ms，定了 `width` / `height` 的延迟期间先占住同尺寸空间（不可见），未定尺寸的文字条不占位 | 刷新时再次显示骨架；测试里逐个改 `delayMs`（用 `EasyUIProvider skeletonDelayMs={0}` / `SkeletonDelayProvider`，无 Provider 用 `testing` 的 `setSkeletonDelayMs(0)`） |
| `DataRegion` | 数据区四态（首载 / 刷新 / 空 / 出错），直接传 `useAsyncData` 返回值；上游可能很慢时传 `slowHint`（宿主文案，默认 3 秒后才出现，加载结束即消失；等待阈值 `slowHintAfterMs`） | 包住页头或筛选栏；自写 loading 分支；页面里自己写「延迟出现」计时器（用 `useDelayedFlag(active, delayMs)`，骨架、变淡、慢提示都走它） |
| `AsyncStateTransition` | 非数据请求的加载 / 就绪 / 空 / 失败 切换（`error` 插槽只放可恢复的失败：组 / 抽屉 / 工作台主体里的「加载失败 + 重试」，留在同一淡入淡出里；一闪而过的失败仍用 toast）；状态连发时总收敛到最新状态；内容身份也会变（页签 / 视图）时外包 `KeyedCrossfade activeKey`，每个 key 一个 `AsyncStateTransition` | 用于数据区（用 `DataRegion`）；为了「换页签也淡一下」自写带 `transitionKey` 的分叉 |
| `EmptyState` | 无数据（`empty`）、筛选无结果（`noResults`）、前置条件未满足 | 与错误混用；小块里用 `size="page"` |
| `PendingLabel` | 手里只有 id、名字异步取回（单元格、事实行；antd `Select` 用 `usePendingLabelRender`，回纯文本「加载中」） | 名字没到时显示原始 id |
| `AppErrorState` | 无法展示：无权限、不存在、服务异常。重试进行中传 `retry.busy`（与 `Button busy` 同义）。`size="page"`(h1 + 360px 最小高)只用于整页，须显式传;缺省 `section`(h2)用于页内区块 / 卡片,列表 / 表格 / 侧栏用 `compact`(h3),层级不对时传 `headingLevel` | 局部加载失败（用 `InlineNotice` + 重试） |
| `InlineNotice` | 页内提示、局部失败；自带动作写在 `action` 上（白色描边按钮，条内最右，可多个，不放主按钮）；重试按钮只出现在这里 | 堆叠 3 条以上；在提示外另起一排动作按钮 |
| `toast` | 操作结果的短反馈；可撤销的操作用 `toast.undo` | 承载需要用户处理的错误 |
| `ConfirmAction` | 不可撤销、影响他人或批量的操作：标题写动作对象，`consequences` 列出后果；影响面需查询时传 `load` + `present`（计数 + 关联记录，评估中 / 失败 / 阻断均禁止确认；评估部件按需加载，测试锚点 `${testId}-impact-…`）；`size` 与 `Dialog` 同一套；高风险操作要求输入名称确认 | 普通保存前确认；可撤销的操作（改用 `toast.undo`） |
| `AppErrorPage` | 地址不存在、路由级 / 全局渲染崩溃的整页：返回上一页 + 返回首页（有重试时重试为主按钮） | 宿主自己拼错误页文案与按钮；记录级「不存在」（用页内 `EmptyState` / `AppErrorState`） |
| `ErrorBoundary` + `ErrorReporterProvider` | 页面或区块渲染崩溃：显示 `AppErrorState`(区块内用 `size="section"` / `"compact"`)并上报（页面、用户、版本、内置浏览器） | 吞掉错误不上报；整站只有一个边界 |

### 5.4 数据展示

细则见 [COMPONENTS.md](./COMPONENTS.md)「数据展示」与 [`UI-RULES.md`](../UI-RULES.md) §7 / §8。此处只保留何时用 / 不要。

| 组件 | 什么时候用 | 不要 |
|---|---|---|
| `DataTable` | 服务端分页列表。首次加载（无行）遮罩按 `EasyUIProvider.skeletonDelayMs`（缺省 200ms）延迟；刷新保留行（调暗 + 顶边进度条）。 | 刷新时清空表格；`loading={a.loading \|\| a.refreshing}` |
| 合计行 `Page.totals` / `aggregate: "sum"` | 服务端读 `Page.totals`、内存表对 `aggregate: "sum"` 列求和；分页时「本页合计」（`Page.pageTotals` / 本地当前页之和）在上、「全部合计」在下，一页放得下只一行「合计」；空表不渲染自动合计。 | 手写 `Table.Summary`；跨币种相加；空表仍展示全 0 合计 |
| 表头多选筛选 + 分面 | `filterColumn` 缺省多选；选项取 `facetOptions(page.facets, key)`。 | 互斥范围用多选（应 `multiple: false`）；高基数维度出分面 |
| `ClientTable` | 一次拿全的内存列表；刷新态与 `DataTable` 同一套。 | 自己包 antd `Spin`；同时给 `rows` 与 `state` |
| 表头实体筛选 `entityColumn` | 漏斗里远程 `EntityPicker`，URL 只存 id。 | `FilterBar` 里再放一个筛同一列 |
| 检索列分面 `searchColumn({ facet })` | 同一列关键词 + 一组互斥分类。 | 另放 `filterColumn` 漏斗；分面选项超过 4 个 |
| 检索列建议 `searchColumn({ suggest })` | 同一列关键词检索 + 远程实体建议。 | 另放 `entityColumn`；选中后还要点「搜索」 |
| 行拖拽排序（`sortable`） | 人工维护顺序：行首拖柄；表格外列表用 `./sortable`。 | 引第三方拖拽库；切换时去掉 `sortable` |
| `ChartCard` | 单个图表；三态高度固定；明细放 `below`，口径放 `footer`。 | 图表外套 `Card`；明细表另起一张卡片 |
| 自绘图表（`./charts`） | 趋势 / 对比 / 排名 / 占比，放进 `ChartCard`。选项见 [CHARTS.md](./CHARTS.md)。 | 分组柱、散点、热力格自写；未完成期画成实线 |
| `Sparkline` | 统计卡、表格行里的迷你趋势，无坐标轴。 | 用它代替带坐标轴的 `LineChart` |
| `FilterBar` / `FilterChip` | 列表上方筛选控件 + 已选条件。落位见 UI-RULES §7。 | 把筛选藏在弹窗；不显示已选条件；有视图页签时让只有 `trailing` 的筛选栏独占一行 |
| `RemovablePill` | 可点击 + 可删除的胶囊；`FilterChip` 共用几何。 | 把 × 藏进主体按钮；JS 判断触屏显隐 |
| `SavedFilterBar` / `useSavedFilters` | 已保存的搜索胶囊。见 COMPONENTS「筛选与检索」。 | 各页自写芯片条与 localStorage |
| `FacetPanel`（`./search-ui`） | 检索结果页左栏多选分面。 | 计数做成徽标；自写勾选列表 |
| `SearchHistoryPopover`（`./search-ui`） | 检索框旁的检索记录；打开才取数。 | 挂载即拉记录；做成已保存检索胶囊 |
| `QueryInput`（`./search-ui`） | 字段化 / 布尔检索式。 | 普通关键字筛选（用 `SearchInput`） |
| `Toolbar` / `ToolbarField` | 页签 / 子列表上方的内联标签筛选行。 | 标签压在控件上方；当作带已选条件的 `FilterBar` |
| `SearchInput` | 列表上方防抖关键字框（常放 `FilterBar` 内）。 | 每敲一字写 URL；用它代替 `EntityPicker` |
| `DataAsOf` | 页头 `dataAsOf` 槽；`at` 未到时占位。无条件写 `<DataAsOf at={maybe} />`。 | 每张卡片重复；`maybe ? <DataAsOf /> : null` |
| `FreshnessBadge` | 查询结果是否实时（实时 / 缓存 / 过期 / 部分）。 | 代替页头 `DataAsOf`；把缓存命中码直接显示给用户 |
| `EnterpriseNotificationList` | 通知页：跳转、已读、分页 `LoadMore`。 | 页头常驻「重试」；自写「加载更多」 |
| 列预设（`dateColumn` 等） | 日期、金额、数量、状态、人员、操作列；宽度与对齐用预设。 | 手写 `align` + 宽度 + 格式化 |
| 表格缺省（`TableDefaultsProvider`） | 全站 `ellipsisLines` / `emptyPlaceholder` / `hideEmptyFields`。 | 每列重复 `{ lines: 2 }`；各页自定占位符 |
| `StatusBadge` | 状态列。正常态 / 终态 `tone: "none"` 为纯文字。见 UI-RULES §3。 | 用 `Badge tone` 表达状态；给正常态画成功徽标 |
| `ActiveBadge` / `EnabledBadge` | 启用 / 停用：纯文字，不画徽标。 | 把「启用」画成绿色徽标 |
| 图表颜色（`CHART_TOKENS`） | SVG 写 CSS 变量串，主题实时跟随。见 CHARTS.md「颜色」。 | 把 `resolveChartColor` 结果存成常量；SVG 写死 hex |
| 图表坐标轴 | 金额轴用「万」、整轴同一单位；当月未满用 `splitPartialSeries`。 | 同一轴混用「5,000」与「1万」 |
| `DescriptionList` | 详情名值清单。名列宽 `--description-label-width`（缺省 8rem）。见 UI-RULES §8。 | 自写 `LabelValueGrid`；antd `Descriptions` |
| 指标比较（`MetricValue`） | 同一指标在多个对象间比较：数字 + 可选细条。 | 在 `numericColumn` 的 `render` 里手拼条和徽标 |
| `SourceLine` | 口径 / 样本 / 日期 / 来源一行，放 `CardFooter` / `ChartCard.footer`。 | 页头 `DataAsOf` 代替卡片口径 |
| `ProgressBar` / `StackBar` | 完成率、配额、堆叠构成；`markers` 画阈值线。 | 用第二段分段冒充阈值；阈值不写 `label` |
| `ProgressList` | 多阶段进度，一项一行。见 COMPONENTS 与 UI-RULES §8。 | 每阶段一张 `StatCard`；状态写成 `StatusBadge` |
| `DiffRows` | 审批 / 规则改动的字段对照。 | 各页自写对照表；只靠删除线表达原值 |
| `RemoteScreen` | 远程画面：宿主推帧，指针 / 滚轮 / 键盘经回调交出。 | 在组件里开 WebSocket；用 React `onWheel` |
| `VersionHistoryDrawer` | 版本化配置的只读历史，每版 `DiffRows`。 | 版本列表只给摘要字符串 |
| `StarRating` | 评分展示或输入（输入必须给 `aria-label`）。 | 用图标按钮拼星星 |
| `ProtectedImage` | 鉴权图片：宿主 `load` 取 Blob。 | 自己 `createObjectURL` 不 revoke；把 token 交给库 |
| `ImagePreview` / `ProtectedImageGallery` | 附件图片放大查看（`./upload/preview`）。 | 用 antd `<Image>` 当缩略图 |
| `ImageCropDialog` | 选图后先裁剪再上传。 | 原图直接上传再由后端裁 |
| `EntityAvatar` | 公司、项目、产品头像（固定分类色）。 | 给人物用（用 `UserAvatar`） |
| `PersonTag` / `PersonTagGroup` | 负责人、处理人、参与人等紧凑人员展示（24px 高，`2xs` 头像 + 自动截断姓名 + 可选状态）；多人用 `PersonTagGroup` 按 `max` 折叠为 `+N`，放在可点卡片内传 `overflow="text"`（避免嵌套按钮，隐藏姓名保留读屏）。 | 在可点卡片里用默认 `overflow="popover"` 造成按钮套按钮；自拼头像 + 姓名 + `StatusBadge` |
| `EntityPicker` | 客户、人员、产品等远程选择。 | 一次拉全量再前端过滤；名称没回来时显示原始 id |
| `AddressPicker` | 录入地址 / 地点；搜索 / 反查 / 静态图由宿主注入。 | 把地图服务密钥交给库 |
| `RegionCascader` | 省 / 市（`levels={3}` 再加区县），值是 GB/T 2260 代码。 | 用自由文本框填省市区 |
| `BackToTop` / `FloatAction` / `GuideTour` | 回到顶部、页面级悬浮操作、新手引导。钉钉安全区 `--easy-safe-bottom-inset`。 | 回到顶部去滚窗口；悬浮钮压住底部导航 |
| `QrCode` / `Breadcrumb` / `Carousel` | 二维码、深层级面包屑、轮播。面包屑仅 ≥ 3 层。 | 两层页面也上面包屑（用 `PageHeader back`） |
| `TreePicker` | 部门 / 地区树选；「全部」单选 `null`、多选 `[]`。 | 失败时显示空树；扁平单选也塞进树 |

### 5.4a 徽标

`Badge` / `StatusBadge` 只表达状态、计数、异常，其余信息用普通文字。写法、色调与门禁 `easy-ui/badge-usage` 的判定见 [`UI-RULES.md`](../UI-RULES.md) §3。

### 5.5 页面模板（`@easy-enterprise/ui/templates`）

页面怎么写见 [`UI-RULES.md`](../UI-RULES.md) §7。结构契约如下。

| 模板 | 结构 | 用于 |
|---|---|---|
| `ListPageTemplate` | 页头（不入场）→ 提示 → 指标行 → 列表表面（桌面卡片面，手机贴画布）：视图页签 `views` → 筛选行 `filters` → 列表 → 分页。`views` 为 `TabList inset`：卡片内、筛选区内边距之外；普通卡片用负外边距（`CardBleed`）、贴边卡片本身通栏，下划线到两边；首个页签按钮左缘与筛选条左缘对齐；手机无卡片外观时与正文同宽；水合前出血与内边距走 ws-md 容器查询。列表本体包同 `idBase` / `activeKey` 的 `TabPanel`（`aria-controls`）。`views` / `filters` 外包 `TrailingSlotScope`（仅 `filters` 区打开 `TrailingSlotConsume`）。筛选合并、`trailing` 上提见 UI-RULES §7 与上表 FilterBar。 | 客户、订单等列表 |
| `DetailPageTemplate` | 页头卡（不入场；`PageHeader`：返回 / 标题 / 状态 / 数据时间 / 关键事实 / 操作 / 页签）→ 内容（可选侧栏） | 单个对象详情 |
| `WorkbenchTemplate` | 页头（不入场）→ 提示 → 指标行 → 主 / 侧两栏（2:1，从 `ws-lg` 起并排）；主 / 侧直接子卡片纵向排列，内容第一次出现时逐张错峰（`staggerChildren`，刷新不重放）。模板负责视图切换：页头始终不动、从不入场；`loading`（+ `skeleton`，缺省同形骨架，读屏念目录文案「加载中」（`labels` / `locale`），指标块与带页脚的 StatCard 同高（138px）；`skeleton={null}` 关闭）/ `error` / 数据同一淡入淡出；`stale` 保留上一视图，提示与主体一起变淡（加载 / 失败时不认）；`view` 变化时主体整体淡入一次、不再错峰，指标行里的 StatGrid 也不重放（模板入场作用域即 `MotionEntryScope`） | 首页、工作台（多视图时一个模板贯穿所有视图，视图只决定 `kpis` / `main` / `side`，不各自画模板） |
| `SettingsPageTemplate` | 页头（不入场）→ 可选分区导航（16rem，从 `ws-xl` 起显示）→ `SettingsGroup`（自身 ≥ 47rem 时两栏：标题 `minmax(12rem,1fr)`、内容 `minmax(33rem,2fr)`，更窄上下排）。缺省（0.70）`maxWidth="full"` 占满工作区、左对齐；显式 md / lg 时限宽居中（有导航时加上导航宽，组列 48 / 64rem；`constrain="body"` 页头满宽、只限正文），需写 `narrowReason`，否则巡检 `page-width` 报。保存用整页 `SaveBar`，放模板 `footer` 槽（与页头同宽），不在每张卡放「保存」 | 设置页 |
| `FormPageTemplate` | 页头（不入场）→ 表单栏 → `FormFooter`（与页头同宽）。缺省（0.70）`width="full"` 占满工作区；sm / md / lg 窄档需写 `narrowReason`（`constrain="page"` 整页居中，`"body"` 只限表单栏、提交栏满宽、按钮收在表单栏右缘） | 整页编辑流程（新建用 `SlideOver`，见 §5.2） |

区块间距固定 16px；新页面优先套模板，模板不满足时先提需求再自建。

#### 页头四槽

`PageHeader` 只放四样：标题、状态、数据时间、操作；另可放一个视图切换、一行关键事实和一行页签。

| 槽 | 放 | 不要 |
|---|---|---|
| 标题 `title` | 对象名 / 页面名（h1） | 编号、申请人、客户名堆砌 |
| 状态 `status` | 一个 `StatusBadge` | 第二枚徽标；进度条 |
| 数据时间 `dataAsOf` | `<DataAsOf />` | 每张卡片再写一遍 |
| 操作 `actions` | 主按钮 / 溢出菜单 | 筛选项、页签、`SegmentedToggle` / `TabList` / `FilterBar` 及宿主切换控件（门禁一律报） |
| 视图切换 `views` | 一个 `SegmentedToggle` / `TabList`（工作台的我的 / 团队）；**列表页不用**，视图页签放 `ListPageTemplate views`（门禁 `views: "forbid"` 可整体禁用） | 筛选项、按钮 |
| 关键事实 `facts` | 一个 `DescriptionList`（宿主包装命名 `*Facts`；原生 `<dl>` 也放行）：3–6 条识别这条记录的要素（金额、负责人、签订日期）；页头内缺省 `layout="inline"` + `size="sm"`，名与值同为 13px | 状态徽标（放 `status`）；按钮；整张单据的全部字段 |
| 页签行 `tabs` | 一条 `TabList`（下划线变体；宿主包装可经 `extraTabsComponents` 放行） | antd `Tabs`；范围切换；按钮 |

返回走 `back`，不算第五槽；`eyebrow`（栏目名）、`subtitle`（一句说明）可选。识别记录的关键事实走 `facts`；其余单据要素（申请人、钉钉单号、型号明细）放正文，页头已有的不在正文重复。页头没有 `meta` 槽（数据时间用 `dataAsOf`）；门禁 `easy-ui/page-header-slots`。

行序：eyebrow → 标题行（返回 → 标题 → 状态，右侧视图切换 / 操作）→ 副标题 → 副信息行（只放数据时间）→ 关键事实行（占满页头宽度，上间距 `--ui-page-header-facts-mt`（紧凑 8px、宽松 12px）、手机 8px；名与值**同一档 13px / 20px 常规字重**（名 `ink-soft`、值 `ink`），名与值同行紧挨着、像一行文字一样折行：容器 `data-part="page-header-fact-list"` 提供同档字号，其中的 `DescriptionList` 未写 `layout` 时缺省 `inline`、未写 `size` 时缺省 `sm`，合计强调 `emphasize` 的值保留自己的样式；显式写别的 `layout` 由 lint `page-header-slots` 与对齐审计 `page-header-facts` 挡下）→ 页签行。工作区 ≥ `ws-md`（640px）时视图切换与操作在标题行右侧、与标题行**垂直居中**（首行最小高 32px = 默认按钮高；不再与整个标题块底对齐）；**标题优先**：动作列最宽为页头一半（`fit-content(50%)`），放不下就在自己的列里折行，折行时副标题、数据时间仍紧贴标题行；更窄时各占一行，操作靠右。页头不带下外边距，间距归父级栈（模板栈 `--ui-gap-lg`：紧凑 12px、宽松 16px）；单独使用传 `spaced`。

**详情页**：`DetailPageTemplate header` 放一个 `PageHeader`，返回、标题、状态、数据时间、关键事实、操作、页签都在这张页头卡里；模板自身没有顶行、摘要卡和页签区（没有 `back` / `meta` / `dataAsOf` / `summary` / `tabs` 属性）。

**根节点**：`data-*` 属性透传到根 `<header>`（如对齐巡检豁免 `data-align-ignore`）；库自己的 `data-part` / `data-test-id` / `data-sticky` / `data-stuck` / `data-settled` / `data-bleed` / `data-density` 类型上禁止传（test id 用 `testId`），运行时也以库的值为准。`bleed="phone"`：手机（< md）上负外边距抵消外壳左右内边距（`APP_SHELL_MAIN_PADDING_X_VAR`），底线贴到屏幕两边，内容仍与正文对齐；**只用于外壳内容区的直接子级**（页面模板的页头区），放进卡片或自带内边距的容器会溢出；可与 `sticky` 同用（吸顶底色、阴影随之贴边）；底色要白时由宿主经 `className` 给。

**紧凑密度 `density="compact"`**：紧凑手机外壳用。返回是标题之上单独一行的可见文字链（尖角 + `label`，36px 行高，不再写 `aria-label` / `title`）；标题 16px（`text-section-title`）、副标题 12px；无底线、无下内边距（间距交给父级或 `spaced`）；根节点带 `data-density="compact"`。`facts` / `tabs` / `sticky` / `bleed` / `data-*` 照常可用。单独用 `PageBackLink` 时 `appearance="text"` 得到同样的文字链，缺省仍是图标。

**views / tabs 怎么选**：

| 用途 | 放哪里 | 例 |
|---|---|---|
| 列表页换视图（同一张表的几种口径） | `ListPageTemplate views`（卡顶页签，不在页头） | 合同 / 明细；在职 / 已离职 |
| 工作台等非列表页换范围，与标题、操作同一行 | `views` | 我的 / 团队 |
| 切换页面的分区内容，页头要跟着一起吸顶 | `tabs`（页头最后一行，页头去掉下内边距，页签下划线压在页头底线上） | 试卷编辑：题目 / 考生 / 设置 |
| 记录详情的分区（关键事实在页签之上） | `tabs`（同上，详情页一般不吸顶） | 客户详情：概览 / 合同 / 拜访 |
| 详情正文里一张卡片的分区 | `Card flush` + 卡片第一行 `TabList inset`（下划线到卡片边，文字与卡片内容对齐） | 合同明细：明细 / 回款 |

**吸顶 `sticky`**：只给需要长时间滚动且操作要一直可见的页面（试卷 / 长表单编辑）；列表页、详情页不用。页头吸在滚动区内容盒顶边，`before:` 挡板按 `--app-shell-main-pt`（`APP_SHELL_MAIN_PADDING_TOP_VAR`）盖住外壳上内边距；贴住后 `data-stuck="true"` 并加一层下阴影（减少动态时不过渡）。底色与工作区同为 `bg-paper-deep`——页头只占内容区宽度，白底会在左右内边距处露出灰缝。同一页只吸一个页头。宿主自己的吸顶条要「贴住才出阴影」时用 `useStickyStuck`（`@easy-enterprise/ui/primitives/use-sticky-stuck`），元素同样吸在 `-top-px`；阴影的过渡要挂在返回的 `settled` 后面（页头用 `data-[settled=true]:transition-shadow`），否则挂载时就已贴住的吸顶条会把阴影淡入。滚动根在挂载时用 `nearestScrollContainer` 找一次：`overflow-y` 为 auto/scroll/overlay，且是 `<main>` / `.easy-workspace` / `data-scroll-root` 或当时确有溢出；页头放在自建滚动容器里（内容异步加载、挂载时还没溢出）时给容器标 `data-scroll-root`，否则回落视口，`data-stuck` 永远不亮。

**窄工作区**：工作区窄于 `ws-md` 时标题、视图切换、操作各占一行，操作行靠右（与并排时同侧）。

### 5.6 表单体系

| 组件 | 规则 |
|---|---|
| `FormLayout` | 与 `FormGrid` / `FormSection` 同一套等宽列栅格：`span` 为 `1` / `2` / `"full"`，不要写 `columns`。`labelPlacement="start"` 仅桌面设置行（手机回上方标签）；标签列宽由 `--easy-form-label-width` 给出（`labelWidth` 6 / 8 / 10rem，缺省 8rem）。非字段块用 `FormGridItem`（缺省整行）。不要用手写 `col-span-*` 或宿主 div 包字段来分组。见 [`UI-RULES.md`](../UI-RULES.md) §2 与 [COMPONENTS.md](./COMPONENTS.md)「表单版面」。 |
| `Field` | 标签、必填、说明、提示、错误一体。`span`（`1` 缺省 / `2` / `full`）决定栅格跨列；`labelPlacement="hidden"` 只给读屏。不要在控件下自写说明，也不要手写校验状态再传 `error`。见 UI-RULES §1–2 与 COMPONENTS「Field 与原生控件」。 |
| `FormField`（`./antd`） | 要校验的表单 = antd `Form` + 库 `Field*`：取值 / 规则 / 联动归 Form，标签 / 星号 / `help` / 错误归 Field。不要新表单手写校验状态，也不要用带样式的 `Form.Item label / tooltip / extra`。见 UI-RULES §2「表单 = antd Form + 库字段」与 COMPONENTS「FormField」。 |
| `StepsForm`（`./antd`） | **何时分步**：字段多且能按先后拆成 3–5 段、后一段依赖前一段的结果（先选类型再填明细、先填基本信息再配审批），或要让用户逐段确认时用；字段虽多但互不依赖、用户需要来回对照时用单页 `FormSection` 分段，不要拆步；只有两三个字段时不分步。每步一个 antd Form（`<StepsForm.Step name title onFinish>` 内写 `FormField`），「下一步」先校验本步，步骤 `onFinish` 返回 `false` 停留（进行中底栏按钮 busy），「上一步」不校验；最后「提交」再校验其余全部步骤，以各步值的深合并调用 `onFinish(values, { setErrors })`（每个字段只属于一步；同一对象可分几步填），服务端报错用 `setErrors` 按字段回到所属步骤（跳到最靠前的出错步并聚焦本步错误汇总，未知字段作为 `unmatched` 返回）；换步后焦点落到新步骤。头部宽版是 `Stepper`，紧凑版式换成一行「第 n 步，共 m 步」+ 标题；底栏是 `FormFooter`；任一步有改动即登记未保存守卫，提交成功后解除；换步动效走 navigation 类（`motion`）。不要：自己拼 antd `Steps` + 多个 Form；允许跳过未校验的步骤 |
| `FormSection` | 长表单分段；正文与 `FormGrid` 同一套等宽列栅格（直接放进来的 Field 按 `span` 排）；标题带走 `BlockHeader`（16px semibold、说明在发丝线之上）；`collapsible` 时标题行即披露按钮（缺省收起、没给标题时「高级设置」），不要用描边按钮当披露。独立成块时 `surface="card"` |
| `RepeatableRows` | 可增删的条件行（筛选条件、关键词、规则编辑器），只用于不绑 antd Form 的轻量重复；antd Form 里的明细行用 `EditableTable`，已有用法改到时迁移：行 key 由 `getKey` 给（新行在 `createItem` 里带上），删除行原位收起后再移除、新行入场（跟随 `MotionPolicy`，减少动效时立即增删；`rowMotion={{ exit: false }}` / `{{ enter: false }}` 只关一段，键名同表格 `rowMotion`）；`columns` 写行内 grid 模板（`--easy-repeatable-cols`），组件自身窄于 `wrapAt`（缺省 `lg` 44rem；`md` 40rem / `sm` 30rem；检查器、侧栏等窄容器用 `xs` 20rem，短字段对要任何宽度都排一行用 `never`）时叠成单列；`max` 到顶禁用添加，`min`（缺省 0）到底时不渲染删除钮（不做禁用态；行内排版留同宽空位，增删行时字段列宽不跳，`max <= min` 行数固定时不留空位；删到 min 后焦点落到目标行第一个字段）；`disabled` 即只读模式（详情、预览、保存中）：不渲染添加控件（默认与自定义 `add` 都不渲染）和删除钮，也不留空位——卡片排版只剩「第 N 行」标题与字段，`row.disabled` 交给宿主禁用行内控件或改成纯文本，内容照常可读；自定义添加控件用 `add={(api) => …}`（`api.add` / `api.canAdd`，与默认按钮同一套，添加后焦点同样进新行），`add={false}` 隐藏；删除钮读屏名「删除第 N 行」，删除后焦点落到下一行删除钮、删光落到添加钮；`layout="cards"` 每行一张卡片（标题行放「第 N 行」与删除钮，字段在下，添加钮与卡片同宽），字段多或手机宽度用它；列标签用 `columnLabels`（与 renderRow 的顶层节点 / Fragment 子节点一一对应，每列包一层以标签命名的 `role="group"`，控件可经 `row.columnLabelId(列)` 用 `aria-labelledby` 取标签当名称）+ `labelMode`：`always`（缺省，每行可见）/ `first`（首行始终可见当表头，其余行叠成单列时可见）/ `narrow`（只在叠成单列时可见，宽时表头在别处，例如接在另一组首行之后的续行；断点同 `wrapAt`），不可见时只给读屏；testId：`-row-<key>` / `-remove-<key>` / `-add`。不要：在 renderRow 里自写字段标签（用 `columnLabels`）；用下标当 key；自写模块计数器、antd 图标拼重复器 |
| `EditableTable`（`./table`） | **表单里的明细表**（订单行、报价明细）：放在 antd `Form` 里，行值在 `Form.List name`，列上 `editor` 写 `FormField` + `Field*` 适配件（单元格里 Field 自动 `labelPlacement="hidden"`：标签只给读屏、`help` 的 ? 在控件右侧，表头星号用列 `required`），只读列给 `render`（按行值算的金额等）；所有行都参与提交校验（含手机隐藏列），不分页；编辑器整张表只挂一份，表格 / 卡片 / 编辑面板之间只搬位置，值和错误不丢，`preserve={false}` 也安全。`mode="cell"`（缺省）每格可编辑；`mode="row"` 一次编辑一行（保存 / 取消，新行取消即删）。表格下方虚线「添加一行」（`newRow`、`max` 到顶受阻并说明），行尾删除（`removeConfirm` 二次确认），`sortable` 调顺序。手机卡片只显示值，「编辑」打开逐行编辑面板。表格上方错误汇总按「第 N 行：…」列出提交时的错误与看不见编辑器的行上的错误（输入中不弹出、不抢焦点），这样的行「编辑」带错误标记（`errorSummary={false}` 只去掉汇总，标记照旧）；服务端渲染首帧单元格显示值。绑在 antd Form 上的明细行一律用它；不进 Form 的筛选条件、规则编辑器用 `RepeatableRows` | 明细表另存一份 state 再同步给表单；只校验看得见的行；手机卡片里塞满输入框 |
| `FormErrorSummary` | 提交校验失败时置于表单顶部，点击条目定位字段（条目跳转只有 `onSelect(reduced)` 一套，DOM id 已知用 `focusFieldById`；无 `onSelect` 的条目是纯文字）；行内错误仍保留；滚动跟随 `MotionPolicy` / `motion`（`none` 或系统减少动态时瞬移） |
| `FormFooter` | 整页表单固定底栏（`placement="page"`，贴住 AppShell 主区底部 `--app-shell-main-pb`，不透明 `bg-paper`，页级吸底加轻阴影）或卡片内底栏（`placement="card"`，与白卡同表面，卡片需 `overflow="visible"`）。不要给卡片底栏写灰底。与 `SaveBar` 同一套表面（`bg-paper`、顶发丝、`shadow-raised`，无模糊）和同一套 sticky / `scroll-padding` / `offsetBottom`（共享 `sticky-action-bar.tsx`）。下方另有占用视口底的 chrome 时传 `offsetBottom`（CSS 长度，可写 `var(...)`）抬离；`offsetBottom` 在底栏自身节点上解析。吸底时把实测占用（自身高度 + offsetBottom，像素）写成最近滚动容器（`nearestScrollContainer`：`overflow-y` 为 auto/scroll/overlay，且是 `<main>` / `.easy-workspace` / `data-scroll-root` 或确有溢出；否则 `document.scrollingElement`），`offsetBottom` 变化时重新量的 `scroll-padding-bottom`，同容器多条按容器计数取最大值，全部卸载才还原（高度经 `useElementSize` 量）；校验滚动因此不被底栏遮住，字段无需额外 class，宿主勿再手写 `scroll-mb-*`。安全区走 `.easy-safe-bottom`（`--easy-safe-bottom-min: 0.75rem`） |
| `SaveBar` | 整页设置的吸底保存栏，仅 `dirtyCount > 0` 时渲染。`role="region"` + 本地化 `aria-label`（文案键 `region`）；改动计数经常驻 `role="status"` 节点播报。保存 / 放弃卸栏后焦点回到进栏前（`useReturnFocus`）。一页只有一个；即时开关不要走这条栏 |
| `RecordNavigator` | 逐条导航条：行数不写死。主组〔上一条〕〔下一条〕+ 计数 + 位置（`role="status"`）组内不折行、永远第 1 行最左；副组记录名（定宽槽，截断 + `title`）· 队列名（弱化）· `actions` · 返回整组同进退；收起按钮钉在第 1 行最右。宽度随内容，上限 `min(40rem, 视口 − 2rem)`（`size="compact"` 为 `min(32rem, 视口 − 2rem)`）；`layout="auto"`（缺省）放得下一行、放不下副组整组换到第 2 行，`single` 始终一行（窄时依次收队列名 → 位置进读屏文字 → 截断 / 收记录名 → 按钮收图标 → 收动作），`stacked` 始终两行。计数 / 位置按总数位数占位（等宽数字），翻到 10 / 100 时宽度、行数、按钮位置不变；`position` 传 `RecordNavigatorPosition` 时数字墨色 / 等宽 / 中粗、词弱化、段间「·」。悬浮版 `fixed` + Portal 到 body，底部居中，离视口底取大：1rem + 手机底栏（`--easy-float-nav`）+ 安全区，或 1rem + 几何让位（每个可见、横向相交、落进导航条高度带的 `[data-easy-float-avoid]` 障碍物——吸底 FormFooter / SaveBar、AppShell 版权页脚——取「视口底 − 障碍物顶边」的最大值；吸附与滚到底脱离吸附两种位置都按实测顶边算），`z-40`（低于模态层 1000）；第 1 行最右「收起」图标按钮（`collapsible` 缺省开）：导航条向右滑并缩小淡出（transform + opacity，`--duration-base` / `--ease-out-paper`，减少动态时直接切换），视口右边缘出现贴边小标签（左侧圆角、同表面与浮起阴影、粗指针 44px），点标签还原；收起状态记在 localStorage，收起时键盘照常；`inline` 原位渲染。没有上 / 下一条时按钮 `aria-disabled` 置灰（焦点不丢）、对应方向键不拦截。键盘 ← / → 仅在方向键无别的含义时响应（输入框、方向键部件、展开的弹层、模态层、修饰键、输入法组字时让路） |
| `useFormGuard` | 有未保存修改或上传进行中时拦截离开；上传中禁止提交，原因写入 `Button blockedReason` |
| `UnsavedChangesProvider` | 脏时拦截三条出口：`beforeunload`（关标签页 / 刷新）、浏览器 / WebView 后退（`historyGuard`，默认开：脏时在当前地址多压一条同址守卫记录，`popstate` 捕获阶段截下并弹同一个确认框，页内 `#锚点` 放行；留下 → `history.forward()` 回到守卫记录并吞掉那次 `popstate`（不重压：脏期间 `router.replace()` 过地址时，地址栏与页面仍一致），离开 → 多退一步，后退没发生则前进回守卫记录重新上膛）、站内链接（`linkGuard`，默认开：`window` 捕获阶段拦下会在当前窗口导航的普通点击——同源、路径或查询串变化；修饰键 / 中键 / `target="_blank"` / `download` / 已被 `preventDefault()` / 只改 `#锚点` / 外站一律放行；只 `preventDefault()` 不阻止冒泡，外壳 `onNavigate` 照常关抽屉、链接不记导航意图；确认后 Provider 记意图并经 `navigate(href, options)`（缺省 `EasyRouterProvider`）跳转，`options` 是被点链接的 `replace` / `scroll`——`pickLinkBehavior`（`RouterLink` 与各组件 `renderLink` 参数的唯一入口）把它们写成 `data-nav-replace` / `data-nav-scroll="false"`，宿主 Link / `renderLink` 展开属性即落到 `<a>`，守卫从被点的 `<a>` 读回，两者都没有时 `options` 为 `undefined`；给函数可再判定「算不算离开」，如 `?tab=` 不算），以及宿主代码里的跳转（切换语言、`router.push`、关承载表单的弹窗：`await confirmLeave()`）。确认离开后不再弹原生 `beforeunload`。守卫记录不靠 `history.state` 记号、也不靠地址识别（`router.refresh()` / Server Action 换 state，`router.replace()` 换地址），按历史位置（`history.length`）认；变干净 / 卸载后若仍站在守卫记录上就回退一步，编辑 → 保存循环不累积历史，路由已跳走则不回退。变干净后等 `HISTORY_GUARD_RELEASE_MS`（100ms）再看历史位置：宿主自己「保存后 `router.push()`」「确认后关弹窗」守卫看不见，只能让它先落地；守卫自己确认的链接离开顺序确定——跳转前放弃清理回退，不与随后的跳转抢历史。嵌套 Provider 共用一条记录与一个监听（后退、链接都是），依次询问，链接跳转交给第一个被问到的。自管后退守卫的宿主显式 `historyGuard={false}`。第三动作由页面登记：`useUnsavedChanges(dirty, { save, saveLabel, discard, title, description })`——挂在外壳的同一个 Provider 在该页脏时显示「保存并离开 / 发布并离开」（所有脏来源都登记了 `save` 才给，按登记顺序逐个保存，任一失败留下）；任一来源 `discard: false` 不给「放弃」（只能提交或留下）；有第三动作或不给放弃时标题用中性的「有未保存的修改」；来源登记的 `title` / `description` 优先于文案目录（与 `saveLabel` 同规则：打开时快照，第一个给了值的来源）。点第三动作即收起确认框（`open` 假、`busy` 真直到任务结束），保存若弹自己的对话框（发布选项、冲突）它是屏上唯一一层、Esc 归它；任务进行中 `stay` / `leave` 不结算，新的离开询问（后退、`confirmLeave()`）立即得到 `false`、不重开确认框，跳转只由进行中的那次离开负责；失败（resolve `false` / 抛错）留在本页。完全自绘走 `renderConfirm`，按 `request.saveAction` / `discard` / `title` / `description` 渲染并调 `stay` / `leave` / `leaveAfter(task)` |
| `usePersistedDraft` | WebView 被杀也不丢草稿：宿主传 `storageKey`（按账号 / 对象分键）、`value`、`shouldPersist`（跳过空草稿），读到 `restored` 后自己用 `InlineNotice` 提示「恢复 / 丢弃」并把值灌回表单；提交成功 `clear()`，丢弃 `discard()`。存储不可用或抛错静默跳过；结构变了递增 `version`，旧草稿自动作废；读存储时取初始快照，值未真正改动前既不写也不删（待恢复的草稿不会被空表单覆盖，无草稿时不存初始值），默认值异步加载期间传 `enabled={false}`；`value` 为 `undefined`（如 antd `Form.useWatch` 首帧）视为未就绪，不读不写，第一个真实值才取快照。只管存取，不弹 UI、不登记未保存改动 |
| 上传 | 选择文件用 `useNativeFilePicker`（`@easy-enterprise/ui/primitives/use-native-file-picker`；钉钉 / iOS 可用）；上传前 `inspectFile` 校验；`AttachmentField` 的 `onUpload(file, { signal, onProgress })` 直接转给 `uploadMultipart` / `uploadChunked`：行内进度、取消、失败重试；失败行显示原因（`uploadErrorMessage`，缺省按 `readErrorInfo` 取服务端文案，取不到显示「上传失败」）；一次选的文件超过剩余名额时收下前 N 个、其余报「最多 N 个附件」，空文件不上传；`id` 给添加钮（`<label htmlFor>` 目标），手机 / 钉钉 H5 用 `size="lg"` 大号整宽添加钮；只读且无附件显示「无附件」；转码等服务端处理期显示「处理中」；大文件 `uploadChunked`；`attachment:` 图片经 `createDisplayUrlCache` 显示 |

**控件下方文字三选一：`hint` / `description` / `help`**

写法与上限见 [`UI-RULES.md`](../UI-RULES.md) §1。此处只补 UI-RULES 没有的接线：

- 校验失败：antd Form 的规则 / `useServerErrors` 经 `FormField` 显示；不走 antd Form 的字段才写 `Field error`；都替换提示。
- 勾选项 / 开关的解释：`Checkbox help` / `Switch help`（标签后的 ?，在 `<label>` 外，点它不切换勾选），与 `Field help` 同一浮层与接线。
- 自带图标 / 链接的标签旁节点用 `Field info`；纯文字一律用 `help`。

- 控件下方**不**另写 `<p className="text-xs …">` 一类的说明：多占一行，同排字段高低不齐。
- 多列 `FormGrid` / `FormLayout` 里标签带固定 24px，? 不撑高标签行；同排有的字段带提示 / 错误、有的没有，控件顶边仍对齐，消息只往下延伸本格。
- ? 与 `InfoTooltip` 的 ⓘ 读屏名为「说明：<标签>」/ "About <label>"（文案目录 `help(label)`；标签取不到纯文本时用 `helpGeneric`「说明」/ "Help"），不与控件同名；可用 `labels={{ help: (label) => … }}` 覆盖。说明正文常驻（`hidden`）并挂到控件的 `aria-describedby`；`InfoTooltip` 的被说明控件不在组件内，用 `descriptionId` 把同一节点挂上去。
- 截断文本统一用 `TruncatedText`(单行,或 `lines={2|3}`):只有真被截断时才 `tabIndex=0` 并在悬停 / 聚焦时用说明浮层显示全文;不要再用 `title` 给全文。`StatCard` 的标签与文本值已内置。`withEllipsis` 的富节点单元格用同一个截断判断:真被截断(且不在手机卡片里)才有全文浮层与 Tab 停顿;纯文本(含检索高亮)单元格用原生 `title`。
- 悬停才显示的内容必须也能经键盘聚焦与触屏点按拿到,且不能是唯一一份关键信息(操作结果、错误、必须知道的限制写在页面上)。三种浮层的分工:字段 / 勾选项的解释用 `help`,区块标题 / 事实行旁的说明用 `InfoTooltip`(ⓘ);挂在已有元素上的补充信息(表格单元格的富列表、禁用按钮的原因、文字链接的口径)用 `HoverCard`——有可点内容或需要键盘滚动的长名单时 `interactive`(聚焦只显示,Tab 照常前进;↓ / 非原生触发点(库补 `role="button"`)按 Enter 进浮层第一项,没有可点项时进正文用方向键滚动;Tab 出最后一项去下一个元素,Shift+Tab / Esc 回触发点);点击才开、里面有表单 / 菜单的浮层用 `AnchoredPopover`(或 `ActionMenu`)。悬停浮层里不再套悬停浮层 / 菜单(不支持)。读屏说明只挂纯文字,与触发元素自己的文字 / 读屏名重复时不挂。禁用原因:库的 `Button` 用 `blockedReason`(仍可聚焦、`aria-disabled`、点按出原因);antd / 原生禁用按钮包 `HoverCard disabledReason`(可聚焦的 `role="button"` + `aria-disabled` span)。不要用 antd `Tooltip` / `Popover`:不进 Esc 层栈、触屏点按打不开、禁用按钮上不显示。
- 门禁 `easy-ui/field-help-text`（error）：`hint` 静态文字超过上限、或表单里紧跟控件 / Field 的小字纯文字说明，提示改用 `help`。横排 flex 里的行内尾缀（如「自动生成」）与短单位不报。确需常驻可见的说明写 `// eslint-disable-next-line easy-ui/field-help-text -- <理由>`，理由必填。

### 5.7 错误与反馈

| 场景 | 呈现 | 写法 |
|---|---|---|
| 表单未填完、格式不对 | 字段下方错误 + 提交按钮阻断提示 | `Field error`、`FormErrorSummary`、`Button blockedReason` |
| 服务端会拒绝的操作 | 按钮置灰，点击说明原因 | `GuardedButton action={allowed_actions.x}` |
| 操作失败（接口报错） | Toast，文案按错误码映射 | `toastError(cause, copy)`；宿主用 `createErrorMessages` 定义一次错误码文案 |
| 局部数据加载失败 | 区块内提示 + 重试 | `DataRegion errorView` / `InlineNotice` |
| 整页无法展示 | 错误页 | `AppErrorPage`（地址不存在、渲染崩溃）；页面内按状态切换用 `PageState` / `AppErrorState`（`403` / `404` / `503` / `500`） |
| 不可撤销的操作 | 确认对话框，写明后果 | `ConfirmAction consequences` |
| 必须确认才能继续的提示 | 不可直接关闭的对话框(无 ×,Esc / 遮罩不关),页脚给出口 | `Dialog` / `ConfirmAction` `dismissible={false}` |
| 可撤销的操作 | 直接执行 + 撤销 Toast | `toast.undo(message, onUndo, { label })` |

- 主动取消的请求（AbortError）不提示。错误码文案优先于服务端原文；服务端原文只用于 4xx。
- 错误 Toast 附请求号时写成「保存失败（请求号 a1b2c3）」，便于排查。
- 错误上报恒先清洗敏感参数：`ErrorReporterProvider` 总是先用 `scrubErrorReport` 处理报告，再交给宿主的 `beforeSend`（收到的已是清洗后的报告，用来丢弃或进一步脱敏）。清洗覆盖所有 URL（`page` / `message` / `stack` / `componentStack` / `tags` 及宿主扩展字段）中的 `token`、`code`、`state`、`access_token`、`password`、`secret`、`signature`、`session*` 等 `?query` / `#hash` 参数值与 `user:pass@` 口令，替换为 `[redacted]`；追加参数名用 `scrub={{ extraParams }}`。嵌套的百分号编码 URL 会解码后清洗；非敏感参数保留，要整段去掉查询串的宿主在自己的 `beforeSend` 里做。清洗无法关闭。

### 5.8 时间、金额与权限

| 能力 | 规则 |
|---|---|
| 应用时钟 | 「今天」「本月」一律取 `useAppClock()`（默认 Asia/Shanghai）；演示环境用 `createAppClock({ anchor })`，需要固定日期再加 `fixedDate`；随时间刷新的「现在」用 `useNow(intervalMs)`（`Date`）/ `useNowMs(intervalMs)`（毫秒），同一时钟、同一间隔共用一个计时器，不自己写 `setInterval` |
| 日期格式 | `formatDate`「2026-10-17」、`formatDateTime`「2026-10-17 14:05」、`formatDateLabel`「10月17日」；纯日期字符串不做时区换算 |
| 日期预设 | 筛选用 `datePresetRange` / `dateRangeColumn({ presets })` / `FieldRangePicker quickRanges`（`panel` 面板预设栏，`inline` 选择器后一排按钮）：周一为一周起点，季度按自然季；上季度 / 上年取上一个完整日历季 / 年，近 12 个月 =（本月 − 11）1 日 … 今天；业务期间筛选（台账、运杂费）用 `FILTER_DATE_RANGE_PRESETS`（本月、上月、本季度、本年、上年、近 12 个月），日常列表用 `DEFAULT_DATE_RANGE_PRESETS` |
| 金额 | `Money`：等宽数字、不换行；表格中 0 用 `zero="fallback"` 显示「—」；外币折算写在 `fxNote` |
| 权限 | 服务端判定优先：有原因 → 置灰并提示；未返回该操作 → 隐藏；客户端权限码只做显示判断 |

门禁 `easy-ui/no-raw-format` 禁止宿主直接用 `toLocaleString` / `Intl.*Format` / `dayjs().format()`；
`easy-ui/no-hardcoded-locale-path` 禁止写死 `/zh-CN` 等语言前缀。

### 5.9 数据钩子

| 能力 | 规则 |
|---|---|
| `useAsyncData` | `load` 用 `useCallback` 保持稳定；切换资源时 `keepPrevious` 保留旧数据（`stale`），首载才显示骨架；401 / 403 / 404 丢弃数据 |
| `KeepPreviousFrame` | `stale` 时旧内容变淡且不可操作，不卸载子树；`dim` 调淡化程度（`default` 0.6 / `strong` 0.5 / `light` 0.75），`delayMs` 延迟变淡防闪；数据区优先直接用 `DataRegion`（已内含） |
| `prefetchAsyncData(key, load, { signal })` | 悬停 / 聚焦链接、空闲预热时把下一页数据填进缓存，下次挂载同 key 的 `useAsyncData` 首帧直接画缓存（无骨架）再静默复查；只填空位（键已存在不调用 `load`，落地时已被写入则保留对方），期间清空 / 失效、同键写穿或调用方 `signal` 中止则立即让出该键并丢弃结果，同键在途只飞一份；预取在飞时挂载的同 key `useAsyncData` 并入它而不重复请求（预取失败 / 被丢弃则自己加载）；不发事件、不改画已挂着的钩子（要改画用 `replaceAsyncData`）；失败静默；服务端空操作 |
| `invalidateAsyncData` / `replaceAsyncData` | 写操作成功后刷新或回写缓存；退出登录时 `clearAsyncDataCache`。缓存代号按键计：只有命中该键的失效 / 清空才让该键在途的旧响应作废，别的键失效不影响它写缓存，因此缓存与画面一致，更新函数的 `prev` 就是画面上的值 |
| `replaceAsyncData(key, (prev) => next)` | 更新函数式写穿：`prev` 为已提交条目（普通数据为深拷贝，含类实例时为原引用；未命中为 `undefined`），函数型 `data` 一律按更新函数调用（存函数值用 `() => fn`），适合把写接口的局部回包合并进现有数据；总会发 `replace` 事件，挂着的同 key 钩子作废在途读取并改画新值 |
| `replaceAsyncData(key, data, { refetch })` | 写穿同时中止该键的在途读取（钩子加载与预取），迟到的旧响应不落地；被打断了在途读取的钩子立即用新信号重读一次（有数据亮 `refreshing`），多个钩子的重读并成一份请求；空闲的钩子只改画、不发请求。`{ refetch: false }` 让所有订阅者都不重读（回包确为完整最新数据时用）；钩子侧 `refetchOnReplace: false` 只关自己；停用的钩子不理写穿 |
| 同 key 共用在途请求 | 同一个非空 `key` 的多个 `useAsyncData` 并成一份请求：先发起者的 `load` 生效，后到者不调用自己的 `load`（同 key 必须是同一份资源，要不同投影就分键，如 `#header`）；某个钩子卸载 / 中止只退订，最后一个退订才中止请求；失败送达每个钩子、各自处理（401 / 403 / 404 各自丢数据）；预取遇到在飞的钩子加载也并入（不发事件、失败静默），钩子遇到在飞的预取照旧并入；清空 / 失效后不再并入旧代号的请求；`key` 为空不共享；`reload()` 时同 key 别的钩子仍在读也会并入，写之后请用 `invalidateAsyncData` / `replaceAsyncData` |
| `readAsyncData(key)` | 读已提交缓存：命中返回深拷贝（含类实例时为原引用），未命中返回 `undefined`；不等待、不并入在途预取或加载 |
| `useOptimisticList` | 标记已读、移除等：先改界面，失败回滚并提示 |
| `useLongTask` | 导出、批量处理：提交 → 进行中（可取消、可显示进度）→ 完成通知；钩子不弹 toast，由宿主在回调里提示 |
| `useCursorList` + `LoadMore` | 游标分页的「加载更多」列表（通知页、动态流、日志）：`useCursorList({ load(cursor, { signal }), getKey, resetKey, cacheKey? })` 管条目（`cacheKey` 把第一页放进 `useAsyncData` 同一份缓存：回来先画缓存再复查，`invalidateAsyncData` 刷新不闪空）、`nextCursor`、`loading` / `loadingMore`、`error` / `loadMoreFailed`，按 key 去重，刷新 / 换 `resetKey` 时作废并中止在途答复；`LoadMore` 是列表底部的真按钮：加载中 = Button `busy`（焦点留在按钮上），失败就地换成「加载失败，重试」，`pagesLoaded` > 0（翻过页，空的末页也算）的列表到末页才出「没有更多了」（单页列表整块不渲染）；`pagesLoaded` 由 `useCursorList` 提供，已知 `total` 才附「已显示 N / 共 M 条」，追加后读屏播报「已加载 N 条」；`auto` 滚到底自动加载（哨兵挂 `nearestScrollContainer`），按钮照常保留、失败不自动重试 | antd `List loadMore`（antd 6 已弃用）；纯无限滚动、没有按钮；自写游标 / 去重 / 迟到答复判断；加载中换成纯文字导致焦点掉到 `<body>` |
| `useGeolocation` | 浏览器定位（`@easy-enterprise/ui/primitives/use-geolocation`）：`locate()` 先粗定位（缓存 / 网络，5 秒）出 `refining` 结果，再精定位（GPS，10 秒），精度米数更小才替换，精定位失败保留粗定位；粗定位超时直接改试精定位且为终态，拒绝授权 / 位置不可得不再重试；`reset()` / 卸载 / 再次 `locate()` 丢弃在途回调。`failure` 为 `denied` / `timeout` / `unavailable`（`geolocationFailureOf` 按 W3C 错误码 1 / 3 / 其余映射），库不带文案，由宿主映射；`refine: false` 只做粗定位。不依赖地图 SDK，不走钉钉 `dd.device.geolocation`（需 `dd.config`）；`GeolocationFix` 到接口字段的映射留在宿主 |

### 5.10 路由与应用级 Provider

EasyUI 不 import 任何路由。宿主在根部挂一次 `EasyUIProvider`（`locale` / `router` / `clock` / `motionLevel` / `size` / `tableDefaults` / `skeletonDelayMs`（骨架缺省延迟，测试传 0）/ `appearance`，不给的那一层不挂）。库内链接一律用 `RouterLink`：有宿主 `Link` 就渲染它，否则原生 `<a>`；只注入 `navigate` 时，普通左键点击走宿主跳转，Ctrl/⌘ 点击与新窗口仍交给浏览器。地址栏状态（`useUrlState`、`useTableQueryWith`）省略 `history` 时用路由层的 replace（不滚动）；组件自己的 `renderLink` / `history` / `navigate` 永远优先于 Provider。

链接行为字段 `prefetch` / `scroll` / `replace` / `target` / `rel`（类型 `RouterLinkBehavior`）在所有带 `href` 的入口上可选并原样转交：`Button`、`SplitButton` 主动作、`ActionMenuItem`、`TabDefinition`、`ListRow`、`StatCard`、`Card`、`TimelineItem`、`GuardedLink`、`NavLink`，以及各 `renderLink` 参数（给了才出现）。省略即宿主路由缺省，库不改缺省；密集列表不想视口预取时逐个传 `prefetch={false}`。原生 `<a>` 不写 `prefetch`。`SplitButton` 给 `href` 时主动作是链接，下拉半边仍是独立按钮。

控件尺寸 `sm` / `md` / `lg` = 24 / 32 / 40 px，按「组件 `size` → 最近的 `ControlSizeProvider` → `md`」解析。紧凑筛选栏在外层挂一次 `sm`；`Toolbar` 不写 `size` 时跟随该上下文，紧凑筛选行才传 `size="sm"`。

### 5.11 打印：纸面与界面打印配色

打印分两件事，规则不同，不要混用：

| | 适用 | 规则 |
|---|---|---|
| 普通页面打印 | 详情页、列表等直接按 Ctrl/⌘+P | `theme.css` 的 `@media print` 把深色令牌打回浅色（`color-scheme: light`），页面照常读令牌，不另写打印色 |
| 打印纸面 | 导出文档（`PrintDocument` 的 `.eui-print-sheet`）、证书等宿主纸面 | 固定白底黑字，**不读**主题令牌：正文 `#000`，弱化文字 `.eui-print-muted`（`#333`，不再浅），线条 `#000` / `#444` 且 ≥ 0.5pt；含义不靠颜色与底色，层级只靠字重、线条与缩进；屏幕预览与打印同一套单色版面，单位用 pt |

- 入口：`@easy-enterprise/ui/print`（`PrintDocument`、`PrintToolbar`、`waitForPrintable`、`useAutoPrint`、`closePrintPage` 等）+ 宿主全局样式 `@import "@easy-enterprise/ui/print.css";`（不进 `theme.css`）。外框用 `WorkspaceFrame kind="print"`（见 WORKSPACE.md）。
- `PrintDocument`：吸顶工具栏 + 灰底画布上一张 A4 白纸（`orientation="portrait"` 210mm / `"landscape"` 297mm），内边距 = 打印页边距（16mm / 14mm），所见即所印；打印时走具名页 `@page export-doc` / `export-doc-landscape`，页眉为文档标题、页脚为页码（`pageCounter` 文案模板，含 `{page}` `{pages}`）。`variant="sheet"`（证书、奖状类整张纸面）：无文档头、页边距 0、无页眉页脚、恰好一页（超出裁掉），具名页 `print-sheet` / `print-sheet-landscape`，不强制黑字、按原色印。浏览器标题临时改为文档标题（即「另存为 PDF」的默认文件名），卸载还原。
- 自动打印：`ready` 变为 true 后等字体（`document.fonts.ready`）与纸面内图片落定（`img.complete` 且没有 `aria-busy="true"` 占位）；普通占位最多等 10 秒，必需部件（`data-print-required`）缺省可等到 45 秒；被拦下的部件（`data-print-blocked`）不弹打印框。每次挂载至多一次（严格模式不重复）。URL 带 `autoprint=0` 或 `autoPrint={false}` 时不自动弹；工具栏「打印」随时可印，就绪条件相同。
- 等待按纸面共享：`printWhenReady` 同一纸面同一时刻只有一次在等，连点「打印」、自动与手动撞在一起都并入同一次，只弹一个打印框；不同纸面各等各的。某个调用方中止只让它自己退出（Promise 以 `signal.reason` 拒绝），其余照常等到打印；全部中止才停止等待、不打印。自动打印与工具栏钩子卸载时中止自己的 `printWhenReady()`。`waitForPrintable(sheet, { timeoutMs, signal })` 是独立等待：中止只停这一次的轮询与定时器；宿主直接调用须自己在卸载时 abort `signal`。
- 工具栏：`data-print-hide`（打印时隐藏，宿主其它屏幕专用元素也用这个属性）。「打印」缺省等工具栏所在 PrintDocument 的纸面；独立使用（宿主自带纸面）时等整页，或传 `sheetRef` 指定纸面。无 `back` 时给「关闭」：关窗口 → 有历史则后退 → 否则跳 `closeHref`；WebView 有自己的关页接口时传 `onClose` 替换整套行为。站内打印页给 `back={{ href }}` 渲染「返回」链接。
- 屏幕提示：`notice` 渲染在工具栏与纸面之间（与纸面同宽，`data-print-hide`，打印时不印），放「已撤销」「草稿」等状态提示（`InlineNotice`），不要放到工具栏上方或纸面里。
- 窄屏：`document` 形态纸面随宽度重排（手机内边距 20px / 16px）；`sheet` 形态整张纸放不下画布时等比缩小到画布宽度（`transform: scale`，占位高度同步缩小，`data-fit="scaled"`），不横向滚动；缩放只在屏幕媒体下生效，打印版面不变。
- 画布：打印页的整屏高度与画布底色只有一处，`print.css` 的 `.eui-print-page`（打印时去掉），挂在打印页外框上；`.eui-print-doc` 只管具名页与纸面，不再自画画布。
- 页边框降级：不支持 `@page` margin box 的浏览器（Firefox、Safari、Chromium < 131）只是没有页眉页脚，正文与边距不受影响；不要为降级把页眉复制进 DOM。
- 留在宿主：纸面内的业务排版（试题、选项框、证书版面等，类名不要用 `eui-print-` 前缀）。横版证书用 `PrintDocument variant="sheet" orientation="landscape"`，宿主不再自写 `@page`、纸张尺寸与 `!important` 打印复位。

---

**导入入口**：新代码从最具体的子路径导入。根入口重新导出布局 / 外壳 / 企业面 / 数据 / 模板；`./antd` / `./table` / `./charts` 与重界面只走子路径（见 [COMPONENTS.md](./COMPONENTS.md)「引入与通用约定」）。存量用 `easyui-codemod subpath-imports` 改写。

## 6. 文案

| 规则 | 正例 | 反例 |
|---|---|---|
| 简洁、专业，动词开头 | 「保存」「刷新」「全部已读」 | 「点击这里保存您的修改哦」 |
| 不写冗余字段与副标题 | 页标题「客户」 | 标题「客户」+ 副标题「这里是客户列表」 |
| 数据时间写明 | 「数据截至 10:30」 | 「最新数据」 |
| 百分比必须带基准 | 「较上月 +5.2%」 | 「+5.2%」 |
| 空态说明下一步 | 「暂无客户」+「新建客户」 | 「什么都没有」 |
| 错误说明结果与操作 | 「加载失败」+「重试」 | 「出错了！」 |

- 库内带中英默认文案（`*_LABEL_CATALOG`），按 组件 `locale` → `EasyUIProvider` / `UiLocaleProvider` → 中文 取值；宿主用 `labels` 逐键覆盖。
- 中文文案一律用全角标点（：，（）；？！），半角标点不贴汉字；由 `src/labels-defaults.test.ts` 逐条校验。
- 数字、金额、数量、百分比一律用 `format` 入口（`formatNumber`、`formatMoney`、`formatQuantity`、`formatPercent`）；
  负号用 `−`，缺省值显示 `—`。
- 单位、取整、合计、差值、百分比由代码计算，不在文案或提示词里算。

---

## 7. 页内状态

| 规则 | 说明 |
|---|---|
| 页内状态放查询参数 | 标签页、视图、筛选、分页：`?tab=orders`、`?view=week`、`?status=pending` |
| 不放路径段 | 路径只标识资源（`/customers/123`），不标识视图（不要 `/customers/123/orders`） |
| 页壳不重挂载 | 切换只改变内容区；`PageHeader`、标签栏、筛选栏保持挂载与焦点 |
| 只过渡内容区 | `TabSwitch`（面板默认保持挂载）+ `DataRegion` 只包内容区；数据切换期间旧内容原地变淡 |
| 可分享、可返回 | 刷新页面、复制链接、浏览器后退都还原同一视图 |
| 用 `useUrlState` | `urlParam.enum / int / bool / isoDay / list` 声明参数与默认值；默认值不写进地址栏，其他参数原样保留；`router.replace` 不滚动 |
| 链接带语言区 | `localeHref(locale, "/app/customers")`；不写死 `/zh-CN` |

---

## 8. 演示模式与测试约定

| 规则 | 说明 |
|---|---|
| 演示数据走同一个请求入口 | 宿主在 `platformRequest` 里判断 `isDemoMode(...)`,动态引入 `createDemoServer` 的路由表;页面代码不区分演示与真实 |
| 演示时钟 | 用 `createAppClock({ anchor })`:today 与 now 同源,时间从锚点起照常流逝,需要固定日期再加 `fixedDate`;夹具用 `daysAgo` / `atDaysAgo` 基于同一日期生成 |
| 夹具确定、虚构 | 随机数用 `seeded`;人名、公司名一律虚构 |
| 演示身份 | `createDemoIdentity` + 顶栏 `DemoRoleSwitch`;切换默认清数据缓存并回首页，其他标签页切换后本页重载(`resetOnSwitch={false}` 关闭) |
| 演示数据的编辑与偏好 | 存在 `createDemoStore`（`@easy-enterprise/ui/demo`）里；加 `persist: "session"` + `storageKey` 后整页刷新仍在（`sessionStorage`，同标签页内，关页即丢），结构变了就升 `version`。存储不可用或数据损坏时静默退回内存 |
| 导出表格数据 | `rowsToCsv` + `triggerBrowserDownload`（`@easy-enterprise/ui/export`）：RFC 4180 引号、CRLF，缺省带 UTF-8 BOM（Excel 不乱码，机器读取传 `bom: false`）；`= + - @` 开头的文本自动前置 `'` 防公式注入，声明 `numeric` 的列里的数字串保持数值。`triggerBrowserDownload` 在移动端钉钉 / 微信 / 飞书内置浏览器（UA 含容器标记且含 Android / iPhone / iPad / Mobile / HarmonyOS；这三个客户端的桌面版支持 `blob:` 下载，照常下载）与服务端返回 `"unsupported"`（不创建 URL、不导航），宿主改走服务端签名链接，交给 `DownloadLinkDialog`（`@easy-enterprise/ui/export-ui`；复制链接 / 经注入的 `openExternal` 用系统浏览器打开）。服务端文件名用 `parseContentDisposition`（`filename*` 优先，退回带引号 `filename`）；「当前页 / 全部」二选一用 `ExportChooser`（同在 `export-ui`；`export` 入口只有纯函数，不含 React）；服务端不支持全量导出时 `scopes={["page"]}`，只剩一项即渲染为普通按钮（「导出当前页」），不弹单项菜单 |
| e2e 共用路由表 | Playwright 用 `playwrightRoute(server)`,未覆盖的接口返回 404,不返回空对象 |
| 可交互元素带 `data-test-id` | EasyUI 组件传 `testId`;门禁 `easy-ui/require-data-test-id` |
| 中英文案键一致 | `easyui-check-message-keys` 进 CI |

