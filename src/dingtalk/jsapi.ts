/**
 * 钉钉 H5 JSAPI:加载脚本、`dd.ready`、取免登 authCode(三种 API 依次回退、超时、一次性码丢弃迟到值)。
 * 纯逻辑、无 React、无钉钉 npm 依赖;不调 `dd.config`,需要鉴权的 JSAPI 不在本入口。
 * 应用 ID(corpId / clientId)与接口地址由宿主传入,库里不存任何一个。
 */
import { detectWebView } from "../errors/report";

/** 默认脚本地址;`loadDingTalkJsapi({ src })` 可改(内网镜像等)。 */
export const DINGTALK_JSAPI_SRC = "https://g.alicdn.com/dingding/dingtalk-jsapi/3.0.31/dingtalk.open.js";

const DEFAULT_TIMEOUT_MS = 8000;

export type DingTalkAuthStage = "script_load_failed" | "not_in_dingtalk" | "ready_timeout" | "authcode_failed";

/** 免登链路上的失败,`stage` 标明卡在哪一步;`detail` 是不面向用户的诊断短语。 */
export class DingTalkAuthError extends Error {
  readonly stage: DingTalkAuthStage;
  readonly detail: string | undefined;

  constructor(stage: DingTalkAuthStage, detail?: string) {
    super(detail ? `${stage}: ${detail}` : stage);
    this.name = "DingTalkAuthError";
    this.stage = stage;
    this.detail = detail;
  }
}

interface AuthCodeRequest {
  corpId: string;
  clientId?: string;
  onSuccess: (result: unknown) => void;
  onFail: (error: unknown) => void;
  success?: (result: unknown) => void;
  fail?: (error: unknown) => void;
}

type AuthCodeFn = (request: AuthCodeRequest) => unknown;
type Callbacks = Pick<AuthCodeRequest, "onSuccess" | "onFail" | "success" | "fail">;
type AuthCodeCall = (callbacks: Callbacks) => unknown;

/** `window.dd` 中本入口用到的部分;各 API 可能缺失,逐个探测。 */
export interface DingTalkJsApi {
  env?: { platform?: string };
  ready?: (callback: () => void) => unknown;
  requestAuthCode?: AuthCodeFn;
  getAuthCode?: AuthCodeFn;
  runtime?: { permission?: { requestAuthCode?: AuthCodeFn } };
}

/** 是否在钉钉客户端内。缺省读 `navigator.userAgent`;与错误上报同一套 UA 识别。 */
export function isInDingTalk(userAgent?: string): boolean {
  const ua = userAgent ?? (typeof navigator === "undefined" ? "" : navigator.userAgent);
  return detectWebView(ua) === "dingtalk";
}

function readDd(): DingTalkJsApi | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { dd?: DingTalkJsApi }).dd;
}

/** 复用同地址的已有 `<script>`(宿主自己写的标签、上次留下的),避免重复注入。 */
function findScript(src: string): HTMLScriptElement | undefined {
  return Array.from(document.getElementsByTagName("script")).find((node) => node.getAttribute("src") === src);
}

/**
 * 有 `integrity` 时必须带 CORS(否则浏览器拿不到字节做哈希,一律判失败):未给 `crossOrigin` 补 `anonymous`。
 * 属性在设 `src` 之前写入,浏览器开始取脚本时就带上。
 */
function appendScript(src: string, options: LoadDingTalkJsapiOptions): HTMLScriptElement {
  const script = document.createElement("script");
  if (options.integrity) script.integrity = options.integrity;
  const crossOrigin = options.crossOrigin ?? (options.integrity ? "anonymous" : undefined);
  if (crossOrigin) script.crossOrigin = crossOrigin;
  script.src = src;
  script.async = true;
  document.head.appendChild(script);
  return script;
}

/** 本库自己创建的标签;只有它们失败时才允许摘除,宿主写的标签一律不动。 */
const ownScripts = new WeakSet<HTMLScriptElement>();
/** 已派发过 `load` 的标签(本库注入或复用后观察到的)。 */
const loadedScripts = new WeakSet<HTMLScriptElement>();
/** 已挂上 `load` 记录监听的标签:每个标签只挂一个,重试不叠加。 */
const observedScripts = new WeakSet<HTMLScriptElement>();

function observeLoad(script: HTMLScriptElement): void {
  if (observedScripts.has(script)) return;
  observedScripts.add(script);
  script.addEventListener("load", () => loadedScripts.add(script), { once: true });
}

/**
 * 宿主标签在本库介入之前就已执行完(成功或失败)?`<script>` 没有标准的「已完成」属性,只认确凿的执行证据:
 * 本库观察到的 `load`、旧 WebView 的 `readyState`(`loaded` / `complete`)。Resource Timing 的响应记录不算:
 * 按序执行的脚本取完了还可能在等前面的脚本执行。没有证据时等 `load` / `error` / 超时。
 */
function hasFinished(script: HTMLScriptElement): boolean {
  if (loadedScripts.has(script)) return true;
  const legacyState = (script as { readyState?: unknown }).readyState;
  return legacyState === "loaded" || legacyState === "complete";
}

/** 页面已加载完时复用宿主标签的等待上限(见 `waitPlan`)。 */
const REUSED_TAG_GRACE_MS = 2000;

/**
 * 等 `load` / `error` 的上限,以及到点仍无 `window.dd` 时的诊断词。
 * 复用的宿主标签、且文档已就绪(`document.readyState === "complete"`):文档进入 `complete` 时,
 * 页面 HTML 里的标签与此前插入的标签(它们都推迟窗口 `load`)必已执行完 —— 文档先变 `complete`,随后才派发窗口 `load`;
 * 只有在那之后才由代码插入的标签可能还在下载 —— 标签本身分辨不出是哪一种,
 * 所以不立即判失败,只把等待缩短到 `REUSED_TAG_GRACE_MS`,到点按「执行完却没有 `window.dd`」(`no_dd_global`)处理。
 * 其余情况(本库注入的标签、文档还没就绪)照旧等满 `loadTimeoutMs`(`load_timeout`)。等待期间文档变为就绪时重算上限。
 */
function waitPlan(reused: boolean, timeoutMs: number): { ms: number; detail: string } {
  if (reused && document.readyState === "complete") return { ms: Math.min(timeoutMs, REUSED_TAG_GRACE_MS), detail: "no_dd_global" };
  return { ms: timeoutMs, detail: "load_timeout" };
}

/** 一次等待的结局:`checkDd` 时先看 `window.dd`(有就成功),否则按 `detail` 失败。 */
type Finish = (detail: string, checkDd: boolean) => void;

/**
 * 等标签的 `load` / `error` 或到点,结算一次即摘掉本次挂的全部监听(标签、文档)与计时器:
 * 宿主标签会被一次次重试复用,监听不能越挂越多。从开始计时,文档状态变化时按新的上限重排剩余时间。
 */
function awaitScript(script: HTMLScriptElement, reused: boolean, timeoutMs: number, finish: Finish): void {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const done = (detail: string, checkDd: boolean) => {
    clearTimeout(timer);
    script.removeEventListener("load", onLoad);
    script.removeEventListener("error", onError);
    document.removeEventListener("readystatechange", schedule);
    finish(detail, checkDd);
  };
  const onLoad = () => done("no_dd_global", true);
  const onError = () => done("load_error", false);
  function schedule() {
    clearTimeout(timer);
    const plan = waitPlan(reused, timeoutMs);
    timer = setTimeout(() => done(plan.detail, true), Math.max(0, plan.ms - (Date.now() - started)));
  }
  script.addEventListener("load", onLoad);
  script.addEventListener("error", onError);
  if (reused) document.addEventListener("readystatechange", schedule);
  schedule();
}

/** 失败(含哈希不符、加载完没有 `window.dd`、超时)时摘掉本库创建的标签,下次重试才会重新注入;宿主的标签保留。 */
function injectScript(options: LoadDingTalkJsapiOptions): Promise<DingTalkJsApi> {
  const src = options.src ?? DINGTALK_JSAPI_SRC;
  const timeoutMs = options.loadTimeoutMs ?? DEFAULT_TIMEOUT_MS;
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new DingTalkAuthError("script_load_failed", "no_document"));
      return;
    }
    const reused = findScript(src);
    const script = reused ?? appendScript(src, options);
    if (!reused) ownScripts.add(script);
    observeLoad(script);
    const finish: Finish = (detail, checkDd) => {
      const dd = checkDd ? readDd() : undefined;
      if (dd) {
        resolve(dd);
        return;
      }
      if (ownScripts.has(script)) script.remove();
      reject(new DingTalkAuthError("script_load_failed", detail));
    };
    if (reused && hasFinished(script)) finish("no_dd_global", true);
    else awaitScript(script, Boolean(reused), timeoutMs, finish);
  });
}

let loading: Promise<DingTalkJsApi> | null = null;

export interface LoadDingTalkJsapiOptions {
  /** 脚本地址,缺省 `DINGTALK_JSAPI_SRC`。 */
  src?: string;
  /**
   * 子资源完整性哈希(`sha384-…`),宿主 CSP 要求哈希校验时传入;哈希须与 `src` 指向的文件一致,
   * 换版本 / 镜像时一起换。不符时浏览器拒绝执行,按 `script_load_failed`(`load_error`)处理。
   */
  integrity?: string;
  /** 脚本的 `crossorigin`;给了 `integrity` 而不给时缺省 `anonymous`(SRI 需要 CORS)。 */
  crossOrigin?: "anonymous" | "use-credentials";
  /** 脚本加载上限,缺省 8000;超时抛 `script_load_failed`(本库注入的标签同时摘掉,宿主自己的标签保留)。 */
  loadTimeoutMs?: number;
}

/**
 * 加载 JSAPI 脚本并返回 `window.dd`。已有 `window.dd` 时不再注入;并发共用一次注入;
 * 失败(含超时)后清掉在途状态,重试会重新注入。首次加载成功后,之后传入的选项被忽略。
 * 同地址已有 `<script>`(宿主自己写的标签)时复用它,不改它的 `integrity` / `crossorigin`,失败也不摘它;
 * 能确认它已执行完(旧 WebView 的 `readyState`)而 `window.dd` 仍缺时立即失败(`no_dd_global`);
 * 无法确认时等它的 `load` / `error`:文档已就绪(`complete`,等待中变为就绪也算)时最多等 2 秒(到点 `no_dd_global`),
 * 文档还没就绪时等满 `loadTimeoutMs`(`load_timeout`)。
 */
export function loadDingTalkJsapi(options: LoadDingTalkJsapiOptions = {}): Promise<DingTalkJsApi> {
  const existing = readDd();
  if (existing) return Promise.resolve(existing);
  if (!loading) {
    const pending = injectScript(options);
    loading = pending;
    pending.catch(() => {
      if (loading === pending) loading = null;
    });
  }
  return loading;
}

function waitReady(dd: DingTalkJsApi, timeoutMs: number): Promise<void> {
  const ready = dd.ready;
  if (typeof ready !== "function") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new DingTalkAuthError("ready_timeout")), timeoutMs);
    try {
      ready.call(dd, () => {
        clearTimeout(timer);
        resolve();
      });
    } catch {
      clearTimeout(timer);
      reject(new DingTalkAuthError("ready_timeout", "ready_threw"));
    }
  });
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";
}

function failureDetail(error: unknown): string {
  if (typeof error === "string" && error) return error;
  if (typeof error === "object" && error !== null) {
    const { errorMessage, message } = error as { errorMessage?: unknown; message?: unknown };
    if (typeof errorMessage === "string" && errorMessage) return errorMessage;
    if (typeof message === "string" && message) return message;
  }
  return "request_failed";
}

function authFailure(error: unknown): DingTalkAuthError {
  return error instanceof DingTalkAuthError ? error : new DingTalkAuthError("authcode_failed", failureDetail(error));
}

function codeOf(result: unknown): string {
  const code = typeof result === "object" && result !== null ? (result as { code?: unknown }).code : undefined;
  if (typeof code !== "string" || code === "") throw new DingTalkAuthError("authcode_failed", "empty_auth_code");
  return code;
}

/**
 * 发起一次 authCode 请求。各 API 可能返回 thenable,也可能只触发回调,两路汇到同一个 `settled` 标志。
 * 同步抛错返回 undefined(调用方换下一个 API)。
 */
function attemptAuthCode(call: AuthCodeCall): Promise<string> | undefined {
  let settled = false;
  let resolveCode: (code: string) => void = () => undefined;
  let rejectCode: (error: unknown) => void = () => undefined;
  const promise = new Promise<string>((resolve, reject) => {
    resolveCode = resolve;
    rejectCode = reject;
  });
  const onSuccess = (result: unknown) => {
    if (settled) return;
    settled = true;
    try {
      resolveCode(codeOf(result));
    } catch (error) {
      rejectCode(error);
    }
  };
  const onFail = (error: unknown) => {
    if (settled) return;
    settled = true;
    rejectCode(authFailure(error));
  };
  let returned: unknown;
  try {
    returned = call({ onSuccess, onFail, success: onSuccess, fail: onFail });
  } catch {
    return undefined;
  }
  if (isThenable(returned)) returned.then(onSuccess, onFail);
  return promise;
}

function authCodeCalls(dd: DingTalkJsApi, corpId: string, clientId: string | null | undefined): AuthCodeCall[] {
  const calls: AuthCodeCall[] = [];
  const requestAuthCode = dd.requestAuthCode;
  if (typeof clientId === "string" && clientId !== "" && typeof requestAuthCode === "function") {
    calls.push((callbacks) => requestAuthCode.call(dd, { corpId, clientId, ...callbacks }));
  }
  const getCode = dd.getAuthCode;
  if (typeof getCode === "function") {
    calls.push(({ onSuccess, onFail }) => getCode.call(dd, { corpId, onSuccess, onFail }));
  }
  const permission = dd.runtime?.permission;
  const legacy = permission?.requestAuthCode;
  if (typeof legacy === "function") {
    calls.push(({ onSuccess, onFail }) => legacy.call(permission, { corpId, onSuccess, onFail }));
  }
  return calls;
}

/** 依次尝试可用 API,取第一个没有同步抛错的;全都不可用则 `jsapi_unavailable`。 */
function requestCode(dd: DingTalkJsApi, corpId: string, clientId: string | null | undefined): Promise<string> {
  for (const call of authCodeCalls(dd, corpId, clientId)) {
    const attempt = attemptAuthCode(call);
    if (attempt) return attempt;
  }
  return Promise.reject(new DingTalkAuthError("authcode_failed", "jsapi_unavailable"));
}

/** 超时后用 `finished` 显式封口:一次性码迟到也绝不再交给调用方。 */
function withTimeout(promise: Promise<string>, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let finished = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (settle: () => void) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      settle();
    };
    timer = setTimeout(() => finish(() => reject(new DingTalkAuthError("authcode_failed", "timeout"))), timeoutMs);
    promise.then(
      (code) => finish(() => resolve(code)),
      (error: unknown) => finish(() => reject(error)),
    );
  });
}

export interface GetAuthCodeOptions {
  /** 脚本地址 / 完整性哈希 / 加载上限,原样转给 `loadDingTalkJsapi`。 */
  script?: LoadDingTalkJsapiOptions;
  /** 非空时优先走 `dd.requestAuthCode`(新版应用);否则走 `getAuthCode` / `runtime.permission.requestAuthCode`。 */
  clientId?: string | null;
  /** 等 `dd.ready` 的上限,缺省 8000。 */
  readyTimeoutMs?: number;
  /** 等 authCode 的上限,缺省 8000。 */
  authCodeTimeoutMs?: number;
}

/** 取免登 authCode(一次性)。失败一律抛 `DingTalkAuthError`,`stage` 标明步骤。 */
export async function getAuthCode(corpId: string, options: GetAuthCodeOptions = {}): Promise<string> {
  const dd = await loadDingTalkJsapi(options.script);
  if (dd.env?.platform === "notInDingTalk") throw new DingTalkAuthError("not_in_dingtalk");
  await waitReady(dd, options.readyTimeoutMs ?? DEFAULT_TIMEOUT_MS);
  return withTimeout(requestCode(dd, corpId, options.clientId), options.authCodeTimeoutMs ?? DEFAULT_TIMEOUT_MS);
}
