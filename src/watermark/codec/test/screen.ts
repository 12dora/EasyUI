/**
 * 测试用「仿真企业界面」帧缓冲(RGBA,设备像素):纸面底 + 侧栏 + 顶栏 + 卡片发丝边 + 灰色文字行(硬边笔画)
 * + 蓝色主按钮 + 彩色图表区 + 明水印式淡灰斜笔画;再按设备像素从视口原点平铺、按混合模式合成隐水印覆盖层,每层取整到 0–255。
 */
import { mulberry32, type Prng } from "../prng";
import type { RgbaTile } from "../field";
import { blendChannel, OVERLAY_BLEND } from "../style";

export type ScreenScheme = "light" | "dark";

export interface Rgba {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

interface Palette {
  paper: number[];
  card: number[];
  nav: number[];
  hairline: number[];
  ink: number[];
  faint: number[];
  primary: number[];
  chart: number[][];
}

const PALETTES: Record<ScreenScheme, Palette> = {
  light: {
    paper: [255, 255, 255],
    card: [250, 250, 250],
    nav: [245, 246, 248],
    hairline: [229, 229, 229],
    ink: [38, 38, 38],
    faint: [140, 140, 140],
    primary: [22, 119, 255],
    chart: [[22, 119, 255], [82, 196, 26], [250, 140, 22], [114, 46, 209]],
  },
  dark: {
    paper: [20, 20, 20],
    card: [31, 31, 31],
    nav: [26, 26, 26],
    hairline: [48, 48, 48],
    ink: [230, 230, 230],
    faint: [140, 140, 140],
    primary: [22, 104, 220],
    chart: [[22, 104, 220], [73, 170, 25], [216, 123, 25], [100, 50, 180]],
  },
};

export interface ScreenSpec {
  /** CSS 视口。 */
  width: number;
  height: number;
  dpr: number;
  scheme: ScreenScheme;
  seed?: number;
}

/** 画出界面(不含隐水印)。 */
export function syntheticScreen(spec: ScreenSpec): Rgba {
  const width = Math.round(spec.width * spec.dpr);
  const height = Math.round(spec.height * spec.dpr);
  const p = PALETTES[spec.scheme];
  const img: Rgba = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  const s = spec.dpr;
  const rand = mulberry32(spec.seed ?? 7);
  fillRect(img, [0, 0, width, height], p.paper);
  fillRect(img, [0, 0, 220 * s, height], p.nav);
  fillRect(img, [0, 0, width, 56 * s], p.nav);
  fillRect(img, [0, 56 * s, width, 1 * s], p.hairline);
  for (let row = 0; row < 12; row++) textLine(img, { x: 24 * s, y: (80 + row * 40) * s, w: 150 * s, s, color: p.faint, rand });
  const cardX = 244 * s;
  card(img, [cardX, 80 * s, width - cardX - 24 * s, 260 * s], p);
  for (let row = 0; row < 5; row++) {
    textLine(img, { x: cardX + 20 * s, y: (110 + row * 40) * s, w: 420 * s, s, color: p.ink, rand });
    fillRect(img, [cardX, (130 + row * 40) * s, width - cardX - 24 * s, 1 * s], p.hairline);
  }
  fillRect(img, [cardX + 20 * s, 300 * s, 96 * s, 32 * s], p.primary);
  textLine(img, { x: cardX + 36 * s, y: 310 * s, w: 64 * s, s, color: [255, 255, 255], rand });
  chartArea(img, [cardX, 364 * s, width - cardX - 24 * s, height - 388 * s], { p, s, rand });
  diagonalMark(img, { color: p.ink, alpha: spec.scheme === "light" ? 0.1 : 0.08, s });
  return img;
}

function card(img: Rgba, rect: number[], p: Palette): void {
  const [x, y, w, h] = rect as [number, number, number, number];
  fillRect(img, [x, y, w, h], p.hairline);
  fillRect(img, [x + 1, y + 1, w - 2, h - 2], p.card);
}

function chartArea(img: Rgba, rect: number[], ctx: { p: Palette; s: number; rand: Prng }): void {
  const [x, y, w, h] = rect as [number, number, number, number];
  if (w <= 0 || h <= 0) return;
  card(img, [x, y, w, h], ctx.p);
  const bars = 14;
  const slot = (w - 40 * ctx.s) / bars;
  for (let k = 0; k < bars; k++) {
    const bh = (0.2 + 0.7 * ctx.rand()) * (h - 40 * ctx.s);
    fillRect(img, [x + 20 * ctx.s + k * slot, y + h - 20 * ctx.s - bh, slot * 0.6, bh], ctx.p.chart[k % ctx.p.chart.length]!);
  }
}

interface TextLine {
  x: number;
  y: number;
  w: number;
  s: number;
  color: number[];
  rand: Prng;
}

/** 一行「文字」:12px 高的竖笔画与横笔画,硬边。 */
function textLine(img: Rgba, line: TextLine): void {
  const { x, y, w, s, color, rand } = line;
  let cx = x;
  while (cx < x + w) {
    const glyph = (6 + rand() * 6) * s;
    fillRect(img, [cx, y, Math.max(1, s), 12 * s], color);
    fillRect(img, [cx, y + (rand() < 0.5 ? 0 : 6 * s), glyph * 0.8, Math.max(1, s)], color);
    if (rand() < 0.5) fillRect(img, [cx + glyph * 0.6, y + 2 * s, Math.max(1, s), 10 * s], color);
    cx += glyph + 2 * s;
  }
}

/** 明水印式的斜向淡色笔画(-22°)。 */
function diagonalMark(img: Rgba, mark: { color: number[]; alpha: number; s: number }): void {
  const slope = Math.tan((22 * Math.PI) / 180);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const u = x + y / slope;
      const v = (y + x * slope) / mark.s;
      if (u % (210 * mark.s) < 90 * mark.s && v % 164 < 2) blendPixel(img, (y * img.width + x) * 4, mark.color, mark.alpha);
    }
  }
}

function blendPixel(img: Rgba, j: number, color: number[], alpha: number): void {
  for (let c = 0; c < 3; c++) img.data[j + c] = Math.round(img.data[j + c]! * (1 - alpha) + color[c]! * alpha);
}

export function fillRect(img: Rgba, rect: number[], color: number[]): void {
  const x0 = Math.max(0, Math.round(rect[0]!));
  const y0 = Math.max(0, Math.round(rect[1]!));
  const x1 = Math.min(img.width, Math.round(rect[0]! + rect[2]!));
  const y1 = Math.min(img.height, Math.round(rect[1]! + rect[3]!));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const j = (y * img.width + x) * 4;
      img.data[j] = color[0]!;
      img.data[j + 1] = color[1]!;
      img.data[j + 2] = color[2]!;
      img.data[j + 3] = 255;
    }
  }
}

/** 覆盖层砖从 (0,0) 平铺,按方案的混合模式(浅色 multiply / 深色 screen,见 OVERLAY_BLEND)逐通道合成,取整。 */
export function compositeTile(img: Rgba, tile: RgbaTile, scheme: ScreenScheme): Rgba {
  const mode = OVERLAY_BLEND[scheme];
  const out = new Uint8ClampedArray(img.data);
  for (let y = 0; y < img.height; y++) {
    const ty = (y % tile.height) * tile.width;
    for (let x = 0; x < img.width; x++) {
      const t = (ty + (x % tile.width)) * 4;
      const j = (y * img.width + x) * 4;
      for (let c = 0; c < 3; c++) out[j + c] = blendChannel(out[j + c]!, tile.data[t + c]!, mode);
    }
  }
  return { width: img.width, height: img.height, data: out };
}
