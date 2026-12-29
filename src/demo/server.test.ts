import { afterEach, describe, expect, it, vi } from "vitest";

import { createAppClock } from "../clock-core";
import { DEMO_FIXTURE_MARKER } from "./data-kit";
import { isDemoMode } from "./mode";
import { createDemoServer, DemoHttpError, demoResponse, hasNullBody, type DemoRoute } from "./server";

type Role = "sales" | "admin";

const ROUTES: readonly DemoRoute<Role>[] = [
  ["GET", "/customers/:id", (ctx) => ({ id: ctx.params.id, role: ctx.role })],
  ["GET", "/customers/:id/contacts/:contactId", (ctx) => ctx.params],
  ["GET", "/files/*", (ctx) => ({ tail: ctx.params["*"] })],
  ["GET", "/first", () => "first"],
  ["GET", "/first", () => "second"],
  ["GET", "/search", (ctx) => ({ q: ctx.query.get("q") })],
  ["POST", "/customers", (ctx) => demoResponse(201, { created: ctx.body })],
  ["DELETE", "/customers/:id", () => undefined],
  ["GET", "/boom/:status", (ctx) => {
    throw new DemoHttpError(Number(ctx.params.status), "不允许");
  }],
  ["GET", "/boom-object", () => {
    throw new DemoHttpError(422, { detail: [{ field: "name" }], code: "invalid" });
  }],
  ["GET", "/crash", () => {
    throw new Error("handler bug");
  }],
  ["GET", "/async", async (ctx) => ({ today: ctx.clock.today() })],
  ["GET", "/a.b", () => "dot"],
];

function make(role: Role = "sales") {
  return createDemoServer<Role>({ routes: ROUTES, role: () => role });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("isDemoMode", () => {
  it("is true only for 'true' / '1' / true", () => {
    expect(isDemoMode("true")).toBe(true);
    expect(isDemoMode("1")).toBe(true);
    expect(isDemoMode(true)).toBe(true);
  });

  it("is false for everything else", () => {
    for (const flag of [undefined, null, "", "false", "0", "yes", "TRUE", false]) expect(isDemoMode(flag)).toBe(false);
    expect(isDemoMode()).toBe(false);
  });
});

describe("routing", () => {
  it("extracts :params (decoded) and the current role", async () => {
    const result = await make("admin").handle("GET", "/customers/a%20b");
    expect(result).toEqual({ status: 200, body: { id: "a b", role: "admin" } });
  });

  it("supports several params in one pattern", async () => {
    const result = await make().handle("GET", "/customers/7/contacts/9");
    expect(result.body).toEqual({ id: "7", contactId: "9" });
  });

  it("matches a * wildcard tail across slashes", async () => {
    const result = await make().handle("GET", "/files/2026/10/report.pdf");
    expect(result.body).toEqual({ tail: "2026/10/report.pdf" });
  });

  it("first matching route wins", async () => {
    expect((await make().handle("GET", "/first")).body).toBe("first");
  });

  it("matches on method too and is case-insensitive about it", async () => {
    const server = make();
    expect((await server.handle("get", "/customers/1")).status).toBe(200);
    expect((await server.handle("PUT", "/customers/1")).status).toBe(404);
  });

  it("treats regex characters in patterns literally", async () => {
    const server = make();
    expect((await server.handle("GET", "/a.b")).body).toBe("dot");
    expect((await server.handle("GET", "/aXb")).status).toBe(404);
  });

  it("ignores a trailing slash and exposes the query", async () => {
    const result = await make().handle("GET", "/search/?q=%E5%BC%A0");
    expect(result.body).toEqual({ q: "张" });
  });

  it("matches non-ASCII and space segments against the decoded path", async () => {
    const server = createDemoServer<Role>({
      routes: [
        ["GET", "/客户/:id", (ctx) => ({ id: ctx.params.id, path: ctx.path })],
        ["GET", "/a b", () => "space"],
      ],
      role: () => "sales",
    });
    expect((await server.handle("GET", "/%E5%AE%A2%E6%88%B7/%E7%94%B2%20%E4%B9%99")).body).toEqual({ id: "甲 乙", path: "/客户/甲 乙" });
    expect((await server.handle("GET", "/a%20b")).body).toBe("space");
    expect((await server.handle("GET", "/客户/7")).status).toBe(200);
  });

  it("decodes params only once and survives a malformed escape", async () => {
    const server = make();
    expect((await server.handle("GET", "/customers/100%2525")).body).toEqual({ id: "100%25", role: "sales" });
    expect((await server.handle("GET", "/customers/bad%E4")).body).toEqual({ id: "bad%E4", role: "sales" });
  });

  it("ignores a trailing slash in the route template", async () => {
    const server = createDemoServer<Role>({
      routes: [["GET", "/customers/", () => "list"], ["GET", "/", () => "root"]],
      role: () => "sales",
    });
    expect((await server.handle("GET", "/customers")).body).toBe("list");
    expect((await server.handle("GET", "/customers/")).body).toBe("list");
    expect((await server.handle("GET", "/")).body).toBe("root");
  });

  it("lets /* match the bare prefix with an empty tail", async () => {
    const server = make();
    expect((await server.handle("GET", "/files")).body).toEqual({ tail: "" });
    expect((await server.handle("GET", "/files/")).body).toEqual({ tail: "" });
    expect((await server.handle("GET", "/filesx")).status).toBe(404);
    const all = createDemoServer<Role>({ routes: [["GET", "/*", (ctx) => ctx.params["*"]]], role: () => "sales" });
    expect((await all.handle("GET", "/")).body).toBe("");
    expect((await all.handle("GET", "/a/b")).body).toBe("a/b");
  });

  it("accepts absolute URLs (Playwright style)", async () => {
    const result = await make().handle("GET", "http://localhost:3000/customers/5?x=1");
    expect(result.body).toEqual({ id: "5", role: "sales" });
  });

  it("matches() reports coverage without running the handler", () => {
    const server = make();
    expect(server.matches("GET", "/customers/1")).toBe(true);
    expect(server.matches("GET", "/nope")).toBe(false);
  });

  it("exposes the route table", () => {
    expect(make().routes).toBe(ROUTES);
  });
});

describe("basePath", () => {
  const server = createDemoServer<Role>({ routes: ROUTES, role: () => "sales", basePath: "/api/v1" });

  it("strips the base path before matching", async () => {
    expect((await server.handle("GET", "/api/v1/customers/3")).body).toEqual({ id: "3", role: "sales" });
  });

  it("answers 404 for a path outside the base path (a host that dropped the prefix)", async () => {
    const result = await server.handle("GET", "/customers/3");
    expect(result).toEqual({ status: 404, body: { detail: "demo route not found", path: "/customers/3" } });
    expect(server.matches("GET", "/customers/3")).toBe(false);
    expect(server.matches("GET", "/api/v1/customers/3")).toBe(true);
  });

  it("uses a custom notFound for paths outside the base path", async () => {
    const custom = createDemoServer<Role>({
      routes: ROUTES,
      role: () => "sales",
      basePath: "/api/v1",
      notFound: (ctx) => ({ status: 410, body: ctx.path }),
    });
    expect(await custom.handle("GET", "/customers/3")).toEqual({ status: 410, body: "/customers/3" });
  });

  it("tolerates a trailing slash in the option", async () => {
    const slash = createDemoServer<Role>({ routes: ROUTES, role: () => "sales", basePath: "/api/v1/" });
    expect((await slash.handle("GET", "/api/v1/first")).body).toBe("first");
  });

  it("does not strip a prefix that only shares leading characters", async () => {
    const result = await server.handle("GET", "/api/v1x/customers/3");
    expect(result.status).toBe(404);
  });

  it("reports the stripped path in ctx and in the default 404", async () => {
    expect((await server.handle("GET", "/api/v1/missing")).body).toEqual({ detail: "demo route not found", path: "/missing" });
  });
});

describe("results", () => {
  it("returns 204 for an undefined handler result", async () => {
    expect(await make().handle("DELETE", "/customers/1")).toEqual({ status: 204, body: null });
  });

  it("returns the status chosen via demoResponse, and parses a JSON string body", async () => {
    const result = await make().handle("POST", "/customers", '{"name":"甲"}');
    expect(result).toEqual({ status: 201, body: { created: { name: "甲" } } });
  });

  it("keeps a non-JSON string body and passes objects through", async () => {
    const server = make();
    expect((await server.handle("POST", "/customers", "plain")).body).toEqual({ created: "plain" });
    expect((await server.handle("POST", "/customers", { a: 1 })).body).toEqual({ created: { a: 1 } });
    expect((await server.handle("POST", "/customers")).body).toEqual({ created: null });
  });

  it("wraps a string detail as { detail }", async () => {
    expect(await make().handle("GET", "/boom/403")).toEqual({ status: 403, body: { detail: "不允许" } });
  });

  it("uses an object detail as the body as-is", async () => {
    const result = await make().handle("GET", "/boom-object");
    expect(result).toEqual({ status: 422, body: { detail: [{ field: "name" }], code: "invalid" } });
  });

  it("maps unexpected handler errors to 500 { detail } instead of rejecting", async () => {
    expect(await make().handle("GET", "/crash")).toEqual({ status: 500, body: { detail: "handler bug" } });
    const response = await make().fetch("/crash");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ detail: "handler bug" });
  });

  it("maps a role() failure and non-Error throws to 500 too", async () => {
    const broken = createDemoServer<Role>({
      routes: [["GET", "/x", () => Promise.reject("nope")]],
      role: () => "sales",
    });
    expect(await broken.handle("GET", "/x")).toEqual({ status: 500, body: { detail: "demo handler failed" } });
    const noRole = createDemoServer<Role>({
      routes: ROUTES,
      role: () => {
        throw new Error("no identity");
      },
    });
    expect((await noRole.handle("GET", "/first")).body).toEqual({ detail: "no identity" });
  });

  it("awaits async handlers and hands them the clock", async () => {
    const clock = createAppClock({ fixedDate: "2026-10-16" });
    const server = createDemoServer<Role>({ routes: ROUTES, role: () => "sales", clock });
    expect((await server.handle("GET", "/async")).body).toEqual({ today: "2026-10-16" });
  });

  it("reads the role per request", async () => {
    let role: Role = "sales";
    const server = createDemoServer<Role>({ routes: ROUTES, role: () => role });
    expect(((await server.handle("GET", "/customers/1")).body as { role: Role }).role).toBe("sales");
    role = "admin";
    expect(((await server.handle("GET", "/customers/1")).body as { role: Role }).role).toBe("admin");
  });
});

describe("status validation", () => {
  it("rejects invalid statuses at demoResponse and DemoHttpError", () => {
    for (const status of [0, 99, 100, 600, 200.5, Number.NaN]) {
      expect(() => demoResponse(status)).toThrow(RangeError);
      expect(() => new DemoHttpError(status, "x")).toThrow(RangeError);
    }
    expect(() => demoResponse(299)).not.toThrow();
    expect(() => new DemoHttpError(599, "x")).not.toThrow();
  });

  it("hasNullBody covers the statuses a Response cannot carry a body for", () => {
    for (const status of [101, 103, 204, 205, 304]) expect(hasNullBody(status)).toBe(true);
    expect(hasNullBody(200)).toBe(false);
  });

  it("builds a body-less Response for 205 / 304 instead of throwing", async () => {
    const server = createDemoServer<Role>({
      routes: [
        ["GET", "/reset", () => demoResponse(205, { ignored: true })],
        ["GET", "/cached", () => {
          throw new DemoHttpError(304, "not modified");
        }],
      ],
      role: () => "sales",
    });
    const reset = await server.fetch("/reset");
    expect([reset.status, await reset.text()]).toEqual([205, ""]);
    const cached = await server.fetch("/cached");
    expect([cached.status, await cached.text()]).toEqual([304, ""]);
  });
});

describe("DemoHttpError", () => {
  it("carries status and detail, with a readable message", () => {
    const text = new DemoHttpError(404, "没有这条记录");
    expect([text.status, text.detail, text.message, text.name]).toEqual([404, "没有这条记录", "没有这条记录", "DemoHttpError"]);
    expect(new DemoHttpError(500, { a: 1 }).message).toBe("Demo request failed (500)");
  });
});

describe("notFound", () => {
  it("defaults to a technical 404 body", async () => {
    expect(await make().handle("GET", "/nope?x=1")).toEqual({ status: 404, body: { detail: "demo route not found", path: "/nope" } });
  });

  it("can be customised and receives the context", async () => {
    const server = createDemoServer<Role>({
      routes: ROUTES,
      role: () => "admin",
      notFound: (ctx) => ({ status: 501, body: { missing: `${ctx.method} ${ctx.path}`, role: ctx.role } }),
    });
    expect(await server.handle("PUT", "/x")).toEqual({ status: 501, body: { missing: "PUT /x", role: "admin" } });
  });
});

describe("latency", () => {
  it("adds no delay by default", async () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(globalThis, "setTimeout");
    await make().handle("GET", "/first");
    expect(spy).not.toHaveBeenCalled();
  });

  it("delays reads and writes by their own ranges using the injected random", async () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(globalThis, "setTimeout");
    const server = createDemoServer<Role>({
      routes: ROUTES,
      role: () => "sales",
      latency: { readMs: [100, 200], writeMs: [1000, 2000], random: () => 0.5 },
    });
    let done = false;
    const read = server.handle("GET", "/first").then(() => (done = true));
    await vi.advanceTimersByTimeAsync(149);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await read;
    expect(done).toBe(true);
    expect(spy).toHaveBeenLastCalledWith(expect.any(Function), 150);

    const write = server.handle("POST", "/customers", "{}");
    await vi.advanceTimersByTimeAsync(1500);
    await write;
    expect(spy).toHaveBeenLastCalledWith(expect.any(Function), 1500);
  });

  it("uses a deterministic default random and default ranges", async () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(globalThis, "setTimeout");
    const delays: number[] = [];
    for (let i = 0; i < 2; i += 1) {
      const server = createDemoServer<Role>({ routes: ROUTES, role: () => "sales", latency: {} });
      const pending = server.handle("GET", "/first");
      await vi.runAllTimersAsync();
      await pending;
      delays.push(spy.mock.calls.at(-1)?.[1] as number);
    }
    expect(delays[0]).toBe(delays[1]);
    expect(delays[0]).toBeGreaterThanOrEqual(160);
    expect(delays[0]).toBeLessThanOrEqual(380);
  });
});

describe("fetch()", () => {
  it("returns a JSON Response with status, headers and body", async () => {
    const response = await make().fetch("/customers/1");
    expect(response.status).toBe(200);
    expect(response.ok).toBe(true);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual({ id: "1", role: "sales" });
  });

  it("每个响应都带演示标记头(供 easyui-check-demo-bundle 搜索),body 形状不变", async () => {
    const ok = await make().fetch("/customers/1");
    const empty = await make().fetch("/customers/1", { method: "DELETE" });
    expect(ok.headers.get("x-easyui-demo")).toBe(DEMO_FIXTURE_MARKER);
    expect(empty.headers.get("x-easyui-demo")).toBe(DEMO_FIXTURE_MARKER);
    expect(await ok.json()).toEqual({ id: "1", role: "sales" });
  });

  it("maps init.method / init.body and URL inputs", async () => {
    const response = await make().fetch(new URL("http://x.test/customers"), { method: "POST", body: '{"n":1}' });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ created: { n: 1 } });
  });

  it("reads method and body from a Request input", async () => {
    const request = new Request("http://x.test/customers", { method: "POST", body: '{"n":2}' });
    const response = await make().fetch(request);
    expect(await response.json()).toEqual({ created: { n: 2 } });
  });

  it("answers 204 with no body", async () => {
    const response = await make().fetch("/customers/1", { method: "DELETE" });
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
  });

  it("returns error statuses as a non-ok Response", async () => {
    const response = await make().fetch("/boom/401");
    expect(response.ok).toBe(false);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ detail: "不允许" });
  });
});
