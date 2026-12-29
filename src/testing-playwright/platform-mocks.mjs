/**
 * EasyFrame 平台接口的 Playwright 模拟(`@easy-enterprise/ui/testing/playwright` 的一部分):
 * 宿主 e2e 的壳层启动只依赖 `/auth/me`、`/auth/session`、`/auth/oidc/status`、`/app-settings/general`、
 * `/app-settings/watermark`、`/auth/watermark`、`/notifications` 这几个接口,宿主不再各抄一份。
 *
 *   const mocks = await installEasyFrameMocks(page, {
 *     permissions: ["orders.view"], // 同时生成 me.grants
 *     fallback: async (route, url) => { // 宿主业务接口:默认路由不认的才进来
 *       if (!url.pathname.endsWith("/orders")) return false;
 *       await route.fulfill({ json: [] });
 *       return true; // 处理了就返回 true;extra 同约定,只用来覆盖默认接口
 *     },
 *   });
 *   // …操作页面后断言:
 *   expect(mocks.state.general.titleZh).toBe("新标题");
 *   expect(mocks.requests.some((r) => r.method === "PUT" && r.path === "/app-settings/general")).toBe(true);
 *
 * 只依赖 `page.route` 的结构类型,不 import `@playwright/test`;纯 ES 模块 + 手写 `.d.mts`。
 * 选项:`me` / `permissions` / `general` / `preferences` / `session` / `watermark: { settings, session, resolve }` / `notifications` 调默认接口,
 * `extra` 覆盖默认接口,`fallback` 接宿主业务接口;句柄带 `state` / `requests` / `errors`;`EASYFRAME_MOCK_PATHS` 列出默认处理的接口。
 * 默认值与库的 `DEFAULT_WATERMARK_SETTINGS` 保持一致(这里是纯 .mjs,不能 import TS,改默认值时两处一起改)。
 */

/** 与 `DEFAULT_WATERMARK_SETTINGS`(src/watermark/types.ts,界面全关)同值,不是后端缺省(后端缺省 = `PLATFORM_DEFAULT_WATERMARK_SETTINGS`)。 */
export const MOCK_WATERMARK_DEFAULTS = Object.freeze({
  visibleEnabled: false,
  visibleScope: "all",
  invisibleEnabled: false,
  includeAccount: false,
  includeEmployeeTail: false,
  includeDatetime: false,
  customText: "",
  siteId: 0,
  visibleOpacity: 10,
  visibleFontSize: 16,
  visibleGap: 120,
});

/** 隐水印开启时 `/auth/watermark` 给的 24 位载荷(假数据,不带真实 HMAC;`resolve` 接口的模拟只校验位数)。 */
export const MOCK_PAYLOAD_DIGITS = "123456789012345678901234";

const API_PREFIX = "/api/v1";
const PAYLOAD_DIGITS_LENGTH = 24;

function defaultMe(permissions) {
  return {
    id: "u1",
    name: "Framework Admin",
    email: "admin@example.com",
    avatarUrl: null,
    hasLocalPassword: true,
    permissions,
    securityCapabilities: {
      passwordChange: true,
      totpStatus: true,
      totpEnroll: true,
      totpDisable: true,
      passkeyList: true,
      passkeyRegister: true,
      passkeyDelete: true,
    },
    grants: permissions.map((permissionCode) => ({ permissionCode, dataScope: "ALL" })),
    username: "admin",
    employeeNumber: null,
  };
}

function defaultGeneral() {
  return {
    titleZh: "",
    titleEn: "",
    subtitleZh: "",
    subtitleEn: "",
    footerHtmlZh: "Example · © {year}",
    footerHtmlEn: "Example · © {year}",
    logoDataUrl: null,
    showFooter: true,
  };
}

/** 请求体解析成对象;空体 / 非 JSON 给 `null`(日志与合并都容忍)。 */
function parseBody(request) {
  const raw = request.postData();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** 取 `/api/v1` 之后的路径(宿主可能挂在反向代理前缀下),去掉末尾斜杠。 */
function apiPath(url) {
  const at = url.pathname.indexOf(API_PREFIX);
  const rest = at < 0 ? url.pathname : url.pathname.slice(at + API_PREFIX.length);
  return rest.length > 1 && rest.endsWith("/") ? rest.slice(0, -1) : rest || "/";
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** PUT 体合并进已存的拷贝(只认对象体)。 */
function mergeInto(target, body) {
  if (isPlainObject(body)) Object.assign(target, body);
  return target;
}

function errorBody(code, message) {
  return { detail: { code, message } };
}

function resolveUser(me) {
  return {
    userId: me.id,
    name: me.name,
    username: me.username ?? null,
    employeeNumber: me.employeeNumber ?? null,
    email: me.email ?? null,
    active: true,
  };
}

function defaultResolution(state, now) {
  return {
    valid: true,
    version: 1,
    siteId: state.watermark.siteId,
    siteMatch: true,
    wmId: 1,
    minute: 0,
    time: now,
    user: resolveUser(state.me),
  };
}

/** `/auth/watermark` 的会话:隐水印或明水印开着时带载荷,否则 null(与后端契约一致)。 */
function defaultSession(state, now) {
  const { visibleEnabled, invisibleEnabled, siteId } = state.watermark;
  return {
    wmId: 1,
    siteId,
    serverTime: now,
    minute: 0,
    payloadDigits: visibleEnabled || invisibleEnabled ? MOCK_PAYLOAD_DIGITS : null,
  };
}

function resolveSessionOverride(option, state) {
  if (typeof option === "function") return option(state) ?? {};
  return option ?? {};
}

/** `/auth/session`:默认 `permissionRequestUrl` 为空 + 当前偏好;`session` 选项(对象或函数)浅合并其上。 */
function sessionBody(ctx) {
  return {
    permissionRequestUrl: null,
    preferences: ctx.state.preferences,
    ...resolveSessionOverride(ctx.options.session, ctx.state),
  };
}

/** PUT / PATCH `/auth/preferences`:合并进 `state.preferences`,回显与 `/auth/session` 同形的会话(和后端一致,页面据此对齐)。 */
function preferencesReply(ctx) {
  mergeInto(ctx.state.preferences, ctx.body);
  return { body: sessionBody(ctx) };
}

async function resolveWatermark(ctx) {
  const digits = isPlainObject(ctx.body) && typeof ctx.body.digits === "string" ? ctx.body.digits : "";
  const custom = ctx.options.watermark?.resolve;
  if (custom) {
    const result = await custom(digits, ctx.state);
    return result ? { body: result } : invalidDigits();
  }
  if (!/^\d+$/.test(digits) || digits.length !== PAYLOAD_DIGITS_LENGTH) return invalidDigits();
  return { body: defaultResolution(ctx.state, new Date().toISOString()) };
}

/** PUT 体不得带 `siteId`(站点号只在部署时定,与后端一致回 422)。 */
function putWatermark(ctx) {
  if (isPlainObject(ctx.body) && "siteId" in ctx.body) {
    return { status: 422, body: errorBody("watermark_site_id_immutable", "siteId is set at deploy time") };
  }
  return { body: mergeInto(ctx.state.watermark, ctx.body) };
}

function invalidDigits() {
  return { status: 422, body: errorBody("watermark_digits_invalid", "Invalid watermark digits") };
}

function notificationsPage(option) {
  const items = option?.items ?? [];
  return { items, unreadCount: option?.unreadCount ?? 0, nextCursor: option?.nextCursor ?? null };
}

/** 路由表:键 `METHOD path`(path 为 `/api/v1` 之后),值 `(ctx) => { status?, body } | Promise`。 */
const ROUTES = {
  "GET /auth/me": (ctx) => ({ body: ctx.state.me }),
  "GET /auth/session": (ctx) => ({ body: sessionBody(ctx) }),
  "GET /auth/preferences": (ctx) => ({ body: ctx.state.preferences }),
  "PUT /auth/preferences": (ctx) => preferencesReply(ctx),
  "PATCH /auth/preferences": (ctx) => preferencesReply(ctx),
  "GET /auth/oidc/status": () => ({ body: { enabled: false, authorizePath: "" } }),
  "GET /app-settings/general": (ctx) => ({ body: ctx.state.general }),
  "PUT /app-settings/general": (ctx) => ({ body: mergeInto(ctx.state.general, ctx.body) }),
  "GET /app-settings/watermark": (ctx) => ({ body: ctx.state.watermark }),
  "PUT /app-settings/watermark": (ctx) => putWatermark(ctx),
  "GET /auth/watermark": (ctx) => ({
    body: {
      ...defaultSession(ctx.state, new Date().toISOString()),
      ...resolveSessionOverride(ctx.options.watermark?.session, ctx.state),
    },
  }),
  "POST /app-settings/watermark/resolve": resolveWatermark,
  "GET /notifications": (ctx) => ({ body: notificationsPage(ctx.options.notifications) }),
};

/** 默认路由处理的 `METHOD path` 键(path 不含 `/api/v1`),宿主可据此断言或自己的 fallback 排除。 */
export const EASYFRAME_MOCK_PATHS = Object.freeze(Object.keys(ROUTES));

function createState(options) {
  const me = { ...defaultMe(options.permissions ?? []), ...options.me };
  // grants 跟着最终的 permissions 走(除非 `me.grants` 明确给了),避免权限与授权两份数据对不上。
  if (!options.me?.grants) me.grants = defaultMe(me.permissions).grants;
  return {
    me,
    general: { ...defaultGeneral(), ...options.general },
    watermark: { ...MOCK_WATERMARK_DEFAULTS, ...options.watermark?.settings },
    preferences: { ...options.preferences },
  };
}

async function fulfillJson(route, status, body) {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

/** `extra` / `fallback` 共用的约定:处理了请求就返回 `true`,假值(含不返回)表示不处理、继续往下走。 */
async function handledBy(hook, route, url) {
  if (!hook) return false;
  return (await hook(route, url)) === true;
}

/** 默认路由都不认的请求:交给 `fallback`(处理了返回 `true`),没有 `fallback` 或没处理才回 404 JSON。 */
async function unmatched(options, route, url, key) {
  if (await handledBy(options.fallback, route, url)) return;
  await fulfillJson(route, 404, errorBody("not_found", `No mock for ${key}`));
}

async function dispatch(ctx, route, url, key) {
  if (await handledBy(ctx.options.extra, route, url)) return;
  const handler = ROUTES[key];
  if (!handler) {
    await unmatched(ctx.options, route, url, key);
    return;
  }
  const result = await handler({ ...ctx, url });
  await fulfillJson(route, result.status ?? 200, result.body);
}

/** 钩子 / 自定义 `resolve` 抛错时回 500 JSON 并记入 `errors`,不让请求悬挂到用例超时;路由已被回过包则忽略二次回包的失败。 */
async function failRequest(route, errors, entry, error) {
  const message = error instanceof Error ? error.message : String(error);
  errors.push({ method: entry.method, path: entry.path, message });
  try {
    await fulfillJson(route, 500, errorBody("mock_handler_error", message));
  } catch {
    // 已回过包(如 extra 回包后才抛错):错误已记入 errors,无需再处理。
  }
}

function createHandler(options, state, log) {
  return async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method().toUpperCase();
    const path = apiPath(url);
    const body = parseBody(request);
    const entry = { method, path, search: url.search, body };
    log.requests.push(entry);
    try {
      await dispatch({ state, options, body }, route, url, `${method} ${path}`);
    } catch (error) {
      await failRequest(route, log.errors, entry, error);
    }
  };
}

/**
 * 在 `page` 上装 EasyFrame 平台接口的模拟(`page.route("**\/api/v1/**")`),返回持有状态与请求日志的句柄。
 * 宿主自己的业务接口放 `fallback(route, url)`:默认路由都不认时才执行,不必再排除框架路径;
 * `extra(route, url)` 只用来覆盖默认接口,先于默认路由执行。两者约定相同:处理了请求(自己 `route.fulfill`)就返回 `true`,
 * 返回假值(含不返回)表示不处理、继续往下走;`fallback` 也没处理的未知 `/api/v1/*` 回 404 JSON。
 * 钩子或自定义 `resolve` 抛错时回 500 JSON `detail.code = "mock_handler_error"`,并记入句柄的 `errors`。
 * @param {import("./platform-mocks.d.mts").MockPage} page
 * @param {import("./platform-mocks.d.mts").EasyFrameMockOptions} [options]
 * @returns {Promise<import("./platform-mocks.d.mts").EasyFrameMocks>}
 */
export async function installEasyFrameMocks(page, options = {}) {
  const state = createState(options);
  const log = { requests: [], errors: [] };
  await page.route("**/api/v1/**", createHandler(options, state, log));
  return { state, requests: log.requests, errors: log.errors };
}
