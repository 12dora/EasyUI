// @vitest-environment happy-dom
/**
 * 用户风险:同类数据在各张表里宽度 / 对齐 / 空值各写各的 —— 金额不右对齐、日期换行、
 * 操作列被挤、手机卡片里出现一行只有「—」的字段。预设把这些固定下来,且都能覆盖。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { pointer } from "../primitives/hover-card-test-support";
import { defineStatusMap } from "../primitives/status-badge";
import { TableDefaultsProvider } from "../table-defaults";
import {
  COLUMN_WIDTH,
  actionsColumn,
  dateColumn,
  moneyColumn,
  numericColumn,
  personColumn,
  quantityColumn,
  statusColumn,
} from "./column-presets";
import { searchColumn, withEllipsis, type MobileColumn } from "./table-columns";
import type { TableQueryState } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  at?: string | null;
  amount?: string | number | null;
  qty?: number | null;
  unit?: string;
  ccy?: string;
  status?: string | null;
  owner?: { name: string; avatarUrl?: string | null } | null;
  title?: string;
}

const BASE: MobileColumn<Row> = { title: "col", dataIndex: "x" };
let view: MountedView | null = null;
const restores: Array<() => void> = [];

afterEach(async () => {
  await view?.unmount();
  view = null;
  while (restores.length) restores.pop()?.();
});

/** happy-dom 不排版:让钳位 span 看起来内容比框高(被截断)。 */
function fakeOverflow(): () => void {
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight");
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get: () => 200 });
  return () => {
    if (original) Object.defineProperty(HTMLElement.prototype, "scrollHeight", original);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollHeight;
  };
}

/** 正开着的浮层(关闭时留下的退场动画节点带 data-popover-exit,不算)。 */
const liveTooltip = () => document.querySelector('[role="tooltip"]:not([data-popover-exit])');

/** 手机视口:只有手机断点查询命中。 */
function fakePhone(): () => void {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) =>
    ({ matches: query.startsWith("not all"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList) as typeof window.matchMedia;
  return () => {
    window.matchMedia = original;
  };
}

async function show(column: MobileColumn<Row>, row: Row): Promise<HTMLElement> {
  const content = column.render?.(undefined, row, 0) as ReactNode;
  view = await mount(<div data-part="probe">{content}</div>);
  return view.host.firstElementChild as HTMLElement;
}

describe("dateColumn", () => {
  const column = dateColumn<Row>(BASE, { pick: (r) => r.at });

  it("sets kind, width, nowrap and renders the business-zone day", async () => {
    expect(column).toMatchObject({ kind: "date", width: COLUMN_WIDTH.date, dataIndex: "x" });
    expect(column.emptyValue).toBeUndefined();
    expect(column.className).toContain("whitespace-nowrap");
    expect(column.align).toBeUndefined();
    const probe = await show(column, { at: "2026-10-17T16:30:00Z" });
    expect(probe.textContent).toBe("2026-10-18");
    expect(probe.querySelector('[data-part="date-cell"]')?.className).toContain("tabular-nums");
  });

  it("datetime precision switches kind, width and text; width is overridable", async () => {
    const dt = dateColumn<Row>(BASE, { pick: (r) => r.at, precision: "datetime", timeZone: "UTC" });
    expect(dt).toMatchObject({ kind: "datetime", width: COLUMN_WIDTH.datetime });
    expect((await show(dt, { at: "2026-10-17T16:30:00Z" })).textContent).toBe("2026-10-17 16:30");
    expect(dateColumn<Row>(BASE, { pick: (r) => r.at, width: 140 }).width).toBe(140);
  });

  it("always renders the faint placeholder on desktop, whatever `empty` says", async () => {
    for (const empty of [undefined, "hide", "show"] as const) {
      const col = dateColumn<Row>(BASE, { pick: (r) => r.at, empty });
      for (const at of [null, undefined, "not a date"]) {
        const probe = await show(col, { at });
        expect(probe.textContent).toBe("—");
        expect(probe.querySelector('[data-part="cell-empty"]')?.className).toContain("text-ink-faint");
      }
    }
    const custom = dateColumn<Row>(BASE, { pick: (r) => r.at, fallback: "未设置" });
    expect((await show(custom, {})).textContent).toBe("未设置");
  });

  it("`empty` only drives the card-side emptyValue override", () => {
    const pick = (r: Row) => r.at;
    expect(dateColumn<Row>(BASE, { pick, empty: "show" }).emptyValue).toBe("show");
    expect(dateColumn<Row>(BASE, { pick, empty: "hide" }).emptyValue).toBeUndefined();
    // hide 清掉传入列上已有的覆盖;不传则沿用。
    const withShow = { ...BASE, emptyValue: "show" as const };
    expect(dateColumn<Row>(withShow, { pick, empty: "hide" }).emptyValue).toBeUndefined();
    expect(dateColumn<Row>(withShow, { pick }).emptyValue).toBe("show");
    expect(withShow.emptyValue).toBe("show");
  });
});

describe("moneyColumn", () => {
  const column = moneyColumn<Row>(BASE, { pick: (r) => r.amount });

  it("right-aligns, sets kind and width, renders Money", async () => {
    expect(column).toMatchObject({ kind: "money", align: "right", width: COLUMN_WIDTH.money });
    const probe = await show(column, { amount: "1234.5" });
    expect(probe.querySelector('[data-part="money"]')?.textContent).toBe("1,234.50");
  });

  it("shows 0.00 by default; null is the placeholder; zero=fallback hides a real zero", async () => {
    expect((await show(column, { amount: 0 })).textContent).toBe("0.00");
    expect((await show(column, { amount: null })).textContent).toBe("—");
    const withPlaceholder = moneyColumn<Row>(BASE, { pick: (r) => r.amount, empty: "show" });
    expect(withPlaceholder.emptyValue).toBe("show");
    expect((await show(withPlaceholder, { amount: 0 })).textContent).toBe("0.00");
    const hideZero = moneyColumn<Row>(BASE, { pick: (r) => r.amount, zero: "fallback" });
    expect((await show(hideZero, { amount: 0 })).textContent).toBe("—");
  });

  it("accepts a fixed or per-row currency and decimals, and compact", async () => {
    const fixed = moneyColumn<Row>(BASE, { pick: (r) => r.amount, currency: "CNY", decimals: 0 });
    expect((await show(fixed, { amount: 1234 })).textContent).toBe("¥1,234");
    const perRow = moneyColumn<Row>(BASE, { pick: (r) => r.amount, currency: (r) => r.ccy, decimals: (r) => (r.ccy === "JPY" ? 0 : 2) });
    expect((await show(perRow, { amount: 1234, ccy: "JPY" })).textContent).toContain("1,234");
    expect((await show(perRow, { amount: 1234, ccy: "JPY" })).textContent).not.toContain(".");
    expect((await show(perRow, { amount: 1234, ccy: undefined })).textContent).toBe("1,234.00");
    const compact = moneyColumn<Row>(BASE, { pick: (r) => r.amount, compact: true, width: 100 });
    expect(compact.width).toBe(100);
    const money = (await show(compact, { amount: 1_286_000 })).querySelector('[data-part="money"]');
    expect(money?.getAttribute("title")).toContain("1,286,000");
  });

  it("passes unit and a (row, currency, value) decimals function through to <Money>", async () => {
    const column = moneyColumn<Row>(BASE, {
      pick: (r) => r.amount,
      currency: (r) => r.ccy,
      decimals: (_row, currency, value) => (currency === "USD" && value < 1 ? 4 : 2),
      unit: (r) => `/${r.unit}`,
    });
    const probe = await show(column, { amount: 0.1234, ccy: "USD", unit: "kg" });
    expect(probe.querySelector('[data-part="money"]')?.textContent).toContain("0.1234");
    expect(probe.querySelector('[data-part="money-unit"]')?.textContent).toBe("/kg");
    // 0 照常显示 0.00,单位跟着;占位「—」只留给无法解析的值。
    expect((await show(column, { amount: 0, ccy: "CNY", unit: "kg" })).textContent).toBe("¥0.00/kg");
  });
});

describe("numericColumn", () => {
  it("defaults to number: right-aligned, tabular, 2 decimals, number width", async () => {
    const column = numericColumn<Row>(BASE, { pick: (r) => r.qty });
    expect(column).toMatchObject({ kind: "number", align: "right", width: COLUMN_WIDTH.number });
    const probe = await show(column, { qty: 1234.5 });
    expect(probe.querySelector('[data-part="numeric-value"]')?.textContent).toBe("1,234.50");
    expect(probe.querySelector('[data-part="numeric-cell"]')?.className).toContain("tabular-nums");
  });

  it("integer and percent formats; percent takes a ratio and its own kind / width", async () => {
    const integer = numericColumn<Row>(BASE, { pick: (r) => r.qty, format: "integer", unit: "人" });
    const probe = await show(integer, { qty: 1234.6 });
    expect(probe.querySelector('[data-part="numeric-value"]')?.textContent).toBe("1,235");
    expect(probe.querySelector('[data-part="numeric-unit"]')?.className).toContain("text-ink-faint");
    const percent = numericColumn<Row>(BASE, { pick: (r) => r.qty, format: "percent", signed: true });
    expect(percent).toMatchObject({ kind: "percent", width: COLUMN_WIDTH.percent });
    expect((await show(percent, { qty: 0.052 })).textContent).toBe("+5.2%");
  });

  it("signed works for number / integer too; unit accepts a ReactNode", async () => {
    const column = numericColumn<Row>(BASE, { pick: (r) => r.qty, signed: true, unit: <b data-part="u">pt</b> });
    expect((await show(column, { qty: 3 })).querySelector('[data-part="numeric-value"]')?.textContent).toBe("+3.00");
    expect((await show(column, { qty: 0 })).querySelector('[data-part="numeric-value"]')?.textContent).toBe("0.00");
    expect((await show(column, { qty: -3 })).querySelector('[data-part="numeric-value"]')?.textContent).toBe("−3.00");
    expect((await show(column, { qty: 3 })).querySelector('[data-part="u"]')?.textContent).toBe("pt");
  });

  it("shows a real zero; empty uses the TableDefaultsProvider placeholder", async () => {
    const column = numericColumn<Row>(BASE, { pick: (r) => r.qty, format: "integer" });
    expect((await show(column, { qty: 0 })).textContent).toBe("0");
    expect((await show(column, { qty: null })).textContent).toBe("—");
    const content = column.render?.(undefined, { qty: null }, 0) as ReactNode;
    view = await mount(<TableDefaultsProvider emptyPlaceholder="-">{content}</TableDefaultsProvider>);
    expect(view.host.querySelector('[data-part="cell-empty"]')?.textContent).toBe("-");
  });
});

describe("quantityColumn", () => {
  it("right-aligns and renders the unit as a caption after the number", async () => {
    const column = quantityColumn<Row>(BASE, { pick: (r) => r.qty, decimals: 1, unit: (r) => r.unit });
    expect(column).toMatchObject({ kind: "quantity", align: "right", width: COLUMN_WIDTH.quantity });
    const probe = await show(column, { qty: 12.5, unit: "吨" });
    expect(probe.querySelector('[data-part="quantity-value"]')?.textContent).toBe("12.5");
    const unit = probe.querySelector('[data-part="quantity-unit"]');
    expect(unit?.textContent).toBe("吨");
    expect(unit?.className).toContain("text-caption");
  });

  it("shows a real zero, drops the unit when absent, placeholder for null", async () => {
    const column = quantityColumn<Row>(BASE, { pick: (r) => r.qty, decimals: 0, unit: "件" });
    expect((await show(column, { qty: 0 })).textContent).toContain("0");
    expect((await show(column, { qty: null })).textContent).toBe("—");
    const bare = quantityColumn<Row>(BASE, { pick: (r) => r.qty, decimals: 0 });
    expect((await show(bare, { qty: 3 })).querySelector('[data-part="quantity-unit"]')).toBeNull();
  });

  it("解析不出的值(行与合计)只显示占位,不带单位", async () => {
    const column = quantityColumn<Row>(BASE, { pick: (r) => r.qty, unit: "吨" });
    const row = await show(column, { qty: Number.NaN });
    expect(row.textContent).toBe("—");
    expect(row.querySelector('[data-part="quantity-unit"]')).toBeNull();
    await view?.unmount();
    view = await mount(<div>{column.formatTotal?.("abc")}</div>);
    expect(view.host.textContent).toBe("—");
    expect(view.host.querySelector('[data-part="quantity-unit"]')).toBeNull();
    await view.unmount();
    view = await mount(<div>{column.formatTotal?.("12.5")}</div>);
    expect(view.host.textContent).toContain("吨");
  });
});

describe("statusColumn", () => {
  const labels = { paid: "已付款", late: "逾期" };

  it("renders the badge with the label and the status width", async () => {
    const column = statusColumn<Row>(BASE, { pick: (r) => r.status, labels });
    expect(column).toMatchObject({ kind: "status", width: COLUMN_WIDTH.status });
    expect(column.emptyValue).toBeUndefined();
    expect((await show(column, { status: "paid" })).textContent).toBe("已付款");
  });

  it("passes kindOf through and shows the placeholder for empty status", async () => {
    const seen: string[] = [];
    const column = statusColumn<Row>(BASE, {
      pick: (r) => r.status,
      labels,
      kindOf: (s) => {
        seen.push(s);
        return "danger";
      },
    });
    await show(column, { status: "late" });
    expect(seen).toContain("late");
    expect((await show(column, { status: null })).textContent).toBe("—");
    expect((await show(column, { status: "" })).textContent).toBe("—");
  });

  it("takes a defineStatusMap table via map: label + kind from the one table, like <StatusBadge map>", async () => {
    const ORDER_STATUS = defineStatusMap({ shipping: { label: "配送中", tone: "progress" }, voided: { label: "已作废", tone: "danger" } });
    const column = statusColumn<Row>(BASE, { pick: (r) => r.status, map: ORDER_STATUS });
    const cell = await show(column, { status: "SHIPPING" });
    const badge = cell.querySelector("[data-part='status-badge']");
    expect(badge?.textContent).toBe("配送中");
    expect(badge?.getAttribute("data-kind")).toBe("progress");
    expect((await show(column, { status: "voided" })).querySelector("[data-part='status-badge']")?.getAttribute("data-kind")).toBe("danger");
    expect((await show(column, { status: null })).textContent).toBe("—");
  });

  it("tone none renders the same plain text as <StatusBadge>, and built-in normal states are not pills", async () => {
    const MAP = defineStatusMap({ normal: { label: "正常", tone: "none" }, late: { label: "逾期", tone: "danger" } });
    const column = statusColumn<Row>(BASE, { pick: (r) => r.status, map: MAP });
    const plain = (await show(column, { status: "normal" })).querySelector("[data-part='status-badge']");
    expect(plain?.textContent).toBe("正常");
    expect(plain?.getAttribute("data-kind")).toBe("none");
    expect(plain?.className).toBe("shrink-0 whitespace-nowrap leading-[inherit] text-ink-soft");
    expect((await show(column, { status: "late" })).querySelector("[data-part='status-badge']")?.className).toContain("border");
    // 内置表:已付款是正常态 → 纯文字
    const builtin = statusColumn<Row>(BASE, { pick: (r) => r.status, labels });
    const paid = (await show(builtin, { status: "paid" })).querySelector("[data-part='status-badge']");
    expect(paid?.getAttribute("data-kind")).toBe("none");
    expect(paid?.className).not.toContain("border");
  });
});

describe("personColumn", () => {
  it("clamps to one line on md+, keeps the full name in title", async () => {
    const column = personColumn<Row>(BASE, { pick: (r) => r.owner });
    expect(column).toMatchObject({ kind: "person", width: COLUMN_WIDTH.person });
    const probe = await show(column, { owner: { name: "王小明" } });
    const name = probe.querySelector('[data-part="person-name"]');
    expect(name?.getAttribute("title")).toBe("王小明");
    expect(name?.className).toContain("md:truncate");
    expect(probe.querySelectorAll('[data-part="person-cell"] > *').length).toBe(1);
  });

  it("adds the avatar only when asked and shows the placeholder for a missing person", async () => {
    const column = personColumn<Row>(BASE, { pick: (r) => r.owner, avatar: true, width: 150 });
    expect(column.width).toBe(150);
    const probe = await show(column, { owner: { name: "张三", avatarUrl: "https://example.com/a.png" } });
    expect(probe.querySelector("img")?.getAttribute("alt")).toBe("张三");
    expect((await show(column, { owner: null })).textContent).toBe("—");
    expect((await show(column, { owner: { name: "  " } })).textContent).toBe("—");
  });

  it("tolerates a null name from the backend", async () => {
    const column = personColumn<Row>(BASE, { pick: (r) => r.owner });
    const owner = { name: null } as unknown as Row["owner"];
    expect((await show(column, { owner })).textContent).toBe("—");
  });
});

const NO_ITEMS = () => [];
const ACTIONS_BASE = { title: "col" };

describe("actionsColumn", () => {
  it("pins right with key actions, nowrap, and only the header width as floor by default (measured width decides)", () => {
    const column = actionsColumn<Row>({ title: "操作" }, { items: () => [] });
    expect(column).toMatchObject({ key: "actions", fixed: "right", align: "center", kind: "actions", title: "操作" });
    expect(column.width).toBeLessThan(COLUMN_WIDTH.actions.one);
    expect(column.width).toBeGreaterThan(0);
    expect(column.className).toContain("whitespace-nowrap");
  });

  it("resolves width keys and raw numbers; keeps a host key and className", () => {
    expect(COLUMN_WIDTH.actions).toEqual({ one: 120, oneMenu: 120, two: 168, twoPlusMenu: 200 });
    for (const key of ["one", "oneMenu", "two", "twoPlusMenu"] as const) {
      expect(actionsColumn<Row>(ACTIONS_BASE, { items: NO_ITEMS, width: key }).width).toBe(COLUMN_WIDTH.actions[key]);
    }
    expect(actionsColumn<Row>(ACTIONS_BASE, { items: NO_ITEMS, width: 210 }).width).toBe(210);
    expect(actionsColumn<Row>({ ...ACTIONS_BASE, key: "ops" }, { items: NO_ITEMS }).key).toBe("ops");
    expect(actionsColumn<Row>({ ...ACTIONS_BASE, className: "text-ink" }, { items: NO_ITEMS }).className).toBe("text-ink whitespace-nowrap");
  });
});

describe("withEllipsis", () => {
  const long = "一段很长的描述文字";

  it("clamps one line by default, keeps antd ellipsis off, no native title", async () => {
    const column = withEllipsis<Row>({ ...BASE, ellipsis: true }, 240);
    expect(column).toMatchObject({ width: 240, ellipsis: false, dataIndex: "x" });
    const probe = await show(column, {});
    expect(probe.textContent).toBe("");
    await view?.unmount();
    // 自定义 render 要在 withEllipsis 之前给;展开覆盖 render 会把钳位包装一起换掉。
    const longColumn = withEllipsis<Row>({ ...BASE, render: () => long }, 240);
    const cell = (await show(longColumn, {})).querySelector('[data-part="clamp-cell"]');
    expect(cell?.hasAttribute("title")).toBe(false);
    expect(cell?.getAttribute("data-lines")).toBe("1");
    expect(cell?.className).toContain("md:line-clamp-1");
  });

  it("supports two lines and clamps the content a custom render produced", async () => {
    const column = withEllipsis<Row>({ ...BASE, render: (_v, row) => <b>{row.title}</b> }, 300, { lines: 2 });
    const cell = (await show(column, { title: long })).querySelector('[data-part="clamp-cell"]');
    expect(cell?.className).toContain("md:line-clamp-2");
    expect(cell?.hasAttribute("title")).toBe(false);
  });

  it("a squeezed table cannot collapse CJK text into a one-character column: min width = min(column width, 4em)", async () => {
    const cell = (await show(withEllipsis<Row>({ ...BASE, render: () => long }, 120, { lines: 2 }), {})).querySelector<HTMLElement>('[data-part="clamp-cell"]')!;
    expect(cell.className).toContain("md:min-w-[min(var(--cell-clamp-w),4em)]");
    expect(cell.style.getPropertyValue("--cell-clamp-w")).toBe("120px");
  });

  it("plain text that fits: no title, no Tab stop, no popover", async () => {
    const cell = (await show(withEllipsis<Row>({ ...BASE, render: () => long }, 240), {})).querySelector<HTMLElement>('[data-part="clamp-cell"]')!;
    expect(cell.hasAttribute("title")).toBe(false);
    expect(cell.hasAttribute("tabindex")).toBe(false);
    await act(async () => cell.focus());
    expect(liveTooltip()).toBeNull();
  });

  it("truncated plain text: no Tab stop; mouse hover and touch tap show the full text (no native title)", async () => {
    restores.push(fakeOverflow());
    const cell = (await show(withEllipsis<Row>({ ...BASE, render: () => long }, 240), {})).querySelector<HTMLElement>('[data-part="clamp-cell"]')!;
    expect(cell.hasAttribute("title")).toBe(false);
    expect(cell.hasAttribute("tabindex")).toBe(false);
    expect(cell.getAttribute("data-truncated")).toBe("true");
    await pointer(cell, "pointerenter");
    expect(liveTooltip()?.textContent).toBe(long);
    await pointer(cell, "pointerleave");
    await settle(300);
    expect(liveTooltip()).toBeNull();
    await pointer(cell, "pointerdown", "touch");
    await act(async () => cell.click());
    expect(liveTooltip()?.textContent).toBe(long);
  });

  it("phone cards (unclamped): truncated-looking plain text gets no popover or Tab stop", async () => {
    restores.push(fakeOverflow(), fakePhone());
    const cell = (await show(withEllipsis<Row>({ ...BASE, render: () => long }, 240), {})).querySelector<HTMLElement>('[data-part="clamp-cell"]')!;
    expect(cell.hasAttribute("tabindex")).toBe(false);
    await act(async () => cell.focus());
    expect(liveTooltip()).toBeNull();
  });

  const rich = withEllipsis<Row>({ ...BASE, render: () => [<b key="a" data-test-id="rich-a">甲</b>, <i key="b">乙</i>] }, 240);

  it("rich content that fits: no title, no Tab stop, no popover, no hidden copy", async () => {
    const cell = (await show(rich, {})).querySelector<HTMLElement>('[data-part="clamp-cell"]')!;
    expect(cell.hasAttribute("title")).toBe(false);
    expect(cell.hasAttribute("tabindex")).toBe(false);
    expect(cell.hasAttribute("aria-describedby")).toBe(false);
    await act(async () => cell.focus());
    expect(liveTooltip()).toBeNull();
  });

  it("truncated rich content: the library HoverCard opens on focus; no describedby / hidden copy (the cell is the text)", async () => {
    restores.push(fakeOverflow());
    const cell = (await show(rich, {})).querySelector<HTMLElement>('[data-part="clamp-cell"]')!;
    expect(cell.getAttribute("tabindex")).toBe("0");
    expect(cell.hasAttribute("aria-describedby")).toBe(false);
    expect(document.querySelectorAll("[data-test-id='rich-a']")).toHaveLength(1);
    await act(async () => cell.focus());
    const tip = liveTooltip();
    expect(tip?.textContent).toBe("甲乙");
    expect(document.querySelector(".ant-tooltip")).toBeNull();
  });

  it("phone cards (unclamped): truncated-looking rich content still gets no popover or Tab stop", async () => {
    restores.push(fakeOverflow(), fakePhone());
    const cell = (await show(rich, {})).querySelector<HTMLElement>('[data-part="clamp-cell"]')!;
    expect(cell.hasAttribute("tabindex")).toBe(false);
    await act(async () => cell.focus());
    expect(liveTooltip()).toBeNull();
  });

  it("withEllipsis ∘ searchColumn: an active keyword highlights in the cell, no native title, no Tab stop while it fits", async () => {
    const query = { filters: { q: ["华东"] } } as unknown as TableQueryState;
    const column = withEllipsis<Row>(searchColumn<Row>({ ...BASE, render: () => "华东区重点客户" }, { param: "q", query }), 240);
    const cell = (await show(column, {})).querySelector<HTMLElement>('[data-part="clamp-cell"]')!;
    expect(cell.querySelector('[data-part="hit"]')?.textContent).toBe("华东");
    expect(cell.hasAttribute("title")).toBe(false);
    expect(cell.hasAttribute("tabindex")).toBe(false);
  });

  it("passes merged-cell configs through untouched", () => {
    const merged = { children: "x", props: { colSpan: 2 } };
    const column = withEllipsis<Row>({ ...BASE, render: () => merged }, 100);
    expect(column.render?.(undefined, {}, 0)).toBe(merged);
  });
});
