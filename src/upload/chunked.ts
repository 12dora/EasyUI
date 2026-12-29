/**
 * 分片上传: 按服务端会话给的分片大小顺序 PUT, 支持断点续传、失败退避重试、进度与速度。
 *
 * 协议细节(建会话 / 续传 id / 409 对齐)归宿主的 `openSession` 与 `put`:
 * 这里只管「从 uploadedBytes 往后切、失败重试、可取消」。取消(signal)以 `AbortError` 拒绝, 不重试。
 *
 * 两条约定(避免悄悄丢分片或写错位置):
 * - 服务端回报的 `uploadedBytes` 是唯一事实(夹在 0..总长之间, 可以倒退); 只有它缺失 / 非有限数时才按已发送字节推进。
 * - 分片按序号寻址: 序号 = floor(偏移 / chunkSize), 字节从 `序号 * chunkSize` 起切。
 *   偏移不是 chunkSize 整数倍时(服务端只收了半个分片)会整片重发, 绝不把错位的字节塞进某个序号。
 */

import { isAbortError, readErrorInfo } from "../errors/error-info";
import { abortError, type UploadProgress } from "./multipart";

export interface ChunkSession {
  /** 服务端约定的分片字节数。 */
  chunkSize: number;
  /** 服务端已收字节数; 新会话为 0, 续传时大于 0。 */
  uploadedBytes: number;
  /**
   * 上传一个分片, 返回服务端此刻已收的总字节数(权威值: 409 对齐时返回服务端的数即可, 小于等于当前偏移也没关系)。
   */
  put(index: number, blob: Blob, extra: { signal?: AbortSignal }): Promise<{ uploadedBytes: number }>;
  complete(extra?: { signal?: AbortSignal }): Promise<unknown>;
}

/** 连续多轮没有进展(服务端回报不前进)时抛出的错误码。 */
export const UPLOAD_STALLED = "UPLOAD_STALLED";

export interface ChunkedProgress extends UploadProgress {
  /** 滑动平均速度(字节 / 秒); 还没有样本时为 0。 */
  bytesPerSecond: number;
}

export interface ChunkedUploadOptions {
  file: Blob;
  openSession(extra?: { signal?: AbortSignal }): Promise<ChunkSession>;
  onProgress?(progress: ChunkedProgress): void;
  signal?: AbortSignal;
  /** 单个分片失败后的最大重试次数, 默认 3。 */
  retries?: number;
  /** 连续多少轮服务端回报都没前进就放弃(抛 `code: "UPLOAD_STALLED"`), 默认 3。 */
  maxStalls?: number;
  /** 第 n 次(从 0 起)重试前的等待毫秒数, 默认 1s / 2s / 4s … 封顶 16s。 */
  retryDelay?(attempt: number): number;
  /** 判断错误是否值得重试; 默认: 非取消, 且不是 4xx 业务错误(408 / 429 除外)。 */
  shouldRetry?(error: unknown): boolean;
  /** 可注入, 便于测试; 默认 setTimeout, 取消时立即以 AbortError 拒绝。 */
  sleep?(ms: number, signal?: AbortSignal): Promise<void>;
  /** 可注入的毫秒时钟, 默认 `Date.now`。 */
  now?(): number;
}

/** 速度滑动平均的权重(新样本占比)。 */
const SPEED_ALPHA = 0.3;
const MAX_RETRY_DELAY_MS = 16_000;

/** 滑动平均: `previous` 为 0 时直接取本次样本; 时间差非正时保持原值。 */
export function nextSpeed(previous: number, bytes: number, elapsedMs: number): number {
  if (elapsedMs <= 0 || bytes < 0) return previous;
  const sample = bytes / (elapsedMs / 1000);
  return previous > 0 ? previous * (1 - SPEED_ALPHA) + sample * SPEED_ALPHA : sample;
}

export function defaultRetryDelay(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, MAX_RETRY_DELAY_MS);
}

export function defaultShouldRetry(error: unknown): boolean {
  if (isAbortError(error)) return false;
  const { status } = readErrorInfo(error);
  if (status === null) return true;
  return status >= 500 || status === 408 || status === 429;
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

interface Runtime {
  retries: number;
  maxStalls: number;
  retryDelay: (attempt: number) => number;
  shouldRetry: (error: unknown) => boolean;
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  now: () => number;
  signal: AbortSignal | undefined;
}

async function putWithRetry(session: ChunkSession, index: number, blob: Blob, rt: Runtime): Promise<number> {
  for (let attempt = 0; ; attempt += 1) {
    if (rt.signal?.aborted) throw abortError();
    try {
      return (await session.put(index, blob, { signal: rt.signal })).uploadedBytes;
    } catch (error) {
      if (rt.signal?.aborted) throw abortError();
      if (attempt >= rt.retries || !rt.shouldRetry(error)) throw error;
      await rt.sleep(rt.retryDelay(attempt), rt.signal);
    }
  }
}

function emit(options: ChunkedUploadOptions, loaded: number, total: number, bytesPerSecond: number): void {
  options.onProgress?.({ loaded, total, ratio: total > 0 ? Math.min(1, loaded / total) : 1, bytesPerSecond });
}

function clampBytes(value: number, total: number): number {
  return Math.min(Math.max(value, 0), total);
}

/** 服务端回报为准; 缺失 / 非有限数时才按「本片发完」推进。 */
function nextOffset(reported: unknown, fallback: number, total: number): number {
  return clampBytes(typeof reported === "number" && Number.isFinite(reported) ? reported : fallback, total);
}

function stalledError(offset: number, total: number): Error {
  const error = new Error(`Upload stalled at ${offset}/${total} bytes`);
  error.name = "UploadStalledError";
  return Object.assign(error, { code: UPLOAD_STALLED });
}

async function sendChunks(session: ChunkSession, options: ChunkedUploadOptions, rt: Runtime): Promise<void> {
  const total = options.file.size;
  const { chunkSize } = session;
  let offset = clampBytes(session.uploadedBytes, total);
  let speed = 0;
  let stalls = 0;
  emit(options, offset, total, speed);
  while (offset < total) {
    const index = Math.floor(offset / chunkSize);
    const start = index * chunkSize;
    const blob = options.file.slice(start, Math.min(start + chunkSize, total));
    const startedAt = rt.now();
    const reported = await putWithRetry(session, index, blob, rt);
    const next = nextOffset(reported, start + blob.size, total);
    stalls = next > offset ? 0 : stalls + 1;
    if (stalls >= rt.maxStalls) throw stalledError(next, total);
    if (next > offset) speed = nextSpeed(speed, next - offset, rt.now() - startedAt);
    offset = next;
    emit(options, offset, total, speed);
  }
}

/** 把可选项收敛成带默认值的运行时配置。 */
function createRuntime(options: ChunkedUploadOptions): Runtime {
  return {
    retries: Math.max(0, options.retries ?? 3),
    maxStalls: Math.max(1, options.maxStalls ?? 3),
    retryDelay: options.retryDelay ?? defaultRetryDelay,
    shouldRetry: options.shouldRetry ?? defaultShouldRetry,
    sleep: options.sleep ?? defaultSleep,
    now: options.now ?? Date.now,
    signal: options.signal,
  };
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw abortError();
}

export async function uploadChunked(options: ChunkedUploadOptions): Promise<unknown> {
  const { signal } = options;
  throwIfAborted(signal);
  const rt = createRuntime(options);
  const session = await options.openSession({ signal });
  if (!(session.chunkSize > 0)) throw new RangeError("chunkSize must be positive");
  throwIfAborted(signal);
  await sendChunks(session, options, rt);
  throwIfAborted(signal);
  return session.complete({ signal });
}
