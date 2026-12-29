// @vitest-environment happy-dom
/**
 * 用户风险:同一指标(正确率、重大错误率)在各张表里各画各的条 / 各配各的色,
 * 越低越好的指标被当成越高越好,空值留白、排序把空值排到最前,数值列里混进徽标。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { COLUMN_WIDTH, metricColumn } from "./column-presets";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  v?: number | string | null;
  n?: number | null;
  at?: string | null;
  best?: boolean;
  src?: string;
}

const BASE: MobileColumn<Row> = { title: "col", key: "m" };
let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function show(column: MobileColumn<Row>, row: Row): Promise<HTMLElement> {
  await view?.unmount();
  const content = column.render?.(undefined, row, 0) as ReactNode;
  view = await mount(<div data-part="probe">{content}</div>);
  return view.host.firstElementChild as HTMLElement;
}

const liveTooltip = () => document.querySelector('[role="tooltip"]:not([data-popover-exit])');
const text = (probe: HTMLElement, part: string) => probe.querySelector(`[data-part="${part}"]`)?.textContent;
const toneOf = (probe: HTMLElement) => probe.querySelector<HTMLElement>('[data-part="segment"]')?.dataset.tone;

type Compare = (a: Row, b: Row, order?: "ascend" | "descend" | null) => number;
const sorterOf = (column: MobileColumn<Row>): Compare => column.sorter as Compare;

describe("metricColumn", () => {
  it("defaults to percent: kind, width, right-aligned, nowrap, ratio formatting", async () => {
    const column = metricColumn<Row>(BASE, { pick: (r) => r.v });
    expect(column).toMatchObject({ kind: "percent", align: "right", width: COLUMN_WIDTH.percent, key: "m" });
    expect(column.className).toContain("whitespace-nowrap");
    const probe = await show(column, { v: 0.2059 });
    expect(text(probe, "metric-number")).toBe("20.6%");
    expect(probe.querySelector('[data-part="metric-value"]')?.className).toContain("tabular-nums");
  });

  it("number and integer formats take the number kind / width and a unit", async () => {
    const number = metricColumn<Row>(BASE, { pick: (r) => r.v, format: "number", unit: "字/秒" });
    expect(number).toMatchObject({ kind: "number", width: COLUMN_WIDTH.number });
    const probe = await show(number, { v: 2400.5 });
    expect(text(probe, "metric-number")).toBe("2,400.50");
    expect(text(probe, "metric-unit")).toBe("字/秒");
    const integer = metricColumn<Row>(BASE, { pick: (r) => r.v, format: "integer", width: 90 });
    expect(integer.width).toBe(90);
    expect(text(await show(integer, { v: 12.6 }), "metric-number")).toBe("13");
  });

  it("null / unparsable values render the faint placeholder; a real zero is shown", async () => {
    const column = metricColumn<Row>(BASE, { pick: (r) => r.v, bar: true });
    for (const v of [null, undefined, "x"]) {
      const probe = await show(column, { v });
      expect(probe.textContent).toBe("—");
      expect(probe.querySelector('[data-part="cell-empty"]')?.className).toContain("text-ink-faint");
      expect(probe.querySelector('[data-part="metric-bar"]')).toBeNull();
    }
    expect(text(await show(column, { v: 0 }), "metric-number")).toBe("0.0%");
    expect((await show(metricColumn<Row>(BASE, { pick: (r) => r.v, fallback: "未评" }), {})).textContent).toBe("未评");
  });

  it("`empty` only drives the card-side emptyValue override", () => {
    expect(metricColumn<Row>(BASE, { pick: (r) => r.v }).emptyValue).toBeUndefined();
    expect(metricColumn<Row>(BASE, { pick: (r) => r.v, empty: "show" }).emptyValue).toBe("show");
  });

  it("bar: percent scales to 1; other formats need max; off by default", async () => {
    const off = await show(metricColumn<Row>(BASE, { pick: (r) => r.v }), { v: 0.5 });
    expect(off.querySelector('[data-part="metric-bar"]')).toBeNull();
    const on = await show(metricColumn<Row>(BASE, { pick: (r) => r.v, bar: true }), { v: 0.5 });
    expect(on.querySelector<HTMLElement>('[data-part="segment"]')?.style.width).toBe("50%");
    expect(on.querySelector('[data-part="metric-bar"]')?.getAttribute("aria-hidden")).toBe("true");
    const noMax = await show(metricColumn<Row>(BASE, { pick: (r) => r.v, format: "number", bar: true }), { v: 50 });
    expect(noMax.querySelector('[data-part="metric-bar"]')).toBeNull();
    const withMax = await show(metricColumn<Row>(BASE, { pick: (r) => r.v, format: "number", bar: { max: 200 } }), { v: 50 });
    expect(withMax.querySelector<HTMLElement>('[data-part="segment"]')?.style.width).toBe("25%");
  });

  it("sense inverts the tone: thresholds read in the right direction; best is positive", async () => {
    const tone = async (sense: "higher" | "lower", v: number, best = false) => {
      const thresholds = sense === "higher" ? { good: 0.9, bad: 0.6 } : { good: 0.05, bad: 0.2 };
      const col = metricColumn<Row>(BASE, { pick: (r) => r.v, bar: true, sense, thresholds, best: () => best });
      return toneOf(await show(col, { v }));
    };
    expect(await tone("higher", 0.95)).toBe("success");
    expect(await tone("higher", 0.5)).toBe("danger");
    expect(await tone("higher", 0.75)).toBe("neutral");
    expect(await tone("lower", 0.02)).toBe("success");
    expect(await tone("lower", 0.3)).toBe("danger");
    expect(await tone("lower", 0.1)).toBe("neutral");
    expect(await tone("lower", 0.1, true)).toBe("success");
  });

  it("no thresholds: neutral bar, evergreen only for best", async () => {
    const col = metricColumn<Row>(BASE, { pick: (r) => r.v, bar: true, best: (r) => Boolean(r.best) });
    expect(toneOf(await show(col, { v: 0.4 }))).toBe("neutral");
    const best = await show(col, { v: 0.4, best: true });
    expect(toneOf(best)).toBe("success");
    expect(best.querySelector('[data-part="metric-number"]')?.className).toContain("font-semibold");
    expect(best.querySelector('[data-part="metric-best-glyph"]')).not.toBeNull();
  });

  it("emphasis is never a badge: no Badge / StatusBadge markup in the cell", async () => {
    const col = metricColumn<Row>(BASE, { pick: (r) => r.v, best: () => true, current: () => true });
    const probe = await show(col, { v: 0.9 });
    expect(probe.querySelector('[data-part="badge"], [data-part="status-badge"]')).toBeNull();
    expect(probe.querySelector('[data-part="metric-current-dot"]')).not.toBeNull();
  });

  it("meta: hover (default) opens sample / date / source on focus; caption prints them under the number", async () => {
    const options = { pick: (r: Row) => r.v, sample: (r: Row) => r.n, asOf: (r: Row) => r.at, source: (r: Row) => r.src };
    const row: Row = { v: 0.9, n: 100, at: "2026-11-05", src: "eval-v1" };
    const hover = await show(metricColumn<Row>(BASE, options), row);
    expect(hover.querySelector('[data-part="metric-caption"]')).toBeNull();
    const trigger = hover.querySelector<HTMLElement>('[data-part="metric-main"]')!;
    expect(trigger.getAttribute("tabindex")).toBe("0");
    await act(async () => trigger.focus());
    expect(liveTooltip()?.textContent).toBe("样本 100 · 2026-11-05 · eval-v1");
    const caption = await show(metricColumn<Row>(BASE, { ...options, meta: "caption" }), row);
    expect(text(caption, "metric-caption")).toBe("样本 100 · 2026-11-05 · eval-v1");
    expect(liveTooltip()).toBeNull();
  });

  it("no sample / date / source: no tab stop and no popover", async () => {
    const probe = await show(metricColumn<Row>(BASE, { pick: (r) => r.v }), { v: 0.9 });
    expect(probe.querySelector('[data-part="metric-main"]')?.hasAttribute("tabindex")).toBe(false);
  });

  it("sorts by value ascending / descending with empty values always last", () => {
    const column = metricColumn<Row>(BASE, { pick: (r) => r.v });
    const rows: Row[] = [{ v: 0.5 }, { v: null }, { v: 0.9 }, { v: "0.1" }, {}];
    // 与 antd 一致:降序时把比较结果取反。
    const apply = (order: "ascend" | "descend") =>
      [...rows]
        .sort((a, b) => (order === "descend" ? -1 : 1) * sorterOf(column)(a, b, order))
        .map((r) => (r.v === undefined || r.v === null ? null : Number(r.v)));
    expect(apply("ascend")).toEqual([0.1, 0.5, 0.9, null, null]);
    expect(apply("descend")).toEqual([0.9, 0.5, 0.1, null, null]);
  });

  it("sortable: false leaves the column without a sorter (server sort uses sortColumn)", () => {
    expect(metricColumn<Row>(BASE, { pick: (r) => r.v, sortable: false }).sorter).toBeUndefined();
  });
});
