/**
 * User risk: a large folder mounts the wrong rows (blank gaps while scrolling), the marquee misses rows that are not
 * mounted, or typed prefixes never reset.
 */
import { describe, expect, it } from "vitest";

import { nextTypeaheadQuery, TYPEAHEAD_RESET_MS } from "./file-browser-keys";
import { mountedRows, visibleRows, windowBoxes, windowLayout, type WindowMetrics } from "./file-window";

const METRICS: WindowMetrics = { scrollTop: 0, viewport: 320, listTop: 28, listLeft: 0, width: 600, itemHeight: 32, pad: 0, gap: 0, tileMin: 104 };

describe("windowLayout", () => {
  it("list: one column, height = rows × item height", () => {
    const layout = windowLayout(METRICS, 1000, "list", 40);
    expect(layout).toMatchObject({ columns: 1, rows: 1000, stride: 32, height: 32_000 });
  });

  it("icons: columns from the tile minimum, padding and gap included", () => {
    const layout = windowLayout({ ...METRICS, width: 456, pad: 8, gap: 4, itemHeight: 96 }, 10, "icons", 100);
    // (456 − 16 + 4) / (104 + 4) → 4 columns, 3 rows.
    expect(layout).toMatchObject({ columns: 4, rows: 3, stride: 100 });
    expect(layout.height).toBe(16 + 3 * 100 - 4);
    expect(layout.columnWidth).toBe((440 - 12) / 4);
  });

  it("uses the fallback height before an item was measured", () => {
    expect(windowLayout({ ...METRICS, itemHeight: null }, 5, "list", 44).itemHeight).toBe(44);
  });
});

describe("visibleRows / mountedRows", () => {
  it("covers the viewport plus overscan, below the header offset", () => {
    const layout = windowLayout(METRICS, 1000, "list", 32);
    expect(visibleRows(METRICS, layout, 2)).toEqual({ first: 0, last: 12 });
    expect(visibleRows({ ...METRICS, scrollTop: 28 + 3200 }, layout, 2)).toEqual({ first: 98, last: 112 });
    expect(visibleRows({ ...METRICS, scrollTop: 1_000_000 }, layout, 2).last).toBe(999);
  });

  it("keeps the focused row mounted outside the window, in order", () => {
    expect(mountedRows({ first: 10, last: 12 }, 3)).toEqual([3, 10, 11, 12]);
    expect(mountedRows({ first: 10, last: 12 }, 500)).toEqual([10, 11, 12, 500]);
    expect(mountedRows({ first: 10, last: 12 }, 11)).toEqual([10, 11, 12]);
    expect(mountedRows({ first: 0, last: -1 }, -1)).toEqual([]);
  });
});

describe("windowBoxes", () => {
  it("gives every item a box in body content coordinates, unmounted ones included", () => {
    const metrics = { ...METRICS, width: 456, pad: 8, gap: 4, itemHeight: 96, listTop: 10, listLeft: 2 };
    const layout = windowLayout(metrics, 6, "icons", 100);
    const boxes = windowBoxes(["a", "b", "c", "d", "e", "f"], metrics, layout);
    expect(boxes[0]).toEqual({ key: "a", left: 10, top: 18, width: layout.columnWidth, height: 96 });
    expect(boxes[5]).toMatchObject({ key: "f", left: 10 + layout.columnWidth + 4, top: 118 });
  });
});

describe("nextTypeaheadQuery", () => {
  it("accumulates within the pause and restarts after it", () => {
    const state = { query: "", at: Number.NEGATIVE_INFINITY };
    expect(nextTypeaheadQuery(state, "r", 1000)).toBe("r");
    expect(nextTypeaheadQuery(state, "e", 1100)).toBe("re");
    expect(nextTypeaheadQuery(state, "x", 1100 + TYPEAHEAD_RESET_MS + 1)).toBe("x");
  });
});
