/**
 * 参数扫描(调参用,缺省跳过;`WATERMARK_SWEEP=1` 才跑):对一组编码参数各自量
 *  - 可见性:5 个门禁背景上的 S-CIELAB(40 px/度)→ 是否过门禁、最差 P99 / 最大值;
 *  - 鲁棒性:合成界面 {浅, 深} × DPR {1, 1.25, 2} × {PNG, 800×600(CSS)裁剪, JPEG q75 4:2:0, 缩半 + JPEG, 聊天 1080 宽 q75} 的解出数。
 * 环境变量:`WATERMARK_SWEEP_GRID` = 内置网格名(amp / mix / band / shape / lines / cell)或一个 CodecTuning 数组的 JSON;
 * `WATERMARK_SWEEP_PART=i/n` 把配置分成 n 份只跑第 i 份(多进程并行);`WATERMARK_SWEEP_SCREENS=light:1,dark:2` 限定屏幕;`WATERMARK_SWEEP_SEED` 换界面内容的随机种子。
 * 每行结果:`SWEEP {json}` + 一行可读摘要,写到 stdout。
 */
import { describe, it } from "vitest";

import type { CodecTuning } from "../style";
import { crop, jpeg, resizeWidth } from "./degrade";
import { decodeRow, markedScreen, type ScreenCase } from "./matrix";
import { visibilityFailures } from "../visibility";
import { GATE_BACKGROUNDS, measureVisibility } from "./perceptual";
import { writeLine } from "./report";
import type { Rgba, ScreenScheme } from "./screen";

interface EnvHost {
  process?: { env?: Record<string, string | undefined> };
}
const env = (globalThis as EnvHost).process?.env ?? {};

type Variant = "png" | "crop" | "jpeg" | "half" | "chat";
const VARIANTS: Variant[] = ["png", "crop", "jpeg", "half", "chat"];

interface Screen {
  scheme: ScreenScheme;
  dpr: number;
  /** CSS 视口。 */
  width: number;
  height: number;
}

const SIZE: Record<number, [number, number]> = { 1: [1600, 900], 1.25: [1280, 720], 2: [960, 600] };

function screens(): Screen[] {
  const spec = (env.WATERMARK_SWEEP_SCREENS ?? "light:1,light:1.25,light:2,dark:1,dark:1.25,dark:2").split(",");
  return spec.map((s) => {
    const [scheme, dpr] = s.split(":");
    const [width, height] = SIZE[Number(dpr)]!;
    return { scheme: scheme as ScreenScheme, dpr: Number(dpr), width, height };
  });
}

const GRIDS: Record<string, CodecTuning[]> = {
  amp: [1, 1.5, 2, 2.5, 3].map((amplitude) => ({ amplitude })),
  mix: [[1, 1, 1], [0, 0, 1], [0.5, 0.5, 1], [0, 1, 0], [0.3, 1, 0.3]].flatMap((mix) => [1.5, 2.5].map((amplitude) => ({ mix: mix as [number, number, number], amplitude }))),
  band: [4, 5, 6.5, 8, 10, 12].flatMap((band) => [1, 1.5, 2].map((amplitude) => ({ band, amplitude }))),
  shape: [1.5, 2.5, 4, 8, 16].map((hardness) => ({ hardness, amplitude: 1.5 })),
  lines: [[8, 3], [12, 6], [20, 12]].flatMap(([templateLines, chipLines]) => [0.2, 0.35, 0.5].map((templateShare) => ({ templateLines, chipLines, templateShare, amplitude: 1.5 }))),
  cell: [9, 11, 13.75, 16].map((cellPx) => ({ cellPx, amplitude: 2 })),
};

function configs(): CodecTuning[] {
  const name = env.WATERMARK_SWEEP_GRID ?? "amp";
  const all = GRIDS[name] ?? (JSON.parse(name) as CodecTuning[]);
  const [index, count] = (env.WATERMARK_SWEEP_PART ?? "0/1").split("/").map(Number) as [number, number];
  return all.filter((_, k) => k % count === index);
}

async function degrade(img: Rgba, variant: Variant, screen: Screen): Promise<Rgba> {
  if (variant === "crop") {
    const width = Math.min(img.width, Math.round(800 * screen.dpr));
    const height = Math.min(img.height, Math.round(600 * screen.dpr));
    return crop(img, { x: Math.min(img.width - width, Math.round(137 * screen.dpr)), y: Math.min(img.height - height, Math.round(91 * screen.dpr)), width, height });
  }
  if (variant === "jpeg") return jpeg(img, 75);
  if (variant === "half") return jpeg(await resizeWidth(img, Math.round(img.width / 2)), 75);
  if (variant === "chat") return jpeg(await resizeWidth(img, 1080), 75);
  return img;
}

async function robustness(style: CodecTuning): Promise<Record<string, boolean[]>> {
  const out: Record<string, boolean[]> = {};
  for (const screen of screens()) {
    const spec: ScreenCase = { ...screen, style, seed: Number(env.WATERMARK_SWEEP_SEED ?? 7) };
    const img = markedScreen(spec);
    const results: boolean[] = [];
    for (const variant of VARIANTS) {
      const capture = await degrade(img, variant, screen);
      const row = decodeRow(variant, "record", capture, style);
      results.push(row.ok && row.error !== "wrong");
    }
    out[`${screen.scheme}${screen.dpr}`] = results;
  }
  return out;
}

function visibility(style: CodecTuning): { pass: boolean; worstP99: number; worstMax: number; byBg: Record<string, { fails: string[]; p99: number; max: number; meanL: number }> } {
  let worstP99 = 0;
  let worstMax = 0;
  const byBg: Record<string, { fails: string[]; p99: number; max: number; meanL: number }> = {};
  for (const bg of GATE_BACKGROUNDS) {
    const v = measureVisibility(bg, { style, pxPerDegree: 40 });
    worstP99 = Math.max(worstP99, v.p99);
    worstMax = Math.max(worstMax, v.max);
    byBg[bg.name] = { fails: visibilityFailures(v), p99: Number(v.p99.toFixed(2)), max: Number(v.max.toFixed(2)), meanL: Number(v.meanL.toFixed(2)) };
  }
  return { pass: Object.values(byBg).every((b) => b.fails.length === 0), worstP99, worstMax, byBg };
}

describe.skipIf(env.WATERMARK_SWEEP !== "1")("编码参数扫描", () => {
  it("可见性 + 鲁棒性", { timeout: 6 * 3_600_000 }, async () => {
    for (const style of configs()) {
      const vis = visibility(style);
      const rob = env.WATERMARK_SWEEP_VIS_ONLY === "1" ? {} : await robustness(style);
      const flat = Object.values(rob).flat();
      writeLine(`SWEEP ${JSON.stringify({ style, vis, rob })}`);
      const cells = Object.entries(rob).map(([k, v]) => `${k}:${v.map((b) => (b ? "●" : "○")).join("")}`);
      const perBg = Object.entries(vis.byBg).map(([name, b]) => `${name.slice(0, 7)}:${b.p99}/${b.max}`).join(" ");
      writeLine(`${JSON.stringify(style)} vis=${vis.pass ? "ok" : "FAIL"} p99=${vis.worstP99.toFixed(2)} max=${vis.worstMax.toFixed(2)} [${perBg}] pass=${flat.filter(Boolean).length}/${flat.length} ${cells.join(" ")}`);
    }
  });
});
