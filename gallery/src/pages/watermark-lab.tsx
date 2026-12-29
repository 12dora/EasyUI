"use client";

import { Field, FormGrid, SegmentedToggle, Switch } from "@easy-enterprise/ui";
import { FieldInputNumber } from "@easy-enterprise/ui/antd";
import { CODEC_STYLE_LIMITS } from "@easy-enterprise/ui/watermark";
import { WatermarkDecoder } from "@easy-enterprise/ui/watermark/decoder";
import { useEffect, useMemo, useState } from "react";

import { Demo, useGalleryParam } from "../demo";
import { LabDiagnostics } from "./watermark-lab-diagnostics";
import { LabVisibility } from "./watermark-lab-visibility";
import {
  decodeVariant,
  demoResolve,
  labCodecStyle,
  labDigits,
  LabWatermark,
  RealisticPage,
  useLabColorScheme,
  type LabConfig,
  type LabDecodeOutcome,
  type LabTheme,
  type LabVariant,
} from "./watermark-lab-parts";

/*
 * 水印实验室:生产水印层(明水印 + 隐水印,EasyWatermark 只经 `codecStyle` 覆盖编码参数)叠在仿真业务页上,
 * 调载荷 / 幅度 / 载波周期 / 格边长,实时给出可见性数字(S-CIELAB:平均 Δb*、ΔE P99 …),并用还原工具解回来;
 * 「诊断」选一张截图看模板砖边向量 / 命中谐波线 / 同步得分。
 * URL 参数(Playwright 矩阵用):theme=light|dark、amplitude(调制深度色阶;深色自动按比例减弱)、band(载波中心周期 CSS px)、cellPx(每格 CSS px)、wmId、minute、visible=0(关明水印);
 * 缺省的 amplitude / band / cellPx 取编码缺省值;越界的值夹到编码的安全范围(CODEC_STYLE_LIMITS),wmId / minute 取整并夹到载荷范围。
 * 页内钩子 `window.__easyWatermarkLab = { digits, decode(variant) }`(按当前参数解码),见 gallery/tests/watermark-lab.spec.ts。
 */

declare global {
  interface Window {
    __easyWatermarkLab?: { digits: string; decode: (variant: LabVariant) => Promise<LabDecodeOutcome> };
  }
}

const WM_ID_RANGE = [1, 2 ** 30 - 1] as const;
const MINUTE_RANGE = [0, 2 ** 26 - 1] as const;

function clamp(value: number, [lo, hi]: readonly [number, number]): number {
  return Math.min(hi, Math.max(lo, value));
}

/** 整数参数:非数字取缺省,小数取整,越界夹到范围(`?wmId=1.5` 不会让 packPayload 抛错)。 */
function intParam(raw: string | null, range: readonly [number, number], fallback: number): number {
  const value = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(value) ? clamp(Math.round(value), range) : fallback;
}

/** 编码参数:非数字为 null(取编码缺省),越界夹到编码的安全范围(`?cellPx=1000` 不会撑爆砖)。 */
function styleParam(raw: string | null, range: readonly [number, number]): number | null {
  const value = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(value) ? clamp(value, range) : null;
}

function useInitialConfig(): LabConfig {
  const theme = useGalleryParam("theme") === "dark" ? "dark" : "light";
  const amplitude = useGalleryParam("amplitude");
  const band = useGalleryParam("band");
  const cellPx = useGalleryParam("cellPx");
  const wmId = useGalleryParam("wmId");
  const minute = useGalleryParam("minute");
  const visible = useGalleryParam("visible") !== "0";
  return {
    visible,
    theme,
    amplitude: styleParam(amplitude, CODEC_STYLE_LIMITS.amplitude),
    band: styleParam(band, CODEC_STYLE_LIMITS.band),
    cellPx: styleParam(cellPx, CODEC_STYLE_LIMITS.cellPx),
    wmId: intParam(wmId, WM_ID_RANGE, 42),
    minute: intParam(minute, MINUTE_RANGE, 123_456),
  };
}

const THEME_OPTIONS = [
  { value: "light" as const, label: "浅色" },
  { value: "dark" as const, label: "深色" },
];

export default function WatermarkLabPage() {
  const initial = useInitialConfig();
  const [config, setConfig] = useState<LabConfig>(initial);
  const { wmId, minute, amplitude, band, cellPx } = config;
  const digits = useMemo(() => labDigits({ wmId, minute }), [wmId, minute]);
  const style = useMemo(() => labCodecStyle({ amplitude, band, cellPx }), [amplitude, band, cellPx]);
  useLabColorScheme(config.theme);
  useEffect(() => {
    window.__easyWatermarkLab = { digits, decode: (variant) => decodeVariant({ ...variant, style }) };
    return () => {
      delete window.__easyWatermarkLab;
    };
  }, [digits, style]);
  const set = (patch: Partial<LabConfig>) => setConfig((prev) => ({ ...prev, ...patch }));
  return (
    <div className="flex flex-col gap-8" data-test-id="watermark-lab-stage" data-digits={digits}>
      <LabWatermark config={config} digits={digits} />
      <Demo title="底色样张">
        <div className="h-64 w-full" aria-hidden="true" data-test-id="watermark-lab-flat" />
      </Demo>
      <Demo title="编码参数" description="调整主题、载荷与编码参数，实时重建水印并测算。">
        <FormGrid>
          <Field label="主题">
            <SegmentedToggle<LabTheme> size="md" aria-label="主题" value={config.theme} options={THEME_OPTIONS} onChange={(theme) => set({ theme })} testId="watermark-lab-theme" />
          </Field>
          <Field label="wmId">
            <FieldInputNumber<number> min={WM_ID_RANGE[0]} max={WM_ID_RANGE[1]} value={config.wmId} onChange={(wmId) => set({ wmId: clamp(Math.round(wmId ?? 1), WM_ID_RANGE) })} testId="watermark-lab-wm-id" />
          </Field>
          <Field label="分钟">
            <FieldInputNumber<number> min={MINUTE_RANGE[0]} max={MINUTE_RANGE[1]} value={config.minute} onChange={(minute) => set({ minute: clamp(Math.round(minute ?? 0), MINUTE_RANGE) })} testId="watermark-lab-minute" />
          </Field>
          <Field label="幅度(调制深度,色阶)">
            <FieldInputNumber<number> min={CODEC_STYLE_LIMITS.amplitude[0]} max={CODEC_STYLE_LIMITS.amplitude[1]} step={0.5} placeholder="缺省" value={config.amplitude ?? undefined} onChange={(amplitude) => set({ amplitude: amplitude ?? null })} testId="watermark-lab-amplitude" />
          </Field>
          <Field label="载波周期(CSS px)">
            <FieldInputNumber<number> min={CODEC_STYLE_LIMITS.band[0]} max={CODEC_STYLE_LIMITS.band[1]} step={0.5} placeholder="缺省" value={config.band ?? undefined} onChange={(band) => set({ band: band ?? null })} testId="watermark-lab-band" />
          </Field>
          <Field label="格边长(px)">
            <FieldInputNumber<number> min={CODEC_STYLE_LIMITS.cellPx[0]} max={CODEC_STYLE_LIMITS.cellPx[1]} step={0.5} placeholder="缺省" value={config.cellPx ?? undefined} onChange={(cellPx) => set({ cellPx: cellPx ?? null })} testId="watermark-lab-cell-px" />
          </Field>
          <Field label="明水印">
            <Switch checked={config.visible} label="显示" onChange={(visible) => set({ visible })} testId="watermark-lab-visible" />
          </Field>
        </FormGrid>
      </Demo>
      <Demo title="可见性指标">
        <LabVisibility config={config} />
      </Demo>
      <Demo title="解码诊断" description="上传截图查看砖边向量、命中谐波线与同步得分。">
        <LabDiagnostics style={style} />
      </Demo>
      <Demo title="仿真业务页" description="业务内容叠加隐水印，截屏后可拖入下方还原。">
        <RealisticPage />
      </Demo>
      <Demo title="还原工具">
        <WatermarkDecoder resolve={demoResolve} testId="watermark-lab-decoder" />
      </Demo>
    </div>
  );
}
