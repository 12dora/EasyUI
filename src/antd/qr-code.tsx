"use client";

import { QRCode } from "antd";
import { useImperativeHandle, useRef, type Ref } from "react";

import { LIGHT_NEUTRALS } from "../appearance/dark";
import type { UiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { useDefaultLabels } from "../use-default-labels";
import { QR_CODE_LABEL_CATALOG, type QrCodeLabels } from "./misc-widget-labels";

/*
 * 二维码:antd QRCode 薄适配。始终深色码点 + 浅色衬底(暗色模式下同样留白底,保证可扫),
 * 状态浮层文案走库内目录;读屏名称说明用途,绝不朗读编码内容(可能是密钥)。
 */

export type QrCodeStatus = "active" | "expired" | "loading" | "scanned";

export interface QrCodeHandle {
  /**
   * 下载为 PNG;`filename` 不带扩展名时补 `.png`。返回 PNG data URL(未渲染时 null):
   * iOS Safari / 钉钉等 WebView 不支持 `<a download>`,宿主拿它自行展示(长按保存)或交给容器 API。
   */
  download(filename: string): Promise<string | null>;
}

export interface QrCodeProps {
  value: string;
  /** 边长 px,默认 160。 */
  size?: number;
  /** 默认 `svg`(清晰、可打印);`canvas` 仅在需要像素输出时用。 */
  type?: "svg" | "canvas";
  status?: QrCodeStatus;
  /** 过期浮层的「刷新」;不给时不出按钮。 */
  onRefresh?: () => void;
  errorLevel?: "L" | "M" | "Q" | "H";
  /** 用途说明,如「扫码绑定身份验证器」;缺省取目录 `label`。 */
  "aria-label"?: string;
  labels?: Partial<QrCodeLabels>;
  locale?: UiLocale;
  className?: string;
  testId?: string;
  ref?: Ref<QrCodeHandle>;
}

function pngName(filename: string): string {
  return /\.png$/i.test(filename) ? filename : `${filename}.png`;
}

function saveUrl(url: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = pngName(filename);
  // 挂到文档上再点:部分浏览器不处理游离节点的 download。
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

/** SVG → PNG:序列化后画到同尺寸 canvas。 */
function svgToPngUrl(svg: SVGSVGElement, size: number): Promise<string> {
  const source = new XMLSerializer().serializeToString(svg);
  const image = new Image();
  return new Promise((resolve, reject) => {
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) { reject(new Error("canvas unavailable")); return; }
      context.fillStyle = LIGHT_NEUTRALS.paper; context.fillRect(0, 0, size, size);
      context.drawImage(image, 0, 0, size, size);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => reject(new Error("svg render failed"));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  });
}

async function downloadFrom(root: HTMLElement | null, size: number, filename: string): Promise<string | null> {
  // 只取码本身:antd 把状态浮层渲染在码之前,浮层里的图标不能被当成二维码导出。
  const canvas = root?.querySelector<HTMLCanvasElement>(":scope > * > canvas");
  const svg = root?.querySelector<SVGSVGElement>(":scope > * > svg:last-child");
  const url = canvas ? canvas.toDataURL("image/png") : svg ? await svgToPngUrl(svg, size) : null;
  if (url) saveUrl(url, filename);
  return url;
}

function StatusOverlay({ status, labels, onRefresh, testId }: { status: Exclude<QrCodeStatus, "active">; labels: QrCodeLabels; onRefresh?: () => void; testId?: string }) {
  const text = status === "expired" ? labels.expired : status === "scanned" ? labels.scanned : labels.loading;
  return (
    <div className="flex flex-col items-center gap-2 text-caption text-ink" role="status" data-test-id={testId ? `${testId}-status` : undefined}>
      <span>{text}</span>
      {status === "expired" && onRefresh ? <Button size="sm" variant="ghost" onClick={onRefresh} testId={testId ? `${testId}-refresh` : undefined}>{labels.refresh}</Button> : null}
    </div>
  );
}

export function QrCode({ value, size = 160, type = "svg", status = "active", onRefresh, errorLevel = "M", labels, locale, className, testId, ref, ...rest }: QrCodeProps) {
  const text = useDefaultLabels(QR_CODE_LABEL_CATALOG, labels, locale);
  const rootRef = useRef<HTMLDivElement>(null);
  // 浮层里有「刷新」按钮时不能用 img(子节点会被读屏忽略),改为 group。
  useImperativeHandle(ref, () => ({ download: (filename) => downloadFrom(rootRef.current, size, filename) }), [size]);
  return (
    <div ref={rootRef} role={status === "active" ? "img" : "group"} aria-label={rest["aria-label"] ?? text.label} aria-busy={status === "loading" || undefined} data-status={status} className={["inline-flex rounded border border-hairline p-2", className].filter(Boolean).join(" ")} style={{ background: LIGHT_NEUTRALS.paper }} data-test-id={testId}>
      <QRCode
        value={value}
        size={size}
        type={type}
        status={status}
        errorLevel={errorLevel}
        bordered={false}
        color={LIGHT_NEUTRALS.ink}
        bgColor={LIGHT_NEUTRALS.paper}
        onRefresh={onRefresh}
        statusRender={(info) => <StatusOverlay status={info.status} labels={text} onRefresh={onRefresh} testId={testId} />}
      />
    </div>
  );
}
