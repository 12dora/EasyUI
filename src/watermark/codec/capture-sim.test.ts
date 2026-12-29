/**
 * 隐水印仿真矩阵(确定性种子):合成企业界面 + 隐水印 → 无损截图 / CSS 800×600 裁剪 / JPEG q75 / 缩半 + JPEG / 聊天转发(1080 宽 q75)
 * → 解码;不带水印的截图与 CRC 被破坏的覆盖层必须「未解出」;1920×1080 截图的解码耗时。
 * {浅, 深} × DPR {1, 1.25, 2}。JPEG 一律经 sharp(mozjpeg)4:2:0。结果表写到 stdout。
 * 缺省跑代表性子集(每格都断言),`WATERMARK_SIM=full` 加跑第二套界面内容与更大的图。拍屏见 capture-photo.test.ts。
 */
import { describe, expect, it } from "vitest";

import { packPayload } from "../payload";
import { digitsToInfoBits } from "./bits";
import { INFO_BITS } from "./constants";
import { convEncode } from "./conv";
import { renderCodedTile } from "./field";
import { mulberry32 } from "./prng";
import { crop, jpeg, resizeWidth } from "./test/degrade";
import { decodeRow, markedScreen, rowPasses, SIM_FULL, type ScreenCase } from "./test/matrix";
import { writeTable, type SimRow } from "./test/report";
import type { Rgba } from "./test/screen";

type Variant = "png" | "crop" | "jpeg" | "half" | "chat";

interface ScreenPlan extends ScreenCase {
  variants: Variant[];
}

const ALL: Variant[] = ["png", "crop", "jpeg", "half", "chat"];
const LIGHT_1X: ScreenCase = { scheme: "light", dpr: 1, width: 1920, height: 1080 };
const LIGHT_125: ScreenCase = { scheme: "light", dpr: 1.25, width: 1536, height: 864 };
const LIGHT_2X: ScreenCase = { scheme: "light", dpr: 2, width: 1280, height: 720 };
const DARK_1X: ScreenCase = { scheme: "dark", dpr: 1, width: 1920, height: 1080 };
const DARK_125: ScreenCase = { scheme: "dark", dpr: 1.25, width: 1536, height: 864 };
const DARK_2X: ScreenCase = { scheme: "dark", dpr: 2, width: 1280, height: 720 };

const PLANS: ScreenPlan[] = [LIGHT_1X, LIGHT_125, LIGHT_2X, DARK_1X, DARK_125, DARK_2X].flatMap((spec) =>
  SIM_FULL ? [{ ...spec, variants: ALL }, { ...spec, seed: 31, variants: ALL }] : [{ ...spec, variants: ALL }],
);

/**
 * 深色 DPR 1 缩半用例按记录项处理,其余格一律必须解出。
 */
function expectation(plan: ScreenPlan, variant: Variant): "must" | "record" {
  return plan.scheme === "dark" && plan.dpr === 1 && variant === "half" ? "record" : "must";
}

const LABELS: Record<Variant, string> = { png: "无损 PNG", crop: "800×600 裁剪", jpeg: "JPEG q75", half: "缩半 + JPEG q75", chat: "转发 1080 宽 q75" };

/** 随机起点裁出 CSS 800×600(设备像素 = × DPR,与浏览器里框选同一块区域截图一致)。 */
function randomCrop(img: Rgba, seed: number, dpr = 1): Rgba {
  const rand = mulberry32(seed);
  const width = Math.round(800 * dpr);
  const height = Math.round(600 * dpr);
  return crop(img, { x: Math.floor(rand() * (img.width - width)), y: Math.floor(rand() * (img.height - height)), width, height });
}

async function degrade(img: Rgba, variant: Variant, spec: ScreenCase): Promise<Rgba> {
  if (variant === "crop") return randomCrop(img, Math.round(spec.dpr * 31) + (spec.scheme === "light" ? 1 : 2), spec.dpr);
  if (variant === "jpeg") return jpeg(img, 75);
  if (variant === "half") return jpeg(await resizeWidth(img, Math.round(img.width / 2)), 75);
  if (variant === "chat") return jpeg(await resizeWidth(img, 1080), 75);
  return img;
}

async function screenRows(plan: ScreenPlan): Promise<SimRow[]> {
  const img = markedScreen(plan);
  const rows: SimRow[] = [];
  for (const variant of plan.variants) {
    rows.push(decodeRow(`${plan.scheme} DPR${plan.dpr} ${LABELS[variant]}${plan.seed ? ` #${plan.seed}` : ""}`, expectation(plan, variant), await degrade(img, variant, plan)));
  }
  return rows;
}

async function negativeRows(): Promise<SimRow[]> {
  const rows: SimRow[] = [];
  const count = SIM_FULL ? 20 : 10;
  for (let k = 0; k < count; k++) {
    const spec: ScreenCase = { scheme: k % 2 ? "dark" : "light", dpr: k % 4 === 3 ? 2 : 1, width: 960, height: 600, seed: 100 + k };
    const variant = ALL[k % 5]!;
    rows.push(decodeRow(`无水印 #${k + 1}(${spec.scheme} DPR${spec.dpr} ${variant})`, "none", await degrade(markedScreen(spec, null), variant, spec)));
  }
  return rows;
}

/** 全零载荷(版本 1)、CRC 故意改错一位的覆盖层:模板线与配准照样对得上,CRC 必须拦住。 */
function corruptedCrcRow(): SimRow {
  const info = digitsToInfoBits(packPayload({ version: 1, siteId: 0, userWmId: 0, minute: 0 }) + "0000");
  info[INFO_BITS - 1] ^= 1;
  const tile = renderCodedTile(convEncode(info), { scheme: "light", scale: 1 });
  return decodeRow("CRC 被破坏的覆盖层", "none", markedScreen({ scheme: "light", dpr: 1, width: 1280, height: 800 }, tile));
}

describe("隐水印仿真矩阵", () => {
  it("截图 / 裁剪 / JPEG / 转发按期望解出(深色 DPR 1 缩半只记录)", async () => {
    const rows: SimRow[] = [];
    for (const plan of PLANS) rows.push(...(await screenRows(plan)));
    writeTable(`截图矩阵${SIM_FULL ? "(全量)" : ""}`, rows);
    expect(rows.filter((row) => !rowPasses(row)).map((row) => row.name)).toEqual([]);
    // 1920×1080 截图单线程热启动耗时上限断言;断言放宽到 5 s 防并行门禁的机器抖动。
    const warm = decodeRow("light DPR1 无损 PNG(热)", "must", markedScreen(LIGHT_1X));
    expect(rowPasses(warm)).toBe(true);
    expect(warm.ms).toBeLessThan(5000);
  }, 180_000);

  it("不带水印的截图与 CRC 被破坏的覆盖层一律未解出", async () => {
    const rows = [...(await negativeRows()), corruptedCrcRow()];
    writeTable("误报检查", rows);
    expect(rows.filter((row) => !rowPasses(row)).map((row) => row.name)).toEqual([]);
    expect(rows.at(-1)!.error).toBe("crc");
  }, 180_000);
});
