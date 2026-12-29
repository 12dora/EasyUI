import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

import { openStable } from "@easy-enterprise/ui/testing/playwright";
import { CODEC_TILE_PX } from "@easy-enterprise/ui/watermark";

// 度量只给陈列站 / 门禁用,不是公共 API:从源码路径直接引入(与可见性数字页同一套)。
import { sCielabDifference } from "../../src/watermark/codec/perceptual";
import type { RgbaImage } from "../../src/watermark/codec/plane";
import { PX_PER_DEGREE, visibilityFailures } from "../../src/watermark/codec/visibility";

/**
 * 隐水印 v3 鲁棒性矩阵与可见性数字(陈列页 `#/watermark-lab`,真浏览器)。
 *
 * 用户风险:泄露截图经缩放、JPEG 压缩、裁剪、聊天转发后,还原工具解不出用户与时间;深色主题或高 DPR 下水印失效。
 * 页面上是生产水印层(EasyWatermark:明水印 + 中性基座上的零均值带通频域隐水印,挂 body 铺满视口、multiply / screen 混合),缺省编码参数(不传 amplitude / band / cellPx)。
 * 每组 {浅 / 深} × {DPR 1 / 1.25 / 2} 截一次 PNG,在页内做 JPEG q75(canvas toBlob)/ 50% 缩放 + JPEG q75 / 聊天转发 1080 宽 + JPEG q75 /
 * CSS 800×600 裁剪,交给页内钩子 `window.__easyWatermarkLab.decode` 同线程解码,核对数字串往返。
 * 必须解出:无损 PNG、CSS 800×600 裁剪、JPEG q75(浅 / 深、DPR 1 / 1.25 / 2 全部);缩放与转发仅记录,不作为通过条件(附件 matrix.json)。
 * 可见性:覆盖层开 / 关两张真截图在 Node 里对平坦底色样张区算 S-CIELAB(浅 / 深),必须过门禁(与 codec/visibility.test.ts 同一套度量),数字作附件。
 * 另有一行「拍屏近似」(仅记录,不作为通过条件):截图放进第二页的 <img>,套 CSS 3D 透视 + 模糊后再截图、解码。
 * 裁剪起点 = 舞台左上角 × DPR(截图像素),落在业务页上、相对砖相位非零。
 * 另有一例走界面:PNG 截图拖进还原工具,必须在真 Worker 里解出(`data-decode-path="worker"`,不许悄悄回退主线程)。
 * 小数 DPR 1.25 / 1.5:无损 PNG 必须解出,并逐像素核对覆盖层按砖 1:1 合成(不重采样)。
 * 不固定时钟(`fixedTime: null`):matrix.json 的 ms 是真实耗时。解码在页内跑、每格数秒,整组用例放宽超时。
 */

interface Variant {
  id: string;
  /** 缩放到这个宽度(截图像素,与 DPR 无关);优先于 `scale`。 */
  width?: number;
  scale?: number;
  quality?: number;
  /** 裁剪的 CSS 尺寸(乘 DPR 成截图像素)。 */
  crop?: { width: number; height: number };
  /** 缺省编码参数下必须解出。 */
  required: boolean;
}

interface Outcome {
  ok: boolean;
  digits: string | null;
  width: number;
  height: number;
  lattice: { v1: { x: number; y: number }; v2: { x: number; y: number }; score: number } | null;
  syncScore: number;
  error: string | null;
  ms: number;
}

interface LabHook {
  digits: string;
  decode: (variant: { dataUrl: string; scale?: number; quality?: number; crop?: { x: number; y: number; width: number; height: number } }) => Promise<Outcome>;
}

const VARIANTS: readonly Variant[] = [
  { id: "png", required: true },
  { id: "jpeg-q75", quality: 0.75, required: true },
  { id: "scale50-q75", scale: 0.5, quality: 0.75, required: false },
  { id: "chat1080-q75", width: 1080, quality: 0.75, required: false },
  { id: "crop800x600", crop: { width: 800, height: 600 }, required: true },
];

/** 拍屏近似:第二页里的透视 + 模糊(CSS 3D,近似近距离略斜的一张照片)。 */
const PHOTO_IMG_STYLE = "width:78vw;transform:perspective(900px) rotateY(9deg) rotateX(4deg) rotate(-2deg);filter:blur(0.8px)";
const PHOTO_QUALITY = 85;
const VIEWPORT = { width: 1440, height: 900 };
const STAGE = '[data-test-id="watermark-lab-stage"]';
const DECODER = '[data-test-id="watermark-lab-decoder"]';

test.use({ viewport: VIEWPORT });
test.describe.configure({ timeout: 120_000 });

/** 生产水印层都已画好:隐水印恰好一层(重建时新旧并存)且已有图,明水印(开着时)不再 aria-busy,配色已切到目标主题。 */
async function waitForLayers(page: Page, theme: "light" | "dark", options: { visible?: boolean } = {}): Promise<void> {
  await page.waitForFunction(({ expected, withVisible }) => {
    const layers = document.querySelectorAll<HTMLElement>("[data-easy-watermark-layer]");
    const visible = document.querySelector('[data-test-id="watermark-lab-mark-visible"]');
    const scheme = document.documentElement.getAttribute("data-color-scheme") ?? "light";
    const visibleReady = withVisible ? visible !== null && !visible.hasAttribute("aria-busy") : visible === null;
    return layers.length === 1 && Boolean(layers[0]?.style.backgroundImage.startsWith("url(")) && visibleReady && scheme === expected;
  }, { expected: theme, withVisible: options.visible ?? true });
}

/** 裁剪起点:舞台左上角(CSS px)× DPR = 截图像素。 */
async function cropOrigin(page: Page, dpr: number): Promise<{ x: number; y: number }> {
  const box = await page.locator(STAGE).boundingBox();
  if (!box) throw new Error("stage not visible");
  return { x: Math.round(box.x * dpr), y: Math.round(box.y * dpr) };
}

async function decodeInPage(page: Page, variant: Variant, png: Buffer, at: { origin: { x: number; y: number }; dpr: number }): Promise<Outcome> {
  const scale = variant.width ? variant.width / (VIEWPORT.width * at.dpr) : variant.scale;
  const crop = variant.crop ? { ...at.origin, width: variant.crop.width * at.dpr, height: variant.crop.height * at.dpr } : undefined;
  return decodeDataUrl(page, `data:image/png;base64,${png.toString("base64")}`, { scale, quality: variant.quality, crop });
}

async function decodeDataUrl(page: Page, dataUrl: string, options: { scale?: number; quality?: number; crop?: { x: number; y: number; width: number; height: number } } = {}): Promise<Outcome> {
  return page.evaluate((args) => (window as unknown as { __easyWatermarkLab: LabHook }).__easyWatermarkLab.decode(args), { dataUrl, ...options });
}

/** 拍屏近似:截图放进第二页的 <img>,套 CSS 透视 + 模糊,再截一张 JPEG,回实验室页解码。 */
async function decodePhotoLike(page: Page, png: Buffer): Promise<Outcome> {
  const photo = await page.context().newPage();
  try {
    await photo.setViewportSize(VIEWPORT);
    await photo.setContent(
      `<body style="margin:0;height:100vh;overflow:hidden;background:#8a8a8a;display:grid;place-items:center"><img style="${PHOTO_IMG_STYLE}" src="data:image/png;base64,${png.toString("base64")}"></body>`,
    );
    await photo.evaluate(() => document.images[0]!.decode());
    const shot = await photo.screenshot({ type: "jpeg", quality: PHOTO_QUALITY });
    return await decodeDataUrl(page, `data:image/jpeg;base64,${shot.toString("base64")}`);
  } finally {
    await photo.close();
  }
}

for (const dpr of [1, 1.25, 2] as const) {
  test.describe(`DPR ${dpr}`, () => {
    test.use({ deviceScaleFactor: dpr });
    for (const theme of ["light", "dark"] as const) {
      test(theme, async ({ page }, info) => {
        await openStable(page, `watermark-lab?theme=${theme}`, { readySelector: STAGE, fixedTime: null });
        await waitForLayers(page, theme);
        if (theme === "dark") await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "dark");
        else await expect(page.locator("html")).not.toHaveAttribute("data-color-scheme", "dark");
        const expected = await page.locator(STAGE).getAttribute("data-digits");
        expect(expected).toMatch(/^\d{24}$/);
        const png = await page.screenshot({ type: "png" });
        const origin = await cropOrigin(page, dpr);

        const rows: Array<{ variant: string; pass: boolean; required: boolean } & Outcome> = [];
        for (const variant of VARIANTS) {
          const outcome = await decodeInPage(page, variant, png, { origin, dpr });
          rows.push({ variant: variant.id, required: variant.required, pass: outcome.digits === expected, ...outcome });
        }
        const photoOutcome = await decodePhotoLike(page, png);
        rows.push({ variant: "photo-like", required: false, pass: photoOutcome.digits === expected, ...photoOutcome });
        await info.attach("matrix.json", { body: JSON.stringify({ dpr, theme, origin, rows }, null, 2), contentType: "application/json" });
        const passed = rows.filter((row) => row.pass).length;
        info.annotations.push({ type: "pass-rate", description: `${passed}/${rows.length} ${rows.map((row) => `${row.variant}:${row.pass ? "ok" : (row.error ?? "x")}`).join(" ")}` });

        for (const row of rows.filter((item) => item.required)) {
          expect.soft(row.pass, `${row.variant}: ${row.error ?? row.digits ?? "no result"}`).toBe(true);
        }
      });
    }
  });
}

/**
 * 小数 DPR(Windows 125 / 150% 缩放、浏览器缩放):验证覆盖层按 1:1 渲染且无损 PNG 可正常解码。两条断言:
 * 1. 无损 PNG 必须解出;
 * 2. 像素核对:关掉明水印,截一张带覆盖层的图,再临时藏起覆盖层截一张底图;按混合模式(浅色 multiply / 深色 screen)
 *    把覆盖层自己的砖(背景图本身)从 (0,0) 平铺合成到底图上,与实际截图逐像素比,±1 色阶内的像素须 ≥ 99.5%(不重采样才可能)。
 */
const FRACTIONAL: ReadonlyArray<{ dpr: number; theme: "light" | "dark" }> = [
  { dpr: 1.25, theme: "light" },
  { dpr: 1.5, theme: "light" },
  { dpr: 1.5, theme: "dark" },
];

interface PixelCheck {
  total: number;
  within: number;
  maxDiff: number;
  tileWidth: number;
}

/** 页内:三张图(带层截图、底图、砖)解成像素,按混合模式合成后逐像素比较。 */
function comparePixels(args: { shot: string; base: string; tile: string; mode: string }): Promise<PixelCheck> {
  const load = (src: string) =>
    new Promise<ImageData>((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        resolve(context.getImageData(0, 0, canvas.width, canvas.height));
      };
      image.onerror = () => reject(new Error("image load failed"));
      image.src = src;
    });
  return Promise.all([load(args.shot), load(args.base), load(args.tile)]).then(([shot, base, tile]) => {
    const blend = (b: number, t: number) => Math.round(args.mode === "multiply" ? (b * t) / 255 : b + t - (b * t) / 255);
    let within = 0;
    let maxDiff = 0;
    const total = shot.width * shot.height;
    for (let y = 0; y < shot.height; y++) {
      for (let x = 0; x < shot.width; x++) {
        const i = (y * shot.width + x) * 4;
        const t = ((y % tile.height) * tile.width + (x % tile.width)) * 4;
        let diff = 0;
        for (let c = 0; c < 3; c++) diff = Math.max(diff, Math.abs(shot.data[i + c]! - blend(base.data[i + c]!, tile.data[t + c]!)));
        if (diff <= 1) within += 1;
        maxDiff = Math.max(maxDiff, diff);
      }
    }
    return { total, within, maxDiff, tileWidth: tile.width };
  });
}

for (const { dpr, theme } of FRACTIONAL) {
  test.describe(`小数 DPR ${dpr}`, () => {
    test.use({ deviceScaleFactor: dpr });
    test(`${theme}:无损 PNG 解出,覆盖层 1:1 不重采样`, async ({ page }, info) => {
      await openStable(page, `watermark-lab?theme=${theme}&visible=0`, { readySelector: STAGE, fixedTime: null });
      await waitForLayers(page, theme, { visible: false });
      const expected = await page.locator(STAGE).getAttribute("data-digits");
      const shot = await page.screenshot({ type: "png" });
      const outcome = await decodeDataUrl(page, `data:image/png;base64,${shot.toString("base64")}`);
      expect(outcome.digits, outcome.error ?? "no result").toBe(expected);

      const layer = page.locator("[data-easy-watermark-layer]");
      const tile = await layer.evaluate((node) => (node as HTMLElement).style.backgroundImage.replace(/^url\("?|"?\)$/g, ""));
      const mode = await layer.evaluate((node) => (node as HTMLElement).style.mixBlendMode);
      await layer.evaluate((node) => (node as HTMLElement).style.setProperty("display", "none", "important"));
      const base = await page.screenshot({ type: "png" });
      await layer.evaluate((node) => (node as HTMLElement).style.removeProperty("display"));
      const check = await page.evaluate(comparePixels, {
        shot: `data:image/png;base64,${shot.toString("base64")}`,
        base: `data:image/png;base64,${base.toString("base64")}`,
        tile,
        mode,
      });
      info.annotations.push({ type: "pixel-check", description: JSON.stringify(check) });
      expect(check.tileWidth).toBe(Math.round(CODEC_TILE_PX * dpr));
      expect(check.within / check.total).toBeGreaterThanOrEqual(0.995);
    });
  });
}

test.describe("还原工具界面", () => {
  test.use({ deviceScaleFactor: 1 });
  test("PNG 截图在真 Worker 里解出账号", async ({ page }) => {
    await openStable(page, "watermark-lab?theme=light", { readySelector: STAGE, fixedTime: null });
    await waitForLayers(page, "light");
    const png = await page.screenshot({ type: "png" });
    const worker = page.waitForEvent("worker");
    await page.locator('[data-test-id="watermark-lab-decoder-input"]').setInputFiles({ name: "leak.png", mimeType: "image/png", buffer: png });
    expect((await worker).url()).toMatch(/decode-worker-entry/);
    await expect(page.locator('[data-test-id="watermark-lab-decoder-result-user-name"]')).toHaveText("王小明", { timeout: 60_000 });
    await expect(page.locator(DECODER)).toHaveAttribute("data-decode-path", "worker");
  });
});

/**
 * 可见性(真浏览器像素):同一页面、同一视口,先截带隐水印覆盖层的图,再把覆盖层 `display:none` 截一张底图,
 * 在 Node 里对两张截图(平坦底色样张区,`watermark-lab-flat`)算 S-CIELAB(40 CSS px / 度,DPR 1),必须过 `VISIBILITY_GATE` 门禁并作为附件留档。
 * 度量代码与 codec/visibility.test.ts 同一套;输入是浏览器真实合成(multiply / screen)后的像素,不是页内自报的数字。
 *
 * 为什么不量整个舞台:门禁定义在平坦页面底色上(与 codec 门禁的 #FFFFFF / #141414 等背景同一条件)。
 * 舞台里有白色输入框落在近黑底上,S-CIELAB 在极高对比边缘的滤波夹取会放大色差读数,因此只在平坦样张区上量。
 */
test.describe("可见性", () => {
  test.use({ deviceScaleFactor: 1 });
  const FLAT = '[data-test-id="watermark-lab-flat"]';
  /** 样张区至少 360 × 240 CSS px(页面里是 h-64 的整宽空白块),取其左上最多 480 × 256。 */
  const MIN_REGION = { width: 360, height: 240 };
  const MAX_REGION = { width: 480, height: 256 };

  async function rgbaOf(png: Buffer, region: { left: number; top: number; width: number; height: number }): Promise<RgbaImage> {
    const { data, info } = await sharp(png).extract(region).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
  }

  for (const theme of ["light", "dark"] as const) {
    test(`${theme}:覆盖层开 / 关两张截图的 S-CIELAB 过门禁`, async ({ page }, info) => {
      await openStable(page, `watermark-lab?theme=${theme}&visible=0`, { readySelector: STAGE, fixedTime: null });
      await waitForLayers(page, theme, { visible: false });
      const box = await page.locator(FLAT).boundingBox();
      if (!box) throw new Error("flat region not visible");
      const left = Math.ceil(box.x);
      const top = Math.ceil(box.y);
      const region = {
        left,
        top,
        width: Math.min(MAX_REGION.width, Math.floor(box.x + box.width) - left, VIEWPORT.width - left),
        height: Math.min(MAX_REGION.height, Math.floor(box.y + box.height) - top, VIEWPORT.height - top),
      };
      expect(region.width, "平坦样张区必须整块在视口内").toBeGreaterThanOrEqual(MIN_REGION.width);
      expect(region.height, "平坦样张区必须整块在视口内").toBeGreaterThanOrEqual(MIN_REGION.height);
      const marked = await page.screenshot({ type: "png" });
      const layer = page.locator("[data-easy-watermark-layer]");
      await layer.evaluate((node) => (node as HTMLElement).style.setProperty("display", "none", "important"));
      const base = await page.screenshot({ type: "png" });
      await layer.evaluate((node) => (node as HTMLElement).style.removeProperty("display"));

      const v = sCielabDifference(await rgbaOf(base, region), await rgbaOf(marked, region), PX_PER_DEGREE.desktop);
      const numbers = { theme, region, meanDb: v.meanB, meanDa: v.meanA, meanDl: v.meanL, p99: v.p99, max: v.max };
      await info.attach("visibility.json", { body: JSON.stringify(numbers, null, 2), contentType: "application/json" });
      expect(v.max, "覆盖层开 / 关的截图必须有差异(否则度量的是同一张图)").toBeGreaterThan(0);
      expect(visibilityFailures(v), JSON.stringify(numbers)).toEqual([]);
    });
  }
});
