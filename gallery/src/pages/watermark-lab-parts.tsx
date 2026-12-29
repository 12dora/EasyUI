"use client";

import { Card, CardBody, DescriptionList, formatMoney, Portal, Sparkline, StatusBadge } from "@easy-enterprise/ui";
import {
  DEFAULT_WATERMARK_SETTINGS,
  issuedAt,
  packPayload,
  PAYLOAD_VERSION,
  unpackPayload,
  type CodecStyle,
  type WatermarkIdentity,
  type WatermarkSession,
  type WatermarkSettings,
} from "@easy-enterprise/ui/watermark";
import { decodeWatermarkImage, type DecodeDiagnostics, type WatermarkResolution } from "@easy-enterprise/ui/watermark/decoder";
import { EasyWatermark } from "@easy-enterprise/ui/watermark/react";
import { useEffect, useMemo } from "react";

/* 水印实验室的零件:生产水印层(EasyWatermark,只覆盖编码参数)、仿真业务页、页内解码钩子(Playwright 鲁棒性矩阵调用)。 */

export type LabTheme = "light" | "dark";

export interface LabConfig {
  theme: LabTheme;
  wmId: number;
  minute: number;
  /** 调制深度(色阶,峰峰值,深色自动按比例减弱);null = 编码缺省。 */
  amplitude: number | null;
  /** 载波中心周期(CSS px);null = 编码缺省。 */
  band: number | null;
  /** 每格 CSS px;null = 编码缺省。 */
  cellPx: number | null;
  /** 明水印(姓名 + 账号)。 */
  visible: boolean;
}

/** 演示用 4 位后缀:真实后缀由服务端 HMAC 生成,浏览器不验签。 */
const DEMO_HMAC = "0000";

export function labDigits(config: Pick<LabConfig, "wmId" | "minute">): string {
  return `${packPayload({ version: PAYLOAD_VERSION, siteId: 0, userWmId: config.wmId, minute: config.minute })}${DEMO_HMAC}`;
}

const LAB_IDENTITY: WatermarkIdentity = { name: "王小明", username: "wangxm", employeeNumber: "ET-00123" };
const LAYER_STYLE = { position: "fixed", inset: 0, pointerEvents: "none", zIndex: 2000 } as const;
const toBody = () => document.body;

/**
 * 生产水印层:`EasyWatermark` 明水印 + 隐水印(中性基座上的零均值带通频域模板,挂在 body、固定铺满视口,multiply / screen 混合),
 * 只经 `codecStyle` 覆盖幅度 / 载波周期 / 格边长(缺省取编码缺省值,实验室不抄数字)。明水印包裹层经 Portal 挂到 body 并固定铺满视口,和宿主包住整个外壳一样盖住导航与工具栏
 * (陈列站舞台是 container query 容器,里面的 fixed 只盖得住舞台)。
 */
export function LabWatermark({ config, digits }: { config: LabConfig; digits: string }) {
  const settings = useMemo<WatermarkSettings>(
    () => ({ ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: config.visible, invisibleEnabled: true, includeAccount: true }),
    [config.visible],
  );
  const session = useMemo<WatermarkSession>(
    () => ({ wmId: config.wmId, siteId: 0, serverTime: new Date().toISOString(), minute: config.minute, payloadDigits: digits }),
    [config.wmId, config.minute, digits],
  );
  const codecStyle = useMemo(() => labCodecStyle(config), [config]);
  return (
    <Portal container={toBody}>
      <div aria-hidden="true" style={LAYER_STYLE} data-test-id="watermark-lab-layer">
        <EasyWatermark settings={settings} identity={LAB_IDENTITY} session={session} codecStyle={codecStyle} className="h-full" testId="watermark-lab-mark">
          <div className="h-full" />
        </EasyWatermark>
      </div>
    </Portal>
  );
}

/** 实验室参数 → 编码参数覆盖(null = 取编码缺省,不写进对象)。 */
export function labCodecStyle(config: Pick<LabConfig, "amplitude" | "band" | "cellPx">): CodecStyle {
  return {
    ...(config.amplitude === null ? {} : { amplitude: config.amplitude }),
    ...(config.band === null ? {} : { band: config.band }),
    ...(config.cellPx === null ? {} : { cellPx: config.cellPx }),
  };
}

/** 页面期间切到深色(`<html data-color-scheme>`),离开时还原。 */
export function useLabColorScheme(theme: LabTheme): void {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-color-scheme");
    if (theme === "dark") root.setAttribute("data-color-scheme", "dark");
    else root.removeAttribute("data-color-scheme");
    return () => {
      if (previous === null) root.removeAttribute("data-color-scheme");
      else root.setAttribute("data-color-scheme", previous);
    };
  }, [theme]);
}

const ROWS = Array.from({ length: 40 }, (_, index) => ({
  id: `SO-${String(20260 + index)}`,
  customer: ["华东分部", "华南分部", "西南分部", "华北分部"][index % 4]!,
  owner: ["王小明", "张三", "李四", "alice"][index % 4]!,
  amount: 12_000 + ((index * 7919) % 90_000),
  status: index % 5 === 0 ? "pending" : "success",
}));

const STATUS_LABELS = { pending: "待审批", success: "已完成" };

/** 仿真业务页:浅底卡片、40 行表格、表单、走势图(高通 × 权重要把 UI 内容压下去)。 */
export function RealisticPage() {
  return (
    <div className="grid min-w-0 gap-4 ws-lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card>
        <CardBody className="overflow-x-auto">
          <OrderTable />
        </CardBody>
      </Card>
      <div className="flex min-w-0 flex-col gap-4">
        <Card>
          <CardBody className="flex flex-col gap-2">
            <span className="text-caption text-ink-faint">本月回款</span>
            <span className="text-section-title font-semibold tabular-nums">{formatMoney(1_284_000, { currency: "CNY" })}</span>
            <Sparkline values={[12, 18, 15, 22, 28, 24, 31, 35, 33, 40]} width={240} height={48} area aria-label="本月回款走势" />
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <DescriptionList
              title="客户资料"
              layout="pairs"
              items={[
                { key: "name", label: "名称", value: "华东分部" },
                { key: "contact", label: "联系人", value: "张三" },
                { key: "email", label: "邮箱", value: "alice@example.com" },
                { key: "address", label: "地址", value: "上海市示例路 1 号" },
              ]}
            />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function OrderTable() {
  return (
    <table className="w-full text-body">
      <thead>
        <tr className="border-b border-hairline text-left text-caption text-ink-faint">
          <th className="py-2 pr-3 font-medium">单号</th>
          <th className="py-2 pr-3 font-medium">客户</th>
          <th className="py-2 pr-3 font-medium">负责人</th>
          <th className="py-2 pr-3 text-right font-medium">金额</th>
          <th className="py-2 font-medium">状态</th>
        </tr>
      </thead>
      <tbody>
        {ROWS.map((row) => (
          <tr key={row.id} className="border-b border-hairline last:border-b-0">
            <td className="py-2 pr-3 tabular-nums">{row.id}</td>
            <td className="py-2 pr-3">{row.customer}</td>
            <td className="py-2 pr-3">{row.owner}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(row.amount)}</td>
            <td className="py-2">
              <StatusBadge status={row.status} labels={STATUS_LABELS} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 演示 resolve:本地拆数字串回一个虚构账号(真实宿主转发到服务端 resolve,由服务端验签)。 */
export async function demoResolve(digits: string): Promise<WatermarkResolution> {
  const payload = unpackPayload(digits);
  return {
    valid: digits.endsWith(DEMO_HMAC),
    version: payload.version,
    siteId: payload.siteId,
    siteMatch: true,
    wmId: payload.userWmId,
    minute: payload.minute,
    time: issuedAt(payload.minute).toISOString(),
    user: { userId: `demo-${payload.userWmId}`, name: "王小明", username: "wangxm", employeeNumber: "ET-00123", email: "wangxm@example.com", active: true },
  };
}

export interface LabVariant {
  /** 截图 data URL(PNG 或 JPEG)。 */
  dataUrl: string;
  /** 先裁剪(图片像素,左上角起点固定在 (x, y))。 */
  crop?: { x: number; y: number; width: number; height: number };
  /** 再缩放(0–1)。 */
  scale?: number;
  /** 最后按 JPEG 重新编码的质量(0–1)。 */
  quality?: number;
  /** 解码前把长边封顶到这么多像素(诊断用,主线程不解超大图)。 */
  maxEdge?: number;
  /** 水印按这套(非缺省)编码参数画的:解码用同一套。 */
  style?: CodecStyle;
}

export interface LabDecodeOutcome {
  ok: boolean;
  digits: string | null;
  width: number;
  height: number;
  /** 诊断(只在实验室显示):模板砖边向量与命中线数 / 同步得分。 */
  lattice: DecodeDiagnostics["lattice"];
  syncScore: number;
  error: string | null;
  ms: number;
}

/** Playwright 经 `window.__easyWatermarkLab.decode(variant)` 调用:裁剪 → 缩放 → JPEG → 同线程解码。 */
export async function decodeVariant(variant: LabVariant): Promise<LabDecodeOutcome> {
  const image = await loadImage(variant.dataUrl);
  const edge = Math.max(image.naturalWidth, image.naturalHeight);
  const capped = variant.maxEdge && edge > variant.maxEdge ? { ...variant, scale: (variant.scale ?? 1) * (variant.maxEdge / edge) } : variant;
  let canvas = drawVariant(image, capped);
  if (variant.quality !== undefined) canvas = drawVariant(await reencode(canvas, variant.quality), {});
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const started = performance.now();
  const result = decodeWatermarkImage({ width: pixels.width, height: pixels.height, data: pixels.data }, { style: variant.style });
  return {
    ok: result.ok,
    digits: result.digits ?? null,
    width: canvas.width,
    height: canvas.height,
    lattice: result.diagnostics.lattice,
    syncScore: result.diagnostics.syncScore,
    error: result.diagnostics.error,
    ms: Math.round(performance.now() - started),
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image_load_failed"));
    image.src = src;
  });
}

async function reencode(canvas: HTMLCanvasElement, quality: number): Promise<HTMLImageElement> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("jpeg_encode_failed");
  const url = URL.createObjectURL(blob);
  try {
    return await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawVariant(image: HTMLImageElement, variant: Pick<LabVariant, "crop" | "scale">): HTMLCanvasElement {
  const crop = variant.crop ?? { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
  const scale = variant.scale ?? 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(crop.width * scale));
  canvas.height = Math.max(1, Math.round(crop.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}
