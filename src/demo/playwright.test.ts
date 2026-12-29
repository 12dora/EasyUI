import { describe, expect, it } from "vitest";

import { playwrightRoute, type PlaywrightFulfillOptions, type PlaywrightRouteLike } from "./playwright";
import { createDemoServer, DemoHttpError, demoResponse } from "./server";

function fakeRoute(method: string, url: string, postData: string | null = null) {
  const fulfilled: PlaywrightFulfillOptions[] = [];
  const route: PlaywrightRouteLike = {
    request: () => ({ method: () => method, url: () => url, postData: () => postData }),
    fulfill: async (options) => {
      fulfilled.push(options);
    },
  };
  return { route, fulfilled };
}

const server = createDemoServer({
  basePath: "/api/v1",
  role: () => "sales",
  routes: [
    ["GET", "/customers/:id", (ctx) => ({ id: ctx.params.id, q: ctx.query.get("q") })],
    ["POST", "/customers", (ctx) => demoResponse(201, ctx.body)],
    ["DELETE", "/customers/:id", () => undefined],
    ["GET", "/denied", () => {
      throw new DemoHttpError(403, "无权限");
    }],
    ["GET", "/crash", () => {
      throw new Error("handler bug");
    }],
  ],
});

describe("playwrightRoute", () => {
  it("fulfils JSON from the matching route (query, params, basePath)", async () => {
    const { route, fulfilled } = fakeRoute("GET", "http://localhost:3000/api/v1/customers/9?q=x");
    await playwrightRoute(server)(route);
    expect(fulfilled).toEqual([{ status: 200, contentType: "application/json", body: JSON.stringify({ id: "9", q: "x" }) }]);
  });

  it("forwards the post data as the body and keeps the chosen status", async () => {
    const { route, fulfilled } = fakeRoute("POST", "http://localhost/api/v1/customers", '{"name":"甲"}');
    await playwrightRoute(server)(route);
    expect(fulfilled[0]).toMatchObject({ status: 201, body: '{"name":"甲"}' });
  });

  it("sends 204 without a body", async () => {
    const { route, fulfilled } = fakeRoute("DELETE", "http://localhost/api/v1/customers/1");
    await playwrightRoute(server)(route);
    expect(fulfilled).toEqual([{ status: 204 }]);
  });

  it("maps DemoHttpError to its status", async () => {
    const { route, fulfilled } = fakeRoute("GET", "http://localhost/api/v1/denied");
    await playwrightRoute(server)(route);
    expect(fulfilled[0]).toMatchObject({ status: 403, body: JSON.stringify({ detail: "无权限" }) });
  });

  it("answers 500 (the server maps handler crashes) instead of hanging", async () => {
    const { route, fulfilled } = fakeRoute("GET", "http://localhost/api/v1/crash");
    await playwrightRoute(server)(route);
    expect(fulfilled[0]).toMatchObject({ status: 500, body: JSON.stringify({ detail: "handler bug" }) });
  });

  it("sends 205 / 304 without a body", async () => {
    const reset = createDemoServer({ role: () => "sales", routes: [["POST", "/reset", () => demoResponse(205, { x: 1 })]] });
    const { route, fulfilled } = fakeRoute("POST", "http://localhost/reset");
    await playwrightRoute(reset)(route);
    expect(fulfilled).toEqual([{ status: 205 }]);
  });

  it("answers uncovered paths with 404 by default", async () => {
    const { route, fulfilled } = fakeRoute("GET", "http://localhost/api/v1/unknown");
    await playwrightRoute(server)(route);
    expect(fulfilled[0]).toMatchObject({ status: 404, body: JSON.stringify({ detail: "demo route not found", path: "/unknown" }) });
  });

  it("answers uncovered paths with 501 when asked (fail-closed)", async () => {
    const { route, fulfilled } = fakeRoute("patch", "http://localhost/api/v1/customers/1");
    await playwrightRoute(server, { onUnhandled: "501" })(route);
    expect(fulfilled[0]).toMatchObject({
      status: 501,
      body: JSON.stringify({ detail: "demo route not found", method: "PATCH", path: "/api/v1/customers/1" }),
    });
  });

  it("501 mode still serves covered routes", async () => {
    const { route, fulfilled } = fakeRoute("GET", "http://localhost/api/v1/customers/2");
    await playwrightRoute(server, { onUnhandled: "501" })(route);
    expect(fulfilled[0]?.status).toBe(200);
  });
});
