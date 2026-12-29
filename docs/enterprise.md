# 企业面(`@easy-enterprise/ui/enterprise`)——宿主接线

EasyAuth 宿主的登录、会话、登出、权限引导、设置页与应用框架都由本包提供,宿主只负责传输(adapter)、文案(labels)与路由。
除注明外,下列符号均从 `@easy-enterprise/ui/enterprise` 导出;授权工作台与访问设置面从 `@easy-enterprise/ui/enterprise/authorization` 引入;`PublicZone*` 从 `@easy-enterprise/ui/public-zone` 引入。
字段说明以各自源码的类型注释为准,本文只记宿主必须对齐的契约与时序。

共享文案用 `createEnterpriseLabelCatalog(locale, brand)`(中英各一份,业务口径的单一目录);next-intl 宿主用 `defineEnterprise*Labels` 对齐类型。
所有设置面共用同一口径:**adapter 必须是稳定引用**(模块常量或 `useMemo`),换一次引用就重拉一次数据。

章节:1 外壳会话 · 2 静默身份复查 · 3 登出 · 4 登录页 · 5 无业务权限引导与应用停用 · 6 外网模式 · 7 授权设置 · 8 通用设置、品牌与应用框架 · 9 通知设置 · [附录 A](#附录-a) `data-test-id`。

## 1. 外壳会话
`createEnterpriseShellSession(adapter, options)` 收拢身份快照、身份加载与复查、强制改密门、通知中心与账户偏好,在**模块顶层调用一次**。
字段以 `src/enterprise/shell-session/types.ts` 的注释为准。这里复查的是 `/auth/me`,与 §2 的静默 OIDC 复查是两件事。

### 1.1 身份复查的时机

| 时机 | 行为 |
| --- | --- |
| 首次挂载 / 换语言,没有可读快照 | 立即加载 |
| 首次挂载,已有可读快照 | 推到浏览器空闲时(`idleTimeoutMs`,缺省 1200 ms)加载,先让页面数据请求出发;到点前已踢出 / 登出则不再出发。强制改密门与 `permissionUrlPending` 因此最多晚一个空闲期落定 |
| `refreshIdentity()`(引导页「重新检查」等) | 立即加载,不受节流 |
| 导航 | 距上次复查不足 `recheckIntervalMs`(缺省 60 000 ms)跳过;到期则推到空闲时复查。传 `0` 即每次导航都复查 |
| 标签页回到前台(`recheckOnFocus`,缺省开) | 已过 `recheckIntervalMs` 时立即复查 |
| 服务端预取身份(`initialIdentity`) | `revalidateAfterMs`(缺省同 `recheckIntervalMs`)内首屏不重取 |
| 平台层 401(`authInvalidatedEvent`) | 立即按凭据失效处理(可由 `onAuthFailure` 接手),并清零节流 |

权限、账号与服务端改动的偏好最多晚 `recheckIntervalMs` 显示;凭据失效不受节流。

### 1.2 失败分流与认证服务不可达

身份加载失败先用 `isAuthError`(缺省:错误对象 `status === 401`)分流:

- **凭据失效** → `onAuthFailure`(可接手)→ 否则踢回登录页(`reason: "auth"`)。
- **服务不可达**(网络、5xx、超时,以及一切「不是凭据失效」的情形)且屏幕上已有身份 → 保留身份、不踢出,并常驻一条「暂时连不上服务器……」提示(固定 id `shell-session-unreachable`,只出一张;下一次成功加载时收起并调 `onTransportRecovered`)。界面语言变了提示就地换语言;用户手动关掉后,本轮不再弹,直到恢复之后的下一轮不可达。提示经 `toast` 显示,外壳里须挂着 `<Toaster />`。
- **服务不可达且没有身份可保留**(冷启动、快照过期后重载、换到没有快照的语言)→ 不踢出、不动凭据,`useShellIdentity` 返回 `unavailable`,外壳画整页等重试(§1.3)。

403、答复不是 JSON、被网关 / 登录页重定向成 HTML、一直 5xx 这类永久性失败同样按「不可达」处理。**宿主要逐个确认**:
`loadIdentity` 遇到 401 时 reject 的错误带 `status: 401`,或传 `isAuthError`;对本应用永久性的状态(如 403、网关登录页答复)在 `isAuthError` 里判为凭据失效(如 `status === 401 || status === 403`),让它们直接走登录页。

文案 `SHELL_SESSION_LABEL_CATALOG.serverUnreachable`,用会话选项 `labels` 或 `useShellIdentity({ labels })` 逐键覆盖(后者优先);给 `""` 不提示(宿主自己在 `onTransportError` 里提示时)。
`keepIdentityOnTransportError: false` 是唯一的退路:不可达一律按 `reason: "unavailable"` 踢出(清快照、`endLocalSession`、跳登录页)。只给明确要「连不上就结束会话」的宿主。

### 1.3 冷启动不可达整页

| 情形 | 行为 |
| --- | --- |
| 没有身份 + 不可达 | 不调 `onEject`、不调 `endLocalSession`;`useShellIdentity().unavailable = { cause, retry }`,`identity` 为 null |
| `unavailable.retry()` | 即 `refreshIdentity()`,落定时 resolve。成功 → 按首次加载继续并调 `onTransportRecovered`;401 → 照常 `onAuthFailure` / `eject("auth")`;仍不可达 → 停在本态 |
| 自动重试 | `window` 的 `online` 事件立即重试;退避定时器第 1 次失败后 5 秒,再失败 10 / 20 / 40 秒,之后每 60 秒(手动重试或 `online` 失败也算一次)。成功、被踢出 / 登出、换语言、外壳卸载即停 |
| 例行复查 | 失败那一刻已记过节流,回到标签页要过了 `recheckIntervalMs` 才再复查 |
| 换语言 | 新语言没有快照且连不上 → 同样进入本态;换回有快照的语言 → 本态消失。别的语言的不可达记录作废,再换回去时在新加载落定前画骨架 |
| 返回登录 | 整页的次要动作(给了 `onSignOut` 才显示),宿主接 `session.signOut("unavailable")`:`onEject({ reason: "unavailable" })` → 清快照 → `endLocalSession` → 跳登录页。永久性失败的唯一出路 |
| `onAuthFailure` 接手后的复查连不上 | 进入本态;那一轮接手判定作废,之后的 401 重新问 `onAuthFailure` |
| 跨标签页 | 本标签页不动凭据存储;别的标签页改了凭据仍按 `credentialChange` 整页重载 |
| `onTransportError` | 照常调用,`kept: false` |

`EnterpriseShellUnavailable` 画标题、说明、主动作「重试」(在途转圈、不可重入)与可选的「返回登录」(`onSignOut`)。文案是组件自己的目录 `SHELL_UNAVAILABLE_LABEL_CATALOG`(`title` / `body` / `retry` / `signOut`;按 `locale`,再按 `UiLocaleProvider`;组件 `labels` 逐键覆盖,会话选项的 `labels` 不管这几句)。测试标识:整页 `shell-unavailable`、状态块 `shell-unavailable-state`、按钮 `shell-unavailable-retry` / `shell-unavailable-sign-out`。

不经 `EnterpriseAppFrame` 的整页框架(考试、打印、钉钉 H5)用同一个 `useShellIdentity` 结果,同样直接渲染它;自己的画面用 `unavailable.retry` 接重试、`session.signOut("unavailable")` 接返回登录,不要自己清凭据或跳登录页。宿主不渲染本态时只是停在骨架屏,永久性失败时用户没有出路。

### 1.4 身份门:`EnterpriseShellGate` / `useShellGate` / `resolveShellGate`

纯函数 `resolveShellGate(state, options)`、钩子 `useShellGate(state, options)`、组件 `EnterpriseShellGate`;`state` 是 `useShellIdentity()` 的返回值。判定顺序:

| 顺序 | `kind` | 条件 | 组件缺省画面 |
| --- | --- | --- | --- |
| 0 | `publicZone` | 外网模式的状态(§6.1),最先判 | `PublicZoneState`(整页),`renderPublicZone?(kind)` 可换;不经 `wrapIdentityPage` |
| 1 | `unavailable` | 没有身份且冷启动不可达 | `EnterpriseShellUnavailable`(重试接 `unavailable.retry`;给了 `onSignOut` 才有「返回登录」) |
| 1 | `pending` | 没有身份(含改密页之外被会话扣下、正在跳转) | 裸 `PageLoadingSkeleton` |
| 2 | `appDisabled` | `isAppAccessBlocked(identity)`;缺省 `appAccessState` 存在且非 `active`,本地超管除外 | `EnterpriseAppAccessState`(`credential_invalid` 之外按停用) |
| 3 | `passwordChangeRequired` | 身份可见且 `mustChangePassword`(已在改密页) | `children(identity)` |
| 4 | `pending` / `onboarding` | 给了 `hasBusinessAccess` 且判为没有;`onboardingReady` 为假时 `pending` | `EnterprisePermissionOnboarding`(申请地址取 `identity.permissionRequestUrl`) |
| 5 | `ready` | 其余 | `children(identity)` |

- `gates: { unavailable, appDisabled, passwordChange, onboarding }` 缺省全开;`false` **跳过该道判定**(身份继续往下判),不只是不画。没给 `hasBusinessAccess` 时引导判定自动关闭。
- 应用停用排在强制改密之前:停用的应用里改密也进不去工作台;本地超管不受拦截。
- `appAccessState` / `isLocalSuperadmin` / `name` / `email` / `avatarUrl` 按结构读取(库的身份类型不含),各宿主 `ShellIdentity` 已有。自定 `isAppAccessBlocked` 完全替代缺省规则(含超管豁免)。徽章缺省 `enterpriseIdentityBadge(identity)`,可用 `identityBadge` 换。
- 组件属性:`session`、`onLogout`(停用页 / 引导页「退出登录」,必填)、`onSignOut?`、`onRecheck?`(缺省 `session.refreshIdentity`)、`recheckOnFocus?`、`locale?`、`labels?: { unavailable?, appAccess?, onboarding? }`(逐键覆盖;后两组缺省取 `createEnterpriseLabelCatalog` 的 `appAccess` / `permissionOnboarding`)。每种状态都有插槽:`renderUnavailable` / `renderPending` / `renderAppDisabled(identity, state)` / `renderPasswordChange` / `renderOnboarding` / `renderPublicZone`;`children(identity)` 只在放行(及改密缺省)时挂载。
- `wrapIdentityPage?: (identity, page) => ReactNode`:包住门自己画的带身份整页——引导页与停用页(含 `credential_invalid`),缺省页或 `renderOnboarding` / `renderAppDisabled` 画的都包;不可达、加载中、外网页不包,改密页与放行内容由宿主在 `renderPasswordChange` / `children` 里自己包。站点水印走这里。
- 组件不带 `AppShell`、antd、`MotionPolicy` 或布局,应用框架、考试、打印、钉钉 H5 都直接套。演示模式不是门:照旧在 `beforeLoad` 写演示令牌。

应用框架宿主:

```tsx
const session = shellSession.useShellIdentity({ locale, pathname, fallbackName: t.brand, identityLabels });
const onLogout = () => { void performEnterpriseLogout(logoutAdapter, () => router.replace(localeHref(locale, "/logged-out"))); };
return (
  <EnterpriseShellGate
    session={session}
    locale={locale}
    hasBusinessAccess={(identity) => hasEnterpriseBusinessAccess({ ...identity, businessPermissionCodes: HOST_BUSINESS_PERMISSION_CODES })}
    onSignOut={() => shellSession.signOut("unavailable")}
    onLogout={onLogout}
    labels={{ appAccess: t.appAccess, onboarding: t.permissionOnboarding }}
    renderPending={() => <main className="mx-auto w-full max-w-6xl p-6"><PageLoadingSkeleton /></main>}
    renderPasswordChange={(identity) => <HostIdentityProvider value={identity}><EnterprisePublicShell topbar={topbar}>{content}</EnterprisePublicShell></HostIdentityProvider>}
    wrapIdentityPage={(identity, page) => <EasyWatermark identity={hostWatermarkIdentity(identity)}>{page}</EasyWatermark>}
  >
    {(identity) => <HostIdentityProvider value={identity}><EnterpriseAppFrame {...frameProps}>{content}</EnterpriseAppFrame></HostIdentityProvider>}
  </EnterpriseShellGate>
);
```

考试、打印、钉钉 H5 等整页框架(能不能办由后端按 403 裁定,不判零授权)传 `gates={{ onboarding: false }}`,其余同上。

### 1.5 失败钩子与宿主主动登出

`onAuthFailure` / `onTransportError` / `onTransportRecovered` 除了在 `createEnterpriseShellSession` 选项里给缺省,也可以在 `useShellIdentity({ … })` 里逐个覆盖(与 `onEject`、`labels` 同一套:参数优先,没给退回会话选项)。每次失败时现读,换了函数不必重挂;要用到组件状态或界面语言文案的钩子直接写在外壳组件里。
钩子上下文自带 `context.accountId`(当前画着的账号,身份未知为 null)。接手逻辑依赖 `useShellIdentity` 返回之后才有的值(如按返回身份挂上的静默复查 `runCheck`)时,用 ref 转接——库在失效发生时才读钩子,ref 届时已指向最新的处理函数。

宿主自己确认会话已结束(如 401 后的静默复查确认上游已登出)时调 `session.signOut(reason?)`(缺省 `"auth"`):

| 场景 | 行为 |
| --- | --- |
| 挂着 `useShellIdentity` | 走它的踢出流程:`onEject({ reason })` → 清快照 → `endLocalSession` → 跳登录页;**不**经过 `onAuthFailure`。与在途踢出合并;`onAuthFailure` 在途时其结论作废,之后到下一次成功加载前的失效也不再问它 |
| 没挂(或已卸载) | 推迟一个微任务再定(子组件首次挂载的布局 effect 里调用时,外壳在同一次提交里随后接上,仍走上一行);届时仍没挂才只 `store.clear()` + `adapter.endLocalSession()`,不跳转;期间重复调用并入一次 |

不要借 `authInvalidatedEvent` 「伪造」一次 401 来踢出:那条路径会先问 `onAuthFailure`。

**登录页的 `next`**:踢出时 `next` = `pathname` + `location.search`,不带 hash(OIDC 回调把令牌放在 fragment 里)。缺省 `loginHref` 与宿主自定义的 `loginHref`(会话选项或挂载参数)拿到的都是这个值;登录页用 `safeInternalTarget` 校验 `next`。

### 1.6 通知已读

| 通知页动作 | 调用 | 铃铛 |
| --- | --- | --- |
| 单条已读 | `session.markNotificationRead(id, accountKey)` | 乐观移除该条、角标减一;失败撤回 |
| 全部已读 | `session.markAllNotificationsRead(accountKey)` | 清空列表、角标归零、调 `notifications.dismissAll`;失败撤回并重拉 |

铃铛自己的「全部清除」也走 `markAllNotificationsRead(accountKey)`:与通知页同一次在途合并(只调一次 `dismissAll`),同样发 `{ all: true }` 的 `start` → `success` / `failure` 事件。
两者自带接口调用与前后已读事件,失败时 Promise 照常 reject(页面自己提示)。`accountKey` 传发起时的账号,换了人的回调不会改到新账号的铃铛。同一账号的全部已读还在途时再调,返回在途那一次。会话没有 `notifications` adapter 时什么也不做、直接 resolve。全部已读成功后,若清空期间铃铛又拉过列表,铃铛会再拉一次,避免带回已被覆盖的旧条目。

`session.publishNotificationRead(event)` 是低层入口:宿主自己调了接口(如勾选若干条批量已读)后告诉铃铛——逐条发带 `id` 的事件,或发 `{ all: true }`(`start` → `success` / `failure` 成对发;没有配对 `start` 的落定事件不就地清空,铃铛向服务端重拉一次)。只带 `count` 的事件只减角标、不动列表,不要用它表达「全部已读」。

**自己取数的通知列表:`session.useNotificationReadSync`。** 用在通知页、收件箱等自己取数的列表(`useAsyncData` 或宿主自管);顶栏铃铛(`useShellNotifications`)有自己的乐观墓碑,展示组件 `EnterpriseNotificationCenter` 只渲染传入的条目,都不用它。

```tsx
const source = useAsyncData(NOTIFICATIONS_KEY, loadNotifications);
const { items, pendingIds } = session.useNotificationReadSync(source.data, {
  getId: (n) => n.id, accountKey: accountId, reload: source.reload, cacheKey: NOTIFICATIONS_KEY,
});
const onRead = (id: string) => void session.markNotificationRead(id, accountId).catch(() => undefined);
const onReadAll = () => void session.markAllNotificationsRead(accountId).catch(() => undefined);
```

| 事件(本账号;不带 `accountKey` 的也收) | 列表 | 动作 |
| --- | --- | --- |
| 单条 `start` | 藏起该条,记为在途(`pendingIds`) | — |
| 全部 `start` | 藏起当前列表里尚未藏起的条目,记为这一批 | — |
| `success`(缺省 phase 即是) | 保持藏起 | `invalidateAsyncData(cacheKey)`;没给 `cacheKey` 调 `onInvalidate` |
| 单条 `failure` | 撤回该条 | `reload()` |
| 全部 `failure` | 只撤回这一批(单条在途的照旧藏着) | `reload()` |

- 别的账号的事件不理;`accountKey` 变了清空藏起状态。
- 列表重取后,已落定且服务端不再返回的藏起 id 自动修剪;在途的保留。假定列表只含未读条目——列表照常返回已读条目时,用自己的已读字段渲染,不要用它藏行。
- 页面吞掉 `markNotificationRead` / `markAllNotificationsRead` 的 reject 即可(撤回由事件完成)。
- 不经会话时用底层 `useNotificationReadSync(items, { …, subscribe })`;纯规则 `applyNotificationReadEvent` / `pruneNotificationReadState` 单独导出,便于宿主单测。

**分页与「加载更多」。** 铃铛的列表与游标走 `useCursorList` 同一个状态机(`CursorListStore`):刷新 / 乐观清空作废在途的下一页,下一页按 id 去重、滤掉墓碑。通知页把 `useShellNotifications` 返回的 `loadMore`(与铃铛同一个对象)传给 `EnterpriseNotificationList`(或 `EnterpriseNotificationCenter`)的 `loadMore`,底部即出 `LoadMore`;顶栏铃铛弹层同样接受 `notifications.loadMore`(`{ hasMore, loading, failed, pagesLoaded, onLoadMore }`)。铃铛弹层一律是 `role="dialog"`(触发器 `aria-haspopup="dialog"`),用户 / 语言弹层是 `role="menu"`。
`notifications.load(context)` / `loadPage(cursor, context)` / `unreadCount(context)` 的 `context.signal` 在刷新、乐观清空、换账号 / 卸载时中止,宿主直接交给 `fetch({ signal })`。

### 1.7 按账号的会话状态

**`permissionUrlPending` 按账号。** 当前账号的 `/auth/session` 落定(答复、失败、超时都算)或它的 `/auth/me` 加载失败之前为 `true`;原地换了账号回到 `true`,直到新账号自己的 `/auth/session` 落定;同一账号的例行复查不会回到 `true`;会话清空后重新登录同一账号也重新等待。零授权引导页直接用 `onboardingReady(identity, permissionUrlPending)`,宿主不必旁听 `loadIdentity` 的 `session`。

**服务端种子(`initialIdentity`)是权威。** 本标签页快照是另一个人留下的时,库在首个客户端快照之前静默丢掉它(`store.forget()`:不调 `onAccountSwitch` / `onSessionCleared`、不跑 `registerReset`、不通知订阅者),挂载时写入种子是首次写入。宿主不要在首帧前自己 `store.clear()`。本页已写入或已绑定过身份之后 `forget` 不生效;标签页内的真实换人照常走换账号重置。

**`session.registerBind(bind)` 与 `registerReset` 对称。** 某个账号成为当前身份时(首帧种子 / 快照、登录后、换账号后)在 `useShellIdentity` 的渲染期按登记顺序调用一次,先于子组件渲染,页面第一批请求发出前按账号分区的缓存(查询缓存、最近记录、已存搜索)已经绑好。换账号时先跑完重置登记表再绑定新账号;同一账号同一会话代数只绑一次;一个抛错不拦后面的(错误改到微任务抛出)。

```ts
shellSession.registerReset(() => clearAccountCaches());
shellSession.registerBind((identity) => bindAccountCaches(identity.accountId));
```

绑定在渲染期运行:只做同步、幂等的模块级赋值,不要 setState、不要发请求。强制改密门扣下身份时绑定照常进行;只在浏览器端运行。登记时当前账号已绑定过(如懒加载模块晚登记),立即为当前身份补跑一次。

### 1.8 通知失败的缺省提示

`useShellNotifications(enabled, viewAllHref, accountKey, { locale, labels, onNotificationError })` 的第 4 个参数可省略。铃铛的请求失败缺省经 `toast` 提示(外壳里须挂着 `<Toaster />`):

| 动作(`action`) | 缺省提示 | 文案键 |
| --- | --- | --- |
| `page` 列表 / 加载更多 | 不弹——下拉里已有行内「通知加载失败」 | — |
| `unread` 角标 | 警告,固定 id `shell-session-notifications-unread`,按轮次:一轮只出一张,关掉后本轮不再弹,下一次取到角标时收起并开新一轮;「连不上服务器」提示在场时不弹 | `notificationsLoadFailed` |
| `dismiss` / `markRead` | 一次性错误(条目已撤回并重拉) | `markReadFailed` |
| `dismissAll` 铃铛的「全部清除」 | 一次性错误(列表已撤回并重拉);只在铃铛自己发起时提示——通知页发起、铃铛并入在途那一次时由页面提示 | `markAllReadFailed` |

反过来,铃铛先发起、通知页的 `markAllNotificationsRead` 并入在途那一次时,失败已由铃铛提示,页面不要再弹。两者拿到的是同一个 rejected Promise;页面可用 `subscribeNotificationRead` 记下本账号 `all` 事件是否在途(`start` 置真,`success` / `failure` 置假):调用前已在途即是并入,失败时只撤回、不提示。

- 语言:`locale` 缺省取 `useShellIdentity` 最近用的 `locale`(`store.currentLocale()`),还没有时 zh-CN;文案取 `SHELL_SESSION_LABEL_CATALOG`,会话选项 `labels` 与钩子 `labels` 逐键覆盖(后者优先);某键给 `""` 则该类失败不出提示。
- `onNotificationError({ action, cause })` 每次失败都调用(含不弹 toast 的 `page`),用于日志 / 上报,不取代缺省提示。要列表失败也弹提示,在其中按 `action === "page"` 自己弹。
- 迟到的结果一律丢弃(不提示、不回调、也不收起新账号的提示):换了账号或关了通知权限、铃铛卸载、请求发出后会话被清空 / 凭据失效 / 换人。

### 1.9 账户偏好:个人外观

`EnterpriseAccountPreferences` 在表格行高 / 表单行距之外有三项可省略的个人外观:`theme`(`ThemeId | "site"`)、`accent`(`AccentId | "site" | null`,null = 预设自带强调色)、`colorScheme`(`"light" | "dark" | "system" | "site"`),缺省都按 `"site"`(跟随全站)。它们随 `/auth/session` 的 `preferences` 到、一次 PATCH 一个键(`{ theme }` / `{ accent }` / `{ colorScheme }`)、成功后经 `onSaved`(`store.patchPreference`)写回快照;`/auth/session` 落地前沿用快照里的值,答复没带这几项时保留身份里已有的值。

宿主要做的:

- `toShellSession` / `toShellIdentity` 映射 `preferences.theme` / `accent` / `colorScheme`,`parseSnapshot` 读回这三项,并把 `storageVersion` 加一(旧快照整份丢弃)。
- 外壳里的 `AccountPreferenceProvider` 传 `generalSettings`(`useEnterpriseGeneralSettings(load).settings`):其中的 `appearanceTheme` / `appearanceAccent` / `appearanceColorScheme` / `appearanceLocked` 是全站外观;管理员在「外观」页保存后的更新事件到达时,全站外观立即换上。
- 它自带一层 `AppearanceProvider`:页面里 `useAppearance()` 读生效外观、`setUser(patch)` 改个人外观;全站锁定时个人外观不生效、`setUser` 不写回。首屏免闪见 [APPEARANCE.md](./APPEARANCE.md)。

## 2. 静默身份复查

会话结束走后端的**反向通道登出**:Authentik 记下每个会话登录过哪些应用,登出、管理员吊销、会话过期都会通知到每个应用,应用吊销本地会话,之后的下一次请求(或外壳 §1.1 的 `/auth/me` 前台复查)返回 401。静默 OIDC 复查不在后台跑:挂载、切回前台、定时都不触发。

静默复查只是 401 之后的**按需重认证**:宿主拿到 401 时调 `runCheck()`,前端挂隐藏 `<iframe>` 打开后端静默授权入口(`prompt=none`),回调落在宿主前端页 `/login/oidc-silent`,该页把结论 `postMessage` 给父窗口,宿主据此「同一人续 token / 换人刷新 / 确认已登出跳登录页」。

| 导出 | 位置 | 作用 |
| --- | --- | --- |
| `EnterpriseOidcSilentCompleteController` | 宿主页 `/login/oidc-silent` | 解析 hash → 同源 postMessage → 抹掉 hash |
| `useEnterpriseIdentityCheck` | 宿主的当前用户 Provider | 给出 `runCheck()`:挂隐藏 iframe、收消息、超时、合并并发调用,把结论交回调用方 |

判断权全部留在宿主:本包不比对账号、不写 localStorage、不跳转。

### 2.1 后端契约

`GET {apiBase}/auth/oidc/authorize?silent=1`(绝对地址由宿主 `apiUrl()` 拼;路径由 `/auth/oidc/status` 的 `silentAuthorizePath` 给出,类型 `EnterpriseOidcStatus`)。走完一圈后浏览器停在 `/login/oidc-silent`,结果在 hash 里:

```
#outcome=authenticated&token=<jwt>&account=<accountId>
#outcome=logged_out&kind=<provider error>     # 如 login_required
#outcome=error&kind=<flow error kind>         # 如 state_mismatch
```

`parseSilentIdentityResult(hash)` 归一成 `IdentityCheckOutcome`:

- 缺 `outcome`、`outcome` 不认识、或 `authenticated` 却缺 token / account → `{ outcome: "error", kind: "malformed" }`(契约违例一律降级报错,绝不当成「登录着」);
- `kind` 只保留 `^[a-z0-9][a-z0-9_.:-]{0,63}$` 形态的短标识,其余归一成 `unknown`;
- 多余参数(`state`、`next` 等)忽略。

### 2.2 宿主接线

**1. 页面 `/login/oidc-silent`(本地化与非本地化两条路由都要有)**,与 `/login/oidc-complete` 同构:

```tsx
// app/login/oidc-silent/page.tsx 与 app/[locale]/login/oidc-silent/page.tsx
<EnterpriseOidcSilentCompleteController labels={messages(locale).oidcSilent /* { standalone, back } */} renderBackLink={(label) => <Link href={`/${locale}/login`}>{label}</Link>} />
```

这个页面**不要**套应用外壳、不要读当前用户、不要跳转:它几乎只活在一个零尺寸 iframe 里。被人直接(顶层)打开时只渲染一行说明 + 返回链接,绝不重新发起授权(否则与授权端点重定向成死循环)。两种情形下都会先 `history.replaceState` 抹掉 hash,token 不留在地址栏、历史记录与崩溃报告里。

**2. 只给这条路径开帧头。** 宿主全局是 `frame-ancestors 'none'` + `X-Frame-Options: DENY`,只给 `/login/oidc-silent` 放宽成同源可嵌:

```
Content-Security-Policy: ...; frame-ancestors 'self'
X-Frame-Options: SAMEORIGIN
Cache-Control: no-store
```

Next.js 的 `headers()` 里**所有**命中的规则都会生效,同一个 CSP 头出现两次时浏览器取交集,`'none'` 会盖掉 `'self'`。所以全局那条规则必须**排除**这个路径:

```ts
const framable = securityHeaders.filter((h) => h.key !== "X-Frame-Options" && h.key !== "Content-Security-Policy").concat([
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy.replace("frame-ancestors 'none'", "frame-ancestors 'self'") },
  { key: "Cache-Control", value: "no-store" },
]);
// headers(): 全局规则 source "/:path((?!.*login/oidc-silent).*)" → securityHeaders;
// "/login/oidc-silent" 与 "/:locale/login/oidc-silent" → framable
```

在宿主的路由头断言用例里加一条:`/login/oidc-silent` 的 CSP 含 `frame-ancestors 'self'` 且**只出现一次**,其余路径仍是 `'none'`。

**2b. 父页面的 `frame-src` 放行整条重定向链。** 第一跳是后端 API 源,中间经过 Authentik,最后回到自己;`frame-src` 对 frame 内每次导航都生效,少一个源整条链就断在半路(表现为「一直超时」):

```
frame-src 'self' blob: https://<api-origin> https://auth.example.com
```

**3. 在当前用户 Provider 里挂 hook**(一个应用只挂一次,别挂在页面组件上)。挂载 / 启用不发任何请求,不需要延后启用(预热、空闲时再启用):

```tsx
const { runCheck } = useEnterpriseIdentityCheck({
  enabled: authMethod === "oidc" && Boolean(silentAuthorizeUrl), // 本地口令 / 本地管理员会话传 false
  silentAuthorizeUrl,                 // apiUrl(status.silentAuthorizePath)
  currentAccountId: user?.id ?? null,
});
```

**4. 401 路径:先复查再决定**,不要直接弹「会话已过期」:

```ts
const outcome = await runCheck();
if (outcome.outcome === "authenticated") {
  persistAuthToken(outcome.token);                                  // 同一人:续上 token,重试请求
  if (outcome.accountId !== user.id) window.location.reload();      // 换人:整页重载
} else if (outcome.outcome === "logged_out") { /* 清会话 → 跳登录页 */ }
else { /* error / timeout / disabled / aborted → 照旧走原来的会话过期 UI */ }
```

| 触发 | 说明 |
| --- | --- |
| `runCheck()` | 唯一触发。启用 / 挂载、切回前台、定时都**不**复查 |

任意时刻最多一次复查在飞:并发的 `runCheck()` 合并到同一个 Promise、同一个 iframe。超时(`timeoutMs`,缺省 15 s)以 `{ outcome: "error", kind: "timeout" }` 结算并摘掉 iframe;宿主卸载 / 停用 / 换账号时在飞的那一次以 `aborted` 结算、iframe 立即摘除。`enabled: false` 时 `runCheck()` 返回 `{ outcome: "error", kind: "disabled" }`。

### 2.3 安全边界

- 父窗口只接受 `event.origin === window.location.origin` **且** `type === "easy-enterprise:identity-check"` 的消息;其余一律忽略(继续等,不当成结论)。
- 子页只往 `window.parent` 发,`targetOrigin` 固定为 `window.location.origin`,不用 `"*"`。
- token 只在 postMessage 负载里出现一次,页面不落盘、不留在 URL 里;复查页必须 `Cache-Control: no-store`。
- 登出时必须先 `abortEnterpriseIdentityChecks()` 再清本地会话(`performEnterpriseLogout` 已内置):一次在飞的复查会在会话清掉之后回来、把新 token 写回宿主。这个中止是一把**闩**,保持到新会话开始:闩上之后再调 `runSilentIdentityCheck` 直接以 `{ outcome: "error", kind: "aborted" }` 结算,不挂 iframe;`enabled: false` 时 `runCheck()` 仍返回 `{ outcome: "error", kind: "disabled" }`,即使闩着。也不能指望宿主卸载 hook(登出常是 `router.replace`,布局不卸载)。`currentAccountId` 为 `null` 时保留上次记录。首次记录账号仅保存 ID,换号才自动解闩。同账号在 SPA 中重登后显式调用 `resetEnterpriseIdentityCheckAbort()`。`enabled` 翻转不算新会话。自管会话、不经该 hook 的宿主在登录成功后也显式调;单元测试的 `afterEach` 里也应调用。
- 被中止的那一次(以及结论已回、调用方还没恢复时就开始的登出)交回 `aborted`,不交出 token。

### 2.4 导出速查

行为函数与类型:`parseSilentIdentityResult` / `normalizeIdentityCheckOutcome` / `buildIdentityCheckMessage` / `readIdentityCheckMessage`、常量 `IDENTITY_CHECK_MESSAGE_TYPE` / `IDENTITY_CHECK_FRAME_TEST_ID` / `IDENTITY_CHECK_ABORTED_KIND` 与各 `_KIND`。
React + DOM:`EnterpriseOidcSilentCompleteController({ labels, renderBackLink? })`、`useEnterpriseIdentityCheck({ enabled, silentAuthorizeUrl, currentAccountId?, timeoutMs? }): { runCheck(): Promise<IdentityCheckOutcome> }`、`runSilentIdentityCheck({ silentAuthorizeUrl, timeoutMs, signal? })`、`abortEnterpriseIdentityChecks()`(登出前掐掉在飞的复查并闩住之后的复查)、`resetEnterpriseIdentityCheckAbort()`(新会话开始时解开这把闩)。

## 3. 登出

只清本地会话不算退出:Authentik 的会话还在,「再次登录」会被直接放行并落到 Authentik 用户门户。`performEnterpriseLogout` 在**撤销本地会话之前**向后端要一份 end-session 参数,本地清干净后把它们拼进 query、用一次顶层 **GET** 导航到 Authentik,由 Authentik 把浏览器送回应用自己的登录页。
上游那一跳是 GET(跨站 POST 会被 Authentik 的 CSRF 保护挡下),`location.assign` 不受 CSP `form-action` 约束,宿主不需要为它放行 Authentik 源。

### 3.1 后端契约(EasyFrame `enterprise_platform`)

```
POST {apiBase}/auth/oidc/end-session
Authorization: Bearer <当前会话 token>        ← 必须在 POST /auth/logout 之前发,那时它还有效
Content-Type: application/json

{ "returnTo": "/zh-CN/login" }                ← 单个 `/` 开头的相对路径;缺省时后端不带 post_logout_redirect_uri
```

```jsonc
// 200
{
  "url": "https://auth.example.com/application/o/<slug>/end-session/",
  "method": "POST",                       // 忽略:上游一律走 GET
  "fields": { "id_token_hint": "<首登时存下的原始 ID token>", "post_logout_redirect_uri": "https://app.example.com/zh-CN/login" }
}
// 404 —— 本地账号 / 没存过 id_token / OIDC 未启用
{ "code": "NO_END_SESSION" }
```

端点路径不硬编码 `/api/v1`:优先用 `/auth/oidc/status` 的 `endSessionPath`,没有就从 `authorizePath` 推(`…/auth/oidc/authorize` → `…/auth/oidc/end-session`);`authorizePath` 不是以 `/authorize` 结尾的相对路径时视为推不出来,跳过 end-session。
Authentik 侧要给 provider 注册一条 `redirect_uri_type: logout` 的 URI,strict / regex 命中 `post_logout_redirect_uri`,否则 Authentik 忽略它、停在自己的页面(部署脚本负责)。

### 3.2 登出顺序(内置)

| # | 动作 | 为什么在这个位置 |
| --- | --- | --- |
| 1 | `authMethod()` 为 `oidc` 才 `loadOidcStatus()`(3 s 上限) | 本地口令会话不碰 Authentik |
| 2 | `POST …/auth/oidc/end-session`(带 bearer,3 s 上限) | `revoke()` 之后 bearer 作废,必须在它**之前** |
| 3 | 中止并**闩住**静默身份复查 | 见 §2.3 |
| 4 | `revoke()`(3 s 超时,失败不阻断)+ `clearLocalSession` / `markLoggedOut` / `clearAuthMethod` | — |
| 5 | 导航 | 见回落矩阵 |

| 情形 | 结果 |
| --- | --- |
| end-session 返回 200、`url` 是 https、`fields.id_token_hint` 非空 | `location.assign(url + "?" + fields)`(`url` 自己带 query 就用 `&` 续上) |
| 404 / 401 / 5xx / 网络错误 / 超时 / 响应形状不对 / `url` 非 https / 缺 `id_token_hint` | 回落到 `/status.endSessionUrl` 顶层 GET(同样过 https 校验) |
| 适配器没给 `apiUrl`,或 `authToken()` 为空 | 不发 end-session(没 bearer 只会换来 401),直接走上一行的 GET 回落 |
| 两者都没有 | 停在 `/<locale>/logged-out`(宿主传入的 `redirectToLoggedOut`) |

缺 `id_token_hint` 也算失败:Authentik 没有有效 hint 就会忽略 `post_logout_redirect_uri`,把用户留在自己的 session-end 页。
`returnTo` 缺省由 `window.location.pathname` 首段推出:命中 `zh-CN` / `en` 就是 `/<locale>/login`,否则 `/login`;宿主传入的 `returnTo` 要过与 OIDC 回调 `next` 同一把尺(`safeInternalTarget`:必须单个 `/` 开头,`//`、反斜杠、控制字符一律丢弃回缺省)。

### 3.3 宿主接线

```ts
export const logoutAdapter: EnterpriseLogoutAdapter = {
  revoke: () => request("/api/v1/auth/logout", { method: "POST", headers: authHeaders() }),
  loadOidcStatus,
  authMethod,
  clearLocalSession: logout,
  clearAuthMethod,
  apiUrl: (path) => `${API_BASE}${path}`,   // 两个都给全:apiUrl 决定往哪发,authToken() 决定能不能发
  authToken,
};

await performEnterpriseLogout(logoutAdapter, () => router.replace(`/${locale}/logged-out`), { returnTo: `/${locale}/login` /* 可选 */ });
```

后端侧需在账号模型中持久化 `oidc_id_token` 并由适配器实现 `store_id_token` / `end_session_hint`。

### 3.4 安全边界

- 上游 URL(后端返回的 `url` 与 `/status` 的 `endSessionUrl`)只认 `https:`,其余一律不导航。
- `id_token_hint` 随这一次顶层导航出现在 URL query 里;它不落 localStorage、不进应用日志,只是一张**注销凭证**(Authentik 校验完就结束会话,不能换任何访问权),跨源导航的 Referer 也带不走它(缺省 `strict-origin-when-cross-origin` 只发源)。
- `returnTo` 永远是本站相对路径,真正的 `post_logout_redirect_uri` 由后端用自己的 frontend base URL 拼,前端无权指定外站。
- 登出会 `abortEnterpriseIdentityChecks()`:在飞的静默复查按 `aborted` 结算,闩保持到新会话开始(见 §2.3)。

### 3.5 导出速查

`performEnterpriseLogout(adapter, redirectToLoggedOut, options?: { returnTo?: string | null }): Promise<void>`;`EnterpriseLogoutAdapter`(`revoke` / `loadOidcStatus` / `authMethod` / `clearLocalSession` / `clearAuthMethod` / `markLoggedOut?` / `apiUrl?` / `authToken?`);`EnterpriseEndSessionForm`(`{ url, method?(忽略), fields? }`);`requestEnterpriseEndSession` / `enterpriseEndSessionUrl`(fields 拼进 query 的 GET 目标,非 https 回 null)/ `enterpriseLogoutReturnTo` / `enterpriseEndSessionPath`;`ENTERPRISE_LOGOUT_LOCALES`、`ENTERPRISE_LOGOUT_TIMEOUT_MS`(3000)。用例:`src/enterprise/logout.test.ts`。

## 4. 登录页

`EnterpriseLoginController` 先读 `adapter.loadOidcStatus()`(`GET {apiBase}/auth/oidc/status`)再决定登录卡画什么:

```jsonc
{
  "enabled": true,                 // 工作账号(OIDC)登录
  "authorizePath": "/auth/oidc/authorize",
  "localLoginEnabled": false,      // 本地账号登录;宿主 *_LOCAL_AUTH_MODE=disabled 时为 false
  "localLoginEmergency": false     // 本地登录只是管理员应急(break-glass)入口时为 true
}
```

字段缺省按 `true`(旧后端不下发),只有显式 `false` 才隐藏本地登录;`break_glass` 模式仍是 `true`(表单保留,非管理员按口令错误处理)。
`localLoginEmergency` 缺省按 `false`(旧后端不下发);为 `true` 时登录卡把本地入口写成「管理员应急登录」。

### 4.1 状态 → 登录卡

| 状态读取 | 工作账号 | 本地登录 | 登录卡 |
| --- | --- | --- | --- |
| 首次读取中 | — | — | 工作账号按钮(检查中)+ 本地区占位骨架,不画真实输入框 |
| 读取失败 | — | — | 重试 + 本地表单(本地专用部署不能被锁在门外) |
| 已读 | 启用 | 启用 / 缺省 | 工作账号按钮 + 低强调文字入口「使用本地账号登录」(应急:「管理员应急登录」);点开后出现分隔线 + 本地表单并聚焦用户名,刷新后重新收起 |
| 已读 | 未启用 | 启用 / 缺省 | 工作账号按钮(禁用说明)+ 本地表单 |
| 已读 | 启用 | `false` | 只有工作账号按钮 |
| 已读 | 未启用 | `false` | 「暂无可用的登录方式」(`enterprise-login-page-unavailable`) |

读取中只画占位:纯工作账号部署先画表单再收起会让用户名 / 密码一闪而过;占位与真实表单同高、没有可聚焦控件,不抢 `autoFocus`。只有首次读取是占位——状态读到(成功或失败)之后,重试或重读期间沿用上一次结论,已输入的表单不会被卸载。
工作账号按钮真正可用(`enabled` 且有 `authorizePath`)时本地区默认收起(`localLogin="collapsed"`;`enabled: true` 但 `authorizePath` 为空时仍直接展开),避免外部用户把工作账号密码填进本地表单;本地登录失败(凭据错误)且工作账号可用时,错误提示里多一行「如使用工作账号，请选择「使用工作账号登录」」(按钮文案取 `labels.oidcLogin`;不看用户名,每次失败都给)。inline 模式该行在同一个 alert 区域内;`feedbackMode="toast"` 时并入凭据错误的 toast;网络 / 5xx 错误与二次验证提示不带这行。收起入口按钮带 `aria-expanded="false"`。工作账号未启用时本地表单仍是唯一入口,直接展开。状态重读(重试)不会把已展开 / 读取失败后显示的表单收回去。`EnterpriseLoginController expandLocal`(缺省 false,响应式):为 true 时本该收起的本地区直接展开(应急书签如 `/auth/local/`),与点开收起入口完全相同(挂载即聚焦用户名);读取中仍是占位,`localLoginEnabled: false` 时无效;读到状态之后再改成 true 也会展开一次,改回 false 不收回已输入的表单。宿主不要再用 MutationObserver 去点 `-local-toggle`。
本地区隐藏时,分隔线、用户名 / 密码、二次验证与 Passkey 一起隐藏;控制器的提交与 Passkey 处理也直接返回,不发请求。

### 4.2 直接用登录卡

`EnterpriseCredentialLoginSurface` 的 `localLogin?: "visible" | "pending" | "hidden" | "collapsed"`(缺省 `visible`;`collapsed` 只画文字入口,点开后在卡内切到 `visible`,同时调 `onLocalLoginExpand`)、`localLoginEmergency?: boolean`、`localLoginHint?: string`(错误提示里的指引行);`hidden` 且 `oidcEnabled=false`、`oidcState="ready"` 时整卡换成不可用提示。账号密码 / TOTP 提交在途用 `busy`;工作账号状态读取中是 `oidcState="loading"`。
测试标识:根 `testId`(缺省 `enterprise-login-page`),子部件 `${testId}-form` / `-username` / `-password` / `-submit` / `-oidc-button` / `-oidc-retry` / `-oidc-status-error` / `-local-placeholder` / `-local-toggle` / `-local-hint` / `-need-totp` / `-second-factor-method-<totp|passkey>` / `-passkey-submit` / `-totp` / `-unavailable`;`EnterpriseLoginController` 原样透传 `testId`。
文案 `labels.login.unavailableTitle` / `unavailableDescription`(目录内置:暂无可用的登录方式 / 请联系管理员。)。
新增可选文案 `localLoginLink`(使用本地账号登录)/ `localLoginEmergencyLink`(管理员应急登录,同时是应急模式展开后的分隔线文案)/ `localLoginWorkAccountHint`(模板,`{oidcLogin}` 换成工作账号按钮文案;目录:如使用工作账号，请选择「{oidcLogin}」);自带 labels 的宿主不传也能编译:缺省回落内置文案(`login-local-copy.ts`,语言按 `oidcLogin` 是否含中文推断;应急模式用应急文案)。

### 4.3 宿主

- `loadOidcStatus` 要自带超时(如 3–5 s 后 reject):失败即显示本地表单;请求挂起时登录卡会一直停在占位。
- 适配器原样透传 JSON;宿主自定义的 `*OidcStatus` 类型补 `localLoginEnabled?: boolean` / `localLoginEmergency?: boolean`。
- 后端字段由 EasyFrame `enterprise_platform` 的 `/auth/oidc/status` 计算;宿主 `OidcHost` 需提供 `local_auth_mode()`,否则恒为 `true`。
- 二次验证挑战过期(服务端已丢弃待验证的登录,再提交验证码只会反复失败):适配器的 `mapLoginError(error)` 返回 `{ message, resetChallenge: true }`(类型 `EnterpriseLoginErrorMapping`),控制器显示 `message`(inline 或 toast,同其它映射文案),清空验证码并退出验证码一步,回到口令一步,用户名与口令保留,用户可直接再点登录。返回字符串或不带 `resetChallenge` 的对象时行为同以前(留在验证码一步)。Passkey 一步失败走同一出口。

### 4.4 外网(`zone`,opt-in)

外网只认钉钉 H5 免登(见 §6)。登录页先取匿名 `GET /api/v1/zone`,再传给控制器:

```tsx
<EnterpriseLoginController
  {...loginProps}
  zone={zone /* null = 还在读 */}
  renderDingTalkLanding={() => <DingTalkH5LoginLanding adapter={dingTalkAdapter} next={target} replace={router.replace} accountLoginHref={loginHref} />}
/>
```

`zone` 取值与登录卡:不传或 `"internal"` 照常画登录卡;`null`(还在读)画占位骨架(`${testId}-zone-pending`,服务端渲染与水合首帧同样是占位);`"public"` 在钉钉内画 `renderDingTalkLanding()`(包在 `PublicZoneProvider zone="public"` 里,失败面板不给「使用账号登录」),在钉钉外画 `PublicZoneState kind="open-in-dingtalk" size="section"`(`${testId}-public`)。

外网时**永不**画账号密码 / 工作账号表单,也不调 `loadOidcStatus`。给了 `zone` 就必须给 `renderDingTalkLanding`(类型强制);`isInDingTalk` 可换环境判断(测试用),缺省按 UA。

## 5. 无业务权限引导与应用停用

登录成功但一项功能都用不了的账号,应看到「怎么拿到权限」,而不是设置页上的「当前账号没有访问此页面的权限」。

### 5.1 判定:`hasEnterpriseBusinessAccess`

```ts
hasEnterpriseBusinessAccess({
  permissions: ReadonlySet<string>,
  securityCapabilities?: Record<string, boolean>,
  isLocalSuperadmin?: boolean,
  businessPermissionCodes: Iterable<string>,
}): boolean
```

为真当且仅当:本地超管、持有宿主传入的任一业务权限码、或任一本地安全能力为真。**`businessPermissionCodes` 必填**:宿主传入自己带门禁的导航(及设置面板)权限码,漏传会把所有 SSO 用户挡在引导页;通知中心这种「看着有权限、其实没事可做」的码不要放进去。为假时外壳整页换成引导,不要把人放进 `EnterpriseAppFrame`。

### 5.2 页面:`EnterprisePermissionOnboarding`

身份已加载且 `!hasEnterpriseBusinessAccess(...)` 时渲染,**不要放进应用框架里**;强制改密页仍优先于本页。

```tsx
<EnterprisePermissionOnboarding
  identity={{ displayName: identity.name, secondaryLabel: identity.email, avatarUrl: identity.avatarUrl }}
  permissionRequestUrl={permissionRequestUrl}
  onRecheck={() => void refreshIdentity()}
  onLogout={() => void performEnterpriseLogout(adapter, () => router.replace(`/${locale}/logged-out`))}
  labels={t.permissionOnboarding}
/>
```

| 属性 | 说明 |
| --- | --- |
| `identity.displayName` / `secondaryLabel?` / `avatarUrl?` | 主名称;邮箱等次要行(与主名称相同则不画);头像(空则首字母) |
| `permissionRequestUrl` | EasyAuth 申请入口;仅 `http://` / `https://` / 以 `/` 开头;`null` / 空白 / 其他协议不画「申请权限」 |
| `onRecheck` | 重新拉取 `/auth/me`;权限批下来后由它把用户放进工作台 |
| `onLogout` | 退出,接 `performEnterpriseLogout` |
| `recheckOnFocus?` | 缺省 `true`:窗口回前台复查,节流 10 秒 |
| `labels` | `createEnterpriseLabelCatalog(...).permissionOnboarding`;next-intl 宿主用 `defineEnterprisePermissionOnboardingLabels` |

`permissionRequestUrl` 来自登录即可达的 `GET /api/v1/auth/session`(不要权限码,零授权用户必须能读到);`onRecheck` 只重拉 `/auth/me`。文案:标题「尚无可用权限」/ "No permissions yet",主按钮「申请权限」,次按钮「重新检查」,第三「退出登录」。
测试标识(缺省 `testId = permission-onboarding`):`permission-onboarding`、`-user`、`-avatar`、`-name`、`-secondary`、`-request`、`-recheck`、`-logout`。

### 5.3 页面:`EnterpriseAppAccessState`(应用停用 / 接入凭据失效)

`/api/v1/auth/me` 的 `appAccessState` 为 `"disabled"` 或 `"credential_invalid"` 时渲染,**排在零授权引导页之前**,不必等 `permissionRequestUrl`。这不是个人缺权限,所以**没有「申请权限」**,只有「重新检查」与「退出登录」(管理员重新启用后复查即放行)。

属性:`state`(`identity.appAccessState`)、`identity`(同引导页的 `displayName` / `secondaryLabel` / `avatarUrl`)、`onRecheck`(`refreshIdentity`)、`onLogout`(`performEnterpriseLogout`)、`recheckOnFocus?`、`labels?`、`locale?`、`testId?`。

缺省文案取 `APP_ACCESS_LABEL_CATALOG`(组件 `locale` → `UiLocaleProvider` → zh-CN),`labels` 只给要改的键;同一份文案也在共享目录 `appAccess`(`disabledTitle` / `disabledBody` / `credentialTitle` / `credentialBody` / `recheck` / `logout`)。
测试标识(缺省 `testId = app-access-state`):`app-access-state`(带 `data-state`)、`-user`、`-avatar`、`-name`、`-secondary`、`-recheck`、`-logout`。

按权限码渲染按钮 / 链接的守卫见 [permission.md](./permission.md)。

## 6. 外网模式

后端由 EasyFrame `public_zone` 守卫按**每个请求**的来源 IP 判定区域(公司网络 = `internal`,其余 = `public`),外网请求只放行宿主登记的路由,并要求钉钉 H5 免登的会话与「外网访问」权限;下表为前后端约定的接口与错误码。
前端只是「不给入口」,真正的拒绝在服务端。一切都是 opt-in:没挂 `PublicZoneProvider`、没传下面选项的宿主行为不变。

| 接口 / 答复 | 含义 |
| --- | --- |
| 匿名 `GET /api/v1/zone` → `{ zone: "public" \| "internal" }` | 当前请求的区域(登录页用) |
| `/auth/me` 的 `zone` | 同上,随身份到 |
| 401 `{ detail, code: "public_login_required" }` | 外网只认钉钉 H5 免登的会话 |
| 401 `{ detail, code: "public_session_expired" }` | 外网会话超过有效期;处理与 `public_login_required` 相同 |
| 403 `{ detail, code: "remote_access_denied" }` | 没有「外网访问」权限 |
| 403 `{ detail, code: "public_zone_blocked" }` | 该接口外网不可用(导出、下载、打印、未登记的页面接口……) |

### 6.1 外壳会话选项 `publicZone`

不开启时这些答复与其它错误一视同仁:401 踢回登录页,403 停在「暂时连不上服务器」。宿主开启:

```ts
export const shellSession = createEnterpriseShellSession(adapter, {
  storageKey: "app.shell.identity",
  publicZone: { dingTalk: { adapter: dingTalkAdapter, ensureOptions } }, // 或 publicZone: true
});
```

身份加载失败与平台层 401 事件(`authInvalidatedEvent`;事件是 `CustomEvent` 时读它的 `detail`)先过这一道,码由 `publicZoneCodeOf` 判:

| 码 | 情形 | 行为 |
| --- | --- | --- |
| `remote_access_denied` | — | `useShellIdentity().publicZone = { kind: "remote-access-denied", cause }`,`identity` 为 null;不踢出、不动凭据、不弹「连不上服务器」 |
| `public_zone_blocked` | — | 同上,`kind: "unavailable-outside"` |
| `public_login_required` / `public_session_expired` | 钉钉外 | 同上,`kind: "open-in-dingtalk"` |
| 同上 | 钉钉内,给了 `dingTalk` | `dingTalk.adapter.clearToken()` + `resetDingTalkH5Session()`,就地 `ensureDingTalkH5Session` 一次:成功立即复查身份,失败照常 `eject("auth")`;在途期间的再次拒绝并入这一次 |
| 同上 | 钉钉内,没给 `dingTalk`,或防循环窗口内已就地免登过 | 照常按凭据失效(`onAuthFailure` → 踢回登录页) |

- `publicZone` 在下一次成功加载时收起(回到窗口 / 导航的例行复查、`refreshIdentity`)。
- 防循环窗口 `reloginGuardMs` 缺省 30 秒,按 `storageKey` 记在内存里(页面生命周期内)。
- `isInDingTalk` 缺省按 UA;钉钉会话模块只在就地免登时按需加载,不进 `./enterprise` 首包。
- 身份门最先判 `publicZone`(见 §1.4)。不经门的整页框架自己判 `session.publicZone`。

### 6.2 `@easy-enterprise/ui/public-zone`

| 导出 | 说明 |
| --- | --- |
| `PublicZoneProvider({ zone, children })` | `zone === "public"` 时开启外网模式;`null` / `undefined` 按公司网络 |
| `usePublicZone(): boolean` | 是否外网模式;没挂 Provider 为 false |
| `publicZoneCodeOf(error)` / `PublicZoneCode` | 把任意错误(平台请求错误、axios、FastAPI `detail`、`{ error: { code } }`、带 `detail` 的 `CustomEvent`)读成上面四个码之一,不是则 null;带了状态码时须与该码的状态一致 |
| `publicZoneStateKindOf(code)` / `PublicZoneStateKind` | `public_login_required` / `public_session_expired` → `open-in-dingtalk`,`remote_access_denied` → `remote-access-denied`,`public_zone_blocked` → `unavailable-outside` |
| `PublicZoneState({ kind, labels?, action?, size?, locale?, headingLevel?, testId? })` | 状态页:401 / 403 锁形圆标 + 标题 + 一句说明 + 可选动作。`size="page"`(缺省)是占满视口的 `main`(外壳之外);`size="section"` 是外壳内的页内状态 |
| `PUBLIC_ZONE_LABEL_CATALOG` / `PublicZoneLabels` | 中英缺省文案;组件 `labels: { title?, hint? }` 覆盖当前画面 |

`kind` 文案:`open-in-dingtalk` 请在钉钉中打开(外网仅支持从钉钉工作台进入);`remote-access-denied` 未开通外网访问(请联系管理员开通,或连接公司网络后使用);`unavailable-outside` 外网不可用(请连接公司网络后使用)。

测试标识:整页根 `public-zone-state`(`data-public-zone-kind`),状态块 `public-zone-state-state`;页内时状态块即 `testId`。

### 6.3 库内组件在外网模式下的变化

挂了 `PublicZoneProvider zone="public"` 之后自动生效:

| 组件 | 外网模式 |
| --- | --- |
| `SiteWatermark` | 明水印按设置的「显示范围」(全部 / 仅外网)与当前区域决定是否显示;外网读取期间 / 读取失败用平台缺省兜底,见 [WATERMARK.md](./WATERMARK.md);要露出工号行时 `identity.employeeNumber` 要传 |
| `ImagePreview` / `ProtectedImageGallery` | 不画「下载」(预览、缩放、旋转照常) |
| `ExportChooser` / `DownloadLinkDialog`(`export-ui`) | 不渲染(不露出签名地址) |
| `AttachmentField` | 已保存附件的文件名只是文字,不是下载链接;上传照常 |
| `DingTalkH5LoginLanding` | 钉钉外画 `PublicZoneState kind="open-in-dingtalk"`(不给「使用账号登录」) |
| `DingTalkH5LoginFailure` | 不给「使用账号登录」(只剩重试) |

不受影响:上传(`AttachmentField` 的选择文件)、宿主自己写的 `download` 链接、`QrCode` 的 `ref.download()`、授权工作台的描述文件下载。

### 6.4 宿主接线清单

1. **区域**:登录页取匿名 `GET /api/v1/zone`;登录后用 `/auth/me.zone`(映射进宿主 `ShellIdentity`)。
2. **Provider**:外壳根(`EnterpriseAppFrame` 外、`SiteWatermark` 外)挂 `<PublicZoneProvider zone={identity.zone}>`。
3. **外壳会话与登录页**:`publicZone` 选项(§6.1)、登录页 `zone` + `renderDingTalkLanding`(§4.4);身份门自动画外网状态页。
4. **页面**:外网不可用的路由(后端白名单之外)、以及业务请求被 403 `public_zone_blocked` 拒绝时(用 `publicZoneCodeOf` 判),画 `<PublicZoneState kind="unavailable-outside" size="section" />`。
5. **宿主自己的下载 / 导出 / 打印入口**:`usePublicZone()` 为真时不渲染;`SiteWatermark` 的 `identity` 带上 `employeeNumber`。
6. **导航**:外网传一份精简导航模型(下文)。

**外网的精简导航。** 外壳不认识区域:导航是宿主传入的数据(`EnterpriseAppFrame` / `AppShell` 的 `nav.model: NavModel`),侧栏、手机抽屉、底部标签栏(`CompactAppFrame tabBar` 里的 `BottomTabBar items`)都只画传进来的项:

```tsx
const model = useMemo<NavModel>(() => (identity.zone === "public" ? PUBLIC_NAV : filterNavByGrants(FULL_NAV, identity)), [identity]);
<EnterpriseAppFrame nav={{ model, openPanelId, onOpenPanel, onBack, pathKey: pathname }} …>
```

外网时 `/auth/me` 返回的权限已被后端收窄,按权限过滤的导航本就会变小;仍建议外网用一份显式的精简模型(首页、发起、我的申请)。首页在外网换成宿主自己的外网首页;顶栏的通知、个人菜单照常(接口在后端白名单里时)。

## 7. 授权设置

`EnterpriseAccessSettingsSurface`「业务权限」页里的 EasyAuth 连接表单(`EnterpriseEasyAuthConfigurationForm`)由本包渲染,读写全部走宿主注入的 `EnterpriseAccessSettingsAdapter`。

### 7.1 两个只写密钥

后端都**只回状态、不回明文**:

| 字段 | 表单 id / testId | 读模型 | 用途 |
| --- | --- | --- | --- |
| 应用凭据 | `enterprise-easyauth-credential`(访问设置面里为 `enterprise-access-settings-authorization-easyauth-credential`) | `hasCredential` | 本应用调用 EasyAuth 时的凭据 |
| Webhook 密钥 | `enterprise-easyauth-webhook-secret`(同上,后缀 `-webhook-secret`) | `hasWebhookSecret` | 校验 EasyAuth 推来的授权事件签名 |

只写三态由 `EnterpriseWriteOnlySecret`(`{ value, clear }`)表达,`writeOnlyCredential` 归一成一个可选字符串:框留空 → 传 `undefined`(**不传该键**),后端保留已存的密钥;勾了「清除已保存凭据」→ 传 `""`,后端删除;输入了内容 → 传明文,后端覆盖。保存成功后两个框都清空,密钥绝不回显。

```ts
loadEasyAuthSettings(): Promise<EnterpriseEasyAuthConfigurationValue>;   // 含 hasCredential / hasWebhookSecret
saveEasyAuthSettings(
  value: EnterpriseEasyAuthConfigurationValue,
  secrets: { credential?: string; webhookSecret?: string },
): Promise<EnterpriseEasyAuthConfigurationValue>;
```

宿主把 `secrets` 整体交给 `PUT /api/v1/authz-integration/settings` 即可(`JSON.stringify` 会丢掉 `undefined` 的键,正好对上「不传即保留」)。`easyAuthConnectionEditable: false` 的宿主会把地址、App Key 与两个密钥一起置灰,只留权限申请地址可改。

### 7.2 工作账号登录卡片(OIDC)

「启用工作账号登录」是这张卡的**总开关**,放在标题行右端(`Section` 的 `actions`),`role="switch"`,testId `${表单 testId}-enabled`(访问设置面里是 `enterprise-access-settings-identity-enabled`)。关掉之后:

- 卡片正文(登录服务地址、配置栅格、回调地址)整体进 `GatedBody`:变灰、不接指针、Tab 也进不去(`inert`);
- **开关、「保存」与操作结果提示留在正文之外**:开关关掉后自己仍可操作,「关掉」这个状态要能存下去,保存 / 连接测试的结果也要在正文变灰之后照样读得到;
- 只有当前账号没有管理权限(`disabled` / `!canManage`)时,开关才置灰。

**授权范围。** `EnterpriseOidcConfigurationValue.scopes` 的线上格式是**空格分隔的字符串**,表单侧是固定四项的勾选组,不开放自定义:

| 令牌 | 说明键 | 备注 |
| --- | --- | --- |
| `openid` | `configuration.scopeOptions.openid` | OIDC 硬性要求,常勾且不可取消 |
| `profile` / `email` / `dingtalk` | `configuration.scopeOptions.<令牌>` | |

`access-settings/helpers.ts` 的 `parseOidcScopes` / `serializeOidcScopes`:空串 / 只有空白 → `"openid"`;写回按上表顺序输出,`openid` 永远打头;**这四项之外的令牌在下一次保存时被丢弃**。宿主若需要别的范围,必须先扩这张表。归一化发生在保存这道边界上(`use-identity-settings.ts`):即使管理员没动任何勾选框,`saveOidcSettings` 收到的也是重排过的规范串。
勾选组挂 `role="group"` + `aria-label`;testId:整组 `${表单 testId}-scopes`,每项 `${表单 testId}-scope-<令牌>`(表单单独使用时缺省根 `identity-integration-section`;访问设置面里是 `enterprise-access-settings-identity`)。

### 7.3 系统服务(上游健康)

`EnterpriseUpstreamHealthController({ adapter, labels, locale, canView, canManage, pollIntervalMs?, testId?, feedbackMode?, refreshVariant?, permissionDeniedActions?, headerTabs? })`:依赖健康页。`adapter.load()` 取状态,`adapter.runChecks()` 触发复查(需 `canManage`)。页面可见时每 `pollIntervalMs`(缺省 60 s)静默刷新一次,隐藏即停表,回到可见立刻刷新;没有 `canView` 时渲染无权限页。文案取 `createEnterpriseLabelCatalog(...).upstream`。

### 7.4 文案与测试标识

`createEnterpriseLabelCatalog` 带有 `configuration.webhookSecret` / `webhookSecretHint` / `scopesHint` / `scopeOptions`(中英各一份)。两个密钥文案**必填**(自己拼 `EnterpriseIntegrationConfigurationLabels` 的宿主漏了会 TS 报错);`scopesHint` 与 `scopeOptions` 选填:`scopesHint` 缺了就不显示说明行,`scopeOptions` 缺哪一项那行就只印令牌。

`EnterpriseAccessSettingsSurface` 的 `testId`(缺省 `enterprise-access-settings`)派生整面的子部件:

页面框架 `${testId}-page` / `-page-tab-login` / `-page-denied`;工作账号 `${testId}-identity`(表单根)/ `-identity-save` / `-identity-enabled` / `-identity-retry` / `-identity-summary`;用户目录 `${testId}-directory-section` / `-directory-save` / `-directory-last-sync-status` / `-directory-retry`;业务权限 `${testId}-authorization` / `-authorization-easyauth-save` / `-authorization-workspace-snapshots`。

单独使用的表单 / 工作区各有缺省根:`identity-integration-section`、`directory`、`enterprise-easyauth`、`enterprise-authorization-workspace`。

## 8. 通用设置、品牌与应用框架

「设置 → 通用」页、顶栏品牌位、应用框架页脚与用户菜单身份行都由本包提供。页脚是通用设置里的一个字段(没有独立的页脚设置面)。

### 8.1 数据形状与后端契约

```ts
interface EnterpriseGeneralSettingsValue {
  titleZh: string; titleEn: string;
  subtitleZh: string; subtitleEn: string;
  footerHtmlZh: string; footerHtmlEn: string;
  logoDataUrl: string | null;
  showFooter?: boolean;   // 全局「显示页脚」开关;缺省 = true
  appearanceTheme?: ThemeId;           // 全站外观,见 APPEARANCE.md;缺失按 navy / null / light / false
  appearanceAccent?: AccentId | null;
  appearanceColorScheme?: ColorScheme;
  appearanceLocked?: boolean;
}
```

对应后端 `GET /api/v1/app-settings/general`(公开,登录页也要读)与 `PUT /api/v1/app-settings/general`(需要 `settings.app_setting.update`)。

- **空字符串 = 用宿主默认值**。后端不替 title / subtitle / logo 编造默认值,回退全在前端(`resolveEnterpriseBrand`)。
- 标题 ≤ 80 字、副标题 ≤ 200 字、纯文本;页脚 HTML ≤ 20 000 字,后端按页脚白名单清洗,前端渲染时再清洗一次。
- Logo 只接受 `data:image/(png|jpeg|webp);base64,…`,解码后 ≤ 128 KiB;`null` / `""` 表示清除。表单选图时按 MIME 拦一次(`logoInvalid`);选中后进 `ImageCropDialog`(方形为初值,可切原图比例),按 `ENTERPRISE_LOGO_CROP_OUTPUT`(WebP、边长 ≤ 512、≤ 128 KiB)编码后才写入;不支持编码 WebP 的环境(Safari / iOS WebView,含钉钉 iOS)退回 PNG,只能靠缩小尺寸压到上限;压不到上限在对话框里提示,写入前再按字节数兜底(`logoTooLarge`),后端仍是权威。从选中文件起到裁剪结果读完,**保存按钮不可用**;期间换图或点「移除」,先前那次读取的结果被丢弃。
- `showFooter`:缺失一律按 `true`。它在「外观」页改(§8.4),但与品牌字段同属这一份设置、走同一个 PUT;读入(`useEnterpriseGeneralSettings`)与写回缓存(`primeEnterpriseGeneralSettings`)时都补成布尔值。**通用页的 PUT 不带 `showFooter`**,后端要求 PUT 缺 `showFooter` = 保留原值;保存后用服务端响应写回缓存。
- `appearanceTheme` / `appearanceAccent` / `appearanceColorScheme` / `appearanceLocked` 同样在「外观」页的全站卡片里改,通用页的 PUT 不带,后端缺省即保留;取值白名单见 [APPEARANCE.md](./APPEARANCE.md)。

### 8.2 设置页:`EnterpriseGeneralSettingsSurface`

```tsx
<EnterpriseSettingsPageFrame>
  <EnterpriseGeneralSettingsSurface adapter={adapter} labels={t.generalSettings} feedbackMode="toast" />
</EnterpriseSettingsPageFrame>
```

```ts
interface EnterpriseGeneralSettingsAdapter {
  load(): Promise<EnterpriseGeneralSettingsValue>;
  save(value: EnterpriseGeneralSettingsValue): Promise<EnterpriseGeneralSettingsValue>;
  onSaved?(value: EnterpriseGeneralSettingsValue): void;
}
```

- `defaultLogoSrc?: string | null`:宿主默认 Logo,用于「没上传自定义 Logo 时预览当前真正在用的那张图」。通常不用传——外壳已把默认 Logo 作为品牌兜底交给 `resolveEnterpriseBrand`,本包会记住它(§8.3)。只有这一页不在带品牌位的应用外壳里渲染、或要覆盖预览图时才传。
- `defaults?: EnterpriseGeneralSettingsDefaults`(`Record<"zh-CN" | "en", { title; subtitle?; footerHtml? }>`,即没存值时外壳实际显示的内容):传了之后文本框显示**生效值**;保存时与默认值相同(去首尾空白后比较)或为空的字段发 `""`,继续跟随默认值;生效值与默认值不同时标签行右侧出现「恢复默认」(`labels.resetToDefault`)。
- 页面结构:自己的 `PageHeader`(**本页唯一的 H1**)→ Logo 控件 → 语言页签 `zh-CN` / `en`(应用名称、副标题、页脚 HTML)→ 一个保存按钮管全部。语言页签走 `TabSwitch`,两个面板常驻、不重挂,切换只淡入,跟随 `MotionPolicy`。
- Logo 控件 `EnterpriseGeneralLogoControl`:格式规则(`labels.logoHint`)放在「Logo」标签旁的提示气泡;左侧固定高度的预览块**始终预览当前生效的 Logo**(自定义的或宿主默认的),点击 / Enter / Space 打开文件选择,也可拖入(同样校验),选中后先裁剪;悬停显示「上传」/「更换」。仅自定义时右侧出现「恢复默认」。类型 / 大小错误显示在字段错误位。既没有自定义 Logo、宿主默认 Logo 也未知时预览块为空。
- 保存成功后调用 `primeEnterpriseGeneralSettings(next)`:写入共享缓存并派发 `enterprise-starter:general-updated`,顶栏与页脚立刻跟着变;宿主的 `onSaved` 仍会被调用。

| `feedbackMode` | 加载中 | 加载失败 |
| --- | --- | --- |
| `inline`(缺省) | 一行加载文案 | `InlineNotice` + 重试 |
| `toast` | 骨架屏 | toast 报错,表头常驻「重试」;刷新失败不会清空已加载成功的表单 |

`data-test-id` 见[附录 A](#附录-a)(缺省 `general-settings-page`)。文案 `createEnterpriseLabelCatalog(...).generalSettings`(类型 `EnterpriseGeneralSettingsLabels`,next-intl 宿主用 `defineEnterpriseGeneralSettingsLabels`);导航项用 `navigation.general`。

**无权限页 `EnterprisePermissionDeniedPage`。** 设置页路由由宿主拥有,「没有 `settings.app_setting.update`」也由宿主画;本组件保证页面**仍然只有一个 H1**:

```tsx
if (!canManageAppSettings) return <EnterpriseSettingsPageFrame><EnterprisePermissionDeniedPage title={t.generalSettings.title} message={t.common.permissionDenied} testId="general-settings-page" /></EnterpriseSettingsPageFrame>;
```

属性:`title`(本页唯一的 H1)、`description?`、`message`(为什么不可用)、`feedbackMode?`(`inline` 缺省)、`testId?`(缺省 `permission-denied-page`)、`showHeader?`(宿主自己画标题时传 `false`)、`messageDetail?`(toast 模式下 message 之下的补充)、`actions?`(路由级动作;不传给一个安全的返回入口)、`defaultActionLabel?`、`surface?`(`data-enterprise-surface`)。`inline` 画 `InlineNotice`(`${testId}-denied`),`toast` 画整页空状态(同一测试标识);都不弹 toast、不跳转。文案由宿主提供,不要写成技术口径。

### 8.3 共享读取:`useEnterpriseGeneralSettings` 与解析函数

```ts
const { settings, error } = useEnterpriseGeneralSettings(loadGeneralSettings);
const brand = resolveEnterpriseBrand(settings, locale, { title: "企业工作台", logoSrc: null });
const footerHtml = resolveEnterpriseFooterHtml(settings, locale);
```

- 模块级缓存 + 单飞:顶栏、页脚、登录页共用同一次 GET,路由切换不重复请求;订阅 `enterprise-starter:general-updated`,设置页保存后当前页立刻重新品牌化。
- 失败**不进缓存**(`error: true`),下一次挂载可重试;成功的那一次 GET 会广播给**所有**已挂载的消费者,不用刷新页面。
- `primeEnterpriseGeneralSettings(value)` 用于 SSR 交接或保存后写回,同时派发事件;`resetEnterpriseGeneralSettings()` 清缓存(也清默认 Logo),给测试与登出流程用。
- `resolveEnterpriseBrand` 逐字段回退:该语言的值非空就用它,否则用宿主默认;`logoSrc` = `logoDataUrl` 非空则用它,否则 `fallback.logoSrc ?? null`。它顺手把 `fallback.logoSrc` 记进模块级「宿主默认 Logo」(`registerEnterpriseDefaultBrandLogo` / `getEnterpriseDefaultBrandLogo` / `useEnterpriseDefaultBrandLogo`),设置页据此预览。不走这个解析器的宿主可自己调 `registerEnterpriseDefaultBrandLogo(src)`,或给设置页传 `defaultLogoSrc`。`useEnterpriseDefaultBrandLogo()` 首帧一律返回 `null`(SSR 与水合一致)。
- `resolveEnterpriseShowFooter(settings)`:`settings` 为 `null`(加载中 / 失败)或缺字段返回 `true`,只有明确的 `showFooter: false` 返回 `false`;只要这个布尔值时用 `useEnterpriseShowFooter(load)`(同一份缓存、同一次 GET)。
- **首帧**:未知时默认显示页脚。关掉页脚的站点要避免「先有页脚再消失」,宿主应在 SSR 阶段取到通用设置,并在客户端首帧前 `primeEnterpriseGeneralSettings(value)` 交接。
- `resolveEnterpriseFooterHtml` 没配置时返回 `undefined`,让 `EnterpriseConfiguredFooter` 画回退文案。`{year}` 始终是 `EnterpriseConfiguredFooter` 的渲染期替换,不写进存储值。

### 8.4 「外观」页的全站卡片:`EnterpriseAppearanceSettingsSurface`

```tsx
<EnterpriseAppearanceSettingsSurface
  labels={t.appearanceSettings}
  canManageGlobal={permissions.has("settings.app_setting.update")}
  generalSettingsAdapter={generalSettingsAdapter}   // 与「通用」页同一个 adapter
/>
```

- 页面自上而下:「个人外观」(跟随全站开关、主题、主色、模式)、表格密度(都是每个用户的偏好),最后是「全站外观」卡片。个人外观接线见 [APPEARANCE.md](./APPEARANCE.md)。`data-test-id` 见[附录 A](#附录-a)。
- 只有 `canManageGlobal` 为真**且**给了 `generalSettingsAdapter` 时才渲染「全站外观」卡片(主题、主色、模式,开关「锁定，成员不能修改」与「显示页脚」);否则整块不画、不发请求。权限由宿主判定,后端 PUT 仍是权威。
- 卡片挂载时自己 `adapter.load()`;每项切换即保存:**紧接着 PUT 之前再 `adapter.load()` 一次**,然后 `adapter.save({ ...fresh, <改动> })` 整份 PUT(页面开着期间别人改的标题 / logo 不被旧值盖掉;预读失败就不 PUT,按保存失败处理);成功后 `primeEnterpriseGeneralSettings(saved)` + `adapter.onSaved?.(saved)` + toast,外壳立刻收起 / 放出页脚;失败 toast 报错、开关保持原位。读取失败时开关禁用,旁边给「重试」。
- 文案 `EnterpriseAppearanceSettingsLabels`:`showFooter`、`showFooterHint`(可选)、`globalLoadFailed`、`retry`、`globalSaved`、`globalSaveFailed`。

### 8.5 品牌位:`EnterpriseBrandSlot`

```tsx
<EnterpriseBrandSlot href={href("/app")} title={brand.title} subtitle={brand.subtitle} logoSrc={brand.logoSrc} testId="admin-brand-link"
  renderLink={({ href, className, children, testId }) => <Link href={href} className={className} data-test-id={testId}>{children}</Link>} />
```

品牌交给 `AppShell` / `EnterpriseAppFrame` 的 `brand`,外壳按形态只挂**一份**:桌面(md+)在侧栏头部,手机在 48px 顶栏(汉堡按钮之后)。宿主不自己拼 `Topbar`。
`logoSrc` 为空时**完全不渲染** `<img>`(纯文字,不出现裂图);logo 是装饰性的(`alt=""` + `aria-hidden`,产品名在右边的可见文本里);副标题 `hidden md:block` 且单行截断。`data-test-id` 见[附录 A](#附录-a)。不传 `renderLink` 时渲染普通 `<a>`,Next 宿主传自己的 `Link`。

### 8.6 应用框架:`EnterpriseAppFrame`

```tsx
const showFooter = resolveEnterpriseShowFooter(useEnterpriseGeneralSettings(loadGeneralSettings).settings);

<EnterpriseAppFrame
  brand={<EnterpriseBrandSlot … />} renderActions={(placement) => <EnterpriseTopbarActions placement={placement} … />}
  nav={navProps} labels={shellLabels} showFooter={showFooter}
  footer={<EnterpriseConfiguredFooter html={footerHtml} fallback={t.public.footer} />}
  drawerFooter={<EnterpriseConfiguredFooter bare html={footerHtml} fallback={t.public.footer} />}
>
  {content}
</EnterpriseAppFrame>
```

就是 `AppShell`,但 `footer` 必填。页脚有两个落点:md+ 由 `footer` 排在 `<main>` 滚动内容末尾(内容短时贴视口底);手机由 `drawerFooter` 放在导航抽屉底部(用 `bare`,避免多出一个 contentinfo 地标)。
全局开关用 `showFooter`(缺省 `true`)关掉,**不要**靠不传 `footer`:为 `false` 时 `footer` 与 `drawerFooter` 都不渲染,也不留包裹层。公开页外壳 `EnterprisePublicShell` 同样有 `showFooter?: boolean`,为 `false` 时只剩顶栏 + 内容区。`AppShell.footer?` 保持可选,只因为它是不绑定企业设置的底层外壳;企业应用一律用 `EnterpriseAppFrame`。

### 8.7 设置页外壳:`EnterpriseSettingsPageFrame`

```ts
function EnterpriseSettingsPageFrame(props: { children: ReactNode; testId?: string }): JSX.Element;
```

只渲染 `mx-auto` 限宽包裹层(`data-test-id="enterprise-settings-page"`),不画标题。规则:**每个设置面板自己拥有唯一的 `PageHeader`,标题取最内层的叶子名**(「本地账户」,不是「设置」)。侧边栏的返回按钮与移动端标题栏本来就取叶子名。
宿主页面自己已经画了这一页的 H1 时,传 `showHeader={false}` 让面板闭嘴:`EnterpriseAccessSettingsSurface`、`EnterpriseAccountSecuritySurface`、`EnterprisePermissionDeniedPage` 都支持,且**无权限状态同样不画标题**。

**安全设置的取消约定(`EnterpriseSecurityAdapter`)**:宿主可以在任一方法里先弹「确认身份」(step-up)。**只有用户主动取消**才以 `AbortError` 落定(`new DOMException("cancelled", "AbortError")`;`name === "AbortError"` 或 axios `CanceledError` 的错误也算,可包在 `cause` 里,最多 4 层):TOTP 启用 / 停用、通行密钥注册 / 删除与 `EnterpriseChangePasswordForm` 静默收尾 —— 撤 busy、不弹错误 toast、不写行内错误,对话框留着可重试或关闭。超时、断网、后端拒绝等真失败**不要**用 AbortError(超时用 `TimeoutError` 或普通错误),照常提示。判定函数 `isUserCancellation(error)` 从 `./enterprise` 导出,宿主自己的流程可共用。浏览器自己的通行密钥弹窗被关(`NotAllowedError`)仍按原样提示「已取消」。

### 8.8 身份行:`resolveEnterpriseIdentityLabel`

```ts
const { kind, label } = resolveEnterpriseIdentityLabel({ isLocalSuperadmin, roleGroups, permissions }, { ...t.identity, separator: t.access.authorization.roleGroupSeparator });
```

判定顺序:① `isLocalSuperadmin` → `labels.admin`(kind `admin`);② 非空 `roleGroups` → 用 `separator` 连接的授权组名(kind `user`);③ 有任意一条权限 → `labels.user`(kind `user`);④ 其余 → `labels.guest`(kind `guest`)。`permissions` 接受数组或 `ReadonlySet`;文案缺省在 `catalog.identity`(管理员 / 用户 / 游客)。

## 9. 通知设置

「设置 → 通知」页由 `EnterpriseNotificationSettingsSurface` 提供,宿主负责 adapter、labels 与路由。页面自带 `PageHeader`,是**本页唯一的 H1**。后端负责场景声明、平台托管语义与发送判定,前端按接口返回的分组与可编辑状态渲染。

### 9.1 模型

- **渠道(channel)**:`dingtalk`(钉钉工作通知)与 `in_app`(站内通知)。渠道 id 是数据,线上不做驼峰转换。
- **场景(scene)**:一类业务事件,如 `exam.result_released`。场景不支持的渠道下发 `null`,页面画破折号而**不是**永远关着的开关。
- **分组(group)**:一组面向同一角色的场景。`GET` 只返回当前账号持有 `gate_permission` 的分组,前端不做权限过滤。
- **平台托管(managed)**:按分组生效。开着时这一组按平台值发送,成员只读;`editable` 由后端算好(`!managed`),前端不自己推。

### 9.2 挂载与适配器契约

```tsx
<EnterpriseSettingsPageFrame>
  <EnterpriseNotificationSettingsSurface adapter={notificationSettingsAdapter} labels={t.notificationSettings} locale={locale} />
</EnterpriseSettingsPageFrame>
```

`locale` 只用来挑双语文本:`en` 开头取 `LocalizedText.en`,其余取 `.zh`。

```ts
interface NotificationSettingsAdapter {
  load(): Promise<NotificationSettingsView>;                        // GET  /api/v1/notification-settings
  savePreference(change: NotificationSwitchChange): Promise<NotificationGroupView>;  // PATCH …/preferences
  loadPolicy(): Promise<NotificationPolicyView>;                    // GET  …/policy
  savePolicy(change: NotificationPolicyChange): Promise<NotificationGroupView>;      // PATCH …/policy
}

type NotificationChannel = "dingtalk" | "in_app";
interface LocalizedText { zh: string; en: string }

interface NotificationSceneView { key: string; title: LocalizedText; description: LocalizedText; channels: Record<NotificationChannel, boolean | null> } // null = 本场景不支持该渠道
interface NotificationGroupView { key: string; title: LocalizedText; description: LocalizedText; managed: boolean; editable: boolean; scenes: NotificationSceneView[] }
interface NotificationChannelStatus { key: NotificationChannel; available: boolean }

interface NotificationSettingsView { canManage: boolean; channels: NotificationChannelStatus[]; groups: NotificationGroupView[] }
interface NotificationPolicyView   { channels: NotificationChannelStatus[]; groups: NotificationGroupView[] }

interface NotificationSwitchChange { group: string; scene: string; channel: NotificationChannel; enabled: boolean }
type NotificationPolicyChange = { group: string; managed: boolean } | NotificationSwitchChange;
```

三条约定:

- **两个 `save*` 必须返回更新后的整个分组。** 页面拿服务端那一份替换本地乐观值,不自己拼接;只回 `204` 会让页面停在乐观值上。
- **409 要能认出来。** 分组在读页面期间被改成托管时,`PATCH /preferences` 回 409 `{"code": "notification_group_managed"}`。adapter 把 rejection 做成带 `status: 409` **或** `code: "notification_group_managed"` 的对象即可(`isNotificationManagedConflict` 只认这两样,不 `instanceof` 具体错误类;常量 `NOTIFICATION_GROUP_MANAGED_CODE`)。页面把**这个分组**所有还没落地的改动(含队列里尚未发出的)丢掉并重读;作废范围**停在分组边界上**,同一队列里别的分组的改动照发。
- **`loadPolicy` 只在管理员切到「平台配置」时才调。** 没有 `canManage` 的账号不发这个请求。

另外两个 `load*` **不能合流到更早的那次在途请求上**:页面在写落地之后会主动补拉,把相同 URL 的并发 GET 合并成一份(请求去重 / `fetch` 缓存)的宿主实现会让补拉拿回写之前的旧响应。宿主传 `cache: "no-store"` 或绕开自己那层去重。

**通知渠道(可选)。**

```ts
interface NotificationSettingsAdapter {
  // ……上面四个方法……
  loadDingtalkChannel?(): Promise<DingtalkChannelSettings>;                        // GET  …/channels/dingtalk
  saveDingtalkChannel?(patch: DingtalkChannelSettingsUpdate): Promise<DingtalkChannelSettings>; // PUT …/channels/dingtalk
  testDingtalkChannel?(): Promise<NotificationChannelTestResult>;                  // POST …/channels/dingtalk/test
}
interface DingtalkChannelSettings { baseUrl: string; appKey: string; baseUrlInherited: boolean; appKeyInherited: boolean; hasCredential: boolean; credentialSource: "settings" | "env" | "none"; configured: boolean; updatedAt: string | null }
interface DingtalkChannelSettingsUpdate { baseUrl?: string; appKey?: string; credential?: string } // 缺键 = 不改,"" = 清除
interface NotificationChannelTestResult { ok: boolean; latencyMs?: number | null; errorKind?: string | null; errorDetail?: string | null }
```

三个方法**都**实现了、且当前账号 `canManage`,卡片顶部页签才多出「通知渠道」;否则只有「我的通知 / 平台配置」。钉钉应用自己的 AppKey / AppSecret / AgentId 在 EasyAuth 里维护,这里只配 EasyAuth 地址、应用标识与本应用的**通知凭据**:

- 只发改过的字段;继承自「登录与权限」的地址 / 标识只当占位符,不进 PUT 体。
- 凭据只写:输入框永远从空开始,留空不改;只有 `credentialSource === "settings"` 时才有「清除已保存的凭据」(发 `""`);来自部署环境时只给一句只读说明。
- 「测试连接」测的是**已保存**的配置(后端探测,不发钉钉消息):有未保存改动时不发请求,提示先保存。结果按 `errorKind`(`auth` / `unreachable` / `not_configured` / 其他)给一句话。
- 钉钉未配置的提示:管理员多一个「前往配置」(切到通知渠道页签);没有管理权限的人看到「请联系管理员」版本。渠道保存成功后切回规则页签会重读一次。

### 9.3 页面行为

- `canManage` 为真时页头下方是一张贴边卡片,顶部一条页签「我的通知 / 平台配置 /(接了渠道方法时)通知渠道」(`TabList inset`);否则只有「我的通知」,不画页签与卡片。
- **切页签一律重拉**:平台值刚改完,本人的生效值就可能变。
- **即点即存,没有保存按钮**。在途期间**只禁用被点的那一个开关**;在途键带页签前缀,平台页签上的在途请求不会锁住「我的通知」里的同一个开关。
- 「我的通知」里托管中的分组:整张表**变灰、每个开关各自 `disabled`**,但**不** `inert`——这与「工作账号登录」卡片(`GatedBody`,§7.2)**刻意不同**:托管中的开关展示的是**当前真正生效的值**,读屏用户必须读得到「托管之下我还会收到哪些通知」,`inert` 会把场景名、说明与开关状态一起从无障碍树里摘掉。视觉上复用 `GATED_DIM_CLASS`(`GatedBody` 导出的同一档灰度)。标题行的「平台托管」开关与「由平台统一管理」标签留在表格之外,在这一页恒为 `disabled`(状态展示,不是操作入口)。
- 「平台配置」里所有分组 `editable = true`,托管开关可操作,表格不置灰。
- 某个渠道 `available === false` 时,页头下方印**一条** `labels.dingtalkUnavailable`(不是每张卡一条)。
- 状态:一次都没读到时是骨架屏;读失败时 `InlineNotice` + **重试**(只跟着失败走);`groups` 为空时是空状态。

### 9.4 状态模型:已确认值 + 待落地改动

保存不是「把整个分组换成最后一次响应」:

- `confirmed`——服务端那一份,只有保存成功或加载成功才动;
- `ops`——还没落地的改动,按点击顺序排;
- 页面显示 `applyOps(confirmed, ops)`,即把待落地改动**重放**在已确认值之上。

于是:同一分组连点两个开关,先回来的响应只更新 `confirmed`,另一个开关的改动仍在 `ops` 里重放;某一次失败只丢它自己那条 op,期间已成功的兄弟改动自然留着;**每个页签一条串行队列**(同一时刻只有一个写请求在飞,乐观值立刻生效);**409 的作废范围按分组算**——判定走「这条 op 还在不在登记表里」,而不是页签级的代数,重读回来的 `confirmed` 之上幸存的改动继续重放。
加载有两道闸:每次加载发一个 `loadId`,响应对不上就是被更晚的加载顶掉了,整条丢弃;每次写落地 `revision` +1,加载开始时记下当时的 `revision`,响应回来时对不上说明读的过程中数据已被写改过,同样丢弃并标记 `needsReload`。
**平台写会把「我的通知」一起标记为过期**:平台侧的写无论成功、失败还是冲突,落地时都给 `mine` 的 `revision` +1 并置 `needsReload`;等**两条队列都空**之后补拉一次。`load-start` 会清掉 `needsReload`,所以一次失效只补拉一次。组件卸载后所有回调一律闭嘴。纯逻辑在 `src/enterprise/notification-settings-state.ts`。

### 9.5 权限、导航与文案

后端已按 `gate_permission` 过滤分组,前端不重复判定。导航项最简做法是**对所有已登录用户都显示**:没有任何分组的账号看到空状态而不是 403;要更严的宿主可在持有任一分组 gate 或 `notification.settings.manage` 时才显示。导航文案 `catalog.navigation.notificationSettings`,路由建议 `settings/notifications`。

`createEnterpriseLabelCatalog(...).notificationSettings`(类型 `NotificationSettingsLabels`)带中英两份;它与收件箱的 `catalog.notifications` 是**两个独立的键**,不要互相复用。「通知渠道」文案在 `notificationSettings.channel`(`NotificationChannelSettingsLabels`,源文件 `src/enterprise/notification-channel-labels.ts`);手工拼 labels 的宿主不给 `channel` 时没有「通知渠道」页签。

主要键:`title` / `description`、`tabs.mine` / `tabs.policy`(我的通知 / 平台配置)、`managed` / `managedTag`(平台托管 / 由平台统一管理)、`columns.*`、`unsupported`、`dingtalkUnavailable`、`saveFailed` / `loadFailed` / `retry` / `empty`、`switchLabel(scene, channel)`(开关的**无障碍名**,由场景名 + 渠道名拼成)。

### 9.6 `data-test-id`

子部件一律 `${testId}-<part>`,见[附录 A](#附录-a)。场景 key 带点(`exam.result_released`)原样保留。

## 附录 A

各设置面子部件为 `${testId}-<part>`。清单以源码类型注释为准。

| 面 | 缺省 `testId` | 主要 part |
|---|---|---|
| 通用设置 | `general-settings-page` | `-locale-tab-zh-CN` / `-en`;`-title-zh\|en`;`-subtitle-zh\|en`;`-footer-html-zh\|en`;Logo `-logo-tile` / `-logo-input`(隐藏)/ `-logo-preview`(`data-logo-source="custom" \| "default"`)/ `-logo-remove` / `-logo-info` / `-logo-crop`;`-reset-{title,subtitle,footer}-{zh,en}`;`-save` / `-refresh`。源码 `general-settings-surface.tsx` / `general-logo-control.tsx` |
| 品牌位 | 宿主传入 | 链接根;`-logo` / `-title` / `-short-title` / `-subtitle`。源码 `brand-slot.tsx` |
| 外观 | `appearance-settings-page` | `-personal-section` / `-density-section` / `-global-section` / `-site-switches`;全站卡 `-site-lock-switch` / `-show-footer-switch` / `-global-retry` / `-global-load-failed`。源码 `appearance-settings-surface.tsx` |
| 通知 | `notification-settings-surface` | `-card` / `-tabs` / `-tab-{mine\|policy\|channels}`(`data-notification-tab`);`-policy-description`;`-channel-unavailable`;`-skeleton` / `-empty` / `-load-failed` / `-retry`;`-groups`;`-group-{group}` / `-table`(托管只读时 `data-readonly="true"`)/ `-managed` / `-tag` / `-switch-{scene}-{channel}`;`-channel-configure`;钉钉卡 `-dingtalk` 及 `-status`(`data-configured`)/ `-save` / `-test` / `-result` / `-credential` / `-credential-clear` / `-credential-env` / `-load-failed` / `-retry` / `-skeleton`。源码 `notification-settings-surface.tsx` / `notification-settings-group-card.tsx` |
| 钉钉渠道卡(单独用) | `notification-dingtalk-channel` | 同上 `-status` 等。源码 `notification-channel-panel.tsx` |

