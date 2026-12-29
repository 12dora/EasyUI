"use client";

/**
 * 隐水印挂载:`enabled` 且有载荷数字时按需加载 `invisible-layers`(含编码器 `./codec`,不进首屏),
 * 挂上编码底纹覆盖层;数字 / 屏幕深浅色 / 编码参数变化时整体重建(每分钟至多一次;先挂新层再撤旧层),
 * 关掉或卸载时撤掉。DPR 变化由覆盖层自己重画。
 * 挂不上不是篡改:一律不回调 onTamper,改回调 `onLayerError`(`WatermarkLayerError`):`load` 分包取不到、
 * `unsupported` 无 canvas / 浏览器不支持 mix-blend-mode、`render` 编码失败(含载荷不合法:长度 / 版本不对)或换 DPR 重画失败。
 * 输入没变化时不重试;被新输入顶掉的挂载(已取消)的失败不报。
 * 同一 `code` 只报一次,直到某次挂载成功:载荷每分钟换一次、会触发重建,`load` / `unsupported` 这类持久失败不会每分钟再报。
 */
import { useEffect, useRef } from "react";

import type { CodecScheme, CodecStyle } from "./codec/style";
import type { InvisibleLayer } from "./invisible-layers";
import type { WatermarkLayerError, WatermarkTamperReason } from "./types";

export interface InvisibleWatermarkInput {
  enabled: boolean;
  /** 载荷数字;`null` 时不挂。 */
  digits: string | null;
  /** 屏幕深浅色;`null`(水合首帧)时不挂。 */
  scheme: CodecScheme | null;
  /** 编码参数覆盖(按值比较,宿主每次给新对象也不重建;编码器并入缺省值并夹到安全范围)。 */
  codecStyle?: CodecStyle;
  onTamper?: (reason: WatermarkTamperReason) => void;
  /** 隐水印层挂不上 / 重画失败(与篡改无关,见上)。 */
  onLayerError?: (error: WatermarkLayerError) => void;
}

export function useInvisibleWatermark({ enabled, digits, scheme, codecStyle, onTamper, onLayerError }: InvisibleWatermarkInput): void {
  const tamperRef = useRef(onTamper);
  const errorRef = useRef(onLayerError);
  useEffect(() => {
    tamperRef.current = onTamper;
    errorRef.current = onLayerError;
  }, [onTamper, onLayerError]);
  // 已报过的错误类型:挂载成功后清空
  const reportedRef = useRef(new Set<WatermarkLayerError["code"]>());
  // 当前挂着的层:重建时先挂新层、挂好再撤旧层,中间不留空窗
  const currentRef = useRef<InvisibleLayer | null>(null);
  const cellPx = codecStyle?.cellPx;
  const amplitude = codecStyle?.amplitude;
  const band = codecStyle?.band;
  useEffect(() => {
    if (!enabled || !digits || !scheme) {
      currentRef.current?.destroy();
      currentRef.current = null;
      return;
    }
    let cancelled = false;
    const emit = (error: WatermarkLayerError) => {
      if (reportedRef.current.has(error.code)) return;
      reportedRef.current.add(error.code);
      errorRef.current?.(error);
    };
    const report = (error: WatermarkLayerError) => {
      if (!cancelled) emit(error);
    };
    void import("./invisible-layers")
      .then(
        (module) =>
          module
            .mountInvisibleLayer({
              digits,
              scheme,
              codecStyle: { cellPx, amplitude, band },
              onTamper: (reason) => tamperRef.current?.(reason),
              onLayerError: emit,
            })
            .then((layer) => {
              if (cancelled) return layer.destroy();
              reportedRef.current.clear();
              currentRef.current?.destroy();
              currentRef.current = layer;
            })
            // 挂不上:新层缺席(旧层若在则保留),不影响页面
            .catch((cause: unknown) => report(layerErrorOf(cause))),
        (cause: unknown) => report({ code: "load", cause }),
      );
    return () => {
      cancelled = true;
    };
  }, [enabled, digits, scheme, cellPx, amplitude, band]);
  useEffect(
    () => () => {
      currentRef.current?.destroy();
      currentRef.current = null;
    },
    [],
  );
}

/** mountInvisibleLayer 抛的是带 code 的 InvisibleLayerFailure;别的异常(不该有)按绘制失败算。 */
function layerErrorOf(cause: unknown): WatermarkLayerError {
  const code = (cause as { code?: unknown } | null)?.code;
  return code === "unsupported" || code === "render" ? { code, cause: (cause as { cause?: unknown }).cause ?? cause } : { code: "render", cause };
}
