/**
 * 水印的数据形状(纯类型,服务端也可 import),与 EasyFrame 接口一一对应:
 * - `WatermarkSettings` = `GET/PUT /api/v1/app-settings/watermark`;
 * - `WatermarkSession` = `GET /api/v1/auth/watermark`;
 * - `WatermarkIdentity` 取自 `/auth/me`(`name` / `username` / `employeeNumber`)。
 */

/** 明水印的显示范围:`all` = 全部网络区域;`public` = 仅外网(`PublicZoneProvider zone="public"`)。 */
export type WatermarkVisibleScope = "all" | "public";

/** 站点水印设置(管理员在「外观」页改)。 */
export interface WatermarkSettings {
  /** 明水印:页面上看得见的姓名水印。 */
  visibleEnabled: boolean;
  /** 明水印的显示范围(仅 `visibleEnabled` 时有意义);`scopedWatermarkSettings` 按它与当前网络区域收口。 */
  visibleScope: WatermarkVisibleScope;
  /** 隐水印:肉眼不可见,截图 / 拍屏后可由管理员还原。 */
  invisibleEnabled: boolean;
  /** 加一行账号。 */
  includeAccount: boolean;
  /** 加一行工号末 4 位。 */
  includeEmployeeTail: boolean;
  /** 加一行日期时间(按业务时区,每分钟更新)。 */
  includeDatetime: boolean;
  /** 自定义一行(≤80 字,纯文本;空串 = 不加)。 */
  customText: string;
  /** 站点号 0–63,由部署决定;PUT 时原样带回即可。 */
  siteId: number;
  /** 明水印深浅:透明度百分比(整数,见 `WATERMARK_VISIBLE_LIMITS.opacity`);深色主题按 ×0.8 画,打印一律按此值。 */
  visibleOpacity: number;
  /** 明水印字号(CSS px,整数,见 `WATERMARK_VISIBLE_LIMITS.fontSize`)。 */
  visibleFontSize: number;
  /** 明水印块间距(CSS px,见 `WATERMARK_VISIBLE_LIMITS.gap`);界面上叫「密度」,间距越小越密。 */
  visibleGap: number;
}

/** 明水印三项样式的取值范围(与服务端校验一致;前端越界时就近夹回)。 */
export const WATERMARK_VISIBLE_LIMITS = {
  opacity: { min: 4, max: 30, step: 1 },
  fontSize: { min: 12, max: 32, step: 1 },
  gap: { min: 40, max: 320, step: 8 },
} as const;

/** 当前用户在水印里露出的身份。 */
export interface WatermarkIdentity {
  /** 显示名,始终是第一行。 */
  name: string;
  /** 登录账号;`includeAccount` 时加一行。 */
  username?: string | null;
  /** 工号;`includeEmployeeTail` 时加一行末 4 位。 */
  employeeNumber?: string | null;
}

/** 会话水印载荷(`GET /auth/watermark`),每分钟重取一次。 */
export interface WatermarkSession {
  wmId: number;
  siteId: number;
  /** 服务端当前时刻(ISO UTC);用来算客户端时钟偏差,日期时间行与整分刷新都按它走。 */
  serverTime: string;
  /** 自 2026-01-01 UTC 起的分钟数。 */
  minute: number;
  /** 24 位载荷数字(含服务端 HMAC);两种水印都关、或隐水印不可用时为 `null`。 */
  payloadDigits: string | null;
}

/** 外壳 / 打印页挂水印用的一组输入(宿主取数后传入;外壳自己不发请求)。 */
export interface WatermarkBinding {
  settings: WatermarkSettings;
  identity: WatermarkIdentity;
  /** 会话载荷;还没取到时给 `null`(隐水印不挂)。 */
  session: WatermarkSession | null;
  /** 每分钟整点(按服务端时间)过后调用:宿主重取 `GET /auth/watermark` 并传入新的 `session`。 */
  onNeedSession?: () => void;
  /** 水印层(明 / 隐)被删除 / 隐藏后被看门狗恢复时调用(可上报审计);`reason` 见 `WatermarkTamperReason`。 */
  onTamper?: (reason: WatermarkTamperReason) => void;
  /** 水印层挂不上时调用(可上报);与 `onTamper` 区分。见 `WatermarkLayerError`。 */
  onLayerError?: (error: WatermarkLayerError) => void;
}

/** 看门狗发现的篡改类型:层被移除 / 被隐藏。 */
export type WatermarkTamperReason = "removed" | "hidden";

/**
 * 水印层挂不上(与篡改无关)。
 * - 隐水印(`layer` 缺省):`load` 分包取不到、`unsupported` 浏览器缺 canvas / mix-blend-mode、`render` 绘制失败(含换 DPR 重绘);
 *   层缺失期间不重试,下次输入变化时重新挂。
 * - 明水印(`layer: "visible"`):只有 `load`——antd 部分分包在挂着期间退避重试用尽后报一次;此时打印被拦下,包裹层给出「重试」。
 */
export interface WatermarkLayerError {
  code: "load" | "unsupported" | "render";
  /** `visible` = 明水印;缺省 = 隐水印。 */
  layer?: "visible";
  cause?: unknown;
}

/** 设置缺省值(两种水印都关、只有姓名;明水印 10%、16px、间距 120px;范围「全部」)。读取中 / 读取失败的内网外壳用它。 */
export const DEFAULT_WATERMARK_SETTINGS: WatermarkSettings = {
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
};

/** 自定义行的长度上限(与服务端校验一致)。 */
export const WATERMARK_CUSTOM_TEXT_MAX = 80;

/**
 * 平台缺省(后端没有已存设置时的值):明水印开、仅外网、带工号末 4 位与日期时间,其余同 `DEFAULT_WATERMARK_SETTINGS`。
 * 即「外网强制明水印」的等效设置;外网读取期间 / 读取失败时 `SiteWatermark` 用它兜底。
 */
export const PLATFORM_DEFAULT_WATERMARK_SETTINGS: WatermarkSettings = {
  ...DEFAULT_WATERMARK_SETTINGS,
  visibleEnabled: true,
  visibleScope: "public",
  includeEmployeeTail: true,
  includeDatetime: true,
};
