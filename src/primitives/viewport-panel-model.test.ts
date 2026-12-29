import { describe, expect, it } from "vitest";

import {
  BOTTOM_SNAP_PX,
  DEFAULT_DOCK,
  NUDGE_PX,
  PANEL_EDGE_GAP,
  bottomBoundOf,
  clampPoint,
  nudgeDock,
  panelBounds,
  parseDock,
  pointOf,
  sameDock,
  serializeDock,
  snapTo,
  topBoundOf,
  topRangeOf,
  type Bounds,
  type Dock,
  type Size,
} from "./viewport-panel-model";

const VIEWPORT: Size = { width: 1200, height: 800 };
const ANCHOR = { left: 300, right: 1100 };
const PANEL: Size = { width: 400, height: 200 };
/** 常用场景:1200×800 视口、主区 0–760、内容栏 300–1100。 */
const FRAME = { top: 0, bottom: 760 };
/** 手机:外壳顶栏在 `<main>` 之上,主区上沿就是顶栏底边。 */
const PHONE_FRAME = { top: 56, bottom: 760 };

function bounds(): Bounds {
  return panelBounds({ viewport: VIEWPORT, anchor: ANCHOR, frame: FRAME });
}

describe("bottomBoundOf", () => {
  it("主区下沿在视口里就用它;拿不到、越出视口或读到 0 时回落到视口底", () => {
    expect(bottomBoundOf(800, 760)).toBe(760);
    expect(bottomBoundOf(800, null)).toBe(800);
    expect(bottomBoundOf(800, 900)).toBe(800);
    expect(bottomBoundOf(800, 0)).toBe(800);
    expect(bottomBoundOf(800, Number.NaN)).toBe(800);
  });

  it("页脚上沿露在主区下沿之上时取页脚;在首屏之外或读不到时不参与", () => {
    expect(bottomBoundOf(800, 760, 640)).toBe(640);
    expect(bottomBoundOf(800, null, 700)).toBe(700);
    expect(bottomBoundOf(800, 760, 900)).toBe(760);
    expect(bottomBoundOf(800, 760, 760)).toBe(760);
    expect(bottomBoundOf(800, 760, null)).toBe(760);
    expect(bottomBoundOf(800, 760, Number.NaN)).toBe(760);
  });
});

describe("topBoundOf", () => {
  it("取落在视口里最靠下的一条上沿,一条都没有取 0", () => {
    expect(topBoundOf(800, [56])).toBe(56);
    expect(topBoundOf(800, [56, 140, null, undefined])).toBe(140);
    expect(topBoundOf(800, [])).toBe(0);
    expect(topBoundOf(800, [0, 900, Number.NaN])).toBe(0);
  });
});

describe("panelBounds", () => {
  it("横向让给内容栏,纵向收在主区里", () => {
    expect(bounds()).toEqual({ left: 300, top: PANEL_EDGE_GAP, right: 1100, bottom: 760 - PANEL_EDGE_GAP });
  });

  it("只给视口时用整个视口(各扣一个边距)", () => {
    expect(panelBounds({ viewport: VIEWPORT })).toEqual({
      left: PANEL_EDGE_GAP,
      top: PANEL_EDGE_GAP,
      right: VIEWPORT.width - PANEL_EDGE_GAP,
      bottom: VIEWPORT.height - PANEL_EDGE_GAP,
    });
  });

  it("内容栏越出视口时仍收在视口内", () => {
    const wide = panelBounds({ viewport: VIEWPORT, anchor: { left: -40, right: 2000 } });
    expect(wide.left).toBe(PANEL_EDGE_GAP);
    expect(wide.right).toBe(VIEWPORT.width - PANEL_EDGE_GAP);
  });

  it("上界是主区上沿与吸顶页眉里最靠下的一条", () => {
    expect(panelBounds({ viewport: VIEWPORT, frame: PHONE_FRAME }).top).toBe(56 + PANEL_EDGE_GAP);
    expect(panelBounds({ viewport: VIEWPORT, frame: PHONE_FRAME, headerBottoms: [140] }).top).toBe(140 + PANEL_EDGE_GAP);
    expect(panelBounds({ viewport: VIEWPORT, frame: PHONE_FRAME, headerBottoms: [-40] }).top).toBe(56 + PANEL_EDGE_GAP);
  });

  it("滚到底、页脚露出来时下界上移到页脚上沿", () => {
    const end = panelBounds({ viewport: VIEWPORT, frame: { top: 0, bottom: 800 }, footerTop: 720 });
    expect(end.bottom).toBe(720 - PANEL_EDGE_GAP);
  });

  it("视口比边距还矮时区域不会倒过来", () => {
    const tiny = panelBounds({ viewport: { width: 320, height: 20 } });
    expect(tiny.bottom).toBeGreaterThanOrEqual(tiny.top);
  });
});

describe("clampPoint", () => {
  it("把落点拉回区域内", () => {
    expect(clampPoint({ x: -500, y: -500 }, PANEL, bounds())).toEqual({ x: 300, y: PANEL_EDGE_GAP });
    expect(clampPoint({ x: 5000, y: 5000 }, PANEL, bounds())).toEqual({ x: 700, y: 552 });
  });

  it("面板比区域还宽时顶到左边界", () => {
    expect(clampPoint({ x: 400, y: 400 }, { width: 2000, height: PANEL.height }, bounds()).x).toBe(300);
  });

  it("面板比可用带还高时钉住下沿", () => {
    const tall = { width: PANEL.width, height: 2000 };
    const area = bounds();
    expect(topRangeOf(tall, area)).toEqual({ min: area.bottom - 2000, max: area.bottom - 2000 });
    expect(clampPoint({ x: 400, y: 400 }, tall, area).y).toBe(area.bottom - 2000);
    expect(pointOf(DEFAULT_DOCK, tall, area).y).toBe(area.bottom - 2000);
  });
});

describe("pointOf", () => {
  it("默认停靠是内容栏右下、主区下沿之上", () => {
    expect(pointOf(DEFAULT_DOCK, PANEL, bounds())).toEqual({ x: 700, y: 552 });
  });

  it("贴底的面板变矮后仍贴着下沿", () => {
    expect(pointOf(DEFAULT_DOCK, { width: PANEL.width, height: 48 }, bounds()).y).toBe(bounds().bottom - 48);
  });

  it("左停靠落在左边界;自由纵向值也会被夹住", () => {
    expect(pointOf({ x: "left", y: "bottom" }, PANEL, bounds()).x).toBe(300);
    expect(pointOf({ x: "right", y: -80 }, PANEL, bounds()).y).toBe(PANEL_EDGE_GAP);
    expect(pointOf({ x: "right", y: 5000 }, PANEL, bounds()).y).toBe(552);
  });
});

describe("snapTo", () => {
  it("横向吸到更近的一条边", () => {
    expect(snapTo({ x: 320, y: 100 }, PANEL, bounds()).x).toBe("left");
    expect(snapTo({ x: 660, y: 100 }, PANEL, bounds()).x).toBe("right");
  });

  it("离底够近就贴底,远了就留在原处", () => {
    expect(snapTo({ x: 400, y: 552 - BOTTOM_SNAP_PX + 1 }, PANEL, bounds()).y).toBe("bottom");
    expect(snapTo({ x: 400, y: 100 }, PANEL, bounds()).y).toBe(100);
  });

  it("区域外的落点先拉回来再判断", () => {
    expect(snapTo({ x: -900, y: 9000 }, PANEL, bounds())).toEqual({ x: "left", y: "bottom" });
  });
});

describe("nudgeDock", () => {
  function nudge(dock: Dock, key: string) {
    return nudgeDock(dock, key, pointOf(dock, PANEL, bounds()), PANEL, bounds());
  }

  it("左右换边,纵向不动", () => {
    expect(nudge(DEFAULT_DOCK, "ArrowLeft")).toEqual({ x: "left", y: "bottom" });
    expect(nudge({ x: "left", y: 300 }, "ArrowRight")).toEqual({ x: "right", y: 300 });
  });

  it("贴底时按一下 ↑ 就离开底边(不走松手的磁吸)", () => {
    expect(nudge(DEFAULT_DOCK, "ArrowUp")).toEqual({ x: "right", y: 552 - NUDGE_PX });
  });

  it("自由纵向按步长走,推到底重新贴底", () => {
    expect(nudge({ x: "right", y: 300 }, "ArrowUp")?.y).toBe(300 - NUDGE_PX);
    expect(nudge({ x: "right", y: 300 }, "ArrowDown")?.y).toBe(300 + NUDGE_PX);
    expect(nudgeDock(DEFAULT_DOCK, "ArrowDown", { x: 700, y: 540 }, PANEL, bounds())?.y).toBe("bottom");
  });

  it("其他按键返回 null", () => {
    expect(nudge(DEFAULT_DOCK, "Enter")).toBeNull();
  });
});

describe("parseDock / serializeDock / sameDock", () => {
  it("读回自己写出去的值", () => {
    expect(parseDock(serializeDock({ x: "left", y: 120 }))).toEqual({ x: "left", y: 120 });
    expect(parseDock(serializeDock(DEFAULT_DOCK))).toEqual(DEFAULT_DOCK);
  });

  it("空值与坏数据一律当没存过", () => {
    for (const raw of [null, undefined, "", "{", "[]", '"left"', '{"x":"up","y":0}', '{"x":"left"}', '{"x":"left","y":null}', '{"x":"left","y":"NaN"}', '{"x":"left","y":1e999}']) {
      expect(parseDock(raw)).toBeNull();
    }
  });

  it("sameDock 比边与纵向值", () => {
    expect(sameDock(DEFAULT_DOCK, { x: "right", y: "bottom" })).toBe(true);
    expect(sameDock(DEFAULT_DOCK, { x: "left", y: "bottom" })).toBe(false);
    expect(sameDock({ x: "right", y: 10 }, { x: "right", y: 11 })).toBe(false);
  });
});
