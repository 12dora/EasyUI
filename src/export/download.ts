import { detectWebView } from "../errors/report";

/**
 * 把内存里的内容交给浏览器下载。仅浏览器可用。
 *
 * 路径:`Blob` → object URL → 隐藏的 `<a download>` 点击 → 稍后 revoke。
 * 移动端内置浏览器(钉钉 / 微信 / 飞书 WebView,按 UA 同时含容器标记与移动端标记识别)会静默忽略 `blob:` 下载,且没有可靠的兜底——
 * 在当前页打开 `blob:` 会把 SPA 换成原始文本——所以这里**不尝试**,返回 `"unsupported"`;
 * 这三个客户端的桌面版(Chromium / Electron 内核)同样带容器标记,但支持 `blob:` 锚点下载,照常下载。
 * 宿主据此改走服务端签名链接,交给 `DownloadLinkDialog`(复制链接 / 用系统浏览器打开)。
 * 没有 `document`(服务端)或浏览器不支持 `download` 属性时同样返回 `"unsupported"`。
 */

export type BrowserDownloadResult =
  /** 已交给浏览器(浏览器是否真的保存文件取决于用户设置,此处无法得知)。 */
  | "started"
  /** 当前环境没有可靠的下载路径:服务端、移动端内置 WebView、不支持 `download` 属性。未创建任何 URL,也未触碰页面。 */
  | "unsupported"
  /** 本可下载但出错:无法创建 object URL、点击抛错。 */
  | "failed";

const REVOKE_DELAY_MS = 10_000;
const DEFAULT_MIME = "text/csv;charset=utf-8";
const UNSAFE_FILENAME_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g;

function toBlob(data: Blob | string, mime: string | undefined): Blob {
  if (typeof data === "string") return new Blob([data], { type: mime ?? DEFAULT_MIME });
  return mime && data.type !== mime ? new Blob([data], { type: mime }) : data;
}

const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony/i;

/** 移动端内置浏览器:UA 含钉钉 / 微信 / 飞书标记且是移动设备。桌面客户端(Windows / Mac)不算。 */
export function isMobileEmbeddedWebView(userAgent: string): boolean {
  return detectWebView(userAgent) !== "browser" && MOBILE_UA.test(userAgent);
}

function canClickDownloadAnchor(): boolean {
  if (typeof document === "undefined" || typeof HTMLAnchorElement === "undefined" || !("download" in HTMLAnchorElement.prototype)) return false;
  const userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  return !isMobileEmbeddedWebView(userAgent);
}

function canDownload(): boolean {
  if (!canClickDownloadAnchor() || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return false;
  return true;
}

function sanitizeFileName(filename: string): string {
  return filename.replace(UNSAFE_FILENAME_CHARS, "_") || "download";
}

function clickAnchor(url: string, filename: string): void {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
  }
}

function documentBase(): string {
  if (typeof document !== "undefined" && document.baseURI) return document.baseURI;
  return typeof window !== "undefined" && window.location ? window.location.href : "";
}

function currentOrigin(): string {
  if (typeof window === "undefined" || !window.location) return "";
  const origin = window.location.origin;
  return origin && origin !== "null" ? origin : "";
}

type DownloadTarget = { kind: "direct" | "cors-http"; href: string } | { kind: "invalid" };

/** 只按文档基址解析一次(与 `<a>` 的解析一致,`<base href>` 也算),之后一律用这个绝对地址。 */
function resolveDownloadTarget(raw: string): DownloadTarget {
  if (/^(blob|data):/i.test(raw)) return { kind: "direct", href: raw };
  try {
    const base = documentBase();
    const parsed = base ? new URL(raw, base) : new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { kind: "invalid" };
    const origin = currentOrigin();
    return { kind: origin && parsed.origin === origin ? "direct" : "cors-http", href: parsed.href };
  } catch {
    return { kind: "invalid" };
  }
}

type DownloadFileName = string | ((blob?: Blob) => string);

function resolveFileName(filename: DownloadFileName, blob?: Blob): string {
  return sanitizeFileName(typeof filename === "function" ? filename(blob) : filename);
}

async function fetchCrossOriginDownload(href: string, filename: DownloadFileName): Promise<BrowserDownloadResult> {
  if (!canDownload() || typeof fetch !== "function") return "unsupported";
  try {
    const response = await fetch(href);
    if (!response.ok) return "failed";
    const blob = await response.blob();
    return triggerBrowserDownload(blob, resolveFileName(filename, blob));
  } catch {
    return "failed";
  }
}

/**
 * 把已有的地址交给浏览器下载:
 * - `blob:` / `data:` / 同源 `http(s):` 直接走隐藏 `<a download>`,不额外创建或释放 object URL;
 * - 跨域 `http(s):` 先经 CORS `fetch` 取为 `Blob` 再走 `triggerBrowserDownload`,永不把当前页导航走。
 */
export async function downloadFromUrl(url: string, filename: DownloadFileName): Promise<BrowserDownloadResult> {
  const raw = url.trim();
  const target: DownloadTarget = raw ? resolveDownloadTarget(raw) : { kind: "invalid" };
  if (target.kind === "invalid") return "failed";
  if (!canClickDownloadAnchor()) return "unsupported";
  if (target.kind === "cors-http") return fetchCrossOriginDownload(target.href, filename);
  try {
    clickAnchor(target.href, resolveFileName(filename));
    return "started";
  } catch {
    return "failed";
  }
}

/**
 * @param data 文本或 Blob;文本按 `mime` 包成 Blob(缺省 `text/csv;charset=utf-8`)。
 * @param filename 含扩展名;路径分隔符等不合法字符会被替换成 `_`。
 * @returns `"started"` | `"unsupported"` | `"failed"`,永不抛错、永不导航当前页。
 */
export function triggerBrowserDownload(data: Blob | string, filename: string, mime?: string): BrowserDownloadResult {
  if (!canDownload()) return "unsupported";
  const safeName = sanitizeFileName(filename);
  let url: string;
  try {
    url = URL.createObjectURL(toBlob(data, mime));
  } catch {
    return "failed";
  }
  // 延后释放:Safari 需要 URL 在点击之后仍存活一会儿
  const release = () => setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  try {
    clickAnchor(url, safeName);
  } catch {
    release();
    return "failed";
  }
  release();
  return "started";
}
