/**
 * 用户风险:运营数据的时长口径。后台时间被算进去、心跳重发不是累计值、卸载时令牌进了 URL 或丢了,
 * 都会让「谁看了哪页多久」失真;未登录时还攒着数据,登录后会算到别人头上。
 */
import { describe, expect, it } from "vitest";

import { createUsageTracker, isoWithOffset, splitUsageBatches, USAGE_BATCH_MAX_BYTES, type UsageTrackerEnv } from "./tracker";
import { createUsageTransport, type UsageSendRequest, type UsageTransportEnv, type UsageView } from "./transport";

type Listener = () => void;

function fakeTarget() {
  const listeners = new Map<string, Set<Listener>>();
  return {
    listeners,
    addEventListener(type: string, listener: Listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener(type: string, listener: Listener) {
      listeners.get(type)?.delete(listener);
    },
    dispatch(type: string) {
      for (const listener of Array.from(listeners.get(type) ?? [])) listener();
    },
    count() {
      let total = 0;
      for (const set of listeners.values()) total += set.size;
      return total;
    },
  };
}

function setup(options: { token?: string | null; minVisibleMs?: number; heartbeatMs?: number } = {}) {
  let mono = 0;
  let wall = Date.UTC(2026, 11, 1, 2, 0, 0);
  let visibility = "visible";
  let token: string | null = options.token === undefined ? "tok-1" : options.token;
  // 用 defineProperty 挂 getter:Object.assign 会把 getter 求值成固定值,可见性就再也变不了
  const doc = Object.defineProperty(fakeTarget(), "visibilityState", { get: () => visibility, enumerable: true }) as ReturnType<
    typeof fakeTarget
  > & { readonly visibilityState: string };
  const win = fakeTarget();
  const intervals = new Map<number, Listener>();
  let nextHandle = 1;
  const env: UsageTrackerEnv = {
    document: doc,
    window: win,
    now: () => mono,
    wallNow: () => wall,
    setInterval: (callback) => {
      intervals.set(nextHandle, callback);
      return nextHandle++;
    },
    clearInterval: (handle) => {
      intervals.delete(handle as number);
    },
  };
  const sent: UsageSendRequest[] = [];
  const tracker = createUsageTracker({
    token: () => token,
    env,
    client: "dingtalk",
    locale: () => "zh-CN",
    transport: (request) => sent.push(request),
    ...(options.minVisibleMs !== undefined ? { minVisibleMs: options.minVisibleMs } : {}),
    ...(options.heartbeatMs !== undefined ? { heartbeatMs: options.heartbeatMs } : {}),
  });
  tracker.start();
  return {
    tracker,
    sent,
    doc,
    win,
    intervals,
    advance(ms: number) {
      mono += ms;
      wall += ms;
    },
    setVisibility(next: "visible" | "hidden") {
      visibility = next;
      doc.dispatch("visibilitychange");
    },
    setToken(next: string | null) {
      token = next;
    },
    heartbeat() {
      for (const callback of intervals.values()) callback();
    },
    views: () => sent.flatMap((request) => request.views),
  };
}

describe("createUsageTracker · 路由与前后台", () => {
  it("切换路由时发出上一页的终值,新页面从切换时刻起算", () => {
    const t = setup();
    t.tracker.navigate("/zh-CN/app/customers");
    t.advance(5_000);
    t.tracker.navigate("/zh-CN/app/contracts/42");
    expect(t.views()).toEqual([
      { path: "/app/customers", enteredAt: isoWithOffset(Date.UTC(2026, 11, 1, 2, 0, 0)), visibleMs: 5_000, client: "dingtalk", locale: "zh-CN" },
    ]);
    expect(t.sent[0]).toMatchObject({ endpoint: "/api/v1/usage/page-views", token: "tok-1", unloading: false });
    t.advance(3_000);
    t.tracker.navigate("/app/customers");
    expect(t.views()[1]).toMatchObject({ path: "/app/contracts/[id]", visibleMs: 3_000, enteredAt: isoWithOffset(Date.UTC(2026, 11, 1, 2, 0, 5)) });
  });

  it("同一模板(只是 query / 语言不同)不算新浏览", () => {
    const t = setup();
    t.tracker.navigate("/zh-CN/app/customers");
    t.advance(2_000);
    t.tracker.navigate("/en/app/customers?tab=log");
    expect(t.sent).toHaveLength(0);
  });

  it("后台时间不计入;转入后台时发出当前累计值", () => {
    const t = setup();
    t.tracker.navigate("/app/customers");
    t.advance(4_000);
    t.setVisibility("hidden");
    expect(t.views()).toHaveLength(1);
    expect(t.views()[0]!.visibleMs).toBe(4_000);
    t.advance(60_000);
    t.setVisibility("visible");
    t.advance(1_500);
    t.tracker.navigate("/app/orders");
    expect(t.views()[1]).toMatchObject({ path: "/app/customers", visibleMs: 5_500, enteredAt: t.views()[0]!.enteredAt });
  });

  it("可见不足 minVisibleMs 的浏览不发", () => {
    const t = setup({ minVisibleMs: 1_000 });
    t.tracker.navigate("/app/a");
    t.advance(999);
    t.tracker.navigate("/app/b");
    t.advance(1_000);
    t.tracker.navigate("/app/c");
    expect(t.views().map((view) => view.path)).toEqual(["/app/b"]);
  });

  it("归一成 null 的路由不计", () => {
    const t = setup();
    t.tracker.navigate("");
    t.advance(5_000);
    t.tracker.navigate("/app/a");
    expect(t.sent).toHaveLength(0);
  });
});

describe("createUsageTracker · 心跳与 pagehide", () => {
  it("前台心跳按同一 enteredAt 重发累计值,后台时心跳不发", () => {
    const t = setup({ heartbeatMs: 60_000 });
    expect(t.intervals.size).toBe(1);
    t.tracker.navigate("/app/customers");
    t.advance(60_000);
    t.heartbeat();
    t.advance(60_000);
    t.heartbeat();
    expect(t.views().map((view) => view.visibleMs)).toEqual([60_000, 120_000]);
    expect(new Set(t.views().map((view) => view.enteredAt)).size).toBe(1);
    t.setVisibility("hidden");
    const count = t.sent.length;
    t.advance(60_000);
    t.heartbeat();
    expect(t.sent).toHaveLength(count);
  });

  it("pagehide 发出当前累计值并标记为卸载", () => {
    const t = setup();
    t.tracker.navigate("/app/customers");
    t.advance(2_000);
    t.win.dispatch("pagehide");
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]!.unloading).toBe(true);
  });

  it("pagehide 后暂停计时(bfcache 里仍是 visible),pageshow 续上", () => {
    const t = setup();
    t.tracker.navigate("/app/a");
    t.advance(2_000);
    t.win.dispatch("pagehide");
    t.advance(600_000);
    t.win.dispatch("pageshow");
    t.advance(1_000);
    t.tracker.navigate("/app/b");
    expect(t.views().map((view) => view.visibleMs)).toEqual([2_000, 3_000]);
    expect(t.views()[1]!.enteredAt).toBe(t.views()[0]!.enteredAt);
  });
});

describe("createUsageTracker · 令牌绑定", () => {
  it("未登录时的停留不算到登录后的账号上(中间没有心跳 / 前后台切换)", () => {
    const t = setup({ token: null });
    t.tracker.navigate("/app/a");
    t.advance(15_000);
    t.setToken("tok-2");
    t.advance(1_000);
    t.tracker.navigate("/app/orders");
    expect(t.sent).toHaveLength(0);
    t.advance(3_000);
    t.tracker.navigate("/app/c");
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]).toMatchObject({ token: "tok-2", views: [expect.objectContaining({ path: "/app/orders", visibleMs: 3_000 })] });
  });

  it("换号:上一个账号的停留作废,不用新令牌发送", () => {
    const t = setup({ token: "tok-1" });
    t.tracker.navigate("/app/contracts");
    t.advance(20_000);
    t.setToken("tok-2");
    t.tracker.navigate("/app/orders");
    expect(t.sent).toHaveLength(0);
    t.advance(2_000);
    t.tracker.navigate("/app/x");
    expect(t.sent).toEqual([expect.objectContaining({ token: "tok-2", views: [expect.objectContaining({ path: "/app/orders", visibleMs: 2_000 })] })]);
  });

  it("同一页面上登录:察觉到令牌的那一刻在当前路径上重新起算", () => {
    const t = setup({ token: null });
    t.tracker.navigate("/app/a");
    t.advance(10_000);
    t.setToken("tok-2");
    t.tracker.flush();
    expect(t.sent).toHaveLength(0);
    t.advance(4_000);
    t.tracker.navigate("/app/b");
    expect(t.sent).toEqual([expect.objectContaining({ token: "tok-2", views: [expect.objectContaining({ path: "/app/a", visibleMs: 4_000 })] })]);
  });

  it("minVisibleMs 为 0:登录 / 换号后的导航不给上一个路径补发 0 ms 浏览", () => {
    const t = setup({ token: null, minVisibleMs: 0 });
    t.tracker.navigate("/login");
    t.advance(5_000);
    t.setToken("tok-1");
    t.tracker.navigate("/app/contracts");
    t.advance(2_000);
    t.setToken("tok-2");
    t.tracker.navigate("/app/orders");
    t.advance(3_000);
    t.tracker.flush();
    const paths = t.sent.flatMap((request) => request.views.map((view) => `${request.token} ${view.path} ${view.visibleMs}`));
    expect(paths).toEqual(["tok-2 /app/orders 3000"]);
  });

  it("minVisibleMs 为 0:同一路径上登录后再导航到它,从登录那刻起在该路径上算", () => {
    const t = setup({ token: null, minVisibleMs: 0 });
    t.tracker.navigate("/app/a");
    t.advance(5_000);
    t.setToken("tok-1");
    t.tracker.navigate("/app/a");
    t.advance(2_000);
    t.tracker.flush();
    expect(t.sent.flatMap((request) => request.views.map((view) => `${request.token} ${view.path} ${view.visibleMs}`))).toEqual(["tok-1 /app/a 2000"]);
  });

  it("登出:已累计的停留丢弃,不发送", () => {
    const t = setup({ token: "tok-1" });
    t.tracker.navigate("/app/a");
    t.advance(5_000);
    t.setToken(null);
    t.tracker.navigate("/app/b");
    t.advance(5_000);
    t.tracker.stop();
    expect(t.sent).toHaveLength(0);
  });
});

describe("createUsageTracker · 生命周期", () => {
  it("stop 发出终值并摘掉监听与计时器,之后的事件无效", () => {
    const t = setup();
    t.tracker.navigate("/app/a");
    t.advance(2_000);
    t.tracker.stop();
    expect(t.views()).toHaveLength(1);
    expect(t.doc.count() + t.win.count()).toBe(0);
    expect(t.intervals.size).toBe(0);
    t.tracker.navigate("/app/b");
    t.tracker.flush();
    expect(t.sent).toHaveLength(1);
  });

  it("发送层抛错不影响页面", () => {
    const tracker = createUsageTracker({
      token: () => "tok",
      client: "browser",
      transport: () => {
        throw new Error("boom");
      },
      env: { ...setupEnvStub(), now: steppingClock(5_000) },
    });
    tracker.navigate("/app/a");
    expect(() => tracker.navigate("/app/b")).not.toThrow();
  });
});

function steppingClock(step: number): () => number {
  let now = 0;
  return () => (now += step);
}

function setupEnvStub(): UsageTrackerEnv {
  return {
    document: Object.assign(fakeTarget(), { visibilityState: "visible" }),
    window: fakeTarget(),
    now: () => 0,
    wallNow: () => 0,
    setInterval: () => 1,
    clearInterval: () => undefined,
  };
}

function view(index: number, path = "/app/x"): UsageView {
  return { path, enteredAt: `2026-12-01T10:00:${String(index % 60).padStart(2, "0")}.000+08:00`, visibleMs: 1_000 + index, client: "browser" };
}

describe("splitUsageBatches", () => {
  it("每批最多 50 条", () => {
    const batches = splitUsageBatches(Array.from({ length: 120 }, (_, index) => view(index)), "tok");
    expect(batches.map((batch) => batch.length)).toEqual([50, 50, 20]);
  });

  it("每批序列化(含 accessToken)不超过 60 KiB,单条超限的丢弃", () => {
    const longPath = `/app/${"x".repeat(2_000)}`;
    const views = Array.from({ length: 49 }, (_, index) => view(index, longPath));
    const huge = view(99, `/app/${"y".repeat(70 * 1024)}`);
    const batches = splitUsageBatches([...views, huge], "tok");
    for (const batch of batches) {
      expect(new TextEncoder().encode(JSON.stringify({ accessToken: "tok", views: batch })).length).toBeLessThanOrEqual(USAGE_BATCH_MAX_BYTES);
    }
    expect(batches.length).toBeGreaterThan(1);
    expect(batches.flat()).toHaveLength(49);
  });
});

const REQUEST: UsageSendRequest = { endpoint: "/api/v1/usage/page-views", token: "secret", views: [view(1)], unloading: false };

interface FakeSends {
  calls: { url: string; init: RequestInit }[];
  beacons: { url: string; data: Blob }[];
  env: UsageTransportEnv;
}

function fakeSends(options: { fetch?: "ok" | "throw" | "missing"; beacon?: "ok" | "refuse" | "missing" } = {}): FakeSends {
  const calls: FakeSends["calls"] = [];
  const beacons: FakeSends["beacons"] = [];
  const env: UsageTransportEnv = {};
  const fetchMode = options.fetch ?? "ok";
  const beaconMode = options.beacon ?? "ok";
  if (fetchMode !== "missing") {
    env.fetch = (url, init) => {
      if (fetchMode === "throw") throw new TypeError("blocked");
      calls.push({ url, init });
      return Promise.resolve(undefined);
    };
  }
  if (beaconMode !== "missing") {
    env.sendBeacon = (url, data) => {
      beacons.push({ url, data });
      return beaconMode === "ok";
    };
  }
  return { calls, beacons, env };
}

async function blobJson(blob: Blob): Promise<unknown> {
  return JSON.parse(await blob.text());
}

describe("createUsageTransport · 平时", () => {
  it("走 keepalive fetch,令牌只在 Authorization 头里", () => {
    const fake = fakeSends();
    createUsageTransport(fake.env)(REQUEST);
    expect(fake.beacons).toHaveLength(0);
    expect(fake.calls).toHaveLength(1);
    const [{ url, init }] = fake.calls as [{ url: string; init: RequestInit }];
    expect(url).toBe("/api/v1/usage/page-views");
    expect(init).toMatchObject({ method: "POST", keepalive: true, credentials: "same-origin" });
    expect(init.headers).toEqual({ "content-type": "application/json", Authorization: "Bearer secret" });
    expect(JSON.parse(init.body as string)).toEqual({ views: REQUEST.views });
  });

  it("fetch 同步抛错或不存在时回落 beacon(令牌在 body)", async () => {
    const throwing = fakeSends({ fetch: "throw" });
    createUsageTransport(throwing.env)(REQUEST);
    const missing = fakeSends({ fetch: "missing" });
    createUsageTransport(missing.env)(REQUEST);
    expect(throwing.beacons).toHaveLength(1);
    expect(missing.beacons).toHaveLength(1);
    expect(await blobJson(throwing.beacons[0]!.data)).toEqual({ accessToken: "secret", views: REQUEST.views });
  });

  it("fetch 异步失败静默,不回落、不重试", async () => {
    const beacons: Blob[] = [];
    let attempts = 0;
    const rejecting = createUsageTransport({
      fetch: () => {
        attempts += 1;
        return Promise.reject(new TypeError("offline"));
      },
      sendBeacon: (_url, data) => beacons.push(data) > 0,
    });
    expect(() => rejecting(REQUEST)).not.toThrow();
    await Promise.resolve();
    expect(attempts).toBe(1);
    expect(beacons).toHaveLength(0);
  });
});

describe("createUsageTransport · 卸载(pagehide)", () => {
  it("先走 sendBeacon,令牌在 body 不在 URL,不再发 fetch", async () => {
    const fake = fakeSends();
    createUsageTransport(fake.env)({ ...REQUEST, unloading: true });
    expect(fake.calls).toHaveLength(0);
    expect(fake.beacons).toHaveLength(1);
    expect(fake.beacons[0]!.url).toBe("/api/v1/usage/page-views");
    expect(fake.beacons[0]!.url).not.toContain("secret");
    expect(await blobJson(fake.beacons[0]!.data)).toEqual({ accessToken: "secret", views: REQUEST.views });
  });

  it.each([["refuse"], ["missing"]] as const)("sendBeacon %s 时回落 keepalive fetch(Bearer 头)", (beacon) => {
    const fake = fakeSends({ beacon });
    createUsageTransport(fake.env)({ ...REQUEST, unloading: true });
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]!.init).toMatchObject({ keepalive: true, headers: { Authorization: "Bearer secret" } });
    expect(JSON.parse(fake.calls[0]!.init.body as string)).not.toHaveProperty("accessToken");
  });
});

describe("isoWithOffset", () => {
  it("带时区偏移,解析回同一时刻", () => {
    const at = Date.UTC(2026, 11, 1, 2, 1, 2, 123);
    const text = isoWithOffset(at);
    expect(text).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/);
    expect(Date.parse(text)).toBe(at);
  });
});
