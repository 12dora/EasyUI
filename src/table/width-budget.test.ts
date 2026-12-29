/**
 * User risk: the width budget is the only signal that a fixed-right actions
 * column is covering data columns. It must count exactly what the table draws
 * (leaf columns, selection, extra) and never over-count (hidden / responsive /
 * percentage columns), or hosts learn to switch it off.
 */
import { describe, expect, it, vi } from "vitest";

import {
  SELECTION_COLUMN_WIDTH,
  budgetWidths,
  columnWidths,
  hasFixedColumn,
  offendingColumns,
  resolveWidthBudget,
  selectionWidthOf,
  widthBudgetMessage,
  widthBudgetOverflow,
  widthSignature,
} from "./width-budget";

describe("columnWidths", () => {
  it("counts numeric widths, falls back to minWidth, skips the rest", () => {
    const widths = columnWidths([
      { key: "name", width: 200 },
      { dataIndex: ["owner", "name"], width: 80 },
      { dataIndex: "memo", width: "20%", minWidth: 96 },
      { dataIndex: "note" },
      { width: 72 },
    ]);
    expect(widths).toEqual([
      { key: "name", width: 200 },
      { key: "owner.name", width: 80 },
      { key: "memo", width: 96 },
      { key: "#4", width: 72 },
    ]);
  });

  it("skips hidden and responsive columns and descends into groups", () => {
    const widths = columnWidths([
      { key: "hidden", width: 100, hidden: true },
      { key: "wide-only", width: 100, responsive: ["xl"] },
      { key: "group", children: [{ key: "a", width: 60 }, { key: "b", width: 40 }] },
    ]);
    expect(widths).toEqual([
      { key: "a", width: 60 },
      { key: "b", width: 40 },
    ]);
  });
});

describe("selection and extra", () => {
  it("uses columnWidth when numeric, else the default selection width", () => {
    expect(selectionWidthOf(undefined)).toBe(0);
    expect(selectionWidthOf({})).toBe(SELECTION_COLUMN_WIDTH);
    expect(selectionWidthOf({ columnWidth: 48 })).toBe(48);
    expect(selectionWidthOf({ columnWidth: "3rem" })).toBe(SELECTION_COLUMN_WIDTH);
  });

  it("puts selection first and extra last", () => {
    const widths = budgetWidths({ columns: [{ key: "name", width: 200 }], selection: 32, extra: 24 });
    expect(widths.map((entry) => entry.key)).toEqual(["selection", "name", "extra"]);
    expect(widthSignature(widths)).toBe("selection:32|name:200|extra:24");
    expect(budgetWidths({ columns: undefined })).toEqual([]);
  });
});

describe("widthBudgetOverflow", () => {
  const widths = [
    { key: "name", width: 600 },
    { key: "actions", width: 516 },
  ];

  it("reports a sum above the container and identifies the offending columns", () => {
    expect(widthBudgetOverflow({ testId: "t", widths, container: 1000 })).toEqual({
      testId: "t",
      sum: 1116,
      container: 1000,
      widths,
      offending: [{ key: "actions", width: 516 }],
      fixed: false,
    });
    expect(
      offendingColumns(
        [
          { key: "name", width: 400 },
          { key: "amount", width: 450 },
          { key: "status", width: 200 },
          { key: "actions", width: 120 },
        ],
        800,
      ),
    ).toEqual([
      { key: "amount", width: 450 },
      { key: "status", width: 200 },
      { key: "actions", width: 120 },
    ]);
  });

  it("tolerates 1px rounding and ignores an unmeasured container", () => {
    expect(widthBudgetOverflow({ testId: "t", widths, container: 1115 })).toBeNull();
    expect(widthBudgetOverflow({ testId: "t", widths, container: 1116 })).toBeNull();
    expect(widthBudgetOverflow({ testId: "t", widths, container: 0 })).toBeNull();
    expect(offendingColumns(widths, 0)).toEqual([]);
  });

  it("formats a concise Chinese warning with the offending columns and fix", () => {
    const info = widthBudgetOverflow({ testId: "customers-table", widths, container: 1000, fixed: true });
    const message = widthBudgetMessage(info!);
    expect(message).toContain("[easy-ui] 表格 customers-table 固定列宽合计 1116px,超出容器 1000px:name 600 · actions 516");
    expect(message).toContain("(超出列:actions 516)");
    expect(message).toContain("固定列会盖住数据列");
    expect(message).toContain("widthBudget={false}");
  });

  it("says the table will scroll when no column is fixed", () => {
    const message = widthBudgetMessage(widthBudgetOverflow({ testId: "report", widths, container: 1000 })!);
    expect(message).toContain("表格将横向滚动");
    expect(message).not.toContain("盖住");
  });
});

describe("hasFixedColumn", () => {
  it("finds fixed leaves inside groups and ignores hidden ones", () => {
    expect(hasFixedColumn(undefined)).toBe(false);
    expect(hasFixedColumn([{ key: "a" }, { key: "b", fixed: "right", hidden: true }])).toBe(false);
    expect(hasFixedColumn([{ key: "g", children: [{ key: "a", fixed: "left" }] }])).toBe(true);
  });
});

describe("resolveWidthBudget", () => {
  const report = vi.fn();

  it("defaults to on with no prop and no provider value", () => {
    expect(resolveWidthBudget(undefined, {})).toEqual({});
    expect(resolveWidthBudget(undefined, undefined)).toEqual({});
  });

  it("lets the prop switch it off", () => {
    expect(resolveWidthBudget(false, { onOverflow: report })).toBeNull();
    expect(resolveWidthBudget({ mode: "off" }, { onOverflow: report })).toBeNull();
  });

  it("merges the prop over the provider value", () => {
    expect(resolveWidthBudget({ extra: 16 }, { onOverflow: report })).toEqual({ extra: 16, onOverflow: report });
    expect(resolveWidthBudget({ mode: "warn" }, { mode: "off" })).toEqual({ mode: "warn" });
  });

  it("keeps a provider-wide off unless the prop opts back in", () => {
    expect(resolveWidthBudget(undefined, false)).toBeNull();
    expect(resolveWidthBudget(undefined, { mode: "off" })).toBeNull();
    expect(resolveWidthBudget({ extra: 8 }, false)).toEqual({ extra: 8 });
  });
});
