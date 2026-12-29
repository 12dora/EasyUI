"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { inspectFile, type UploadRejection } from "../../upload/inspect-file";
import { MAX_DECODE_EDGE } from "./constants";
import { runDecodeInWorker, type CornerQuad, type DecodePath } from "./decode-worker";
import { fileToSources } from "./image-io";
import type { DecodeResult, PixelBuffer } from "./types";

/** `imageTooLarge` = 文件头声明的像素数过大(不解码);`timeout` = 解码超时(Worker 已终止)。 */
export type WatermarkDecodeError = "typeNotAllowed" | "tooLarge" | "imageTooLarge" | "readFailed" | "decodeFailed" | "timeout";

export type { CornerQuad, DecodePath };

export interface DecodeSource {
  /** 源图(长边 ≤ 4096,EXIF 已转正):四角层显示与矫正取样。 */
  pixels: PixelBuffer;
  /** 降到 `MAX_DECODE_EDGE` 的一份:直接解码与原图视图都用它,不把 64 MiB 复制进 Worker。 */
  decodePixels: PixelBuffer;
  /** 原文件的 object URL,给「原图」页签与四角矫正层显示。 */
  url: string;
}

export interface WatermarkDecodeState {
  /** 读图或解码进行中。 */
  busy: boolean;
  source: DecodeSource | null;
  /** 四角矫正后的图;null = 解的是原图。 */
  rectified: PixelBuffer | null;
  result: DecodeResult | null;
  error: WatermarkDecodeError | null;
  /** 最近一次解码实际走的路径;还没解过为 null。 */
  path: DecodePath | null;
}

export interface WatermarkDecodeControls {
  state: WatermarkDecodeState;
  pickFile: (file: File) => void;
  rectify: (corners: CornerQuad) => void;
}

const INITIAL: WatermarkDecodeState = { busy: false, source: null, rectified: null, result: null, error: null, path: null };
const IMAGE_ACCEPT = "image/*";

/**
 * 还原流程:预检(字节数)→ 读文件头尺寸(像素数过大拒收)→ 读像素(只解一次)→ Worker 解码(超时终止);
 * 换图 / 矫正 / 卸载时中止上一轮,过期结果丢弃。
 */
export function useWatermarkDecode(maxBytes?: number): WatermarkDecodeControls {
  const [state, setState] = useState<WatermarkDecodeState>(INITIAL);
  const seq = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const sourceRef = useRef<DecodeSource | null>(null);

  useEffect(
    () => () => {
      // 让还在读图的那一轮过期:读完后自行 revoke,不再写 state。
      seq.current += 1;
      controller.current?.abort();
      revokeSource(sourceRef.current);
      sourceRef.current = null;
    },
    [],
  );

  const begin = useCallback((): { token: number; signal: AbortSignal } => {
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    seq.current += 1;
    return { token: seq.current, signal: next.signal };
  }, []);

  const decode = useCallback(async (pixels: PixelBuffer, token: number, signal: AbortSignal, corners?: CornerQuad) => {
    const used: { path: DecodePath | null } = { path: null };
    try {
      const { rectified, ...result } = await runDecodeInWorker(pixels, { signal, corners, onPath: (path) => (used.path = path) });
      if (token === seq.current) setState((prev) => ({ ...prev, busy: false, result, path: used.path, rectified: corners ? (rectified ?? null) : prev.rectified }));
    } catch (error) {
      const code = errorCode(error) === "timeout" ? "timeout" : "decodeFailed";
      if (token === seq.current && !signal.aborted) setState((prev) => ({ ...prev, busy: false, error: code }));
    }
  }, []);

  const pickFile = useCallback(
    (file: File) => {
      const rejection = inspectFile(file, { accept: IMAGE_ACCEPT, maxBytes });
      const { token, signal } = begin();
      if (rejection) {
        // 错误说的是新文件:清掉旧图与旧结果,免得错误挂在上一张截图的用户 / 时间上方。
        clearSource(sourceRef);
        setState({ ...INITIAL, error: rejectionError(rejection) });
        return;
      }
      setState((prev) => ({ ...prev, busy: true, error: null }));
      void loadSource(file).then((loaded) => {
        const source = "error" in loaded ? null : loaded;
        if (token !== seq.current) {
          revokeSource(source);
          return;
        }
        if (!source) {
          clearSource(sourceRef);
          setState({ ...INITIAL, error: "error" in loaded ? loaded.error : "readFailed" });
          return;
        }
        revokeSource(sourceRef.current);
        sourceRef.current = source;
        setState({ ...INITIAL, busy: true, source });
        void decode(source.decodePixels, token, signal);
      });
    },
    [begin, decode, maxBytes],
  );

  const rectify = useCallback(
    (corners: CornerQuad) => {
      const source = sourceRef.current;
      if (!source) return;
      const { token, signal } = begin();
      // 矫正在 Worker 里做(输出长边封顶),点击处理不卡;旧矫正图留到新图回来再换。
      setState((prev) => ({ ...prev, busy: true, result: null, error: null }));
      void decode(source.pixels, token, signal, corners);
    },
    [begin, decode],
  );

  return { state, pickFile, rectify };
}

/** 读图(只解一次,先查文件头尺寸);失败给出界面错误。 */
async function loadSource(file: File): Promise<DecodeSource | { error: WatermarkDecodeError }> {
  try {
    const { pixels, decodePixels } = await fileToSources(file, MAX_DECODE_EDGE);
    return { pixels, decodePixels, url: URL.createObjectURL(file) };
  } catch (error) {
    return { error: errorCode(error) === "too_large" ? "imageTooLarge" : "readFailed" };
  }
}

/** `ImageTooLargeError` / `DecodeTimeoutError` 带的 `code`(按字段认,跨分包 / Worker 边界也成立)。 */
function errorCode(error: unknown): string | null {
  return error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : null;
}

function clearSource(ref: { current: DecodeSource | null }): void {
  revokeSource(ref.current);
  ref.current = null;
}

function revokeSource(source: DecodeSource | null): void {
  if (source) URL.revokeObjectURL(source.url);
}

function rejectionError(rejection: UploadRejection): WatermarkDecodeError {
  if (rejection === "tooLarge") return "tooLarge";
  return rejection === "typeNotAllowed" ? "typeNotAllowed" : "readFailed";
}
