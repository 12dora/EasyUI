# Next 适配入口 `@easy-enterprise/ui/next`

Next(App Router)宿主用库内适配,不手写 `components/next-router.tsx` 与 `app-providers.tsx`。
`next >= 16` 是**可选 peer**:只有这个入口 import `next/*`,根入口与其它入口一律不牵连(体积门禁 `forbidden` 规则保证),
Vite 等非 Next 宿主照常使用。

## 导出

| 导出 | 说明 |
| --- | --- |
| `NextEasyUIProvider` | `useNextEasyRouter` + `EasyUIProvider`(`locale` 必填;`clock` / `motionLevel` / `size` 同 `EasyUIProvider`)+ 库内 `Toaster`(挂在 `children` 之后)。`basePath` 与其它路由选项一并转发。不含错误上报。 |
| `useNextEasyRouter(options?)` | 返回 `EasyRouter`:`Link`(Next Link,`testId` → `data-test-id`,行为字段与 `aria-disabled` / `aria-busy` 原样透传)、`navigate`(`router.push / replace` + `scroll`;接受同源绝对地址,按路径段去掉 `basePath`,`/portal-x` 不算前缀;不在 `basePath` 之下则整页打开)、`useLocation`(`usePathname` + `useSearchParams`)、`toAppPath`(浏览器地址换回应用内地址,导航意图用)、`back`(`router.back`)。 |
| `NextEasyRouterOptions` | `prefetch?`:链接没传 `prefetch` 时的缺省;省略即 Next Link 缺省,链接显式值优先。`fullLoad?(from, to)`:命中时链接落成原生 `<a>`、`navigate` 改用 `location.assign / replace`(目标页 CSP 不同等场景),须为稳定引用。`shallowQuery?`:同路径只改查询串 / hash 的程序化跳转走原生 History、不滚动;缺省 `false`,仅在无 Server Component 读 `searchParams` 时开启。`basePath?`:与 `next.config` 的 `basePath` 相同(如 `/portal`;缺省无前缀)。用于浅跳转判断、`navigate` 交给 `fullLoad` 的当前路径(去掉前缀,与 `usePathname()` 同一口径)、整页加载目标补前缀,以及 `toAppPath`。配了前缀却不传时,`fullLoad` 会落到不带前缀的地址。 |
| `NextNavLink` | 导航链接(外壳 / 底栏 / 宿主自建导航):链接本体是路由适配器的 Link(`useEasyRouter().Link`,与 `NavIntentLink` 同一机制),所以 `fullLoad` 命中的目标同样落成原生 `<a>`、整页加载(这类目标不做 `router.prefetch`),整页加载的路由不必另用一种链接;没挂路由 Provider 时用不带整页规则的适配器 Link。链接收到 `prefetch={false}`,指针移入 / 聚焦才预取,一次接触一次(外层 `NavIntentProvider` 给了 `onPrefetch` 时交给宿主,否则 `router.prefetch(href)`);点击先调 `onNavigate(event)`(外壳副作用 / 宿主拦截),再按普通左键点击经 `NavIntentProvider onIntent` 记意图(已被拦下的不记),都先于 `Link` 自己的导航;`testId` → `data-test-id`,`active` → `aria-current="page"`;`scroll` / `replace` / `target` / `rel` 转交。`intentPrefetch={false}` 关掉意图预取(`prefetch` 交回路由 Link,省略即 `NextEasyRouterOptions.prefetch` 缺省)。`download` 链接是原生 `<a download>`,不预取、不记意图。 |
| `renderNextNavLink` | 外壳 `renderLink` 用的 `RenderNavLink`(模块级常量,引用永远不变),内部就是 `NextNavLink`(守 `fullLoad`)。意图 / 预取挂 `NavIntentProvider`(`@easy-enterprise/ui/shell`)。底栏 `renderLink` 用 `NextNavLink` 时把 `onClick` 接到 `onNavigate`。 |
| `useNextErrorRetry(reset)` | 错误页的重试(`router.refresh()` + `reset()` 同一 transition),返回值直接交给 `AppErrorPage retry`;见「错误页与 404」。 |
| `isPlainNavClick(event, target?, download?)` | 与 `@easy-enterprise/ui/router` 同一个函数(库内路由接管点击也用它):无 ⌘ / Ctrl / Shift / Alt、非中键、未被 `preventDefault()`、`target` 缺省或 `_self`、非 `download` 链接。自己包一层链接时用它判断「这次点击会不会在当前页导航」。 |
| `NextEasyAntdProvider`(`@easy-enterprise/ui/next/antd`) | 按 `locale`(`en*` → 英文,其余 → 中文)用 `next/dynamic({ ssr: true })` 只加载当前语言的 antd locale pack;其余属性同 `EasyAntdProvider`(`token` / `radius` / `components` / `layer` / `withApp`)。 |

`useLocation` 读 `useSearchParams`:用到地址栏状态的页面放在 `force-dynamic` 段下;静态页若要用,需包一层 Suspense。

## 宿主写法

```tsx
"use client";
import { NextEasyUIProvider } from "@easy-enterprise/ui/next";
import { appClock } from "../lib/clock";

const BASE_PATH = "/portal"; // 与 next.config.basePath 相同;没有前缀则省略该属性

export function AppProviders({ locale, children }: { locale: string; children: ReactNode }) {
  return (
    <NextEasyUIProvider locale={locale} clock={appClock} shallowQuery basePath={BASE_PATH}>
      {children}
    </NextEasyUIProvider>
  );
}
```

- `basePath`:`next.config` 配了前缀时必传(与配置相同,如 `"/portal"`);没有前缀则省略。不传时浅跳转仍正确(退回 Next 路由),但 `fullLoad` 落到不带前缀的地址。
- 错误上报:`ErrorReporterProvider` 包在 `children` 外层(`<NextEasyUIProvider …><ErrorReporterProvider …>{children}</ErrorReporterProvider></NextEasyUIProvider>`)。
- **`shallowQuery`**:开启后,目标与当前地址同源同路径、只差查询串 / hash 的程序化跳转(`navigate`(push 亦经此)、`useRouterHistory().replace`、`useUrlState`、表格查询写回)改用 `window.history.replaceState / pushState`,`useSearchParams` / `usePathname` 当帧更新,不再向服务端重取 force-dynamic 页面。浅跳转**不滚动**(忽略 `scroll`)。以 `/` 开头的应用内地址先补上部署前缀(`basePath`)再比较。地址完全不变、跨路径、跨源、命中 `fullLoad` 的跳转,首次挂载副作用里发起的跳转,以及 `<Link>` 点击,仍走 Next 路由。只在没有 Server Component 读 `searchParams` 的应用里开启 —— 否则这些服务端内容不会随之刷新。
- 密集列表不想逐行预取:`prefetch={false}`;侧栏等需要预取的链接自己传 `prefetch`。
- 整页加载入口:模块级定义规则再传入,如 `const fullLoad = (from: string, to: string) => needsFullLoad(from, to, LOCALES);` → `fullLoad={fullLoad}`。
- 自定义组件要宿主 Link 时用 `RouterLink` / `useEasyRouter().Link`(`@easy-enterprise/ui/router`),不必再导出宿主自己的 `AppLink`。
- `testId`:库的 `RouterLink` 会把 `testId` 落成 `data-test-id`;直接用 `next/link` 的 `Link` 时 `testId` 被当作未知属性丢进 DOM,e2e 定位不到 —— 写 `data-test-id`,或改用 `RouterLink`。lint 规则 `easy-ui/require-data-test-id` 会对 `next/link`(任何本地名)上的 `testId` 报 `domTestId`。
- 自定义适配器 Link 不需要 `navBehaviorAttrs`(不导出):库内调用宿主 Link 前已把 `data-nav-replace` / `data-nav-scroll` 合进 props,适配器只要把收到的 props 原样展开到 `<a>`(`<NextLink {...props} />`),未保存守卫就能读回 `replace` / `scroll`。不要挑字段转发 —— 漏掉 `data-*` 会让确认离开后的重新跳转多一条历史或滚回顶部。
- 单元测试照旧 `vi.mock("next/link")` / `vi.mock("next/navigation")`。

## 错误页与 404

用 `AppErrorPage`(`@easy-enterprise/ui/app-error-page`,见 `COMPONENTS.md`),文案不在宿主里重写。四种文件:

```tsx
// app/[locale]/not-found.tsx —— 外壳外的 404;语言取 Provider
import { AppErrorPage } from "@easy-enterprise/ui/app-error-page";
export default function NotFound() {
  return <AppErrorPage kind="notFound" />;
}
// 外壳段的 not-found.tsx 同上,加 inShell(菜单照常可用)

// app/[locale]/[...rest]/page.tsx(外壳段同样放一个)—— 不匹配任何页面的地址落到最近的 not-found
import { notFound } from "next/navigation";
export default function UnknownAddressPage() {
  notFound();
}

// app/[locale]/error.tsx(外壳段的加 inShell)
"use client";
import { AppErrorPage } from "@easy-enterprise/ui/app-error-page";
import { useNextErrorRetry } from "@easy-enterprise/ui/next";
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <AppErrorPage kind="unexpected" requestId={error.digest} retry={useNextErrorRetry(reset)} />;
}
```

- `app/global-error.tsx` 替换整份文档:自带 `<html><body>`、引入全局样式与外观引导脚本(`useCookieAppearance`);Provider 不在,`locale` 从地址栏首段取了传给 `AppErrorPage`。
- 有错误上报的宿主在 `error.tsx` / `global-error.tsx` 里照旧上报。
- 没有外层根布局的地址(如根布局自己 `notFound()`)仍是 Next 缺省页:语言段不认识时按缺省语言渲染,不要在根布局里 `notFound()`。
- 记录级「不存在」(某张单据查不到)留在页面内用 `EmptyState` / `AppErrorState`,不走整页 404。

## 导航链接与意图

```tsx
"use client";
import { AppShell, NavIntentProvider, useNavIntent } from "@easy-enterprise/ui/shell";
import { renderNextNavLink } from "@easy-enterprise/ui/next";

const nav = useNavIntent(pathname);
const router = useRouter();

// onPrefetch:宿主预热数据,或按需做完整预取(PrefetchKind.FULL);不给则链接自己 router.prefetch
<NavIntentProvider onIntent={nav.onIntent} onPrefetch={(href) => warmUp(href)}>
  <AppShell nav={{ model, openPanelId, onOpenPanel, onBack, renderLink: renderNextNavLink, pathKey: pathname }} …>
    {children}
  </AppShell>
</NavIntentProvider>
```

- **`renderLink` 是模块级常量**:意图 / 预取处理走库内 context(处理函数存进 ref),宿主每次渲染传新函数也不会让整个侧栏重绘,不再需要 `useMemo`。
- **只在会导航的点击上记意图**:链接(`NextNavLink`)与外壳的 `onNavigate(event)` 都过 `isPlainNavClick`,修饰键 / 中键 / `target="_blank"` / 下载 / 已被 `preventDefault()` 的点击不记;
  同一次点击两处都判断也只记一次。Next 的 `Link` 对这些点击仍触发 `onClick`、但 `pathname` 不变,记了意图标记就按在用户没去的入口上直到超时(超时后整页跳转,见 `useNavIntent` 的 `stuckFallback`)。
- **`onPrefetch(href)`**:指针移入 / 聚焦链接(或分区入口按钮)时调用,宿主做数据预热或 `PrefetchKind.FULL`;给了它,`NextNavLink` 不再自己 `router.prefetch`。
  同一链接一次接触(移入 + 点击聚焦、触摸点按)只调一次,但离开再来会再调 —— **实现必须幂等**(缓存 / 去重请求,不做有副作用的写)。不给时链接自己 `router.prefetch`。
- **单独使用 `NextNavLink`**(宿主自建框架 / 导航列表):挂在 `NavIntentProvider` 里即可,预取与意图由链接自己接,不必经外壳 `renderLink`。
- **未保存提示不用包链接**:`UnsavedChangesProvider` 挂在 `NavIntentProvider` 与 `NextEasyUIProvider` 里面,
  缺省就守住站内链接 —— `window` 捕获阶段拦下普通点击(先于 `NextNavLink` / Next `Link`),只 `preventDefault()`:外壳 `onNavigate` 照常关抽屉,
  被拦下的点击不记意图、`Link` 不跳转,选中标记与进度条不动。确认离开后 Provider 把被点链接解析后的同源绝对地址交给 `navigate`,意图经 `toAppPath` 记应用内地址(卡住兜底用浏览器地址);
  `options` 是被点链接的 `replace` / `scroll`(库经 `pickLinkBehavior` 写成 `<a>` 上的 `data-nav-replace` / `data-nav-scroll="false"`,宿主 Link 展开属性即可,守卫从那里读回)。
  不要自己给 `UnsavedChangesProvider` 的 `navigate`,用 `NextEasyUIProvider`;自定义 `navigate` 若对绝对地址再 `router.push(href)` 可能叠前缀或让 `fullLoad` 对不上。
  Ctrl / ⌘ / 中键 / `target="_blank"` / 下载 / 页内锚点照常放行。

  ```tsx
  <NavIntentProvider onIntent={nav.onIntent}>
    <UnsavedChangesProvider locale={locale} testId="leave-confirm">
      <AppShell nav={{ …, renderLink: renderNextNavLink }} …>{children}</AppShell>
    </UnsavedChangesProvider>
  </NavIntentProvider>
  ```

  - 页面自己的「保存并离开 / 发布并离开」:编辑页 `useUnsavedChanges(dirty, { save: publish, saveLabel: t("publishAndLeave") })`;
    只许「提交或留下」时再加 `discard: false`;该页的确认框标题 / 说明用 `title` / `description`。外壳那一个 Provider 在该页脏时显示它,不必在页面里另挂 Provider。
    点第三动作后确认框随即收起:`publish` 要弹自己的对话框(发布选项、冲突)并等用户时,它是屏上唯一的一层,取消即 resolve `false`、留在本页。
  - 代码里的跳转(切换语言、分区入口按钮的 `router.push`、动作完成后去别的页)走 `confirmLeave`:
    `onLocaleChange={async (next) => { if (await confirmLeave()) router.replace(localized(next)); }}`。
  - 草稿住在页签之上、`?tab=` 切换不算离开:`linkGuard={(target) => target.pathname !== window.location.pathname}`。
- 链接 `prefetch` 由意图预取接管(缺省):密集侧栏不会在首屏同时打出一串 RSC 请求。

## antd 环境按语言加载

```tsx
"use client";
import { NextEasyAntdProvider } from "@easy-enterprise/ui/next/antd";

export function Antd({ locale, children }: { locale: string; children: ReactNode }) {
  return <NextEasyAntdProvider locale={locale} radius={APP_RADIUS}>{children}</NextEasyAntdProvider>;
}
```

- `locale` 是界面语言(路由段),不是 antd 的 `Locale` 对象;判定与 `EasyAntdProvider` 共用 `uiLocaleOf`(`en*` → 英文)。切语言时旧子树卸载、新语言包加载完才重新挂载(子树本地状态不保留)。两个语言的 `dynamic()` 都在模块级声明,切语言不会丢组件;`ssr: true` 保证服务端 HTML 与 hydrate 同一语言包。
- 入口是 `./next/antd` 而不是 `./next`:`antd` 是可选 peer,只用路由 / 链接适配的宿主不为它付体积。
- 全应用只包一层;不要再嵌套带 `cssVar` 的 `ConfigProvider`,页面级主题走 `token` / `components` / `radius`。
- 陈列站是 Vite、不引 `next`:`NextNavLink` / `NextEasyAntdProvider` 在 `GALLERY_EXEMPT` 登记,行为见 `next-nav-link` / `next-antd-provider` 行为测试。
