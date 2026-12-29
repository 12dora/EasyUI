import { describe, expect, it } from "vitest";
import { canvasPixelRatio, clampPage, cssScaleOf, fitWidthPercent, formatPdfLabel, pdfKeyAction, PDF_MAX_CANVAS_PIXELS, stepZoom } from "./pdf-model";
import { PDF_PREVIEW_LABEL_CATALOG } from "./pdf-preview-labels";

const NONE = { alt: false, ctrl: false, meta: false };

describe("pdf-model", () => {
  it("clampPage 钳制并处理未知总页数与非有限值", () => {
    expect(clampPage(0, 5)).toBe(1);
    expect(clampPage(9, 5)).toBe(5);
    expect(clampPage(3.7, 5)).toBe(3);
    expect(clampPage(9, 0)).toBe(9);
    expect(clampPage(Number.NaN, 5)).toBe(1);
  });

  it("stepZoom 从任意百分比走到相邻档位,端点停住", () => {
    expect(stepZoom(100, "in")).toBe(110);
    expect(stepZoom(103, "out")).toBe(100);
    expect(stepZoom(300, "in")).toBe(300);
    expect(stepZoom(30, "out")).toBe(50);
  });

  it("fitWidthPercent / cssScaleOf:100% = 实际大小(96/72)", () => {
    expect(fitWidthPercent(800, 600)).toBe(100);
    expect(fitWidthPercent(0, 600)).toBe(100);
    expect(cssScaleOf(100)).toBeCloseTo(96 / 72);
  });

  it("canvasPixelRatio 跟随 DPR 但不超过画布像素上限", () => {
    expect(canvasPixelRatio(100, 100, 2)).toBe(2);
    expect(canvasPixelRatio(100, 100, Number.NaN)).toBe(1);
    const ratio = canvasPixelRatio(4000, 4000, 3);
    expect(4000 * ratio * 4000 * ratio).toBeLessThanOrEqual(PDF_MAX_CANVAS_PIXELS + 1);
  });

  it("pdfKeyAction:翻页与缩放键,修饰键组合不拦截", () => {
    expect(pdfKeyAction("PageDown", NONE)).toBe("next");
    expect(pdfKeyAction("PageUp", NONE)).toBe("prev");
    expect(pdfKeyAction("=", NONE)).toBe("zoomIn");
    expect(pdfKeyAction("-", NONE)).toBe("zoomOut");
    expect(pdfKeyAction("+", { ...NONE, ctrl: true })).toBeNull();
    expect(pdfKeyAction("a", NONE)).toBeNull();
  });

  it("formatPdfLabel 替换占位,未知占位原样保留", () => {
    expect(formatPdfLabel("{page} / {pages}", { page: 2, pages: 9 })).toBe("2 / 9");
    expect(formatPdfLabel("{x}", {})).toBe("{x}");
  });

  it("文案目录 zh-CN / en 键一致且非空", () => {
    const zh = PDF_PREVIEW_LABEL_CATALOG["zh-CN"];
    const en = PDF_PREVIEW_LABEL_CATALOG.en;
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    for (const value of [...Object.values(zh), ...Object.values(en)]) expect(value.length).toBeGreaterThan(0);
  });
});
