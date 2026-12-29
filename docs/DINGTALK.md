# 钉钉 H5 入口 `@easy-enterprise/ui/dingtalk`

库内机制覆盖钉钉 H5 宿主的脚本注入、`dd.ready`、三代授权码 API 与会话 / 身份门 / 落地页,宿主不手写 `lib/dingtalk.ts`。
没有钉钉 npm 依赖:JSAPI 脚本按需从 CDN 注入(`DINGTALK_JSAPI_SRC`,可经 `src` 换成内网镜像;CSP 要求哈希校验时传 `integrity`,见「脚本加载」)。
本入口只按相对路径引用库内模块,不 import `next/*`、antd、tiptap;根入口与其它入口一律不牵连(体积门禁 `forbidden` 规则保证)。
不调用 `dd.config`:需要鉴权签名的 JSAPI(预览图片、设置标题、定位等)不在本入口。

## 导出

| 导出 | 说明 |
| --- | --- |
| `isInDingTalk(ua?)` | 按 UA 判断是否在钉钉内(与错误上报的 `detectWebView` 同一规则)。 |
| `loadDingTalkJsapi({ src?, integrity?, crossOrigin?, loadTimeoutMs? })` / `getAuthCode(corpId, { script?, clientId?, readyTimeoutMs?, authCodeTimeoutMs? })` | 注入脚本(一次;同地址已有 `<script>` 则复用;加载超过 `loadTimeoutMs`(缺省 8000)或加载完没有 `window.dd` 都会摘掉标签、抛 `script_load_failed`,重试会重新注入)→ `dd.ready` → 依次尝试 `requestAuthCode`(仅当有 `clientId`)/ `getAuthCode` / `runtime.permission.requestAuthCode`。超时后迟到的授权码丢弃。失败抛 `DingTalkAuthError`,`stage` 为 `script_load_failed` / `not_in_dingtalk` / `ready_timeout` / `authcode_failed`。 |
| `ensureDingTalkH5Session(adapter, options?)` | 钉钉外直接 `{ ok: true }`(不加载脚本);钉钉内有可用令牌就放行,否则 取配置 → 授权码 → 换令牌 → `persistToken`。并发共用一次登录,成功结果保留到 `resetDingTalkH5Session()`;失败不保留,重试会重新免登。 |
| `EnsureDingTalkH5SessionOptions` | `failureReuseMs`:近期失败直接复用(登录页与外壳各调一次时省一次计费的授权码换取),缺省 0。`reloginGuardMs` + `reloginStorageKey`:免登换来的令牌在窗口内又要免登时返回 `DingTalkSessionError("relogin_guard")`,缺省关闭;该键**不得**与 `dingTalkH5EjectOptions` 的 `storageKey` 相同(踢出时刚记下的时间会让免登立刻被拒)。sessionStorage 不可写时退回内存记录。`authCode`:转给 `getAuthCode` 的 `script`(地址 / 完整性哈希 / 加载上限)与超时。`isInDingTalk`:替换环境判断。 |
| `peekDingTalkH5Session()` | 同步查看模块是否已持有成功的免登结果:有则 `{ ok: true }`,否则 `null`(钉钉外、未完成、失败、已 reset 都是 null);给界面免闪一帧用。 |
| `dingTalkH5EjectOptions(config)` | 给身份门的踢出配置 `{ loginHref, onEject }`:钉钉内第一次 401 回免登页,防循环窗口(缺省 30 秒)内再次 401 改去账号登录;钉钉外一律账号登录。`onEject` 总会先 `resetDingTalkH5Session()`,再调宿主传入的 `onEject`。 |
| `createDingTalkProbeCache({ ttlMs? })` | 探测时顺手拿到的 `/me` 载荷一次性交给身份加载,令牌对不上或过期返回 null。 |
| `DingTalkH5AuthGate` | 业务页外层的会话门:免登中 → 失败面板 → `children`。 |
| `DingTalkH5LoginLanding` | 免登落地页:成功后 `replace(next)`;钉钉外且无会话时提示在钉钉中打开或使用账号登录。 |
| `DingTalkH5LoginFailure` / `dingTalkH5MessageOf` | 失败面板(标题、原因、重试、「使用账号登录」;会话防循环 `DingTalkSessionError` 时不给重试,账号登录升为主按钮)与原因解析:宿主 `messageOf` 优先 → JSAPI 阶段 / 会话防循环 → 兜底文案。 |
| `DINGTALK_H5_LABEL_CATALOG` | 上面三个组件的中英默认文案,`labels` 逐键覆盖。 |
| `dingTalkExternalBrowserHref(url)` / `openExternalBrowser(url)` | 在系统浏览器打开(见下文)。 |

库**不导出** HTTP 客户端、令牌存储键、宿主错误类,也不解析后端错误码。

## 脚本加载

脚本选项只有一处:`LoadDingTalkJsapiOptions`。`getAuthCode` / `ensureDingTalkH5Session` 经 `script` 原样转交。

| 选项 | 说明 |
| --- | --- |
| `src` | 脚本地址,缺省 `DINGTALK_JSAPI_SRC`;内网镜像时改。 |
| `integrity` | 子资源完整性哈希(`sha384-…`),宿主 CSP 要求哈希校验时传入。哈希须与 `src` 指向的文件一致,换版本 / 镜像时一起换;不符时浏览器拒绝执行,按 `script_load_failed`(`load_error`)处理并摘掉标签。 |
| `crossOrigin` | `anonymous` / `use-credentials`。给了 `integrity` 而不给时缺省 `anonymous`(SRI 需要 CORS,镜像须返回 `Access-Control-Allow-Origin`)。 |
| `loadTimeoutMs` | 加载上限,缺省 8000。 |

```ts
ensureDingTalkH5Session(dingTalkAdapter, {
  authCode: { script: { src: DINGTALK_JSAPI_SRC, integrity: "sha384-…" } },
});
```

- 属性在设 `src` 前写入标签,浏览器取脚本时就带上;宿主不必再手插 `<script>`。
- 同地址已有 `<script>`(宿主自己写的)时复用它,不改它的 `integrity` / `crossorigin`。
- 首次加载成功后,之后传入的脚本选项被忽略(`window.dd` 已在)。
- 计算哈希:`curl -s <src> | openssl dgst -sha384 -binary | openssl base64 -A`,前缀 `sha384-`。

## 适配器

HTTP、令牌存储、`/me` 形状都在宿主。接口按 camelCase 读(`corpId` / `clientId` / `expiresAt`),不要为兼容 snake_case 两种都认。

```ts
// lib/dingtalk-h5.ts(宿主)
import type { DingTalkH5AuthAdapter } from "@easy-enterprise/ui/dingtalk";
import { api, ApiError } from "./api";
import { clearToken, readToken, writeToken } from "./auth-token";

export const dingTalkAdapter: DingTalkH5AuthAdapter = {
  async loadConfig() {
    const config = await api.get<{ corpId: string | null; clientId: string | null }>("/auth/dingtalk/config");
    if (!config.corpId) throw new ApiError(503, "h5_app_not_configured");
    return { corpId: config.corpId, clientId: config.clientId };
  },
  exchangeCode: (code) => api.post("/auth/dingtalk/h5", { code }),
  persistToken: (token) => writeToken(token),
  currentToken: () => readToken(), // 已过期的 JWT 返回 null
  clearToken,
  // 可选:只有 401 返回 "unauthorized"(库清令牌并重新免登);网络抖动等返回 "unknown",保留令牌。
  async probeSession() {
    try {
      await api.get("/auth/me");
      return "valid";
    } catch (error) {
      return error instanceof ApiError && error.status === 401 ? "unauthorized" : "unknown";
    }
  },
};

/** 后端错误码 → 文案;返回 undefined 交给库的 JSAPI 阶段文案。 */
export function h5MessageOf(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  return { not_in_directory: "你不在企业通讯录中，请联系管理员。", inactive: "账号已停用。" }[error.code];
}
```

## 门与落地页:两种路由

- **业务页**(`/h5/*`)外层套 `DingTalkH5AuthGate`,身份加载放在 `children` 里,会话就绪后才挂载。钉钉外直接放行,由常规登录接管。
- **免登落地页**(工作台 / 工作通知的入口地址,如 `/h5/login?next=`)**不要**再套门,用 `DingTalkH5LoginLanding`;`next` 由宿主先做站内地址校验(`safeInternalTarget`)。
- 已有账号登录页、想在同一页免登的宿主:不用落地页组件,在登录页里调 `ensureDingTalkH5Session`,失败时把 `dingTalkH5MessageOf` 的结果放进 `InlineNotice`,账号表单就是退路。

```tsx
"use client";
import { DingTalkH5AuthGate, DingTalkH5LoginLanding } from "@easy-enterprise/ui/dingtalk";
import { useRouter } from "next/navigation";
import { dingTalkAdapter, h5MessageOf } from "../lib/dingtalk-h5";

export function H5Frame({ loginHref, children }: { loginHref: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-xl px-4">
      <DingTalkH5AuthGate adapter={dingTalkAdapter} messageOf={h5MessageOf} accountLoginHref={loginHref}>
        {children}
      </DingTalkH5AuthGate>
    </main>
  );
}

export function H5LoginPage({ next, loginHref }: { next: string; loginHref: string }) {
  const router = useRouter();
  return (
    <main className="mx-auto w-full max-w-xl px-4">
      <DingTalkH5LoginLanding adapter={dingTalkAdapter} messageOf={h5MessageOf} next={next} replace={router.replace} accountLoginHref={loginHref} />
    </main>
  );
}
```

- 组件不带布局(没有外壳、宽度容器、`main`),宿主自己套。缺省画面标题是 h1;嵌在已有 h1 的页面里传 `headingLevel={2}`。
- `accountLoginHref` 在门、落地页、失败面板上都**必填**:缺省文案都以账号登录为退路。
- 缺省画面用 `PageLoadingSkeleton` / `InlineNotice` / `Button`;`renderPending` / `renderFailure`(拿到 `{ error, retry, retryable, message }`,`retryable` 为 false 时不要给重试)/ `renderOutside`(仅落地页)整体替换。
- 「重试」先 `resetDingTalkH5Session()` 再重新免登。
- 首屏:客户端同步判定,钉钉外或本页会话已成功(`peekDingTalkH5Session()`)直接放行 / 跳转,只有钉钉内尚未落定才画「正在登录」;路由切换重新挂载门也不闪。服务端不知道 UA 与令牌,一律先画「正在登录」,水合首帧沿用它(保证一致),随后立即按客户端判定重画 —— SSR 页面在钉钉外也会闪一帧;不想要就把门放在仅客户端渲染的段里(如 `dynamic(..., { ssr: false })`)。
- 测试标识见下节。

## 外网模式

挂了 `PublicZoneProvider zone="public"`(见 [enterprise.md](./enterprise.md) §6)时:`DingTalkH5LoginLanding` 钉钉外不再画「请在钉钉中打开，或使用账号登录」,
改画 `PublicZoneState kind="open-in-dingtalk"`(测试标识仍是 `${testId}-outside`);`DingTalkH5LoginFailure` 不给「使用账号登录」(`-account` 不渲染)。
`accountLoginHref` 照旧必填(公司网络里要用)。外壳会话的就地重新免登见 [enterprise.md](./enterprise.md) §6.1。

## 测试标识

各组件都收 `testId`(写到 `data-test-id`),子部件为 `${testId}-<部件>`;缺省值如下。外层另有 `data-part`(不随 `testId` 变),供样式与端到端定位整块。

| 组件 | `testId` 缺省 | 子部件 | `data-part` |
| --- | --- | --- | --- |
| `DingTalkH5AuthGate` | `dingtalk-h5-auth` | `-pending`(免登中,骨架 `-pending-skeleton`)、`-failed`(失败面板,其下 `-failed-retry` / `-failed-account`) | `dingtalk-h5-gate`(失败面板为 `dingtalk-h5-failure`) |
| `DingTalkH5LoginLanding` | `dingtalk-h5-login` | `-pending`(骨架 `-pending-skeleton`)、`-outside`(钉钉外提示,账号链接 `-outside-account`)、`-failed`(其下 `-failed-retry` / `-failed-account`) | `dingtalk-h5-landing`(失败面板为 `dingtalk-h5-failure`) |
| `DingTalkH5LoginFailure` | `dingtalk-h5-login-failed` | `-retry`(防循环时不渲染)、`-account` | `dingtalk-h5-failure` |

`renderPending` / `renderFailure` / `renderOutside` 整体替换时,替换内容的测试标识由宿主自己给。

## 401 踢出

令牌被服务端拒绝后,宿主**必须** `clearToken()` + `resetDingTalkH5Session()`(成功的在途结果会一直保留)。身份门的踢出配置用 `dingTalkH5EjectOptions`,它的 `onEject` 总会先 `resetDingTalkH5Session()`,宿主传入的 `onEject` 只是追加(如 `clearToken()`),不会替换 reset:

```ts
const eject = dingTalkH5EjectOptions({
  storageKey: "app-h5-relogin-at", // sessionStorage 键,宿主自取
  h5LoginHref: (next) => `/h5/login?next=${encodeURIComponent(next)}`,
  accountLoginHref: (next) => `/login?next=${encodeURIComponent(next)}`,
});
// shellSession 的 loginHref / onEject 接 eject.loginHref / eject.onEject;宿主的 clearToken() 通过 config.onEject 追加。
// 注意:storageKey 与 ensure 的 reloginStorageKey 必须是两个不同的键。
```

钉钉内第一次 401 回免登页;30 秒内再次 401 说明免登换来的令牌仍被拒,改去账号登录,不会无限循环。

## 在浏览器打开

钉钉 WebView 里 `window.print`、Blob 下载不可靠。签名 PDF、导出文件等用 `openExternalBrowser(signedHttpsUrl)`:钉钉内跳 `dingtalk://dingtalkclient/page/link?url=…&pc_slide=false`:PC 客户端交给系统浏览器;手机端会在钉钉自带的浏览器容器里打开(以真机为准,见 [DINGTALK-DEVICE-CHECKLIST.md](./DINGTALK-DEVICE-CHECKLIST.md) 第 9 项)。钉钉外新开标签页(被拦截时退回当前页跳转)。地址只放行 http(s)(相对地址按当前页补全),`javascript:` / `data:` 等抛 `TypeError`;库不校验域名,也不负责签名。

## 宿主职责

- HTTP:取配置、换令牌、`/me` 探测;后端错误码(`invalid_code`、`not_in_directory`、`inactive`、`rate_limited`、`dingtalk_unavailable`、`h5_app_not_configured` 等)的文案经 `messageOf` 给。
- 令牌存储与过期判断(`currentToken()` 对已过期 JWT 返回 null)、演示模式(不调 `ensure` 即可)。
- 站内跳转地址校验、带语言前缀的路由、H5 页面本身(手机外壳见 [COMPACT.md](./COMPACT.md))。
- **同设备换钉钉账号**:令牌存在 localStorage,按设备共享;切换钉钉账号后未过期的令牌会被沿用。库**不**缺省每次打开都重新免登(换取用户信息按次计费);确有需要的宿主在 `currentToken()` 里比对自己记下的钉钉用户 / 企业标识,对不上就返回 null。
- 单元测试:`vi.mock("@easy-enterprise/ui/dingtalk")` 或给组件传假适配器 + `ensureOptions.isInDingTalk`;不要在测试里加载真实 JSAPI。
