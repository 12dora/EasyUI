# 工作区(workspace)自适应

**工作区** = AppShell 的 `<main>` 内容盒。页面内容按工作区宽度排版,不按视口:侧栏收起 / 展开、
窄屏模式(768–1279px)都会改变内容可用宽度,而视口断点感知不到这些变化。

带 `easy-workspace` 类(`container: workspace / inline-size`)的元素都是工作区容器:

- AppShell 的 `<main>`、EasyUI 公开页框架(`EnterprisePublicShell`)的内容区;
- 紧凑移动外壳 `CompactAppFrame`(`@easy-enterprise/ui/compact`,见 [COMPACT.md](./COMPACT.md))的**内容列**:`<main>` 是全宽滚动区、不是容器,居中限宽的内容列(children 的直接父节点)才是工作区,宽度 = 列的内容盒(已扣掉左右留白);
- 无外框工作区 `WorkspaceFrame`(`@easy-enterprise/ui/workspace`,见下文「无外框工作区」)的 `<main>`;
- EasyUI `Dialog` 的正文与页脚、antd `.ant-modal-body` / `.ant-drawer-body`(宽度 = 对话框);
- `FormGrid` / `FormLayout` / `FormSection` 的根节点(宽度 = 这块表单自己):等宽列栅格(列最小 12rem、间距随行距偏好,列数取整后等分拉伸铺满),字段按 `span` 跨 1 / 2 列或整行,按表单实际宽度切换,不看祖先是页面、对话框还是设计器预览;侧滑里栅格宽 = 面板减内边距;窄于 30rem 整行,30rem 起至少 2 列;

**`FormGrid` / `FormLayout` 作为工作区容器的注意事项**:

- 根节点是 `inline-size` 容器(已带 `w-full min-w-0`),宽度不由内容撑开,**父级必须给出确定宽度**;放在收缩包裹的父级(`w-fit`、`inline-flex`、无宽度的绝对定位盒)里会塌成 0 宽。
- 容器元素会成为其中**未 portal** 的 `position: fixed` / `absolute` 后代的包含块与层叠上下文:需要相对视口定位的浮层请 portal 到 body(EasyUI 的 Popover / Dialog / Toast 已如此)。
- 表单内部的 CSS `ws-*` 变体跟随**表单自己的宽度**(最近的工作区容器);`useWorkspaceWidth` / `useWorkspaceAtLeast` 仍只读 AppShell 的 `<main>`,在表单里读到的是背后 main 的宽度,不要用它们决定表单内部的分栏。
- 无侧栏的整页状态页(`EnterpriseAppAccessState`、`EnterprisePermissionOnboarding`)的 `<main>`。

`ws-*` 变体总是以**最近的**工作区容器为准;而 JS 钩子(`useWorkspaceWidth` / `useWorkspaceAtLeast`)
**永远只报告外壳的工作区**(AppShell 的 `<main>`、紧凑外壳 `CompactAppFrame` 的内容列或无外框 `WorkspaceFrame` 的 `<main>`;同页只有一个所有者),不跟随对话框或公开页 —— 在 AppShell 之外(公开页、状态页)它们是
`null`,在对话框里读到的也是背后 main 的宽度。对话框内按宽度排版请用 `ws-*`。

## ws-* 变体

| 变体 | 工作区内容宽度 | 对应的视口变体 |
|---|---|---|
| `ws-sm:`  | ≥ 30rem(480px)  | `sm:` 和大多数 `md:`(两栏表单、并排行) |
| `ws-md:`  | ≥ 40rem(640px)  | 480px 仍嫌窄的 `md:`(如三栏统计网格;FormGrid 不用它:列在 `@min-[30rem]/workspace:` 起按 12rem 列最小宽排,窄于 30rem 整行;跨度类与栅格模板同一种变体,才盖得过缺省整行) |
| `ws-lg:`  | ≥ 44rem(704px)  | `lg:` |
| `ws-xl:`  | ≥ 60rem(960px)  | `xl:` |
| `ws-2xl:` | ≥ 75rem(1200px) | `2xl:` |

阈值 = 视口断点在 240px 展开侧栏下给出的内容宽度:展开布局与视口断点一致,收起 / 窄屏时能多出栏位。
声明在 `src/theme.css` 的 WORKSPACE 段,按升序排列(层叠顺序依赖它);rem 值与
`BREAKPOINTS_REM.workspace`(`src/breakpoints.ts`)必须同步,`breakpoints.test.ts` 会核对。括号里的 px 是根字号 16px
时的值:容器查询按 rem 解析,用户调大浏览器字号时阈值随之变大,JS 钩子也按「rem × 当前根字号」比较,
两侧口径一致。

```tsx
<div className="grid gap-4 ws-sm:grid-cols-2 ws-xl:grid-cols-3">…</div>
```

## 视口 vs 工作区

- **视口变体**(`sm: md: lg: max-md:` …)只用于「手机 vs 桌面」的外壳差异:抽屉里的显隐、
  只在触屏上出现的入口、手机底部固定操作栏。
- **页面内容**(网格列数、flex 方向、侧栏列、宽度)一律用 `ws-*`。
- main 里的 `100vw` 改成 `100cqi`(工作区宽度)。

## 包含块注意事项

容器元素会成为 `position: fixed` 后代的**包含块**和层叠上下文:写在 main 里的 `fixed inset-0`
只会盖住 main,而不是整个视口。需要按视口定位的东西(全屏遮罩、按 `getBoundingClientRect`
视口坐标摆放的浮层)要么用 `createPortal(…, document.body)` 挂到 body,要么改成 main 列内的
`absolute` 定位。EasyUI 的 `Dialog` / toast 已经 portal 到 body,不受影响。

同样的规则也适用于**对话框内部**:`Dialog` 的正文 / 页脚和 antd 弹层正文也是容器,写在对话框里的
`fixed` 后代(下拉、浮层)以对话框正文为包含块,而不是视口;需要按视口定位时同样要 portal 到 body。

## JS 接口(`@easy-enterprise/ui/shell`)

```ts
BREAKPOINTS_REM.workspace // { sm: 30, md: 40, lg: 44, xl: 60, "2xl": 75 } —— 根包导出,与 theme.css 同值
WORKSPACE_CLASS         // "easy-workspace"
useWorkspaceObserver(ref, { layer? })   // 外壳(AppShell / CompactAppFrame / WorkspaceFrame)内部调用:观测工作区节点(紧凑外壳是内容列);已在另一个所有者之内时不登记,`layer: true`(盖住外壳的全屏层)例外
useWorkspaceWidth()         // number | null —— 外壳 <main> 的宽度;服务端 / 首次测量前 / 外壳之外为 null
useWorkspaceAtLeast("lg")   // boolean | null —— 按 rem × 根字号比较,只在跨越断点时重渲染
notifyWorkspaceResized()    // 同一帧合并,派发一次 window "resize"
```

能用 CSS(`ws-*`)解决的不要用 JS;JS 钩子留给必须在脚本里知道宽度的场景(图表尺寸、
虚拟列表列数)。`null` 时按最保守的布局渲染,避免水合闪烁。只监听 `window` resize 的组件
无需改:侧栏在宽度动画结束后会调用 `notifyWorkspaceResized()`。

同时挂着多个观测者(例如切换外壳的过渡期)时,后挂的接管;它卸载后所有权交还给上一个仍在的观测者,
宽度不会卡在 `null`。

**嵌套的外壳 / 外框不抢所有权。** AppShell / `CompactAppFrame` / `WorkspaceFrame` 都把自己的内容包在
`WorkspaceOwnerScope` 里;已在某个所有者之内(`useInsideWorkspaceOwner()` 为 `true`)时,`useWorkspaceObserver`
不登记(嵌套的 `CompactAppFrame` 内容列仍带 `easy-workspace`,`ws-*` 照常按它排版,只是 JS 钩子不读它),外框的根(或滚动区)渲染为 `<div>` 而不是第二个 `<main>`。所以把外框嵌进 AppShell 预览、或陈列站把
外框关进舞台,所有者都是最外层,与挂载顺序无关。宿主自建的 `<main>` 观测者若也要让嵌套外框降级,同样包一层
`WorkspaceOwnerScope`(`@easy-enterprise/ui/shell`)。

**全屏层是自己的工作区。** `DesignerWorkspace` 经 Portal 盖住外壳,根节点带 `easy-workspace`(层内 `ws-*` 按全屏层宽度排版),
并以 `useWorkspaceObserver(ref, { layer: true })` 登记:打开期间它压在栈顶、是 `useWorkspaceWidth` 的所有者,关闭后交还给外壳。
层内容包在 `WorkspaceOwnerScope` 里,层内再挂的外框不另行登记。宿主不必再在层里自己套 `easy-workspace`。

## 阅读型详情页的全高与宽幅(`DetailPageTemplate`)

在 `AppShell` 内承载长文阅读或 PDF 预览(`PdfPreview fill`)的详情页通过 `DetailPageTemplate` 的两个属性与外壳协同:

- **全高填充 `fill`**:`<DetailPageTemplate fill>` 在模板根标专属属性 `data-shell-fill="true"`(由 `ShellContent` 的 `has-[[data-shell-fill]]:flex has-[[data-shell-fill]]:min-h-0 has-[[data-shell-fill]]:flex-col` 精确匹配,普通页面即便内嵌 `<PdfPreview fill>` 的 `data-fill` 也不会误触发外壳全高链),把 `template-columns`、`template-body`(`min-h-[20rem]` 保底高度)、`KeepPreviousFrame` 与直接 `[role="tabpanel"]` 子节点串成纵向 flex 链,使 `PdfPreview fill` 等自管滚动的单栏页签直接吃满页头与页签条以下的剩余视口高度,无需写死 `75vh`。全高页的外壳内容层只裁纵向溢出(`overflow-y: clip`),`<main>` 不滚、页脚贴底;剩余高度放不下「页头 + 20rem」时由模板根自身滚动,阅读区不被压到不可见。`fill` 面向无 `side` 侧栏的全高阅读页签(若同时传了 `side`,`ws-lg` 下两栏等高拉伸,窄屏下在模板根内纵向滚动)。**浏览器回退**:不支持 CSS `:has()` 的旧版 WebView 下,`ShellContent` 保持普通块级容器、`<main>` 按内容高度自然滚动(`PdfPreview` 回退为渲染全部页面并打印控制台警告)。
- **宽幅工作区 `width="full"`**:`<DetailPageTemplate width="full">` 在模板根标 `data-width="full"`,自 `md` 起以 `md:mx-[calc(var(--app-shell-main-px,0px)*-1)] md:px-[min(var(--app-shell-main-px,0px),16px)]` 抵消 `<main>` 的横向留白并保留 16px 安全边,让 `PageHeader` 与下方正文/PDF 同宽贴齐工作区边缘。收回的宽度取决于「行距」偏好:宽松行距(`md` 24px / `xl` 32px)每侧各收回 8px / 16px;紧凑行距(`md` 16px / `xl` 24px)在 `md` 下不变(`min(16px, 16px)`),在 `xl` 下每侧收回 8px。手机端(`< md`)保持 `<main>` 原有 16px 留白不变,确保 `PageHeader bleed="phone"` 与 `TabList bleed="shell"` 的 `-16px` 贴边计算对齐且不产生横向溢出。

## 无外框工作区(`@easy-enterprise/ui/workspace`)

没有侧栏 / 顶栏 / 页脚的已认证页面(答题、全屏编辑、打印预览)用 `WorkspaceFrame`,不要自己拼 `<main className="easy-workspace …">`。
根节点就是 `<main class="easy-workspace">`,登记为工作区所有者 —— `useWorkspaceWidth` / `useWorkspaceAtLeast` 在这里与 AppShell 内同口径,不再是 `null`。

| `kind` | 外框 | 用途 |
|---|---|---|
| `fill` | `flex h-dvh flex-col overflow-hidden bg-paper`:锁一屏,子树自己安排顶部条与滚动区 | 答题、全屏编辑器、大屏 |
| `print` | `min-h-dvh bg-paper-deep print:min-h-0 print:bg-transparent`:按内容增高,打印时去掉最小高度与底色 | 打印预览、证书(纸面见 DESIGN-SPEC §5.11) |

- 动效:`motionLevel` 显式传入优先;省略时 `fill` 沿用外层 `MotionPolicy`,`print` 为 `none`。档位写在根节点 `data-easy-motion`,不加包裹节点。
- 不含身份门与 antd。推荐栈:`EnterpriseShellGate` → 宿主身份 / 偏好 Provider → `EasyAntdProvider`(可按语言拆包)→ `WorkspaceFrame`。本入口不 import antd,免得每个无外框页都带两份语言包。
- 同一页面不要与 AppShell / `CompactAppFrame` 同时挂载(路由组互斥即可);`testId` / `className` / `style` / `ref` 都落在根 `<main>` 上。

## 断点唯一来源

所有断点只在 `src/breakpoints.ts` 的 `BREAKPOINTS_REM` 里写一遍(单位 rem;根包 `@easy-enterprise/ui` 导出):

| 组 | 值(rem) | 用在哪 |
|---|---|---|
| `viewport` | xs 30(仅 antd)/ sm 40 / md 48 / lg 64 / xl 80 / 2xl 96 / 3xl 120 / 4xl 160 | Tailwind `md:` / `xl:` 等类名;`PHONE_MEDIA_QUERY` / `DESKTOP_MEDIA_QUERY`(md)、`SIDEBAR_NARROW_QUERY`(xl);antd 屏幕 token |
| `workspace` | sm 30 / md 40 / lg 44 / xl 60 / 2xl 75 | `ws-*` 变体、`useWorkspaceAtLeast` |
| `overlayCompact` | 30 | Dialog / SlideOver 正文换卡片的阈值(`useOverlayCompact`) |
| `filterColumns` | 32→1 列、49→2 列、66→3 列 | 可折叠筛选栏 |
| `choiceGrid` | two 28 / many 32 | ChoiceList 的 `@md` / `@lg` 容器查询 |
| `statTrendMin` | 6 | StatCard 趋势图列分到的宽度不足整条折线时藏起折线 |
| `statValueNarrow` | 12 | StatCard 数值容器窄于它换小一号字(`@max-[12rem]/stat-value`) |
| `repeatableRowsXs` | 20 | RepeatableRows `xs` 档(`@min-[20rem]/workspace`) |

- JS 里的常量、媒体查询串、阈值全部从这张表推导,`src` 的 JS 不再写字面量宽度查询(`breakpoints.test.ts` 扫描源码,**含 Tailwind 任意值变体** `@min-[..]` / `@max-[..]` / `min-[..]` / `max-[..]` / `@[..]`:必须 rem,视口变体只认 `viewport`,容器变体按容器名只认对应的值)。类名里的数字无法从 JS 生成,所以由测试与表核对。
- `theme.css` / `print.css` 仍是手写的,但 `breakpoints.test.ts` 逐条核对:每个 `@media` / `@container` 宽度条件必须等于表里的某个值,**不许写 px**(打印画布的手机查询是 `not all and (min-width: 48rem)`)。
- 为什么是 rem:CSS 里的 rem 按浏览器默认字号算,JS 按 rem × 当前根字号比较(`readRootFontPx`),用户调大默认字号时两边一起移动。
- **只有两处会换算成 px**,都按 16px 根字号:Playwright 巡检的 `PHONE_MAX_WIDTH_PX`(= 48rem × 16 − 1 = 767;巡检浏览器改了根字号时手机专属项不保证)与 antd 屏幕 token。
- **antd 屏幕名**:`EASY_ANTD_THEME_TOKEN` 带有 `ANTD_SCREEN_TOKEN`,antd 的 `xs … xxxl`(`Table` 的 `responsive` 列、`Grid.useBreakpoint`、`Row` / `Col`)因此与 Tailwind 同档:sm 640 / md 768 / lg 1024 / xl 1280 / xxl 1536 / xxxl 1920,`xs` = 窄于 sm。antd 只认 px,所以这一组在非 16px 根字号下不随字号缩放;EasyUI 自己的版式判定(表格 / 卡片、侧栏、筛选栏)从不读 antd 的屏幕表。自建 `ConfigProvider` 的宿主需展开 `ANTD_SCREEN_TOKEN`。
- **antd 屏幕 token 的连带影响**:这组 token 同时驱动 antd 组件自带的 CSS,不只 `useBreakpoint`。相对 antd 缺省值:Pagination 与跳页省略项相邻的页码项在 ≤1024px 隐藏(原 ≤992;`table.css` 对库表格(`.eui-table` 内,宿主直接用的 antd Table 不受影响)的分页在 ≥48rem 把它们放回,iPad 横屏分页完整)、每页条数选择器在 ≤640px 隐藏(原 ≤576);非 inline 的 antd `Form` 在 ≤639px 把横向标签改垂直(原 ≤575);Calendar / BackTop 的 `max-width` 仍为 480(`screenXS` 保持 30rem);List 的小屏规则 ≤640(原 ≤576)。库自己的表格 / 卡片分页同样受此影响:表格分页的相邻页码项由 `table.css` 在 ≥48rem 放回(手机宽度下仍隐藏),577–640px 的手机宽度没有每页条数选择器。后者接受不处理 —— 按 Tailwind 同档对齐比保留 antd 的 576 更重要,且被隐藏的是次要控件。
