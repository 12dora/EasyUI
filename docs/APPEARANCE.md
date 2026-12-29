# 外观主题——宿主接入

用户可以在「设置 → 外观」选主题预设、强调色与明暗模式(浅色 / 深色 / 跟随系统);管理员设全站外观并可锁定。
库里的入口是 `@easy-enterprise/ui/appearance`(根入口与 `./core` 也转出同名符号)。

## 模型

| 层 | 字段 | 取值 | 缺省 |
|---|---|---|---|
| 全站(通用设置 `/app-settings/general`) | `appearanceTheme` | `navy` / `cloud` / `gray` / `corporate` / `indigo` / `jade` / `orange` | `navy` |
| | `appearanceAccent` | `sky` / `corporate` / `indigo` / `grape` / `jade` / `forest` / `orange` / `rouge` / `gray` / null | null(预设自带) |
| | `appearanceColorScheme` | `light` / `dark` / `system` | `light` |
| | `appearanceLocked` | 布尔 | false |
| 个人(`/auth/session` 的 `preferences`) | `theme` | 预设 id / `site` | `site` |
| | `accent` | 色板 id / null / `site` | `site` |
| | `colorScheme` | `light` / `dark` / `system` / `site` | `site` |

`resolveAppearance(site, user, prefersDark)`:全站锁定、个人缺失或为 `site`(或不认识的值)取全站值,否则取个人值;
`system` 按 `prefers-color-scheme` 解析。

DOM 约定(`<html>` 上):`data-theme`(缺省 = navy)、`data-accent`(缺省 = 预设强调色)、`data-color-scheme`
(恒为解析后的 `light` / `dark`)与 CSS `color-scheme`。没有任何属性 = navy 预设、浅色,也就是服务端首屏的样子。

## 0. 行距与表格密度

两份个人偏好经 `AccountPreferenceProvider` 持久化:行距 `rowSpacing` = `compact` 紧凑(缺省)/ `cozy` 适中 / `comfortable` 宽松,发布在 `<html data-ui-density>`,数值见 `docs/DESIGN-SPEC.md` §1.8;表格行高 `tableDensity` 是 `compact` / `comfortable` 两档。后端 `rowSpacing` 允许值含 `cozy`;外观页 `labels` 的 `densityCozy` 必填。

「万/亿换算显示」`amountScale`(布尔,缺省开)同样随 `/auth/session` 的 `preferences` 到、经 `PATCH /auth/preferences` 只送这一键;宿主把它映射进身份(`EnterpriseAccountPreferences.amountScale`,可省略)。会话里没有这个键(老后端)时外观页「视觉效果」卡片不画开关,功能保持开。`AccountPreferenceProvider` 挂好 `AmountScaleProvider`;关掉后所有 `<Money readable>` 不再显示换算(见 COMPONENTS.md `Money readable`)。外观页文案 `amountScale` / `amountScaleHint` 可省略,缺省取 `AMOUNT_SCALE_LABEL_CATALOG`。

「重量换算显示」`weightScale`(布尔,缺省开)同一套接线、各存各的:`PATCH /auth/preferences` 只送 `{ weightScale }`,身份字段 `EnterpriseAccountPreferences.weightScale`(可省略),缺省取 `WEIGHT_SCALE_LABEL_CATALOG`(`weightScale` / `weightScaleHint` 可覆盖);外观页「显示」卡片里排在「万/亿换算显示」之后,同样仅中文界面、会话带了这个键才画。关掉后所有 `<Quantity weight readable>` 与数量列的重量换算不再显示(见 COMPONENTS.md `Quantity readable`)。

## 1. 首屏免闪:根布局内联引导脚本

客户端每次生效外观变化都会写 cookie `easy-ui-appearance`(值形如 `navy.-.system`,path=/,一年,SameSite=Lax)。
`APPEARANCE_BOOTSTRAP_SCRIPT` 是一段自包含的 ES5 脚本:读这个 cookie、按 matchMedia 解析 `system`,在第一帧之前写好属性;
cookie 缺失或不合约时什么也不做。把它放在 `<html>` 的**第一个子元素**,`[locale]` 与 `(bare)` 两种布局都要放:

```tsx
import { APPEARANCE_BOOTSTRAP_SCRIPT } from "@easy-enterprise/ui/appearance";

export default function LocaleLayout({ children, params }: Props) {
  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOTSTRAP_SCRIPT }} />
      </head>
      <body className="min-h-dvh bg-paper text-ink">{children}</body>
    </html>
  );
}
```

- **不要**在 RSC 布局里读 `cookies()` / `headers()`:那会把整棵树变成动态渲染。属性只由脚本在浏览器里写。
- `<html>` 要加 `suppressHydrationWarning`:脚本在水合前改了 `<html>` 的属性与 style。
- 有 CSP 的宿主给这段脚本加 nonce,或把它的 sha256 加进 `script-src`(脚本内容随库版本固定)。
- 匿名访问 / 登录页没有 cookie 时按缺省外观画;登录后第一次进入外壳写上 cookie,之后每次导航都不闪。

## 2. 运行时:`AppearanceProvider`

- 根部:`<EasyUIProvider appearance={{ site }}>`(可省略,省略时外壳那一层自己写 DOM)。
- 外壳:`AccountPreferenceProvider`(或 `createEnterpriseShellSession` 返回的同名组件)自带一层,传入
  `generalSettings={settings}`(外壳已有的 `useEnterpriseGeneralSettings(load).settings`)即可;个人外观来自身份,
  改动经宿主的 `save`(`PATCH /auth/preferences`,一次一个键)写回。管理员保存后的通用设置更新事件到达时全站外观实时生效。
- 两层嵌套时只有最外层写 DOM,里层把自己的生效值交给它,卸载时交还,不会互相覆盖。
- **外观未知时不写 DOM / cookie**。`AppearanceProvider` 的 `site` 有三态,统一由 `siteAppearanceFromSettings(settings)` 产生:
  - `undefined` = 未知(通用设置还没读到;入参 `null` / `undefined` 都返回它)。沿用外层;最外层也不知道时不动引导脚本按 cookie
    画好的属性,`useAppearance().resolved` 取 cookie 里的值(服务端取缺省),`useAppearance().site` 为 `undefined`;
    设置到了才按「全站 × 个人」写入。
  - `null` = 已读到设置但没有外观字段(老后端):取外层已知的全站外观,否则全站缺省,照常写。
  - 对象 = 已知。
  所以 `site={siteAppearanceFromSettings(settings)}` 在读到设置之前不会先刷成缺省主题再换回。`AccountPreferenceProvider`
  的 `generalSettings` 走同一条规则(`null` / 不给 = 未知,没有另一套「未加载」判断)。宿主手里有服务端下发的通用设置时
  传 `generalSettings={cached ?? initialGeneralSettings}`,省掉这段等待。
- **个人外观在会话落定前也是未知**:新标签页没有身份快照,`/auth/me` 先出身份,个人外观三项只是缺省 `site`,真值要等
  `/auth/session`。此时全站外观(SSR / 缓存)已到,若照常写就会「深 → 浅 → 深」闪一次。`AccountPreferenceProvider` 的
  `userPending`(缺省 `false`,与 `AppearanceProvider` 同名同义)为 `true` 时,个人外观按未知处理:不写 `<html>` / cookie,
  沿用 cookie,并让外层的 `EasyUIProvider appearance` 也不写(里层占位);确认后才生效。`createEnterpriseShellSession` 返回的同名组件
  已按身份存储的 `store.preferencesConfirmed(accountId)` 绑好,宿主不用传:确认 = 本页 `/auth/session` 给出过权威答复,或身份来自
  同一标签页里「确认之后」写下的快照(快照信封带确认标记,此时首帧就按个人外观生效)。换界面语言、换人都要重新等。
  `/auth/me` 或 `/auth/session` 失败 / 超时只放开 `permissionUrlPending` 的等待(`store.markSessionUnreachable`),不确认偏好,
  个人外观继续沿用 cookie,下一次复查成功后生效。
- 个人偏好写回在途时再改同一个键:最新值立即显示并排队,在途请求落定后补发一次(后写胜);只有最后一次的成败落地
  (失败回滚到身份里的值并提示一次)。「跟随全站」一次送三个键,各键独立排队。
- **antd / 图表要跟随个人外观,必须挂在 `AccountPreferenceProvider` 里面**:`EasyAntdConfig` 与图表主题读的是最近一层
  `useAppearance()`;挂在外壳之外只能看到根部的全站外观。antd 的服务端首帧总是浅色缺省 token(服务端不知道 cookie),
  水合后按 cookie / 生效外观换上;页面本身(theme.css 变量)由引导脚本在首帧前就画对。
- 深色下 `EasyAntdConfig` 叠 antd `darkAlgorithm`(种子色钉回 EasyUI 的值,`EASY_ANTD_DARK_ALGORITHM`),派生的描边 / 悬停底不会发白;
  状态文字(Form 校验提示、Tag、`*Text` token)用 `-ink` 文字色,过 AA。
- 页面读写:`const { site, user, resolved, locked, setUser, saving } = useAppearance()`。没有 Provider 时返回缺省外观、`setUser` 为空实现。

## 2.1 登录 / 公开页

没有身份、不需要个人外观的页面(登录页、公开页)怎么挂:

- **不传 `site`**:挂 `<AppearanceProvider>`(或 `EasyUIProvider appearance={{}}`),只读 cookie 当生效外观,**从不写 DOM、不写 cookie**;
  `useAppearance().resolved` 取 cookie 里的值,antd / 图表因此与页面一致。页面外观完全由引导脚本(第 1 节)按 cookie 画好,
  没有 cookie 就是缺省预设。这是登录页 / 公开页的推荐写法。
  注意 `EasyUIProvider` **不带 `appearance`** 时根本不挂 `AppearanceProvider`:`useAppearance()` 返回固定缺省外观(不读 cookie),
  antd / 图表在深色 cookie 下会与页面不一致;要它们跟着 cookie,请显式挂上面的写法。
- **传了 `site`**:Provider 会按「全站 × 个人(没有个人偏好 = 跟随全站)」生效,并**把个人外观 cookie 改写成全站值**。
  已登录用户再进外壳时,外壳读到的是被改写的 cookie,要等 `/auth/session` 落定才换回个人外观,会闪一次。
  所以公开页只有在确实要显示全站外观(且用户未登录)时才传 `site`;`site` 的值还没读到时写
  `site={siteAppearanceFromSettings(settings)}`(未读到 = `undefined` = 不写)。

## 2.2 客户端渲染的根(Next `global-error` 等)

这类根里内联引导脚本不会执行,React 还会清掉 `<html>` 上的属性。库提供两个函数(`@easy-enterprise/ui/appearance`):

- `applyCookieAppearance(root?)`:读 cookie → 按 matchMedia 解析 `system` → `applyAppearance`(缺省写 `<html>`);返回是否写了。
  没有 cookie / cookie 不合约、服务端调用都是空操作,从不写 cookie。
- `useCookieAppearance()`:挂载时(布局阶段,先于首帧绘制)调一次上面的函数。

```tsx
"use client";
import { useCookieAppearance } from "@easy-enterprise/ui/appearance";

export default function GlobalError() {
  useCookieAppearance();
  return <html lang="zh-CN"><body>…</body></html>;
}
```

宿主不要再手写读 cookie 的几行。

## 2.3 打印

深色页面打印时颜色令牌回到同预设 × 主色的浅色值。做法:`theme.css` 生成块里深色的两组规则(深色基底 + 深色 × 预设、深色 × 主色)
包在 `@media not print { … }` 里,打印时它们不存在,走的就是浅色层叠;另有 `@media print { :root { color-scheme: light !important } }`
压过 `applyAppearance` / 引导脚本写在 `<html>` 上的内联 `color-scheme`。由 `scripts/theme-css.mjs` 生成,`pnpm theme:css --check` 一并核对。
屏幕上的深色不受影响;打印专用纸面本来就是浅色。
antd 组件的 token 由 JS 注入,不在这条规则的范围内(深色下直接打印 antd 组件仍可能偏深)。

## 3. 适配器与快照(宿主改动清单)

1. `/auth/session` 映射:宿主的 session / identity 映射用 `parseUserAppearancePreference(preferences)` 带上 `theme` / `accent` / `colorScheme`(缺失或不认识按 `site`)。
2. 快照:宿主的 `parseSnapshot` 用同一个函数读回这三项,`storageVersion` 加一(见 [enterprise.md](./enterprise.md) §1.9)。
3. `savePreferences` 已经按 `Partial<EnterpriseAccountPreferences>` PATCH,不用改;后端 `UiPreferencesUpdate` 与各宿主的偏好 mixin 白名单要加这三个键(否则 422 或被静默丢弃)。
4. 通用设置:`EnterpriseGeneralSettingsValue` 的四个外观字段可省略,`generalSettingsAdapter` 原样带过即可。「通用」页保存时不送这四项(和 `showFooter` 一样,后端缺省即保留);「外观」页的全站卡片先重读再整份 PUT。
5. 根布局加引导脚本(第 1 节)。

## 4. 工具函数

| 符号 | 用途 |
|---|---|
| `resolveAppearance(site, user, prefersDark?)` | 生效外观 |
| `formatAppearanceCookie` / `parseAppearanceCookie` | cookie 值往返(后者也接受整串 cookie header) |
| `appearanceCookieAssignment(value)` | 完整 `Set-Cookie` 串,需要服务端写 cookie 时用 |
| `applyAppearance(root, resolved)` | 把生效外观写到某个根元素 |
| `siteAppearanceFromSettings(general)` | 通用设置 → 全站外观:`null` / `undefined`(未读到)→ `undefined`(未知,不写);无外观字段(老后端)→ `null`;否则对象 |
| `applyCookieAppearance(root?)` / `useCookieAppearance()` | 客户端渲染的根里按 cookie 补外观(第 2.2 节) |
| `parseUserAppearancePreference(preferences)` | `/auth/session` 的 `preferences` → 个人外观(缺失按 `site`) |
| `THEME_IDS` / `ACCENT_IDS` / `COLOR_SCHEMES` | id 白名单(与内核校验一致) |

## 5. 颜色令牌清单

全部由 `src/appearance/` 的 `resolvePalette(theme, scheme, accent)` 解析,`pnpm theme:css` 写进 `theme.css` 的生成块(`:root` 是 navy 浅色默认值,测试锁定相等);JS 侧(antd / canvas)取 `appearanceTokens(theme, scheme, accent)` 的解析值。令牌分三类:

| 类 | 令牌 | 随什么变化 |
|---|---|---|
| 中性 / 语义 | `--paper*` `--ink*` `--hairline*`、`--signal*` `--evergreen*` `--status-*` `--bond` `--plum*`、`--overlay-scrim` `--shadow-ink` | 预设(浅色中性微调)× 明暗;深色只有一套 |
| 主色家族 | `--amber`(链接 / 焦点)`-soft` `-active`、`--action*` `--on-action` `--row-selected`、`--nav-active` `--nav-active-soft`、`--chart-*` | 主色 × 明暗(预设只贡献默认主色) |
| 固定色 | `--avatar-1 … -8`(文字)、`--avatar-1-soft … -8-soft`(浅底) | 只随明暗,不随预设 / 主色 |

### 导航选中

`--nav-active`(指示条、选中文字、图标)= `--amber`(主色链接档);`--nav-active-soft` = 它叠在卡片底上的实色浅底(浅色 8%、深色 14%),Tailwind 类 `text-nav-active` / `bg-nav-active-soft` / `border-nav-active`。按钮、开关等填充仍用 `--action`。推导与对比度要求见 [DESIGN-SPEC.md](./DESIGN-SPEC.md) §1.1a。

### 图表色系

`--chart-*`(分类色面积档 / 线条档 / 浅底、顺序、发散色阶)随主色 × 明暗生成,规格见 [DESIGN-SPEC.md](./DESIGN-SPEC.md) §1.1b,使用规则与 `CHART_TOKENS` 形状见 [CHARTS.md](./CHARTS.md)「颜色」。`EntityAvatar` 用固定的 `--avatar-*`,不与图表共用。
