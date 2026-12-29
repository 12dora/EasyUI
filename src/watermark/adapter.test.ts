/**
 * 用户风险:宿主接错接口路径或请求体;管理员保存后外壳没换上新设置;保存失败时错误被吞掉(设置卡片读不到 `detail.code`)。
 */
import { describe, expect, it, vi } from "vitest";

import { createPlatformWatermarkAdapter, normalizeLegacyWatermarkSettings, type PlatformRequestFn } from "./adapter";
import { DEFAULT_WATERMARK_SETTINGS } from "./types";

function fakeRequest(reply: (path: string, init?: { method?: string; body?: string }) => unknown) {
  const calls: Array<{ path: string; init?: { method?: string; body?: string } }> = [];
  const request = vi.fn(async (path: string, init?: { method?: string; body?: string }) => {
    calls.push({ path, init });
    return reply(path, init);
  }) as unknown as PlatformRequestFn;
  return { request, calls };
}

describe("createPlatformWatermarkAdapter", () => {
  it("visibleScope 双向映射:GET 原样读回,PUT 体带上它", async () => {
    const stored = { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, visibleScope: "public" as const };
    const { request, calls } = fakeRequest((_path, init) => (init?.body ? { ...JSON.parse(init.body), siteId: 0 } : stored));
    const adapter = createPlatformWatermarkAdapter(request);
    // 响应已带合法 visibleScope:同一对象,不归一
    expect(await adapter.loadSettings()).toBe(stored);
    const saved = await adapter.saveSettings({ ...stored, visibleScope: "all" });
    expect(JSON.parse(calls[1]!.init!.body!)).toMatchObject({ visibleEnabled: true, visibleScope: "all" });
    expect(saved.visibleScope).toBe("all");
  });

  it("旧后端(响应没有 visibleScope):GET 与 PUT 回写都按旧行为归一", async () => {
    const { visibleScope: _scope, ...legacyOff } = DEFAULT_WATERMARK_SETTINGS;
    const legacyOn = { ...legacyOff, visibleEnabled: true, includeAccount: true };
    const { request } = fakeRequest((path, init) => (init ? legacyOn : path.endsWith("/watermark") ? legacyOff : null));
    const adapter = createPlatformWatermarkAdapter(request);
    expect(await adapter.loadSettings()).toMatchObject({ visibleEnabled: true, visibleScope: "public", includeEmployeeTail: true, includeDatetime: true });
    const listener = vi.fn();
    adapter.subscribe(listener);
    const saved = await adapter.saveSettings(DEFAULT_WATERMARK_SETTINGS);
    expect(saved).toMatchObject({ visibleEnabled: true, visibleScope: "all", includeAccount: true, includeEmployeeTail: false });
    expect(listener).toHaveBeenCalledWith(saved);
  });
});

describe("createPlatformWatermarkAdapter — 请求与订阅", () => {
  it("缺省前缀 /api/v1:GET 设置与会话不带 init(宿主在途 GET 去重仍生效)", async () => {
    const { request, calls } = fakeRequest(() => ({}));
    const adapter = createPlatformWatermarkAdapter(request);
    await adapter.loadSettings();
    await adapter.loadSession();
    expect(calls).toEqual([
      { path: "/api/v1/app-settings/watermark", init: undefined },
      { path: "/api/v1/auth/watermark", init: undefined },
    ]);
  });

  it("basePath 可改;PUT 带整份 JSON 但不含 siteId;resolve POST { digits }", async () => {
    const { request, calls } = fakeRequest((_path, init) => (init?.body ? JSON.parse(init.body) : null));
    const adapter = createPlatformWatermarkAdapter(request, { basePath: "/platform" });
    const next = { ...DEFAULT_WATERMARK_SETTINGS, siteId: 3, visibleEnabled: true };
    const { siteId: _site, ...body } = next;
    await adapter.saveSettings(next);
    await adapter.resolve?.("001234567890123456789012");
    expect(calls[0]).toEqual({ path: "/platform/app-settings/watermark", init: { method: "PUT", body: JSON.stringify(body) } });
    expect(JSON.parse(calls[0]!.init!.body!)).not.toHaveProperty("siteId");
    expect(calls[1]).toEqual({
      path: "/platform/app-settings/watermark/resolve",
      init: { method: "POST", body: JSON.stringify({ digits: "001234567890123456789012" }) },
    });
  });

  it("保存成功后把服务端回写的值推给订阅者;退订后不再收到", async () => {
    const server = { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, customText: "服务端裁剪" };
    const { request } = fakeRequest(() => server);
    const adapter = createPlatformWatermarkAdapter(request);
    const first = vi.fn();
    const second = vi.fn();
    const off = adapter.subscribe(first);
    adapter.subscribe(second);
    const saved = await adapter.saveSettings({ ...server, customText: " 服务端裁剪 " });
    expect(saved).toBe(server);
    expect(first).toHaveBeenCalledWith(server);
    expect(second).toHaveBeenCalledWith(server);
    off();
    await adapter.saveSettings(server);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
  });

  it("订阅者在回调里退订不影响本轮其余订阅者", async () => {
    const { request } = fakeRequest(() => DEFAULT_WATERMARK_SETTINGS);
    const adapter = createPlatformWatermarkAdapter(request);
    const later = vi.fn();
    const off = adapter.subscribe(() => off());
    adapter.subscribe(later);
    await adapter.saveSettings(DEFAULT_WATERMARK_SETTINGS);
    expect(later).toHaveBeenCalledTimes(1);
  });

  it("保存失败:错误原样抛出,不通知订阅者", async () => {
    const error = Object.assign(new Error("Request failed"), { status: 422, detail: { code: "WATERMARK_ENVELOPE_KEY_REQUIRED" } });
    const request = (async () => {
      throw error;
    }) as PlatformRequestFn;
    const adapter = createPlatformWatermarkAdapter(request);
    const listener = vi.fn();
    adapter.subscribe(listener);
    await expect(adapter.saveSettings(DEFAULT_WATERMARK_SETTINGS)).rejects.toBe(error);
    expect(listener).not.toHaveBeenCalled();
  });

  it("宿主的 platformRequest(path, init?: RequestInit, options?) 原样可传(类型层)", () => {
    const platformRequest = async <T,>(_path: string, _init: RequestInit = {}, _options: { timeoutMs?: number } = {}): Promise<T> => ({}) as T;
    expect(typeof createPlatformWatermarkAdapter(platformRequest).loadSettings).toBe("function");
  });
});

describe("normalizeLegacyWatermarkSettings", () => {
  const { visibleScope: _scope, ...legacy } = DEFAULT_WATERMARK_SETTINGS;
  const raw = (patch: Record<string, unknown>) => ({ ...legacy, ...patch }) as unknown as typeof DEFAULT_WATERMARK_SETTINGS;

  it("明水印关或缺省:开 + 仅外网 + 工号末 4 位 + 日期时间,其余字段保留", () => {
    const off = normalizeLegacyWatermarkSettings(raw({ includeAccount: true, customText: "内部资料", visibleOpacity: 9, visibleFontSize: 20, visibleGap: 320, invisibleEnabled: true }));
    expect(off).toEqual({
      ...DEFAULT_WATERMARK_SETTINGS,
      visibleEnabled: true,
      visibleScope: "public",
      includeEmployeeTail: true,
      includeDatetime: true,
      includeAccount: true,
      customText: "内部资料",
      visibleOpacity: 9,
      visibleFontSize: 20,
      visibleGap: 320,
      invisibleEnabled: true,
    });
    const { visibleEnabled: _enabled, ...missing } = legacy;
    expect(normalizeLegacyWatermarkSettings(missing as never)).toMatchObject({ visibleEnabled: true, visibleScope: "public" });
  });

  it("明水印开:范围「全部」,其余照旧(不加工号 / 日期时间)", () => {
    expect(normalizeLegacyWatermarkSettings(raw({ visibleEnabled: true }))).toEqual({ ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, visibleScope: "all" });
  });

  it("visibleScope 不合法按缺省处理;合法值原样返回同一对象", () => {
    expect(normalizeLegacyWatermarkSettings(raw({ visibleEnabled: true, visibleScope: "intranet" }))).toMatchObject({ visibleScope: "all" });
    const ok = { ...DEFAULT_WATERMARK_SETTINGS, visibleScope: "public" as const };
    expect(normalizeLegacyWatermarkSettings(ok)).toBe(ok);
  });
});
