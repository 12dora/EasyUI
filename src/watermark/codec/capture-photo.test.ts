/**
 * 模拟拍屏(物理仿真,见 test/photo.ts),JPEG q85 4:2:0:
 * - 近拍(取景拍摄:屏幕占画幅 60–90%,1.0–1.6 相机 px / CSS px,梯形 ±8°、旋转 ±6°)与远拍(0.6–0.85 相机 px / CSS px),浅色与深色:
 *   只记录成功率,不断言;唯一的硬断言是不许解出错的数字串;
 * - 12 MP 照片的解码耗时。
 * 缺省跑代表性子集,`WATERMARK_SIM=full` 跑全量。
 */
import { describe, expect, it } from "vitest";

import { jpeg, resizeWidth } from "./test/degrade";
import { decodeRow, markedScreen, SIM_FULL } from "./test/matrix";
import { photoParams, simulatePhoto, type PhotoDistance } from "./test/photo";
import { writeLine, writeTable, type SimRow } from "./test/report";
import type { ScreenScheme } from "./test/screen";

interface PhotoPlan {
  scheme: ScreenScheme;
  distance: PhotoDistance;
  seeds: number[];
}

const range = (n: number) => Array.from({ length: n }, (_, k) => k + 1);

const LIGHT_FRAMED: PhotoPlan = { scheme: "light", distance: "framed", seeds: range(SIM_FULL ? 10 : 4) };
const DARK_FRAMED: PhotoPlan = { scheme: "dark", distance: "framed", seeds: range(SIM_FULL ? 10 : 3) };
const LIGHT_DISTANT: PhotoPlan = { scheme: "light", distance: "distant", seeds: range(SIM_FULL ? 10 : 3) };
const DARK_DISTANT: PhotoPlan = { scheme: "dark", distance: "distant", seeds: range(SIM_FULL ? 10 : 3) };

/** 每第 3 个种子拍 DPR2 屏幕(同样的取景)。 */
function dprOf(seed: number): number {
  return seed % 3 === 0 ? 2 : 1;
}

async function photoRows(plan: PhotoPlan): Promise<SimRow[]> {
  const rows: SimRow[] = [];
  for (const seed of plan.seeds) {
    const dpr = dprOf(seed);
    const screen = markedScreen({ scheme: plan.scheme, dpr, width: 1024, height: 640 });
    const params = photoParams(seed, plan.distance, dpr);
    const capture = await jpeg(simulatePhoto(screen, params, seed), 85);
    const label = `${plan.scheme} ${plan.distance} #${seed} DPR${dpr}(${(params.scale * dpr).toFixed(2)}×CSS 占 ${Math.round(params.fill * 100)}% 梯形 ${params.keystoneX.toFixed(0)}°/${params.keystoneY.toFixed(0)}° 转 ${params.rotation.toFixed(0)}°)`;
    rows.push(decodeRow(label, "record", capture));
  }
  return rows;
}

function decodedCount(rows: SimRow[]): number {
  return rows.filter((row) => row.ok && row.error !== "wrong").length;
}

describe("模拟拍屏", () => {
  it("近拍 / 远拍 × 浅色 / 深色:只记录成功率,不许解出错的数字串", async () => {
    const tables: Array<[string, SimRow[]]> = [];
    for (const plan of [LIGHT_FRAMED, DARK_FRAMED, LIGHT_DISTANT, DARK_DISTANT]) {
      const rows = await photoRows(plan);
      tables.push([`${plan.scheme === "light" ? "浅色" : "深色"}${plan.distance === "framed" ? "近拍" : "远拍"}:${decodedCount(rows)}/${rows.length}`, rows]);
    }
    for (const [title, rows] of tables) writeTable(title, rows);
    expect(tables.flatMap(([, rows]) => rows).some((row) => row.error === "wrong")).toBe(false);
  }, 300_000);

  it("12 MP 照片(4000 宽)单线程解码耗时(只记录,断言 ≤ 12 s 防卡死)", async () => {
    const screen = markedScreen({ scheme: "light", dpr: 1, width: 1024, height: 640 });
    const params = photoParams(1, "framed");
    const photo = await jpeg(await resizeWidth(simulatePhoto(screen, params, 1), 4000), 85);
    const row = decodeRow("12 MP 取景拍摄", "record", photo);
    writeLine(`12 MP(${photo.width}×${photo.height})解码 ${Math.round(row.ms)} ms,${row.ok ? "解出" : "未解出"}`);
    expect(row.ms).toBeLessThan(12_000);
  }, 120_000);
});
