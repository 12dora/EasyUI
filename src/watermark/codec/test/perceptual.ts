/**
 * 可见性测试的公共件:门禁背景(纯色、含 30% 类文字内容)与「某套编码参数在某背景上的 S-CIELAB 可见性」。
 */
import { renderOverlayTile } from "../field";
import type { RgbaImage } from "../plane";
import { overlayVisibility, solidImage, type Rgb, type Visibility } from "../perceptual";
import { mulberry32 } from "../prng";
import type { CodecScheme, CodecTuning } from "../style";

export interface GateBackground {
  name: string;
  scheme: CodecScheme;
  /** 与砖同尺寸的周期底图。 */
  image: (size: number) => RgbaImage;
}

const INK: Rgb = [70, 70, 70];

/**
 * 类文字内容:白底上按行排的字块(笔画宽 1–2 px、字高 12 px,行距 24 px),画完做一次 3×3 平均模拟抗锯齿,
 * 约 `coverage` 的像素被墨迹压暗(< 200);周期图,边缘环绕。
 */
export function textLikeImage(size: number, coverage: number, paper: Rgb = [255, 255, 255]): RgbaImage {
  const image = solidImage(size, paper);
  const rand = mulberry32(7);
  const lineHeight = 24;
  const density = coverage * 4.6;
  for (let top = 4; top + 14 < size; top += lineHeight) {
    let x = 0;
    while (x < size) {
      const glyph = 6 + Math.floor(rand() * 8);
      if (rand() < density) fillBlock(image, { x, y: top, w: Math.max(1, Math.round(glyph * 0.2)), h: 12 }, INK);
      if (rand() < density) fillBlock(image, { x, y: top + (rand() < 0.5 ? 0 : 6), w: Math.round(glyph * 0.8), h: 2 }, INK);
      x += glyph + 2;
    }
  }
  return boxSmooth(image);
}

function boxSmooth(image: RgbaImage): RgbaImage {
  const out = new Uint8ClampedArray(image.data.length);
  const { width, height } = image;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) out[(y * width + x) * 4 + c] = Math.round(neighborhoodSum(image, x, y, c) / 9);
      out[(y * width + x) * 4 + 3] = 255;
    }
  }
  return { width, height, data: out };
}

/** (x, y) 周围 3×3(环绕)某通道的和。 */
function neighborhoodSum(image: RgbaImage, x: number, y: number, c: number): number {
  const { width, height } = image;
  let sum = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) sum += image.data[(((y + dy + height) % height) * width + ((x + dx + width) % width)) * 4 + c]!;
  }
  return sum;
}

function fillBlock(image: RgbaImage, rect: { x: number; y: number; w: number; h: number }, color: Rgb): void {
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const p = ((y % image.height) * image.width + (x % image.width)) * 4;
      image.data.set([color[0], color[1], color[2], 255], p);
    }
  }
}

export const GATE_BACKGROUNDS: readonly GateBackground[] = [
  { name: "#FFFFFF", scheme: "light", image: (n) => solidImage(n, [255, 255, 255]) },
  { name: "#F8FAFC", scheme: "light", image: (n) => solidImage(n, [248, 250, 252]) },
  { name: "#FFFFFF + 30% 文字", scheme: "light", image: (n) => textLikeImage(n, 0.3) },
  { name: "#141414", scheme: "dark", image: (n) => solidImage(n, [20, 20, 20]) },
  { name: "#1F2937", scheme: "dark", image: (n) => solidImage(n, [31, 41, 55]) },
];

/** 一套编码参数在某背景上的可见性(DPR 1 的砖;pxPerDegree = 每度多少 CSS px,砖按 DPR 缩放后传入)。 */
export function measureVisibility(bg: GateBackground, options: { style?: CodecTuning; pxPerDegree: number; scale?: number }): Visibility {
  const scale = options.scale ?? 1;
  const tile = renderOverlayTile("046116860184944967682279", { scheme: bg.scheme, scale, style: options.style });
  return overlayVisibility({ tile, scheme: bg.scheme, background: bg.image(tile.width), pxPerDegree: options.pxPerDegree * scale });
}
