/**
 * 用户风险:宿主 e2e 用 `installEasyFrameMocks` 替换自抄的平台接口模拟——默认值漂移(水印新字段缺失)、
 * PUT 不合并 / 不回显、还原接口不校验位数、`extra` 抢不到请求、未知接口静默 200,都会让宿主用例假绿或假红。
 * 这里用只实现 `page.route` 的假 Page,把请求直接喂给登记的处理函数。
 */
import { describe, expect, it } from "vitest";

import { DEFAULT_WATERMARK_SETTINGS } from "../watermark/types";
import {
  EASYFRAME_MOCK_PATHS,
  MOCK_PAYLOAD_DIGITS,
  MOCK_WATERMARK_DEFAULTS,
  installEasyFrameMocks,
  type EasyFrameMockOptions,
  type MockPage,
  type MockRoute,
} from "./index.mjs";

interface Reply {
  status: number;
  body: unknown;
}

interface Harness {
  page: MockPage;
  patterns: string[];
  /** 发一个请求给登记的处理函数,返回 fulfill 的状态与解析后的 JSON。 */
  call(method: string, path: string, body?: unknown): Promise<Reply>;
}

function harness(): Harness {
  const patterns: string[] = [];
  let handler: ((route: MockRoute) => Promise<void> | void) | undefined;
  const page: MockPage = {
    route: async (pattern, fn) => {
      patterns.push(pattern);
      handler = fn;
    },
  };
  return {
    page,
    patterns,
    async call(method, path, body) {
      let reply: Reply | undefined;
      const route: MockRoute = {
        request: () => ({
          url: () => `http://localhost:3000${path}`,
          method: () => method,
          postData: () => (body === undefined ? null : JSON.stringify(body)),
        }),
        fulfill: async (options) => {
          const text = options.body ?? JSON.stringify(options.json);
          reply = { status: options.status ?? 200, body: JSON.parse(text) };
        },
      };
      await handler?.(route);
      if (!reply) throw new Error(`no reply for ${method} ${path}`);
      return reply;
    },
  };
}

async function install(options?: EasyFrameMockOptions) {
  const h = harness();
  const mocks = await installEasyFrameMocks(h.page, options);
  return { ...h, mocks };
}

describe("installEasyFrameMocks defaults", () => {
  it("routes everything under /api/v1 through one handler", async () => {
    const { patterns } = await install();
    expect(patterns).toEqual(["**/api/v1/**"]);
  });

  it("serves /auth/me with username, employeeNumber and the permissions option", async () => {
    const { call } = await install({ permissions: ["orders.view"], me: { name: "Alice" } });
    const { status, body } = await call("GET", "/api/v1/auth/me");
    expect(status).toBe(200);
    expect(body).toMatchObject({
      id: "u1",
      name: "Alice",
      username: "admin",
      employeeNumber: null,
      permissions: ["orders.view"],
    });
  });

  it("serves session, oidc status and an empty notifications page", async () => {
    const { call } = await install();
    expect((await call("GET", "/api/v1/auth/session")).body).toEqual({ permissionRequestUrl: null, preferences: {} });
    expect((await call("GET", "/api/v1/auth/oidc/status")).body).toMatchObject({ enabled: false });
    expect((await call("GET", "/api/v1/notifications?limit=20")).body).toEqual({ items: [], unreadCount: 0, nextCursor: null });
  });

  it("keeps the watermark defaults equal to the library DEFAULT_WATERMARK_SETTINGS (incl. the three visible-style fields)", async () => {
    const { call } = await install();
    const { body } = await call("GET", "/api/v1/app-settings/watermark");
    expect(body).toEqual({ ...DEFAULT_WATERMARK_SETTINGS });
    expect(MOCK_WATERMARK_DEFAULTS).toEqual({ ...DEFAULT_WATERMARK_SETTINGS });
  });
});

describe("settings PUT", () => {
  it("merges a general PUT into the stored copy and echoes it", async () => {
    const { call, mocks } = await install({ general: { titleZh: "旧标题" } });
    const { body } = await call("PUT", "/api/v1/app-settings/general", { titleEn: "New", showFooter: false });
    expect(body).toMatchObject({ titleZh: "旧标题", titleEn: "New", showFooter: false });
    expect(mocks.state.general.titleEn).toBe("New");
    expect((await call("GET", "/api/v1/app-settings/general")).body).toMatchObject({ titleEn: "New" });
  });

  it("merges a watermark PUT and later GET / session reflect it", async () => {
    const { call, mocks } = await install();
    const { body } = await call("PUT", "/api/v1/app-settings/watermark", { visibleEnabled: true, visibleScope: "public", visibleGap: 160 });
    expect(body).toMatchObject({ visibleEnabled: true, visibleScope: "public", visibleGap: 160, visibleOpacity: 10 });
    expect(mocks.state.watermark.visibleGap).toBe(160);
    const session = (await call("GET", "/api/v1/auth/watermark")).body as { payloadDigits: string | null };
    expect(session.payloadDigits).toBe(MOCK_PAYLOAD_DIGITS);
  });

  it("rejects a watermark PUT that carries siteId with 422 and leaves the state alone", async () => {
    const { call, mocks } = await install();
    const rejected = await call("PUT", "/api/v1/app-settings/watermark", { visibleEnabled: true, siteId: 9 });
    expect(rejected.status).toBe(422);
    expect(rejected.body).toMatchObject({ detail: { code: "watermark_site_id_immutable" } });
    expect(mocks.state.watermark.visibleEnabled).toBe(false);
    expect(mocks.state.watermark.siteId).toBe(0);
  });
});

describe("watermark session and resolve", () => {
  it("gives a null payload while both watermarks are off, and honours session overrides", async () => {
    const off = await install();
    expect(await off.call("GET", "/api/v1/auth/watermark")).toMatchObject({ body: { wmId: 1, siteId: 0, payloadDigits: null } });
    const custom = await install({ watermark: { settings: { siteId: 7 }, session: (state) => ({ minute: state.watermark.siteId }) } });
    expect((await custom.call("GET", "/api/v1/auth/watermark")).body).toMatchObject({ siteId: 7, minute: 7 });
  });

  it("resolves a 24-digit payload to the current account and rejects other lengths with 422", async () => {
    const { call } = await install();
    const ok = await call("POST", "/api/v1/app-settings/watermark/resolve", { digits: MOCK_PAYLOAD_DIGITS });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ valid: true, siteMatch: true, user: { userId: "u1", username: "admin", active: true } });
    for (const digits of ["12345678901234567890", "abc", ""]) {
      const bad = await call("POST", "/api/v1/app-settings/watermark/resolve", { digits });
      expect(bad.status).toBe(422);
      expect(bad.body).toMatchObject({ detail: { code: "watermark_digits_invalid" } });
    }
  });

  it("lets a custom resolve decide, null meaning 422", async () => {
    const { call } = await install({
      watermark: { resolve: (digits) => (digits === "1" ? { valid: false, version: 1, siteId: 0, siteMatch: true, wmId: 0, minute: 0, time: "t", user: null } : null) },
    });
    expect((await call("POST", "/api/v1/app-settings/watermark/resolve", { digits: "1" })).body).toMatchObject({ valid: false, user: null });
    expect((await call("POST", "/api/v1/app-settings/watermark/resolve", { digits: "2" })).status).toBe(422);
  });
});

describe("extra handler, unknown routes and the request log", () => {
  it("lets extra claim a request before the defaults and skips the default reply", async () => {
    const seen: string[] = [];
    const { call } = await install({
      extra: async (route, url) => {
        seen.push(url.pathname);
        if (!url.pathname.endsWith("/auth/me")) return false;
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ claimed: true }) });
        return true;
      },
    });
    expect((await call("GET", "/api/v1/auth/me")).body).toEqual({ claimed: true });
    expect((await call("GET", "/api/v1/auth/session")).body).toMatchObject({ permissionRequestUrl: null });
    expect(seen).toEqual(["/api/v1/auth/me", "/api/v1/auth/session"]);
  });

  it("answers unknown /api/v1 routes and unsupported methods with a 404 JSON error", async () => {
    const { call } = await install();
    const unknown = await call("GET", "/api/v1/orders");
    expect(unknown.status).toBe(404);
    expect(unknown.body).toMatchObject({ detail: { code: "not_found" } });
    expect((await call("DELETE", "/api/v1/app-settings/general")).status).toBe(404);
  });

  it("logs method, path (without the /api/v1 prefix), query and parsed body in arrival order", async () => {
    const { call, mocks } = await install();
    await call("GET", "/api/v1/notifications?limit=5");
    await call("PUT", "/api/v1/app-settings/general", { titleZh: "x" });
    expect(mocks.requests).toEqual([
      { method: "GET", path: "/notifications", search: "?limit=5", body: null },
      { method: "PUT", path: "/app-settings/general", search: "", body: { titleZh: "x" } },
    ]);
  });
});

describe("session and account preferences", () => {
  it("lets the session option (object or fn) override /auth/session and carries preferences", async () => {
    const object = await install({ preferences: { tableDensity: "compact" }, session: { permissionRequestUrl: "https://example.com/request" } });
    expect((await object.call("GET", "/api/v1/auth/session")).body).toEqual({
      permissionRequestUrl: "https://example.com/request",
      preferences: { tableDensity: "compact" },
    });
    const fn = await install({ session: (state) => ({ permissionRequestUrl: null, preferences: { ...state.preferences, theme: "site" } }) });
    expect((await fn.call("GET", "/api/v1/auth/session")).body).toEqual({ permissionRequestUrl: null, preferences: { theme: "site" } });
  });

  it("merges PUT and PATCH /auth/preferences into state, echoes the session and /auth/session reads it back", async () => {
    const { call, mocks } = await install({ preferences: { tableDensity: "compact", theme: "site" } });
    expect((await call("GET", "/api/v1/auth/preferences")).body).toEqual({ tableDensity: "compact", theme: "site" });
    const put = await call("PUT", "/api/v1/auth/preferences", { tableDensity: "comfortable" });
    expect(put.body).toMatchObject({ permissionRequestUrl: null, preferences: { tableDensity: "comfortable", theme: "site" } });
    await call("PATCH", "/api/v1/auth/preferences", { theme: "dark" });
    expect(mocks.state.preferences).toEqual({ tableDensity: "comfortable", theme: "dark" });
    expect((await call("GET", "/api/v1/auth/session")).body).toMatchObject({ preferences: { tableDensity: "comfortable", theme: "dark" } });
  });
});

describe("fallback and EASYFRAME_MOCK_PATHS", () => {
  it("runs fallback only for paths the defaults do not handle, after extra", async () => {
    const fallbackPaths: string[] = [];
    const { call } = await install({
      fallback: async (route, url) => {
        fallbackPaths.push(url.pathname);
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ host: url.pathname }) });
        return true;
      },
      extra: async (route, url) => {
        if (!url.pathname.endsWith("/orders")) return false;
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ extra: true }) });
        return true;
      },
    });
    expect((await call("GET", "/api/v1/auth/me")).body).toMatchObject({ id: "u1" });
    expect((await call("GET", "/api/v1/products")).body).toEqual({ host: "/api/v1/products" });
    expect((await call("GET", "/api/v1/orders")).body).toEqual({ extra: true });
    expect((await call("DELETE", "/api/v1/app-settings/general")).body).toEqual({ host: "/api/v1/app-settings/general" });
    expect(fallbackPaths).toEqual(["/api/v1/products", "/api/v1/app-settings/general"]);
  });

  it("answers 404 when fallback does not return true (false or nothing), same rule as extra", async () => {
    for (const fallback of [() => false, () => undefined] as const) {
      const { call } = await install({ fallback });
      expect((await call("GET", "/api/v1/products")).status).toBe(404);
    }
    const { call } = await install({ extra: () => undefined });
    expect((await call("GET", "/api/v1/auth/me")).status).toBe(200);
  });

  it("lists every default-handled key", () => {
    expect(EASYFRAME_MOCK_PATHS).toEqual(
      expect.arrayContaining([
        "GET /auth/me",
        "GET /auth/session",
        "GET /auth/preferences",
        "PUT /auth/preferences",
        "PATCH /auth/preferences",
        "PUT /app-settings/watermark",
        "POST /app-settings/watermark/resolve",
        "GET /notifications",
      ]),
    );
  });
});

describe("handler errors and grants", () => {
  it("fulfils a throwing extra / fallback / resolve with 500 JSON and records the error", async () => {
    const { call, mocks } = await install({
      extra: (_route, url) => {
        if (url.pathname.endsWith("/auth/session")) throw new Error("extra boom");
      },
      fallback: () => {
        throw new Error("fallback boom");
      },
      watermark: {
        resolve: () => {
          throw new Error("resolve boom");
        },
      },
    });
    const session = await call("GET", "/api/v1/auth/session");
    expect(session).toMatchObject({ status: 500, body: { detail: { code: "mock_handler_error", message: "extra boom" } } });
    expect((await call("GET", "/api/v1/products")).status).toBe(500);
    expect((await call("POST", "/api/v1/app-settings/watermark/resolve", { digits: MOCK_PAYLOAD_DIGITS })).status).toBe(500);
    expect(mocks.errors).toEqual([
      { method: "GET", path: "/auth/session", message: "extra boom" },
      { method: "GET", path: "/products", message: "fallback boom" },
      { method: "POST", path: "/app-settings/watermark/resolve", message: "resolve boom" },
    ]);
  });

  it("derives default grants from permissions (none by default) unless me.grants is given", async () => {
    const empty = await install();
    expect(empty.mocks.state.me.grants).toEqual([]);
    const some = await install({ permissions: ["orders.view"] });
    expect(some.mocks.state.me.grants).toEqual([{ permissionCode: "orders.view", dataScope: "ALL" }]);
    const viaMe = await install({ me: { permissions: ["a.b"] } });
    expect(viaMe.mocks.state.me.grants).toEqual([{ permissionCode: "a.b", dataScope: "ALL" }]);
    const own = await install({ permissions: ["x"], me: { grants: [] } });
    expect(own.mocks.state.me.grants).toEqual([]);
  });
});
