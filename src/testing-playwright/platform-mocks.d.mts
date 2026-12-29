/**
 * `installEasyFrameMocks` 的类型声明(实现见 platform-mocks.mjs)。
 * 不依赖 `@playwright/test`:宿主的 Playwright `Page` / `Route` 结构上满足 `MockPage` / `MockRoute` 即可。
 */

/** 模拟需要的 Playwright Request 子集。 */
export interface MockRequest {
  url(): string;
  method(): string;
  postData(): string | null;
}

/** 模拟需要的 Playwright Route 子集;`extra` 认领请求时用 `fulfill` 自己回包。 */
export interface MockRoute {
  request(): MockRequest;
  fulfill(options: { status?: number; contentType?: string; body?: string; json?: unknown; headers?: Record<string, string> }): Promise<void>;
}

/** 模拟需要的 Playwright Page 子集(只用 `route`)。 */
export interface MockPage {
  route(url: string, handler: (route: MockRoute) => Promise<void> | void): Promise<unknown>;
}

/** `/auth/me` 的账号(宿主可加自己的字段)。 */
export interface MockMe {
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  hasLocalPassword: boolean;
  permissions: string[];
  securityCapabilities: Record<string, boolean>;
  grants: Array<{ permissionCode: string; dataScope: string }>;
  username: string | null;
  employeeNumber: string | null;
  [key: string]: unknown;
}

/** `/app-settings/general` 的站点通用设置。 */
export interface MockGeneralSettings {
  titleZh: string;
  titleEn: string;
  subtitleZh: string;
  subtitleEn: string;
  footerHtmlZh: string;
  footerHtmlEn: string;
  logoDataUrl: string | null;
  showFooter: boolean;
  [key: string]: unknown;
}

/** `/app-settings/watermark` 的设置(与库 `WatermarkSettings` 同形,这里不 import TS 类型)。 */
export interface MockWatermarkSettings {
  visibleEnabled: boolean;
  visibleScope: "all" | "public";
  invisibleEnabled: boolean;
  includeAccount: boolean;
  includeEmployeeTail: boolean;
  includeDatetime: boolean;
  customText: string;
  siteId: number;
  visibleOpacity: number;
  visibleFontSize: number;
  visibleGap: number;
}

/** `/auth/watermark` 的会话(与库 `WatermarkSession` 同形)。 */
export interface MockWatermarkSession {
  wmId: number;
  siteId: number;
  serverTime: string;
  minute: number;
  payloadDigits: string | null;
}

/** `POST /app-settings/watermark/resolve` 的结果(与库 `WatermarkResolution` 同形)。 */
export interface MockWatermarkResolution {
  valid: boolean;
  version: number;
  siteId: number;
  /** 截图站点与本站一致;false 时 `user` 为 null。 */
  siteMatch: boolean;
  wmId: number;
  minute: number;
  time: string;
  user: {
    userId: string;
    name: string;
    username: string | null;
    employeeNumber: string | null;
    email: string | null;
    active: boolean;
  } | null;
}

/** 模拟持有的状态:PUT 合并后即时可见,测试里可直接改。 */
export interface EasyFrameMockState {
  me: MockMe;
  general: MockGeneralSettings;
  watermark: MockWatermarkSettings;
  /** `/auth/preferences` 与 `/auth/session.preferences` 共用的账号偏好,默认空对象。 */
  preferences: Record<string, unknown>;
}

/** 请求日志的一条(`extra` 认领的请求也记)。 */
export interface MockRequestLogEntry {
  method: string;
  /** `/api/v1` 之后的路径,如 `/app-settings/general`。 */
  path: string;
  /** 含 `?` 的查询串,没有为空串。 */
  search: string;
  /** JSON 请求体;无体或非 JSON 为 `null`。 */
  body: unknown;
}

export interface MockHandlerError {
  method: string;
  path: string;
  message: string;
}

export interface MockNotificationsPage {
  items?: unknown[];
  unreadCount?: number;
  nextCursor?: string | null;
}

export interface EasyFrameMockOptions {
  /** 覆盖 `/auth/me` 的字段(浅合并在默认账号之上)。 */
  me?: Partial<MockMe>;
  /** `/auth/me` 的 `permissions`,默认空数组;`me.permissions` 优先。 */
  permissions?: string[];
  /** 账号偏好的初始值(`GET /auth/preferences`;`PUT` / `PATCH` 合并并回显会话,`/auth/session` 带回)。 */
  preferences?: Record<string, unknown>;
  /** 覆盖 `/auth/session` 的字段(默认 `{ permissionRequestUrl: null, preferences }`);函数形式按当前状态现算。 */
  session?: Record<string, unknown> | ((state: EasyFrameMockState) => Record<string, unknown>);
  /** 覆盖 `/app-settings/general` 的初始值。 */
  general?: Partial<MockGeneralSettings>;
  watermark?: {
    /** 水印设置的初始值,默认与库的 `DEFAULT_WATERMARK_SETTINGS` 相同。 */
    settings?: Partial<MockWatermarkSettings>;
    /** 覆盖 `/auth/watermark` 的字段;函数形式按当前状态现算。 */
    session?: Partial<MockWatermarkSession> | ((state: EasyFrameMockState) => Partial<MockWatermarkSession>);
    /** 自定义还原:返回结果即 200,返回 `null` / `undefined` 回 422。默认:24 位数字 → 当前账号,否则 422。 */
    resolve?: (digits: string, state: EasyFrameMockState) => MockWatermarkResolution | null | undefined | Promise<MockWatermarkResolution | null | undefined>;
  };
  /** `/notifications` 的页,默认空页。 */
  notifications?: MockNotificationsPage;
  /** 宿主业务接口:默认路由都不认的 `/api/v1/*` 才进来(不必排除框架路径)。处理了(自己 `route.fulfill`)返回 `true`;假值(含不返回)= 没处理,回 404。 */
  fallback?: (route: MockRoute, url: URL) => boolean | void | Promise<boolean | void>;
  /** 只用来覆盖默认接口:先于默认路由执行,返回 `true` 表示已认领(自己 `route.fulfill`)。 */
  extra?: (route: MockRoute, url: URL) => boolean | void | Promise<boolean | void>;
}

export interface EasyFrameMocks {
  state: EasyFrameMockState;
  /** 按到达顺序的请求日志。 */
  requests: MockRequestLogEntry[];
  /** 钩子 / 自定义 `resolve` 抛过的错(该请求已回 500 JSON `detail.code = "mock_handler_error"`)。 */
  errors: MockHandlerError[];
}

/** 默认路由处理的 `METHOD path` 键(path 不含 `/api/v1`,如 `GET /auth/me`)。 */
export const EASYFRAME_MOCK_PATHS: readonly string[];
/** 与库 `DEFAULT_WATERMARK_SETTINGS` 同值的默认水印设置。 */
export const MOCK_WATERMARK_DEFAULTS: Readonly<MockWatermarkSettings>;
/** 隐水印开启时 `/auth/watermark` 给的 24 位假载荷。 */
export const MOCK_PAYLOAD_DIGITS: string;

export function installEasyFrameMocks(page: MockPage, options?: EasyFrameMockOptions): Promise<EasyFrameMocks>;
