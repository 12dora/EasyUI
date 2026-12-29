/**
 * User risk: 浮层贴着视口边缘时被裁掉一半,或下方放不下仍往下开,菜单最后几项点不到。
 */
import { describe, expect, it } from "vitest";

import { computeAnchoredPosition, isAnchorOutOfView, type AnchorRect } from "./anchored-position";

const VIEWPORT = { width: 400, height: 300 };

function rect(left: number, top: number, width = 40, height = 20): AnchorRect {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

describe("computeAnchoredPosition", () => {
  it("默认 bottom-start:锚点下方 4px、左对齐", () => {
    const result = computeAnchoredPosition({ anchor: rect(100, 50), panel: { width: 120, height: 80 }, viewport: VIEWPORT });
    expect(result).toMatchObject({ top: 74, left: 100, placement: "bottom-start", anchorHidden: false });
  });

  it("bottom-end 右边缘对齐;bottom 居中", () => {
    const end = computeAnchoredPosition({ anchor: rect(200, 50), panel: { width: 120, height: 80 }, viewport: VIEWPORT, placement: "bottom-end" });
    expect(end.left).toBe(120);
    const center = computeAnchoredPosition({ anchor: rect(200, 50), panel: { width: 120, height: 80 }, viewport: VIEWPORT, placement: "bottom" });
    expect(center.left).toBe(160);
    expect(center.placement).toBe("bottom");
  });

  it("下方放不下且上方更宽裕 → 翻到上方", () => {
    const result = computeAnchoredPosition({ anchor: rect(100, 250), panel: { width: 120, height: 80 }, viewport: VIEWPORT });
    expect(result.placement).toBe("top-start");
    expect(result.top).toBe(250 - 4 - 80);
  });

  it("上方首选但放不下 → 翻到下方", () => {
    const result = computeAnchoredPosition({ anchor: rect(100, 10), panel: { width: 120, height: 80 }, viewport: VIEWPORT, placement: "top-end" });
    expect(result.placement).toBe("bottom-end");
  });

  it("横向夹进视口安全边距(贴左 / 贴右)", () => {
    const left = computeAnchoredPosition({ anchor: rect(0, 50), panel: { width: 120, height: 40 }, viewport: VIEWPORT, placement: "bottom-end" });
    expect(left.left).toBe(8);
    const right = computeAnchoredPosition({ anchor: rect(380, 50, 20), panel: { width: 120, height: 40 }, viewport: VIEWPORT });
    expect(right.left).toBe(400 - 120 - 8);
  });

  it("首帧未测出尺寸时不翻转,只按锚点放", () => {
    const result = computeAnchoredPosition({ anchor: rect(100, 280), panel: { width: 0, height: 0 }, viewport: VIEWPORT });
    expect(result.placement).toBe("bottom-start");
  });

  it("自定义 offset / padding", () => {
    const result = computeAnchoredPosition({
      anchor: rect(0, 50),
      panel: { width: 50, height: 20 },
      viewport: VIEWPORT,
      offset: 10,
      padding: 16,
    });
    expect(result).toMatchObject({ top: 80, left: 16, placement: "bottom-start" });
  });

  it("两侧都放不下(手机长菜单):限高到所在一侧并整体留在视口内", () => {
    const phone = { width: 390, height: 300 };
    const result = computeAnchoredPosition({ anchor: rect(300, 100, 40, 20), panel: { width: 160, height: 600 }, viewport: phone, placement: "bottom-end" });
    expect(result.placement).toBe("bottom-end");
    expect(result.maxHeight).toBe(300 - 120 - 4 - 8);
    expect(result.top).toBe(124);
    expect(result.top + Math.min(600, result.maxHeight)).toBeLessThanOrEqual(300 - 8);
  });

  it("翻到上方时同样限高,顶端不越过安全边距", () => {
    const result = computeAnchoredPosition({ anchor: rect(100, 200), panel: { width: 120, height: 500 }, viewport: VIEWPORT });
    expect(result.placement).toBe("top-start");
    expect(result.maxHeight).toBe(200 - 4 - 8);
    expect(result.top).toBe(8);
  });

  it("锚点完全滚出视口 → anchorHidden", () => {
    expect(isAnchorOutOfView(rect(100, -40), VIEWPORT)).toBe(true);
    expect(isAnchorOutOfView(rect(100, 300), VIEWPORT)).toBe(true);
    expect(isAnchorOutOfView(rect(100, -10), VIEWPORT)).toBe(false);
    expect(isAnchorOutOfView(rect(0, 0, 0, 0), VIEWPORT)).toBe(false);
    const result = computeAnchoredPosition({ anchor: rect(100, -40), panel: { width: 120, height: 80 }, viewport: VIEWPORT });
    expect(result.anchorHidden).toBe(true);
  });
});
