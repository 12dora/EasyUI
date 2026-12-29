/**
 * 宿主接水印的数据口 `WatermarkAdapter`(纯函数,无 React):外壳水印层(`useSiteWatermark` / `SiteWatermark`)、
 * 设置卡片与还原工具共用同一个实例——卡片保存后经 `subscribe` 推给外壳,不用刷新页面。
 *
 * EasyFrame 宿主直接用 `createPlatformWatermarkAdapter(platformRequest)`;演示模式或别的后端自己实现这个接口即可。
 */
import type { WatermarkSession, WatermarkSettings } from "./types";

/**
 * 旧后端(还没有 `visibleScope`)的响应归一:保持「外网强制明水印」的效果。
 * - 明水印关 / 缺省 → 开,范围「仅外网」,带工号末 4 位与日期时间(其余字段照旧);
 * - 明水印开 → 范围「全部」。
 * 响应已带合法的 `visibleScope` 时原样返回同一对象。
 */
export function normalizeLegacyWatermarkSettings(raw: WatermarkSettings): WatermarkSettings {
  const scope: unknown = raw.visibleScope;
  if (scope === "all" || scope === "public") return raw;
  if (raw.visibleEnabled) return { ...raw, visibleScope: "all" };
  return { ...raw, visibleEnabled: true, visibleScope: "public", includeEmployeeTail: true, includeDatetime: true };
}

/** `POST /app-settings/watermark/resolve` 回的账号;`name` 是显示名。 */
export interface WatermarkResolvedUser {
  userId: string;
  name: string;
  username: string | null;
  employeeNumber: string | null;
  email: string | null;
  active: boolean;
}

/** 服务端校验 HMAC 并查账号的结果(EasyFrame `POST /api/v1/app-settings/watermark/resolve`)。 */
export interface WatermarkResolution {
  /** HMAC 通过;20 位或密钥已更换时为 false。 */
  valid: boolean;
  version: number;
  /** 截图里的站点号。 */
  siteId: number;
  /** 截图的站点号与本站一致;false = 截图来自其他站点,此时 `user` 为 null。 */
  siteMatch: boolean;
  wmId: number;
  minute: number;
  /** ISO UTC。 */
  time: string;
  /** 未知 wmId 或站点不符为 null。 */
  user: WatermarkResolvedUser | null;
}

/** PUT 体:`siteId` 只在部署时定,不随设置保存(GET 仍返回);`visibleScope` 随设置一起带上。 */
type SaveBody = Omit<WatermarkSettings, "siteId">;

/** 水印数据口。错误原样抛出(设置卡片经 `readErrorInfo` 读 `detail.code`)。 */
export interface WatermarkAdapter {
  /** 站点水印设置(`GET /app-settings/watermark`)。 */
  loadSettings(): Promise<WatermarkSettings>;
  /** 整份保存(`PUT`,体不含 `siteId`:站点号只在部署时定);成功后把服务端回写的值推给 `subscribe` 的订阅者。 */
  saveSettings(next: WatermarkSettings): Promise<WatermarkSettings>;
  /** 当前会话的水印载荷(`GET /auth/watermark`);`null` = 不挂隐水印(如演示模式)。 */
  loadSession(): Promise<WatermarkSession | null>;
  /** 还原:截图解出的数字串交服务端验签并查账号;不给则设置卡片不显示「还原」。 */
  resolve?(digits: string): Promise<WatermarkResolution>;
  /** 订阅「设置已保存」,返回退订函数。 */
  subscribe(listener: (settings: WatermarkSettings) => void): () => void;
}

/**
 * 宿主的平台请求函数:`path` 已含 `basePath`;`body` 是已序列化的 JSON 字符串(GET 不带 `init`)。
 * 形状与 `fetch` 的 `RequestInit` 子集一致,EasyFrame 宿主的 `platformRequest<T>(path, init?: RequestInit)`
 * 可以原样传入,不用包一层。
 */
export type PlatformRequestFn = <T>(path: string, init?: { method?: string; body?: string }) => Promise<T>;

export interface PlatformWatermarkAdapterOptions {
  /** 接口前缀,缺省 `/api/v1`。 */
  basePath?: string;
}

/**
 * EasyFrame 水印接口的数据口:
 * `GET` / `PUT ${basePath}/app-settings/watermark`、`GET ${basePath}/auth/watermark`、
 * `POST ${basePath}/app-settings/watermark/resolve` `{ digits }`。
 * 响应没有 `visibleScope`(旧后端)时按 `normalizeLegacyWatermarkSettings` 归一,外网明水印不因缺字段而丢。
 * 在模块顶层建一次,外壳与设置页共用同一个实例(订阅表挂在实例上)。
 */
export function createPlatformWatermarkAdapter(request: PlatformRequestFn, options: PlatformWatermarkAdapterOptions = {}): WatermarkAdapter {
  const base = options.basePath ?? "/api/v1";
  const settingsPath = `${base}/app-settings/watermark`;
  const listeners = new Set<(settings: WatermarkSettings) => void>();
  return {
    loadSettings: async () => normalizeLegacyWatermarkSettings(await request<WatermarkSettings>(settingsPath)),
    async saveSettings(next) {
      const { siteId: _deployTime, ...body } = next;
      const saved = normalizeLegacyWatermarkSettings(await request<WatermarkSettings>(settingsPath, { method: "PUT", body: JSON.stringify(body satisfies SaveBody) }));
      // 拷一份再推:订阅者在回调里退订也不影响本轮通知
      for (const listener of [...listeners]) listener(saved);
      return saved;
    },
    loadSession: () => request<WatermarkSession>(`${base}/auth/watermark`),
    resolve: (digits) => request<WatermarkResolution>(`${settingsPath}/resolve`, { method: "POST", body: JSON.stringify({ digits }) }),
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
