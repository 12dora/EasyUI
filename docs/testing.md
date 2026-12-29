# 测试入口(`./testing` 与 `./testing/playwright`)

两个入口都只给宿主测试用,不进根入口,宿主不要再深引 `node_modules/@easy-enterprise/ui/src/...`。

| 入口 | 用在 | 依赖 |
| --- | --- | --- |
| `@easy-enterprise/ui/testing` | Vitest / 组件测试 | React;不依赖 antd |
| `@easy-enterprise/ui/testing/playwright` | Playwright e2e:几何对齐巡检、EasyFrame 平台接口模拟 | 不 import `@playwright/test`;纯 ES 模块 + 手写类型 |

## 1. `./testing`(Vitest)

| 导出 | 说明 |
| --- | --- |
| `createFakeClock({ at?, timeZone?, fixedDate?, anchor? })` | 手动拨动的应用时钟:`now()` 只在 `advance(ms)` / `set(at)` 时变化;串形式的 `at` 与 `createAppClock` 的 `anchor` 同一解析,不受测试机器时区影响 |
| `FakeClockProvider` | 用假时钟包住子树;属性同 `createFakeClock`,另可给 `clock`(要在测试里 `advance` 就先建再传入)或 `now`(配合 `vi.setSystemTime`,按 `createAppClock` 建) |
| `PermissionTestProvider` | 权限上下文:缺省全部允许;`granted={["order.edit"]}` 只放行列出的码;`has` 优先于 `granted`;其余属性透传 `PermissionProvider` |
| `clearDataCache(options?)` / `subscribeDataCache` | `clearAsyncDataCache` / `subscribeAsyncData` 的别名;测试间复位传 `{ refetch: false }` |
| `readAsyncData` / `writeAsyncData` / `replaceAsyncData` / `invalidateAsyncData` / `dropAsyncData` / `hasAsyncData` / `asyncDataGeneration` / `ASYNC_DATA_MAX_ENTRIES` | 数据缓存的读写与断言 |
| `setSkeletonDelayMs(0)` / `resetSkeletonDelayMs()` | 不挂 `EasyUIProvider` 的测试里让骨架立即出现;组件显式 `delayMs` 与 `SkeletonDelayProvider` 仍优先 |
| `setSlideOverDeferral(false)` / `resetSlideOverDeferral()` | 关掉 `SlideOver` 的入场等待:`deferBody` 正文与打开同帧挂载、`useSlideOverEntered()` 打开即 true、`onEntered` 挂载后立即调用,用例保持同步(放 setup 文件) |
| `resetDemoIdentity(identity)` | 演示身份复位(清存储与内存值),放 `afterEach` |

```tsx
const clock = createFakeClock({ at: "2026-03-01T09:00:00+08:00" });
render(<FakeClockProvider clock={clock}><PermissionTestProvider granted={["order.edit"]}><Page /></PermissionTestProvider></FakeClockProvider>);
clock.advance(60_000);
```

## 2. `./testing/playwright`

### 打开与播种

```ts
await seedLocalStorage(page, { "easyui.shell.sidebar": JSON.stringify({ narrow: false }) }); // 可选,在页面脚本之前
await openStable(page, "/app/orders", { readySelector: "[data-test-id=orders-page]", timeout: 120_000 });
const violations = await collectAlignmentViolations(page);
expect(violations, formatViolations({ route: "/app/orders", viewport: "desktop-1440" }, violations)).toEqual([]);
const notes = await collectAlignmentNotes(page); // 人工复核提示,不判失败
```

- `openStable(page, url, { readySelector?, fixedTime?, timeout? })`:固定 `Date`、等页面稳定;页面返回 HTTP ≥ 400 时抛错,不巡检错误页。`readySelector` 缺省是陈列站的 `[data-gallery-page]`,宿主传自己的页面根。`timeout`(毫秒,缺省 60000)按每一步(`goto` / 等 `readySelector`)生效,不是总时限。
- `seedLocalStorage(page, entries, { origin?, onlyIfAbsent? })`:在页面脚本之前写 localStorage,要在 `openStable` / `goto` 之前调用。初始化脚本每次导航 / 刷新都会重跑,缺省覆盖这些键;只想首次预置传 `onlyIfAbsent: true`。`origin` 按 `new URL(origin).origin` 归一,不合法抛 `TypeError`。
- `settle(page)`:等有限动画结束、加载态与布局稳定(改过视口尺寸后也调用一次);`expandFirstToggle(page)` 展开第一个收起着的展开开关(返回是否点了)。
- 视口矩阵 `ALIGNMENT_VIEWPORTS`:`desktop-1440` / `mobile-390`(`audits: "full"`,跑全部审计)、`desktop-1024` / `desktop-1024-pinned` / `tablet-720` / `phone-600`(触屏)(`audits: "core"`,只跑几何类不变量、横向滚动与手机项)。用 `alignmentViewportOptions(viewport)` 配 `test.use()`,用 `alignmentStorageSeed(viewport)` 取要播种的 `[键, 值]`。
- `collectAlignmentViolations(page, options?)`:`phone`(缺省按宽度 ≤ 767 判)、`audits`(`"full" | "core"`)、`controlRows`(追加的控件行容器选择器)、`headerGap`(缺省 16)、`cardIndent`(缺省 16)、`pageWidth`(缺省按视口宽度 ≥ 1024 判,`full` / `core` 都跑)。`settingsMaxRem` 0.70 起无效(`settings-width` 不再默认跑)。
- `collectAlignmentNotes(page)` + `formatNotes`:全部视口都跑,宿主附进巡检报告,不要断言为空。
- `AuditPage` 是 Playwright `Page` 的结构子集;各 `audit*InPage` 与 `install*Kit` 供自定义巡检组合,不必复制陈列站的巡检脚本。

### 顶栏与豁免

- 顶栏识别 `TOPBAR_BARS`:库 `<Topbar>`(`data-part="topbar"`)、陈列站工具条,以及宿主标了 `data-align-role="topbar"` 的自绘顶栏;宿主自绘顶栏或替换 `components.Topbar` 的实现要自己标,才参与 `overflow-x` / `topbar-overflow` 检查。
- 豁免:在违规元素或任一祖先上写 `data-align-ignore="<规则名> …"`(空格分隔,`*` = 全部)。只用于有意为之的版式,不要拿来掩盖真问题。`topbar-fit` 是夹具自测,不受豁免。

### 审计规则

两档视口都跑,除非注明。

| 规则 | 检查 | 常见改法 |
| --- | --- | --- |
| `card-row-surface` / `card-row-header` / `card-row-footer` / `list-title-left` / `list-leading-centre` / `list-row-height` / `split-pane-equal` / `split-pane-cap` / `expand-icon-centre`(仅 full) | 卡片行、列表、分栏、展开箭头的对齐 | 用库组件,不手写同类版式 |
| `horizontal-scroll` / `overflow-x` / `topbar-overflow` / `card-child-indent`(后三项仅手机) | 横向滚动、顶栏溢出、卡片树缩进 | 收窄内容;自绘顶栏标 `data-align-role="topbar"` |
| `control-height` / `control-radius` / `control-font-size` / `control-size-tier` | 同一行控件的高度 / 圆角 / 字号一致、档位 sm 24 / md 32 / lg 40 | 同一行用同一 `size` |
| `field-label-centre` / `field-control-top` / `button-icon-size` / `badge-row-height` / `stat-baseline` / `stat-value-height` / `surface-coherence` | 字段标签、按钮图标、徽标、指标卡、表面的对齐 | — |
| `list-flush-edge` / `list-filter-left` / `list-views-edge` / `header-content-gap` / `gutter-square` / `gutter-template` / `card-stack-gap` | 列表边距、页头到内容的间距(缺省 16)、列缝、卡片栈间距 | 用页面模板,不手写外边距 |
| `list-flush-cell-inset` / `list-flush-body-text`(0.87) | 贴边列表表面(`ListPageTemplate surface.flush` 的卡片):正文第一张表格的首个数据表头格 / 数据格(跳过勾选 / 展开 / 拖动 / 排序窄列)内容左缘 ≥ 卡片内缘 + 表格边距 `--eui-table-edge`;正文里表格 / 卡片列表 / 嵌套卡片 / 绝对定位之外直接含文字的元素内容左缘 ≥ 卡片内缘 + `--ui-card-pad`。只报太靠边 | 密集矩阵用表格的 `cellPaddingInline`,不在 `onCell` / `onHeaderCell` 里写 `padding*`;汇总行直接放进模板正文(自动内缩),不要包 `CardBleed` |
| `page-header-facts`(0.76) | 页头事实行(`data-part="page-header-fact-list"`)里的 `dl[data-layout]` 不是 `inline`,或某项名(dt)与值(dd)计算字号不等(`emphasize` 的项、手机上隐藏的项不比);违规指向该 `dl` | `PageHeader facts` 里用 `DescriptionList`(缺省 inline、名值同为 13px),不写 `layout`;原生 `<dl>` 名值用同一档字号 |
| `form-grid-lines` | 列线网格(`FormGrid` / `FormSection` / `FormLayout` 主体、`ToggleGrid`,及标了 `data-form-grid` 的自绘网格)每个格子左缘落在列线上、宽度为整列宽或整行;声明 `data-form-span` 的格子不宽过跨度;窄于 30rem 时整行;根缺 `--form-col` 整体报一条 | 用库栅格 |
| `form-lone-row` | 一行只有一个非整行字段,而上一行的空列加可让出的列放得下它 —— 弹性跨度没生效 | 手排格子用 `useFormGridCellProps`,不要豁免 |
| `field-row-align` / `repeatable-row-align` | 同一行字段的控件槽顶 / 底边一致;库栅格里可见的空标签带所在视觉行没有带标签的格子(空带白占一行高;库按实际分行写 `data-form-row-unlabeled` 自动收起,仍报多半是隐藏类没生成);`RepeatableRows` 同一视觉行各格主控件顶边一致 | 行内不包带空标签带的 `Field`;确认宿主 Tailwind 扫描了库源码 |
| `section-title-redundant` | `FormSection` 标题与段内唯一字段标签或所在对话框标题相同 | 去掉标题或改成概括这一组的名字 |
| `field-label-truncated` / `field-label-unit` | 标签被截断;标签以括号单位结尾 | 缩短文案;单位放控件 `unit` 后缀或 `hint`,补充说明放 `help` / `hint` |
| `field-start-control` | 标签在左的字段控件列窄于 6.5rem 或溢出 | 放进 `FormGrid` / `FormLayout` |
| `field-action-gap` | 字段 / 栅格 / 分区正下方、在流内的下一个可见兄弟是动作行(`data-part="action-row"`)或按钮 / 链接行(自己是或含 `button` / `[role=button]` / `a[href]` / `[data-part=button]`;普通输入框、包着别的字段 / 栅格 / 分区的兄弟、页脚里的不量;栅格体里只量动作行与只有按钮的行),与字段的间距小于分组间距 `--ui-gap-lg`(读不到按 8px)或上下重叠 | 让它成为 `<form>` 的直接子级(库自动留间距)或用 `ActionRow` / `DialogFormActions`;不要 `mt-0`、不要中间包无间距容器 |
| `block-title-gap` | 带分隔线的块标题带里,标题到分隔线的距离比到上一个兄弟的距离多出 1px 以上 | 不给标题带加固定 `pb-*`、不让分区紧贴上一块 |
| `toggle-list-wide` | ≥ 4 个兄弟行、每行只有行尾一个开关且行宽 > 40rem | 即时生效用 `ToggleGrid`;需保存的布尔用 `FieldSwitch` |
| `page-save-buttons` | 同一页面多于一个可见「保存」按钮(浮层内不算;页面 = 最近 `data-align-scope="page"` → `main` → 文档) | 整页一个 `SaveBar` 或表单页脚 |
| `card-in-card` | 卡片 / 面板表面套在另一个卡片里 | 卡内分区用 `CardInset` 或标题 + 分隔线 |
| `page-width`(仅 ≥ 1024,0.70) | 页面占满工作区:每个 `main.easy-workspace` 里页的顶层盒(页头,没有时取模板根)及其包裹层左右边 = 工作区内容盒;页里标 `data-page-width="narrow"` 的显式窄档(表单页 sm / md / lg、设置页 md / lg、设置框架 `readable`)要写理由;页级吸底条(`FormFooter placement="page"`、非 card 的 `SaveBar`)左右边 = 页头;最外层卡片 / 分区盒(不在多栏里)右边 = 页头右边 | 用模板缺省的满宽;可读宽度交给表单栅格,长段文字自己限 `max-w-prose`;提交栏走模板 `footer` 槽;确属有意的窄档写 `narrowReason`(落成 `data-width-reason`)。`SaveBar` 只在有改动(`dirtyCount > 0`)时渲染,巡检设置页时先改一个字段让保存栏出现,再量(否则吸底条那一项量不到)。分栏页(页头在其中一栏)不算限宽;顶部横幅不影响找页。取代 `settings-width`(函数仍导出,不再默认跑);宿主可删掉自抄的 `alignment.page-width.ts` |
| `control-text-truncated` | 可见控件的显示文字被截断(选择已选值 / 占位、文字 / 日期 / 数字输入值);`data-form-span-shrunk` 格子里的值、多选、`-customize` 选择、密码框、地址值(归 `url-truncated`)、`UrlField` 里有值的输入框除外(占位照量) | 加宽字段(跨度 / `minSpan`)、缩短文案 |
| `url-truncated` | 地址被末尾省略吃掉最后一段:地址输入框(`input[type=url]` 有值,或值以 `http(s)://` 开头)的值宽过内容盒(`UrlField` 里的除外);`TruncatedText` / antd 表格省略格里的 `http(s)://` 文字真被截断;`UrlText` 撑出容器;收窄格子里的地址照报;`UrlField` / `UrlInput` 显示态叠层与输入框字号 / 行高 / 字体族 / 字重 / 字距不同,或文字起点 / 中线偏离输入框文字(0.72.1) | 输入改 `UrlField`(按钮放 `actions`,在控件下方);只读改 `UrlText`(表格里给 `base`);`UrlText` 外层给 `min-w-0` |
| `control-clipped` | 控件被祖先 `overflow-x: hidden \| clip` 削掉 > 1px;或筛选控件行里独占一行放得下的控件在自己里面横向滚动 | 去掉裁剪或让控件换行 |
| `control-text-vertical` | 日期 / 数字 / 单选 `Select` / 带 `data-size` 原生输入的字形中线与控件盒中线相差 > 2px;密文输入不量、不读值 | 去掉不对称内边距与写死的高度 |
| `fact-grid-gap` / `stat-footer-bottom` | 要素格相邻两行间距 > `--ui-desc-row-gap` + 1px;同一 `StatGrid` 行指标卡页脚底边不齐 | 用库的要素格与 `StatCard`,不再套 `gap-3` / `space-y-*` |
| `tile-grid-equal-height`(0.104) | 页面上每个 `data-part="tile-grid"`(自动发现、不登记)里,同一行(顶边在容差内;窄屏换行后每一行分别量)的相邻 `data-part="tile"` 块高度相差 > 1px;只有一块的行与不可见的块不量 | 用 `TileGrid` / `Tile`(三格固定、动作格留高),不要手写等高补丁 |
| `table-header-truncated` / `table-cell-overflow` / `table-cell-clipped-control` | 表头标题被截断(`data-header-resized="true"` 除外);单元格内容超出且未裁剪;单元格里的控件被裁掉 | 调列宽、用库的列预设 |

提示(`collectAlignmentNotes`,不判失败):`form-min-span` —— 上一行的 2 列普通输入没声明 `minSpan`;`form-wide-short` —— 跨 2 列 / 整行的单行控件文字不到半列宽。

首次接入后先在宿主跑一遍巡检,按改法修;确属有意的个例才写 `data-align-ignore`。

### EasyFrame 平台接口模拟

```ts
const mocks = await installEasyFrameMocks(page, {
  me, permissions, general, preferences, session,
  watermark: { settings, session, resolve },
  notifications, extra, fallback,
});
```

只用 `page.route("**/api/v1/**")`。宿主删掉各自抄的平台接口模拟,业务接口放进 `fallback`。

默认处理(`EASYFRAME_MOCK_PATHS` 导出这些 `METHOD path` 键,path 不含 `/api/v1`):

| 接口 | 行为 |
| --- | --- |
| `GET /auth/me` | 含 `username` / `employeeNumber`;`permissions` 取选项,`grants` 缺省由 `permissions` 生成(`me.grants` 可覆盖);`me` 浅合并覆盖其余字段 |
| `GET /auth/session` | 缺省 `{ permissionRequestUrl: null, preferences }`;`session` 给对象或函数浅合并 |
| `GET\|PUT\|PATCH /auth/preferences` | 合并进 `state.preferences`,回显与 `/auth/session` 同形的会话 |
| `/auth/oidc/status` | 未启用 |
| `GET\|PUT /app-settings/general` | PUT 合并进已存拷贝并回显 |
| `GET\|PUT /app-settings/watermark` | 缺省同 `MOCK_WATERMARK_DEFAULTS`(= 库的 `DEFAULT_WATERMARK_SETTINGS`);PUT 合并 |
| `GET /auth/watermark` | 任一水印开启时带 24 位假载荷 `MOCK_PAYLOAD_DIGITS`;`watermark.session` 可覆盖 |
| `POST /app-settings/watermark/resolve` | 24 位数字 → 当前账号,否则 422 `detail.code = "watermark_digits_invalid"`;`watermark.resolve` 可自定,返回 `null` 即 422 |
| `GET /notifications` | 空页;`notifications` 给初始页 |

- `extra` 与 `fallback` 的签名同为 `(route, url)`:自己 `route.fulfill` 处理了就返回 `true`,返回假值(含不返回)= 没处理、继续往下走。`extra` 先于默认路由,只用来覆盖默认接口;`fallback` 在默认路由都不认时才执行,其余 `/api/v1/*` 也没处理才回 404 JSON。
- 钩子或 `watermark.resolve` 抛错时该请求回 500 JSON(`detail.code = "mock_handler_error"`)并记入 `errors`,不会悬挂到用例超时。
- 返回的句柄带 `state`(`me` / `general` / `watermark` / `preferences`,PUT 之后即时变化,可直接改来造场景)、`requests`(`{ method, path, search, body }`,所有请求都记)与 `errors`,用例据此断言「保存发了什么」。
- 迁移:搜索 `page.route("**/api/v1/**"` / `mockPlatform` / `mockPlatformApi`,把 `/auth/me`、`app-settings/*`、水印、通知替换为一次 `installEasyFrameMocks`;只有要覆盖默认接口时才用 `extra`。
