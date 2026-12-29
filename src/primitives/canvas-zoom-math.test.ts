/**
 * 用户风险:适配画布把小图放大超过 100% 或缩到 min 以下;缩放时视口中心/指针下内容跑偏;
 * 显露节点时过度滚动或已可见仍抖动;双语默认文案缺键。
 */
import { describe, expect, it } from "vitest";
import { CANVAS_ZOOM_LABEL_CATALOG } from "./canvas-zoom-labels";
import {
  anchoredScroll,
  CANVAS_ZOOM_MAX,
  CANVAS_ZOOM_MIN,
  canvasZoomSteps,
  canZoomStep,
  centeredScrollLeft,
  computeFitScale,
  computeInitialWidthScale,
  computeRevealScroll,
  wheelZoomScale,
} from "./canvas-zoom-math";

const DEFAULT_BOUNDS = { min: CANVAS_ZOOM_MIN, max: CANVAS_ZOOM_MAX };

describe("canvas-zoom-math 档位与适配", () => {
  it("档位表按 [min, max] 裁剪并在两端停住", () => {
    expect(canvasZoomSteps(0.25, 2)).toEqual([25, 33, 50, 67, 75, 90, 100, 110, 125, 150, 175, 200]);
    expect(canvasZoomSteps(0.5, 1.5)).toEqual([50, 67, 75, 90, 100, 110, 125, 150]);
    expect(canvasZoomSteps(0.4, 1.6)).toEqual([40, 50, 67, 75, 90, 100, 110, 125, 150, 160]);
    expect(canZoomStep(0.25, "out", DEFAULT_BOUNDS)).toBe(false);
    expect(canZoomStep(0.33, "out", DEFAULT_BOUNDS)).toBe(true);
    expect(canZoomStep(2, "in", DEFAULT_BOUNDS)).toBe(false);
    expect(canZoomStep(1.75, "in", DEFAULT_BOUNDS)).toBe(true);
  });

  it("适配比例从不高于 100% 且从不低于 min", () => {
    // 内容远小于视口:封顶在 100%,不放大。
    expect(computeFitScale({ width: 1000, height: 800 }, { width: 300, height: 200 }, DEFAULT_BOUNDS)).toBe(1);
    // 内容大过视口:取宽/高比例的较小值。
    expect(computeFitScale({ width: 800, height: 600 }, { width: 1600, height: 900 }, DEFAULT_BOUNDS)).toBeCloseTo(0.5);
    // 内容极大:不低于 min。
    expect(computeFitScale({ width: 400, height: 300 }, { width: 4000, height: 3000 }, DEFAULT_BOUNDS)).toBe(0.25);
    // 尺寸未知:回落 100%。
    expect(computeFitScale({ width: 0, height: 600 }, { width: 1000, height: 800 }, DEFAULT_BOUNDS)).toBe(1);
  });

  it("首次按宽适配受 initialFitWidthMin 与 [min, max] 约束且不放大超过 100%", () => {
    expect(computeInitialWidthScale(1000, 1200, 0.67, DEFAULT_BOUNDS)).toBeCloseTo(1000 / 1200, 4);
    expect(computeInitialWidthScale(400, 1200, 0.67, DEFAULT_BOUNDS)).toBe(0.67);
    expect(computeInitialWidthScale(1000, 600, 0.67, DEFAULT_BOUNDS)).toBe(1);
    expect(computeInitialWidthScale(400, 4000, 0.1, DEFAULT_BOUNDS)).toBe(0.25);
    expect(computeInitialWidthScale(1000, 600, 0.67, { min: 0.25, max: 0.8 })).toBe(0.8);
  });

  it("居中偏移只在内容宽于视口时产生正 scrollLeft", () => {
    expect(centeredScrollLeft(300, 1, 800)).toBe(0);
    expect(centeredScrollLeft(1200, 1, 800)).toBe(200);
    expect(centeredScrollLeft(1200, 0.5, 800)).toBe(0);
  });
});

describe("canvas-zoom-math 锚点、显露与文案", () => {
  it("缩放时保持锚点(视口中心或指针)对应的内容坐标不动", () => {
    // 宽内容:从 1x 放到 2x,视口中心(200, 150)指向内容(500, 350)。
    const wide = anchoredScroll({
      fromScale: 1,
      toScale: 2,
      anchorX: 200,
      anchorY: 150,
      scrollLeft: 300,
      scrollTop: 200,
      contentWidth: 1000,
      contentHeight: 800,
      viewportWidth: 400,
      viewportHeight: 300,
    });
    expect(wide).toEqual({ left: 800, top: 550 });

    // 窄内容(居中留白 50px)放大到超过视口:中心(200)仍对准内容中点(150)。
    const narrowToWide = anchoredScroll({
      fromScale: 1,
      toScale: 2,
      anchorX: 200,
      anchorY: 100,
      scrollLeft: 0,
      scrollTop: 0,
      contentWidth: 300,
      contentHeight: 400,
      viewportWidth: 400,
      viewportHeight: 300,
    });
    expect(narrowToWide).toEqual({ left: 100, top: 100 });

    // 放大导致滚动条出现(视口宽 400 → 385):旧居中留白按 400 算为 10px,内容点 140 放大 1.1x 后仍停在指针 150px 处(scrollLeft = 4)。
    const withScrollbar = anchoredScroll({
      fromScale: 1,
      toScale: 1.1,
      anchorX: 150,
      anchorY: 100,
      scrollLeft: 0,
      scrollTop: 0,
      contentWidth: 380,
      contentHeight: 290,
      fromViewportWidth: 400,
      viewportWidth: 385,
      viewportHeight: 285,
    });
    expect(withScrollbar.left).toBeCloseTo(4, 6);
  });

  it("显露目标只滚动最少距离(留 24px 余量),已可见时不滚动", () => {
    const viewport = { left: 100, right: 500, top: 50, bottom: 350 };
    const start = { left: 200, top: 100 };

    // 已在安全区内(左右 ≥ 124/≤ 476,上下 ≥ 74/≤ 326):不动。
    expect(computeRevealScroll(viewport, { left: 150, right: 300, top: 100, bottom: 200 }, start)).toEqual(start);

    // 超出右侧 44px(520 - 476):只向右滚 44px。
    expect(computeRevealScroll(viewport, { left: 450, right: 520, top: 100, bottom: 200 }, start)).toEqual({ left: 244, top: 100 });

    // 超出上方 34px(74 - 40):只向上滚 34px。
    expect(computeRevealScroll(viewport, { left: 200, right: 300, top: 40, bottom: 120 }, start)).toEqual({ left: 200, top: 66 });

    // 目标本身比视口更宽:对齐前缘并留 24px,不来回跳动。
    expect(computeRevealScroll(viewport, { left: 400, right: 900, top: 100, bottom: 200 }, start)).toEqual({ left: 476, top: 100 });
  });

  it("滚轮缩放连续单调且钳制在 [min, max]", () => {
    const zoomedIn = wheelZoomScale(1, -100, 0, DEFAULT_BOUNDS);
    expect(zoomedIn).toBeGreaterThan(1);
    expect(wheelZoomScale(zoomedIn, 100, 0, DEFAULT_BOUNDS)).toBeCloseTo(1);
    expect(wheelZoomScale(2, -500, 0, DEFAULT_BOUNDS)).toBe(2);
    expect(wheelZoomScale(0.25, 500, 0, DEFAULT_BOUNDS)).toBe(0.25);
  });

  it("双语默认文案目录 zh-CN / en 键一致且非空", () => {
    const zh = CANVAS_ZOOM_LABEL_CATALOG["zh-CN"];
    const en = CANVAS_ZOOM_LABEL_CATALOG.en;
    expect(CANVAS_ZOOM_LABEL_CATALOG.name).toBe("canvasZoom");
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    for (const value of [...Object.values(zh), ...Object.values(en)]) expect(value.length).toBeGreaterThan(0);
  });
});
