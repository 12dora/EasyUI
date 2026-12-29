/**
 * Playwright 适配器:把演示路由表接到 `page.route`,让没有后端的 CI 与应用内演示共用同一份数据。
 *
 * 结构化类型,不 import `@playwright/test`(库本身不依赖它):
 * `await page.route("**\/api/v1/**", playwrightRoute(server))`。
 */
import { hasNullBody, type DemoServer } from "./server";

export interface PlaywrightRequestLike {
  method(): string;
  url(): string;
  postData(): string | null;
}

export interface PlaywrightFulfillOptions {
  status: number;
  contentType?: string;
  body?: string;
}

export interface PlaywrightRouteLike {
  request(): PlaywrightRequestLike;
  fulfill(options: PlaywrightFulfillOptions): Promise<void>;
}

export interface PlaywrightRouteOptions {
  /**
   * 路由表没覆盖的请求:
   * - `"404"`(默认)走服务端的 notFound(默认 404,可自定义);
   * - `"501"` 固定回 501,采用 fail-closed 策略——缺 mock 应当让用例红,而不是悄悄 200。
   */
  onUnhandled?: "404" | "501";
}

function json(status: number, body: unknown): PlaywrightFulfillOptions {
  if (hasNullBody(status)) return { status };
  return { status, contentType: "application/json", body: JSON.stringify(body) };
}

function pathOf(url: string): string {
  return new URL(url, "http://demo.local").pathname;
}

export function playwrightRoute<Role>(
  server: DemoServer<Role>,
  options: PlaywrightRouteOptions = {},
): (route: PlaywrightRouteLike) => Promise<void> {
  const { onUnhandled = "404" } = options;
  return async (route) => {
    const request = route.request();
    const method = request.method();
    const url = request.url();
    if (onUnhandled === "501" && !server.matches(method, url)) {
      await route.fulfill(json(501, { detail: "demo route not found", method: method.toUpperCase(), path: pathOf(url) }));
      return;
    }
    // 处理函数的意外错误由 server.handle 统一成 500,这里不再自己兜底,两条通道行为一致
    const result = await server.handle(method, url, request.postData());
    await route.fulfill(json(result.status, result.body));
  };
}
