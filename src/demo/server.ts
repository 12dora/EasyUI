/**
 * 演示接口服务:`[方法, 路径模板, 处理函数]` 路由表 → `handle()` / `fetch()`。
 *
 * 拦截点在宿主 API 客户端里分流(而不是 patch 全局 fetch):
 * `if (isDemoMode(...)) return (await import("./demo")).server.fetch(url, init)`,
 * 演示代码留在动态 import 里,生产包不带。同一张路由表也可交给 Playwright 适配器(`./playwright`)。
 * 纯模块,无 React。
 */
import { SYSTEM_CLOCK, type AppClock } from "../clock-core";
import { DEMO_FIXTURE_MARKER, seeded } from "./data-kit";

export type DemoMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface DemoContext<Role = string> {
  readonly method: DemoMethod;
  /** 去掉 basePath、去掉末尾斜杠后的路径(不含查询串)。 */
  readonly path: string;
  readonly query: URLSearchParams;
  /** 路径模板里 `:name` 段的取值(已解码);`*` 通配尾段记在 `params["*"]`。 */
  readonly params: Readonly<Record<string, string>>;
  /** 字符串按 JSON 解析(失败保留原串);无请求体为 null。 */
  readonly body: unknown;
  readonly role: Role;
  readonly clock: AppClock;
}

export type DemoHandler<Role = string> = (ctx: DemoContext<Role>) => unknown | Promise<unknown>;

/** `[方法, 路径模板, 处理函数]`,模板如 `/customers/:id`、`/files/*`。 */
export type DemoRoute<Role = string> = readonly [DemoMethod, string, DemoHandler<Role>];

export interface DemoResult {
  status: number;
  body: unknown;
}

/** 没有响应体的状态码:`new Response(body, { status })` 对它们带 body 会抛错。 */
const NULL_BODY_STATUS: ReadonlySet<number> = new Set([101, 103, 204, 205, 304]);

/** 该状态码的响应不能带正文(Response / Playwright fulfill 共用)。 */
export function hasNullBody(status: number): boolean {
  return NULL_BODY_STATUS.has(status);
}

/** 演示响应只接受 200–599 的整数状态码(`Response` 构造器的合法区间),写错在调用处就抛。 */
function assertStatus(status: number): void {
  if (!Number.isInteger(status) || status < 200 || status > 599) {
    throw new RangeError(`Invalid demo response status: ${status} (expected an integer in 200–599)`);
  }
}

/** 抛出表示非 2xx:字符串 detail → `{ detail }`(与真实后端错误体一致);对象 → 原样作为响应体。 */
export class DemoHttpError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string | object,
  ) {
    super(typeof detail === "string" ? detail : `Demo request failed (${status})`);
    this.name = "DemoHttpError";
    assertStatus(status);
  }
}

const DEMO_RESULT = Symbol("easyui.demo.result");

interface MarkedResult extends DemoResult {
  readonly [DEMO_RESULT]: true;
}

/** 处理函数要返回 200 以外的状态(如 201)时用:`return demoResponse(201, created)`。 */
export function demoResponse(status: number, body: unknown = null): DemoResult {
  assertStatus(status);
  const marked: MarkedResult = { status, body, [DEMO_RESULT]: true };
  return marked;
}

function isMarked(value: unknown): value is MarkedResult {
  return typeof value === "object" && value !== null && DEMO_RESULT in value;
}

export interface DemoLatency {
  /** GET 的耗时区间,默认 [160, 380]。 */
  readMs?: readonly [number, number];
  /** 写操作的耗时区间,默认 [320, 580]。 */
  writeMs?: readonly [number, number];
  /** 注入随机源;默认固定种子,耗时也可复现。 */
  random?: () => number;
}

export interface DemoNotFound {
  status: number;
  body: unknown;
}

export interface DemoServerOptions<Role = string> {
  routes: readonly DemoRoute<Role>[];
  /** 当前演示身份,每个请求读一次。 */
  role: () => Role;
  clock?: AppClock;
  /** 默认 false:不加延迟,结果确定。打开后骨架屏 / 进场动效在演示里看得见。 */
  latency?: false | DemoLatency;
  /** 例如 `/api/v1`:匹配前先从路径开头去掉。 */
  basePath?: string;
  /** 未命中路由时的响应,默认 404 `{ detail: "demo route not found", path }`。 */
  notFound?: (ctx: DemoContext<Role>) => DemoNotFound;
}

export interface DemoServer<Role = string> {
  handle(method: string, url: string, body?: unknown): Promise<DemoResult>;
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
  /** 该请求是否命中某条路由(Playwright 适配器据此区分「未覆盖」)。 */
  matches(method: string, url: string): boolean;
  readonly routes: readonly DemoRoute<Role>[];
}

interface CompiledRoute<Role> {
  method: DemoMethod;
  regex: RegExp;
  names: string[];
  handler: DemoHandler<Role>;
}

const TOKEN = /:([A-Za-z_][A-Za-z0-9_]*)|\*|[.+?^${}()|[\]\\]/g;

function patternSource(pattern: string, names: string[]): string {
  return pattern.replace(TOKEN, (token, name: string | undefined) => {
    if (name) {
      names.push(name);
      return "([^/]+)";
    }
    if (token === "*") {
      names.push("*");
      return "(.*)";
    }
    return `\\${token}`;
  });
}

function compile<Role>([method, pattern, handler]: DemoRoute<Role>): CompiledRoute<Role> {
  const names: string[] = [];
  // 请求路径会去掉末尾斜杠,模板同理;`/files/*` 还要能命中裸前缀 `/files`
  const wildcardTail = pattern.endsWith("/*");
  const head = (wildcardTail ? pattern.slice(0, -2) : pattern).replace(/\/+$/, "");
  const source = patternSource(head, names);
  if (wildcardTail) names.push("*");
  const body = wildcardTail ? `${source}(?:/(.*))?` : source || "/";
  return { method, regex: new RegExp(`^${body}$`), names, handler };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** 按段解码:某一段的坏转义(如 `%E4`)不连累其余段。 */
function decodePath(pathname: string): string {
  return pathname.split("/").map(safeDecode).join("/");
}

/** 去掉 basePath 与末尾斜杠;配置了 basePath 而路径不在其下 → null(与真实环境一样 404)。 */
function stripBase(pathname: string, basePath: string): string | null {
  const base = basePath.replace(/\/+$/, "");
  let path = pathname;
  if (base) {
    if (path !== base && !path.startsWith(`${base}/`)) return null;
    path = path.slice(base.length) || "/";
  }
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
}

function parseBody(body: unknown): unknown {
  if (typeof body !== "string") return body ?? null;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

function toError(error: DemoHttpError): DemoResult {
  const { detail } = error;
  return { status: error.status, body: typeof detail === "object" ? detail : { detail } };
}

function toFailure(error: unknown): DemoResult {
  if (error instanceof DemoHttpError) return toError(error);
  // 处理函数的意外错误统一成 500:应用内演示与 Playwright 看到同一个响应
  return { status: 500, body: { detail: error instanceof Error ? error.message : "demo handler failed" } };
}

function toResult(value: unknown): DemoResult {
  if (isMarked(value)) return { status: value.status, body: value.body };
  return value === undefined ? { status: 204, body: null } : { status: 200, body: value };
}

function delayMs(range: readonly [number, number], random: () => number): number {
  const [min, max] = range;
  return Math.round(min + random() * Math.max(0, max - min));
}

function latencyOf(latency: false | DemoLatency): ((method: DemoMethod) => Promise<void>) | null {
  if (latency === false) return null;
  const random = latency.random ?? seeded(1);
  const read = latency.readMs ?? [160, 380];
  const write = latency.writeMs ?? [320, 580];
  return (method) => {
    const ms = delayMs(method === "GET" ? read : write, random);
    return new Promise((resolve) => setTimeout(resolve, ms));
  };
}

interface Resolved<Role> {
  route: CompiledRoute<Role> | null;
  method: DemoMethod;
  path: string;
  query: URLSearchParams;
  params: Record<string, string>;
}

/**
 * 演示响应头:值是 `DEMO_FIXTURE_MARKER`。演示服务只要进了某个 chunk,这个运行时用到的字符串就跟着进去,
 * `easyui-check-demo-bundle` 因此无需宿主手工埋标记;放在响应头而不是 body,JSON 形状不变。
 */
const DEMO_MARKER_HEADER = "x-easyui-demo";

/** 把演示结果包成标准 Response:204 / 205 / 304 等无正文状态不带 body,其余 JSON;都带演示标记头。 */
function toResponse(result: DemoResult): Response {
  const headers: Record<string, string> = { [DEMO_MARKER_HEADER]: DEMO_FIXTURE_MARKER };
  if (hasNullBody(result.status)) return new Response(null, { status: result.status, headers });
  return new Response(JSON.stringify(result.body), { status: result.status, headers: { ...headers, "content-type": "application/json" } });
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

async function requestBody(input: RequestInfo | URL, init: RequestInit | undefined, method: string): Promise<unknown> {
  if (init?.body !== undefined) return init.body;
  if (typeof input === "string" || input instanceof URL || method === "GET") return null;
  const text = await input.clone().text();
  return text === "" ? null : text;
}

export function createDemoServer<Role = string>(options: DemoServerOptions<Role>): DemoServer<Role> {
  const { routes, role, clock = SYSTEM_CLOCK, basePath = "", latency = false, notFound } = options;
  const compiled = routes.map(compile);
  const wait = latencyOf(latency);

  const resolve = (method: string, url: string): Resolved<Role> => {
    const upper = (method || "GET").toUpperCase() as DemoMethod;
    const parsed = new URL(url, "http://demo.local");
    const decoded = decodePath(parsed.pathname);
    const path = stripBase(decoded, basePath);
    const miss: Resolved<Role> = { route: null, method: upper, path: path ?? decoded, query: parsed.searchParams, params: {} };
    if (path === null) return miss;
    for (const route of compiled) {
      const match = route.method === upper ? route.regex.exec(path) : null;
      if (!match) continue;
      const params = Object.fromEntries(route.names.map((name, i) => [name, match[i + 1] ?? ""]));
      return { ...miss, route, path, params };
    }
    return { ...miss, path };
  };

  const dispatch = async (method: string, url: string, body?: unknown): Promise<DemoResult> => {
    const hit = resolve(method, url);
    await wait?.(hit.method);
    const ctx: DemoContext<Role> = {
      method: hit.method,
      path: hit.path,
      query: hit.query,
      params: hit.params,
      body: parseBody(body),
      role: role(),
      clock,
    };
    if (!hit.route) return notFound ? notFound(ctx) : { status: 404, body: { detail: "demo route not found", path: hit.path } };
    return toResult(await hit.route.handler(ctx));
  };

  const handle = async (method: string, url: string, body?: unknown): Promise<DemoResult> => {
    try {
      return await dispatch(method, url, body);
    } catch (error) {
      return toFailure(error);
    }
  };

  const fetchDemo = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET");
    return toResponse(await handle(method, requestUrl(input), await requestBody(input, init, method.toUpperCase())));
  };

  return { handle, fetch: fetchDemo, matches: (method, url) => resolve(method, url).route !== null, routes };
}
