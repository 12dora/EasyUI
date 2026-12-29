"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import type { WatermarkResolution } from "./types";

export interface WatermarkResolveState {
  /** 查询账号中(数据加载)。 */
  loading: boolean;
  data: WatermarkResolution | null;
  failed: boolean;
  /** 失败是否值得重试:`resolve` 以带 4xx `status` 的错误拒绝(如数字串不合法 422)时为 false。 */
  retryable: boolean;
  retry: () => void;
}

const IDLE: Omit<WatermarkResolveState, "retry"> = { loading: false, data: null, failed: false, retryable: true };

/** 4xx(请求本身有问题,重试也不会成功;408 / 429 除外);读 `error.status` 或 `error.response.status`。 */
function isClientError(error: unknown): boolean {
  const record = error as { status?: unknown; response?: { status?: unknown } } | null;
  const status = typeof record?.status === "number" ? record.status : record?.response?.status;
  return typeof status === "number" && status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** 解出数字串后调宿主 `resolve(digits)`;数字串变了丢弃旧请求的结果。 */
export function useWatermarkResolve(digits: string | null, resolve: (digits: string) => Promise<WatermarkResolution>): WatermarkResolveState {
  const resolveRef = useRef(resolve);
  useLayoutEffect(() => {
    resolveRef.current = resolve;
  });
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Omit<WatermarkResolveState, "retry">>(IDLE);

  useEffect(() => {
    if (!digits) {
      setState(IDLE);
      return undefined;
    }
    let live = true;
    setState({ ...IDLE, loading: true });
    resolveRef.current(digits).then(
      (data) => live && setState({ ...IDLE, data }),
      (error: unknown) => live && setState({ ...IDLE, failed: true, retryable: !isClientError(error) }),
    );
    return () => {
      live = false;
    };
  }, [digits, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
