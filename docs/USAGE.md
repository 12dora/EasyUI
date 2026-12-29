# 运营数据:页面停留采集(`@easy-enterprise/ui/usage`)

只记「谁打开了哪一页、在前台看了多久」,不记按钮点击等功能事件。服务端是 EasyFrame 内核的
`POST /api/v1/usage/page-views`(按 账号 + 路径 + 进入时刻 去重合并,重发只会把时长往大里改)。

## 宿主接线(一行)

在外壳组件里、`AppShell` 旁边挂一次,`pathKey` 与传给外壳的是同一个已提交的 `pathname`:

```tsx
import { useUsageBeacon } from "@easy-enterprise/ui/usage";

const pathname = usePathname();
useUsageBeacon({ pathKey: pathname, token: authToken });
// shellNav = { …, pathKey: pathname }
```

- `token`:返回当前 bearer 令牌的函数(如 `localStorage` 里的 JWT);返回 `null` = 未登录,不采集。每条浏览绑定开始时的令牌,
  令牌一变(登出、换号、未登录进来的页面刚登录)这条就作废、不发送,新令牌从察觉的那一刻(下一次换页 / 前后台切换 / 心跳)
  重新起算:登录前或上一个账号的时长永远不会算到新账号上。令牌刷新(同一账号换新 JWT)也会让当前这一页重新起算。
- `pathKey` 传**已提交**的路由(`usePathname()`),不要传导航意图(`useNavIntent` 的目标):卡住或取消的跳转不算打开过。
- 可选:`endpoint`(缺省 `/api/v1/usage/page-views`)、`locale`、`enabled`(缺省 true)、`heartbeatMs`(缺省 60 秒)、
  `minVisibleMs`(缺省 1 秒,更短的浏览不上报)、`normalizePath`。

## 口径

- **一次浏览**:归一后的路径变化(或挂载)开始一条,`enteredAt` 为进入时刻(带时区偏移的 ISO)。
- **时长**:只在 `document.visibilityState === "visible"` 时累计(切到别的应用、锁屏、标签页在后台都不算)。
- **何时发送**:换页(上一页终值)、转入后台、`pagehide`、前台每 `heartbeatMs` 一次;每次发的都是同一 `enteredAt`
  的累计值,一次 POST 最多 50 条、60 KiB。
- **路径模板**:缺省 `normalizeUsagePath`——去 query / hash、去语言前缀(`/zh-CN`、`/en`)、合并 `//`、去尾 `/`,
  UUID / 纯数字 / ≥16 位十六进制段改写为 `[id]`:`/zh-CN/app/contracts/123?tab=log` → `/app/contracts/[id]`。
  有具名参数或 slug 的路由由宿主传 `normalizePath` 覆盖(返回 `null` = 这一页不计)。
- **客户端**:按 UA 识别钉钉 / 微信 / 飞书,其余为 `browser`(与错误上报同一份 `detectWebView`)。

## 发送方式

- 平时:`fetch(endpoint, { method: "POST", keepalive: true, credentials: "same-origin", headers: { Authorization: "Bearer …" } })`
  (同源带 Cookie:外网经 Cookie 认证网关的宿主不带就被重定向到登录页;跨源不带);
  `fetch` 不存在或同步抛错时回落 `navigator.sendBeacon`。
- `pagehide`(页面关闭 / 进 bfcache):先 `navigator.sendBeacon`(钉钉 / 微信 / iOS WebView 拆页时 keepalive fetch 常被中止),
  不可用或返回 false 再试 keepalive fetch。beacon 带不了请求头,令牌放在 JSON body 的 `accessToken` 里。**令牌永不进 URL。**
- `pagehide` 后暂停计时,`pageshow`(含从 bfcache 返回)且在前台时续上,停在 bfcache 里的时间不计。
- 失败静默:不打日志、不重试,这一批直接丢弃。服务端要把该路由放进「已登录」外网白名单,钉钉 H5 / 外网员工才计得到。

## 其他

- SSR 安全(服务端渲染时什么都不做);卸载时摘掉监听与心跳;StrictMode 双挂载不多发。
- 框架无关的核心是 `createUsageTracker(deps)`(时钟、document、window、计时器、发送层都可注入),
  非 React 宿主可直接用:`start()` → 每次路由提交 `navigate(pathname)` → 离开时 `stop()`。
- 查询页(人数、浏览、时长、热力图)见企业面 `EnterpriseUsageSurface`。
  宿主要在同一页的其他页签里自渲染正文时,用 `UsagePeriodHeader`(页头 + 页签行 + 数据时间 + 统计周期条,DOM 与本面一致)配 `useUsagePeriod()`(`{ days, setDays, period, setPeriod, range }`,地址栏 `?days=7|30|90`,缺省 30 天不写,宿主可按页签换缺省:`useUsagePeriod({ defaultDays: "7" })`,选回缺省值同样不写参数;自定义周期 `?period=`(月 / 周 / 日期区间,末日收到今天、最长 366 天)优先,宿主把 `period` / `setPeriod` 传给 `UsagePeriodHeader` 的 `period` / `onPeriod` 才出现「自定义」),与本面共用同一份地址栏状态,切页签时明确选过的非缺省周期不丢(没有 `?days=` 时各页签显示自己的缺省);宿主的角色 / 人员等筛选经 `UsagePeriodHeader` 的 `filters` 放进同一个筛选条(排在周期控件之前,与周期条同一行,不另起第二个 `FilterBar`);均自 `@easy-enterprise/ui/enterprise-usage` 导出,不要在宿主里复刻页头。
