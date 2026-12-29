/**
 * EasyAuth 外壳会话的公共类型。
 *
 * 宿主各自的 `ShellIdentity` 字段不同(权限集合、安全能力、应用访问状态……),库只认会话流程
 * 真正要读的几项:账号 id(换人判定)、强制改密、权限申请地址与两份账户偏好(随 `/auth/session` 到)。
 * 其余字段原样透传,宿主的身份类型满足这几项即可直接使用。
 */

import type { UserAppearancePreference } from "../../appearance/types";
import type { DingTalkH5AuthAdapter, EnsureDingTalkH5SessionOptions } from "../../dingtalk/session";
import type { RowSpacing } from "../../row-spacing";
import type { TableDensity } from "../../table/table-density";
import type { EnterpriseIdentityLabels } from "../identity-label";
import type { EnterpriseNotification } from "../models";
import type { EnterpriseShellSessionLabels } from "./session-labels";

/**
 * 账户偏好:表格行高与表单行距,以及个人外观(主题 / 强调色 / 明暗)。
 * 外观三项可省略(老后端不返回、宿主快照里没有),缺省都按 `"site"`(跟随全站)处理。
 */
export interface EnterpriseAccountPreferences {
  tableDensity: TableDensity;
  rowSpacing: RowSpacing;
  /** 个人主题预设;`"site"` = 跟随全站。缺省 `"site"`。 */
  theme?: UserAppearancePreference["theme"];
  /** 个人强调色;`"site"` = 跟随全站,`null` = 预设自带的强调色。缺省 `"site"`。 */
  accent?: UserAppearancePreference["accent"];
  /** 个人明暗模式;`"site"` = 跟随全站。缺省 `"site"`。 */
  colorScheme?: UserAppearancePreference["colorScheme"];
  /** 「万/亿换算显示」(`<Money readable>`);老后端不返回时省略 —— 功能保持开、设置页不画开关。 */
  amountScale?: boolean;
  /** 「重量换算显示」(`<Quantity weight readable>` / 数量列);与 `amountScale` 各存各的,老后端不返回时同样省略。 */
  weightScale?: boolean;
}

export type EnterpriseAccountPreferenceKey = keyof EnterpriseAccountPreferences;

/** `/auth/session` 的权威答复:权限申请地址(未配置为 null)+ 账户偏好。 */
export interface EnterpriseShellSessionSettled extends EnterpriseAccountPreferences {
  permissionRequestUrl: string | null;
}

/** 会话流程要求宿主身份具备的字段。 */
export interface EnterpriseShellSessionIdentity extends EnterpriseShellSessionSettled {
  /** 账号主键:变了就是换人(清缓存、重画)。 */
  accountId: string;
  /** 强制改密:为真时外壳只放行改密页,且该身份不落快照。 */
  mustChangePassword: boolean;
}

/** 两段式身份加载:`/auth/me` 先到即可用,`/auth/session` 随后补齐(失败 / 超时也须 resolve 为缺省值)。 */
export interface EnterpriseShellIdentityLoad<I extends EnterpriseShellSessionIdentity> {
  readonly identity: I;
  readonly session: Promise<EnterpriseShellSessionSettled>;
}

export interface EnterpriseShellIdentityLoadContext<U> {
  /** `/auth/me` 既无姓名也无邮箱时的品牌兜底名。 */
  fallbackName: string;
  /** 身份行文案;见 `resolveEnterpriseIdentityLabel`。 */
  identityLabels: EnterpriseIdentityLabels;
  /** 调用方已持有的一次性 `/auth/me` 答复(如钉钉 H5 会话门刚校验过);没有为 null。 */
  prefetched: U | null;
}

/** 分页通知的一页:未读总数是服务端权威值,与本页条数无关。 */
export interface EnterpriseShellNotificationPage {
  items: EnterpriseNotification[];
  unreadCount: number;
  /** 下一页游标;没有更多为 null。 */
  nextCursor: string | null;
}

export interface EnterpriseShellNotificationsAdapter {
  /** 未读通知(按时间倒序)。给了 `loadPage` 时不再调用。刷新 / 换账号 / 卸载时 `signal` 中止,宿主可直接交给 `fetch`。 */
  load: (context: { signal: AbortSignal }) => Promise<EnterpriseNotification[]>;
  /** 分页取未读通知(`cursor` 为 null 取第一页);给了就以它为准,角标用其 `unreadCount`。`signal` 同 `load`。 */
  loadPage?: (cursor: string | null, context: { signal: AbortSignal }) => Promise<EnterpriseShellNotificationPage>;
  /** 只取未读总数(冷启动角标,比整页便宜);不给则等第一页。换账号 / 卸载时 `signal` 中止。 */
  unreadCount?: (context: { signal: AbortSignal }) => Promise<number>;
  /** 把一条标为已读(点击深链时调用);不给则点击深链不改动通知状态。 */
  markRead?: (id: string) => Promise<unknown>;
  dismiss: (id: string) => Promise<unknown>;
  dismissAll: () => Promise<unknown>;
}

/**
 * 通知已读事件:通知页等顶栏之外的地方标了已读,经 `session.publishNotificationRead` 告诉顶栏铃铛。
 * `start` 先乐观移除并减角标;`failure` 撤回并重拉;`success` 落定(缺省)。
 * 通常不必手发:单条用 `session.markNotificationRead`,全部用 `session.markAllNotificationsRead`,两者自带前后事件。
 */
export interface EnterpriseShellNotificationReadEvent {
  /** 被标已读的条目;批量时可省略,只给 `count`(只减角标,列表等下次拉取 —— 部分批量请逐条发带 `id` 的事件)。 */
  id?: string;
  /** 减去的未读数;缺省 1。 */
  count?: number;
  /** 全部已读:铃铛清空列表、角标归零(与铃铛自己的「全部已读」同效);此时忽略 `id` / `count`。 */
  all?: boolean;
  phase?: "start" | "success" | "failure";
  /** 发生时的账号;给了且与铃铛当前账号不符则忽略。 */
  accountKey?: string;
}

/** 通知中心的一类请求:列表(含加载更多)、角标、忽略一条、全部已读、点开标已读。 */
export type EnterpriseShellNotificationAction = "page" | "unread" | "dismiss" | "dismissAll" | "markRead";

export interface EnterpriseShellNotificationErrorContext {
  action: EnterpriseShellNotificationAction;
  cause: unknown;
}

/**
 * `useShellNotifications` 的第 4 个参数(可省略)。失败缺省按界面语言出 toast:角标 `unread` 为警告(固定 id
 * `shell-session-notifications-unread`,重复只出一张,下次取到角标时收起);忽略 / 点开标已读 / 铃铛自己发起的全部已读
 * 为一次性错误提示;列表 `page`(含加载更多)不弹 —— 铃铛下拉里已有行内错误。换了账号、登出 / 被踢出、关了权限
 * 或卸载之后才回来的结果一律丢弃。
 */
export interface EnterpriseShellNotificationsOptions {
  /** 界面语言,决定缺省文案;缺省取 `useShellIdentity` 最近用的 `locale`(还没有时 zh-CN)。 */
  locale?: string;
  /** 通知提示文案逐键覆盖(优先于会话选项的 `labels`);某键给 `""` 则该类失败不出 toast。 */
  labels?: Partial<EnterpriseShellSessionLabels>;
  /** 每次失败都调用(日志 / 上报);不取代缺省 toast —— 要宿主自己提示时把对应文案设为 `""`。 */
  onNotificationError?: (context: EnterpriseShellNotificationErrorContext) => void;
}

/** 宿主接入点:只放取数与凭据动作,路由走 `EasyRouterProvider`。 */
export interface EnterpriseShellSessionAdapter<I extends EnterpriseShellSessionIdentity, U = unknown> {
  /** 发起一次身份加载(`/auth/me` 与 `/auth/session` 同时出发,只等前者)。 */
  loadIdentity: (context: EnterpriseShellIdentityLoadContext<U>) => Promise<EnterpriseShellIdentityLoad<I>>;
  /**
   * 只取 `/auth/session`(失败 / 超时也须 resolve 为缺省值)。服务端预取的身份仍在有效期内、首屏跳过
   * `/auth/me` 时用它补齐申请地址与偏好;不给则在空闲时补一次完整加载。
   */
  loadSession?: () => Promise<EnterpriseShellSessionSettled>;
  /** 显式结束本地会话(清凭据)。身份快照由会话自己清,宿主不必重复。 */
  endLocalSession: () => void;
  /** 快照反序列化:任一关键字段不合约即返回 null(整份作废,绝不拼半个身份)。 */
  parseSnapshot: (raw: unknown) => I | null;
  /** 快照序列化;缺省把 `Set` 字段转成数组。 */
  serializeSnapshot?: (identity: I) => unknown;
  /** 通知中心;不给则 `useShellNotifications` 恒为 undefined。 */
  notifications?: EnterpriseShellNotificationsAdapter;
}

/** 服务端预取的身份(如 Next.js 服务端组件转发 cookie 调过 `/auth/me`)与它被确认的时刻。 */
export interface EnterpriseShellInitialIdentity<I> {
  identity: I;
  /** 服务端确认身份的时刻(epoch 毫秒);在 `revalidateAfterMs` 之内首屏不再重取。 */
  validatedAt: number;
}

/**
 * 被踢回登录页的原因:`auth` = 凭据失效(401 / 平台失效事件);`unavailable` = 认证服务不可达且显式
 * `keepIdentityOnTransportError: false`,或宿主 `session.signOut("unavailable")`。缺省设置下不可达从不踢出
 * (冷启动没有身份时也不踢,改为 `useShellIdentity().unavailable`)。
 */
export type EnterpriseShellEjectReason = "auth" | "unavailable";

export interface EnterpriseShellAuthFailureContext {
  cause: unknown;
  /** 当前画着的账号;身份未知为 null。 */
  accountId: string | null;
}

/** 会话重置的原因:换了账号,或会话结束(登出 / 改密成功 / 被踢回登录页)。 */
export type EnterpriseShellResetReason = "account-switch" | "session-cleared";

/** 别的标签页改了凭据时怎么办:`any` = 换人或登出都整页重载;`account-switch` = 只在换成另一个非空凭据时重载。 */
export type EnterpriseCredentialChangePolicy = "any" | "account-switch" | "ignore";

/**
 * 外网模式(EasyFrame `public_zone` 守卫)的会话处理;见 `docs/enterprise.md` §6.1。
 * 身份加载与平台层 401 事件遇到外网拒绝码时:
 * - 403 `remote_access_denied` / `public_zone_blocked` → `useShellIdentity().publicZone`(外网状态页),不按「连不上服务器」;
 * - 401 `public_login_required` / `public_session_expired` 钉钉外 → `publicZone`(「请在钉钉中打开」);钉钉内且给了 `dingTalk` → 丢掉令牌、就地重新免登一次再复查
 *   (`reloginGuardMs` 内不重复);其余情形照常按凭据失效处理(`onAuthFailure` / 踢回登录页)。
 */
export interface EnterpriseShellPublicZoneOptions {
  /** 钉钉内就地重新免登用的适配器与选项(同 `ensureDingTalkH5Session`);不给则钉钉内照常踢回登录页(宿主的 `dingTalkH5EjectOptions` 接手)。 */
  dingTalk?: { adapter: DingTalkH5AuthAdapter; ensureOptions?: EnsureDingTalkH5SessionOptions };
  /** 判断是否在钉钉内;缺省 `isInDingTalk()`(按 UA)。 */
  isInDingTalk?: () => boolean;
  /** 防循环窗口(毫秒):窗口内已就地重新免登过一次又被拒,不再重试,照常按凭据失效处理。缺省 30 000。 */
  reloginGuardMs?: number;
}

export interface EnterpriseShellSessionOptions {
  /** 本标签页身份快照的 sessionStorage 键,如 `app.shell.identity`。 */
  storageKey: string;
  /** 快照结构版本;身份结构变了就加一,旧快照整份丢弃。缺省 1。 */
  storageVersion?: number;
  /** 被踢回登录页的地址;缺省 `localeHref(locale, "/login?next=<当前路径>")`。`next` 是 `pathname` + `location.search`(不含 hash)。 */
  loginHref?: (context: { locale: string; next: string }) => string;
  /** 强制改密页路径(不含语言段);缺省 `/app/settings/security/password`。 */
  passwordPath?: string;
  /** 平台层 401 后派发的 window 事件名;收到即踢回登录页(并清零复查节流)。 */
  authInvalidatedEvent?: string;
  /** 存放凭据的 localStorage 键;别的标签页改动它时按 `credentialChange` 处理。不给则不监听。 */
  credentialStorageKey?: string;
  /** 缺省 `any`。 */
  credentialChange?: EnterpriseCredentialChangePolicy;
  /**
   * 例行复查(导航后 / 回到窗口)的最小间隔,毫秒;0 = 每次导航都复查。缺省 60 000:
   * 权限、账号变化(以及服务端改动的偏好)最多晚这么久才显示;凭据失效不受节流(平台层 401 立即踢出)。
   */
  recheckIntervalMs?: number;
  /** 窗口回到前台且已过复查间隔时立即复查。缺省 true。 */
  recheckOnFocus?: boolean;
  /** 空闲调度的最晚期限,毫秒;缺省 1200。 */
  idleTimeoutMs?: number;
  /** 每次发起身份加载前调用(如演示模式缺令牌时先写入演示令牌)。 */
  beforeLoad?: () => void;
  /**
   * 服务端预取身份的有效期,毫秒:`initialIdentity.validatedAt` 之后这段时间内首屏不重取 `/auth/me`;
   * 给了 `adapter.loadSession` 时回到窗口与导航也推到期满后才复查(否则空闲时补一次完整加载)。
   * 缺省等于 `recheckIntervalMs`。时间戳在未来(时钟不一致)视为未确认。
   */
  revalidateAfterMs?: number;
  /** 踢回登录页前调用(如钉钉 H5 忘掉已完成的静默登录;按 `reason` 给出不同提示)。 */
  onEject?: (context: { reason: EnterpriseShellEjectReason }) => void;
  /**
   * 身份加载失败是不是凭据失效(而不是网络 / 5xx)。缺省:错误对象的 `status` 为 401 才算。
   * 判为凭据失效的走 `onAuthFailure`(不给则踢回登录页);其余一律按「不可达」处理 —— 屏幕上已有身份时
   * 按 `keepIdentityOnTransportError`(缺省开)保留,没有身份时停在冷启动不可达整页,包括 403、答复不是 JSON、
   * 被重定向到 HTML 页之类的永久性失败。这类情形若应当踢出,在这里把它们也判为凭据失效。
   */
  isAuthError?: (cause: unknown) => boolean;
  /**
   * 凭据失效(401 或 `authInvalidatedEvent`)时、踢出之前调用,如静默 IdP 复查。
   * 返回 / resolve 为 true 表示宿主已接手(续上令牌、换人重载……),本次不踢;其余情况照常踢回登录页。
   * 同一时刻只跑一次:在途期间的再次失效并入这一次。`useShellIdentity` 的同名参数优先;`session.signOut` 不经过它。
   */
  onAuthFailure?: (context: EnterpriseShellAuthFailureContext) => boolean | void | Promise<boolean | void>;
  /**
   * 认证服务不可达(非凭据失效)时不踢出、不动凭据。屏幕上已有身份时保留身份,并按界面语言提示一次
   * 「连不上服务器」(同 id 去重,恢复后自动收起;文案见 `labels.serverUnreachable`,给 `""` 不提示);
   * 没有身份可保留(冷启动、快照过期、换到没有快照的语言)时 `useShellIdentity` 返回 `unavailable`,
   * 外壳画「连不上服务器」整页等重试。
   * 缺省 true:一次网络抖动 / 后端重启不再把人踢回登录页、删掉凭据、丢掉未保存的草稿。
   * 凭据失效的判定见 `isAuthError`。传 false:不可达一律按 `unavailable` 踢出(清快照、`endLocalSession`、跳登录页),
   * 只给明确要「连不上就结束会话」的宿主。
   */
  keepIdentityOnTransportError?: boolean;
  /**
   * 认证服务不可达时调用(日志、额外提示);`kept` = 屏幕上的身份被保留(冷启动不可达时为 false,但同样不踢出)。
   * 库自己的提示 / 整页照常显示。`useShellIdentity` 的同名参数优先。
   */
  onTransportError?: (context: { cause: unknown; kept: boolean }) => void;
  /** 不可达(保留身份或冷启动不可达)之后的第一次成功加载时调用(库的不可达提示此时已收起)。`useShellIdentity` 的同名参数优先。 */
  onTransportRecovered?: () => void;
  /**
   * 会话提示文案逐键覆盖(缺省按 `useShellIdentity` / `useShellNotifications` 的 `locale` 取 `SHELL_SESSION_LABEL_CATALOG`);
   * 两个钩子各自的同名参数优先。
   */
  labels?: Partial<EnterpriseShellSessionLabels>;
  /** 换了账号时调用;缺省清空 `useAsyncData` 缓存并让在挂页面重取。按账号分区的其它缓存用 `session.registerReset` 登记。 */
  onAccountSwitch?: () => void;
  /** 会话结束(清快照)时调用;缺省清空 `useAsyncData` 缓存且不重取。 */
  onSessionCleared?: () => void;
  /**
   * 外网模式(opt-in):`true` 或选项对象即开启,见 `EnterpriseShellPublicZoneOptions`。不给(缺省)时外网拒绝码与其它错误一视同仁,
   * 行为与以前完全相同。
   */
  publicZone?: boolean | EnterpriseShellPublicZoneOptions;
}

/**
 * 会话的失败钩子:`createEnterpriseShellSession` 的选项给缺省,`useShellIdentity` 的同名参数逐个覆盖
 * (每次失败时现读,可用组件状态与界面语言)。
 */
export type EnterpriseShellFailureHooks = Pick<EnterpriseShellSessionOptions, "onAuthFailure" | "onTransportError" | "onTransportRecovered">;
