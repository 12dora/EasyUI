/**
 * multipart 上传(XMLHttpRequest: fetch 没有上传进度)。
 *
 * 错误形状对齐宿主的 `PlatformRequestError(message, status, detail)`, 0.3.0 的 `readErrorInfo` 能直接读:
 * HTTP 失败 → `UploadRequestError { status, detail: 解析后的 JSON 响应体 }`; 网络中断 → `TypeError("Network error")`;
 * 取消(signal)→ `DOMException("AbortError")`。
 */

import { uploadFileName } from "./inspect-file";

export interface UploadProgress {
  loaded: number;
  total: number;
  /** 0–1。 */
  ratio: number;
}

export interface MultipartUploadOptions<T = unknown> {
  url: string;
  /** 表单字段名, 默认 `file`。 */
  field?: string;
  /** 默认 `uploadFileName(file)`: 名字没有扩展名时按 MIME 补全(钉钉安卓相册)。 */
  fileName?: string;
  /** 鉴权等请求头。`Content-Type` 会被忽略 —— 必须由浏览器带上 multipart boundary。 */
  headers?: Record<string, string>;
  /**
   * XHR 只有「是否跨域带凭据」一个开关(`withCredentials`): `include`(默认)跨域也带 cookie;
   * `same-origin` 只在同源时带(XHR 同源请求总会带 cookie, 无法关闭)。不支持 `omit`, 因此类型里不提供。
   */
  credentials?: "include" | "same-origin";
  onProgress?(progress: UploadProgress): void;
  signal?: AbortSignal;
  /** 自定义响应解析; 默认把响应体当 JSON(空体 / 非 JSON 为 null)。 */
  parse?(xhr: XMLHttpRequest): T;
}

/** HTTP 状态非 2xx。`detail` 是解析后的响应体(非 JSON 时为 null), 供 `readErrorInfo` 展开。 */
export class UploadRequestError extends Error {
  readonly status: number;
  readonly detail: unknown;

  constructor(message: string, status: number, detail: unknown) {
    super(message);
    this.name = "UploadRequestError";
    this.status = status;
    this.detail = detail;
  }
}

export function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

export function parseJsonBody(xhr: Pick<XMLHttpRequest, "responseText">): unknown {
  try {
    return xhr.responseText ? (JSON.parse(xhr.responseText) as unknown) : null;
  } catch {
    return null;
  }
}

function stringField(body: unknown, key: string): string | null {
  if (typeof body !== "object" || body === null) return null;
  const value = (body as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** 文案取服务端给的 detail / message; 否则用库通用句式(`readErrorInfo` 会把它当作非人话忽略)。 */
function failureOf(xhr: XMLHttpRequest): UploadRequestError {
  const body = parseJsonBody(xhr);
  const message = stringField(body, "detail") ?? stringField(body, "message") ?? `Request failed with status code ${xhr.status}`;
  return new UploadRequestError(message, xhr.status, body);
}

function reportProgress(event: ProgressEvent, onProgress: MultipartUploadOptions["onProgress"]): void {
  if (!onProgress || !event.lengthComputable || event.total <= 0) return;
  onProgress({ loaded: event.loaded, total: event.total, ratio: Math.min(1, event.loaded / event.total) });
}

/** Blob 没有 name, File 有。 */
function blobName(file: Blob): string {
  const name = (file as { name?: unknown }).name;
  return typeof name === "string" ? name : "";
}

function buildForm(file: Blob, options: MultipartUploadOptions<unknown>): FormData {
  const form = new FormData();
  const name = options.fileName ?? uploadFileName({ name: blobName(file), type: file.type });
  form.append(options.field ?? "file", file, name);
  return form;
}

function applyHeaders(xhr: XMLHttpRequest, headers: Record<string, string> | undefined): void {
  for (const [key, value] of Object.entries(headers ?? {})) {
    if (key.toLowerCase() !== "content-type") xhr.setRequestHeader(key, value);
  }
}

export function uploadMultipart<T = unknown>(file: Blob, options: MultipartUploadOptions<T>): Promise<T> {
  const { signal } = options;
  if (signal?.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const onSignalAbort = (): void => xhr.abort();
    const finish = (settle: () => void): void => {
      signal?.removeEventListener("abort", onSignalAbort);
      settle();
    };
    xhr.open("POST", options.url);
    xhr.withCredentials = (options.credentials ?? "include") === "include";
    applyHeaders(xhr, options.headers);
    xhr.upload.onprogress = (event) => reportProgress(event, options.onProgress);
    xhr.onload = () =>
      finish(() => {
        if (xhr.status < 200 || xhr.status >= 300) return reject(failureOf(xhr));
        try {
          resolve(options.parse ? options.parse(xhr) : (parseJsonBody(xhr) as T));
        } catch (error) {
          reject(error);
        }
      });
    xhr.onerror = () => finish(() => reject(new TypeError("Network error")));
    xhr.onabort = () => finish(() => reject(abortError()));
    signal?.addEventListener("abort", onSignalAbort, { once: true });
    xhr.send(buildForm(file, options));
  });
}
