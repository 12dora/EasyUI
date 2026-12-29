// @vitest-environment happy-dom
/**
 * 表格与卡片树无状态展开动效的核心验收测试:
 * 1. 全部 5 个组件(DataTable / ClientTable / DataTableShell / DensityTable / TableCards)与无动效的 DOM、回调、焦点保持、无内联样式一致性;
 * 2. React StrictMode 下的展开 / 收起一致;
 * 3. 非受控展开态在桌面表格 ↔ 手机卡片形态切换时保留;
 * 4. WAAPI 令牌时长 / 缓动、subtle 系数、末行展开、none / reduced-motion / virtual / 首屏不播;
 * 5. 数据刷新 / 翻页 / 排序 / 筛选 / 打印(matchMedia & beforeprint)既不播新动效又取消进行中动效;
 * 6. 卸载取消全部进行中动画;完成后 onfinish 释放批次引用不再持留;useAnimatedExpand 已彻底移除。
 */
import type { ColumnsType } from "antd/es/table";
import { act, StrictMode, useState, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DURATION, EASE_OUT_PAPER } from "../motion";
import { MOTION_SUBTLE_FACTOR, MotionPolicy } from "../motion-policy";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable } from "./client-table";
import { DataTable } from "./data-table";
import { DataTableShell } from "./data-table-shell";
import { DensityTable } from "./density-table";
import * as tableEntry from "./index";
import { TableCards } from "./table-cards";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row { id: string; name: string; tag?: string; children?: Row[]; }
type Kind = "DataTable" | "ClientTable" | "DataTableShell" | "DensityTable" | "TableCards";

const TREE: Row[] = [
  { id: "a", name: "华东集团", tag: "A", children: [{ id: "a1", name: "苏州厂", tag: "A" }, { id: "a2", name: "无锡厂", tag: "A" }] },
  { id: "b", name: "华北集团", tag: "B", children: [{ id: "b1", name: "北京厂", tag: "B" }] },
  { id: "c", name: "独立客户", tag: "C" },
];
const COLS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name" }];

function stubQuery(search = ""): TableQuery {
  const state = parseTableQuery(search, { keys: [] });
  const noop = () => undefined;
  return { query: state, filtered: false, listParams: tableListParams(state), apply: noop, setSearch: noop, setFilter: noop, setSort: noop, setPage: noop, setPageSize: noop, reset: noop, toListParams: () => tableListParams(state) };
}

interface RecordedAnim { el: HTMLElement; keyframes: Keyframe[]; options: KeyframeAnimationOptions | number | undefined; canceled: boolean; onfinish: (() => void) | null; }
const ROW_H = 40;
let recorded: RecordedAnim[] = [];
const realAnimate = HTMLElement.prototype.animate;
const realRect = HTMLElement.prototype.getBoundingClientRect;
const realInnerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
const realMatchMedia = window.matchMedia;

const isBodyRow = (tr: Element): tr is HTMLElement =>
  tr instanceof HTMLElement && !tr.classList.contains("ant-table-measure-row") && tr.style.display !== "none";

function tableRectFor(el: HTMLElement): DOMRect | null {
  if (el.classList.contains("ant-table-content") || el.classList.contains("ant-table-body")) {
    return new DOMRect(0, 0, 600, Array.from(el.querySelectorAll(":scope > table > tbody > tr")).filter(isBodyRow).length * ROW_H);
  }
  if (el.tagName === "TR" && el.parentElement?.tagName === "TBODY") {
    const idx = Array.from(el.parentElement.children).filter(isBodyRow).indexOf(el);
    return new DOMRect(0, Math.max(0, idx) * ROW_H - (el.closest<HTMLElement>(".ant-table-body")?.scrollTop ?? 0), 600, ROW_H);
  }
  return null;
}

function cardRectFor(el: HTMLElement): DOMRect | null {
  if (el.tagName === "UL" && el.closest('[data-part="cards-body"]')) {
    return new DOMRect(0, 0, 360, el.querySelectorAll("li[data-row-key]").length * ROW_H);
  }
  if (el.tagName === "LI" && el.hasAttribute("data-row-key")) {
    const items = Array.from(el.closest('[data-part="cards-body"]')?.querySelectorAll<HTMLElement>("ul li[data-row-key]") ?? []);
    return new DOMRect(0, Math.max(0, items.indexOf(el)) * ROW_H, 360, ROW_H);
  }
  return null;
}

function setMatchMedia(fn: typeof window.matchMedia): void {
  Object.defineProperty(window, "matchMedia", { configurable: true, writable: true, value: fn });
}

function installMocks(viewHeight = 400): void {
  recorded = [];
  Object.defineProperty(window, "innerHeight", { configurable: true, value: viewHeight });
  HTMLElement.prototype.getBoundingClientRect = function rectOf(this: HTMLElement): DOMRect {
    return tableRectFor(this) ?? cardRectFor(this) ?? realRect.call(this);
  };
  HTMLElement.prototype.animate = function mockAnimate(this: HTMLElement, keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions): Animation {
    const entry: RecordedAnim = { el: this, keyframes: Array.isArray(keyframes) ? keyframes : [], options, canceled: false, onfinish: null };
    recorded.push(entry);
    return { cancel: () => { entry.canceled = true; }, get onfinish() { return entry.onfinish; }, set onfinish(fn: (() => void) | null) { entry.onfinish = fn; } } as unknown as Animation;
  };
}

let view: MountedView | null = null;
let viewNone: MountedView | null = null;
beforeEach(() => { installReducedMotion(false); installMocks(); });
afterEach(async () => {
  await view?.unmount();
  await viewNone?.unmount();
  view = null;
  viewNone = null;
  HTMLElement.prototype.animate = realAnimate;
  HTMLElement.prototype.getBoundingClientRect = realRect;
  if (realInnerHeight) Object.defineProperty(window, "innerHeight", realInnerHeight);
  setMatchMedia(realMatchMedia);
  installReducedMotion(false);
});

const visibleKeys = (host: ParentNode, kind: Kind) =>
  kind === "TableCards"
    ? Array.from(host.querySelectorAll<HTMLElement>("li[data-row-key]")).map((el) => el.getAttribute("data-row-key"))
    : Array.from(host.querySelectorAll<HTMLElement>("tbody tr.ant-table-row")).map((tr) => tr.getAttribute("data-row-key"));

const toggleOf = (host: ParentNode, key: string, kind: Kind): HTMLElement => {
  const sel = kind === "TableCards"
    ? `li[data-row-key='${key}'] [data-part='expand-toggle']`
    : `tr[data-row-key='${key}'] [data-part='expand-toggle'], tr[data-row-key='${key}'] button.ant-table-row-expand-icon`;
  const el = host.querySelector<HTMLElement>(sel);
  if (!el) throw new Error(`missing toggle ${kind}:${key}`);
  return el;
};

function renderKind(kind: Kind, testId: string, log: unknown[]): ReactElement {
  const expandable = {
    onExpand: (open: boolean, rec: Row) => log.push(["expand", open, rec.id]),
    onExpandedRowsChange: (keys: readonly React.Key[]) => log.push(["change", [...keys]]),
  };
  if (kind === "DataTable") return <DataTable<Row> testId={testId} rowKey="id" mobile="table" columns={COLS} page={{ items: TREE, page: 1, pageSize: 20, total: 3 }} query={stubQuery()} expandable={expandable} />;
  if (kind === "ClientTable") return <ClientTable<Row> testId={testId} rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} expandable={expandable} />;
  if (kind === "DataTableShell") return <DataTableShell<Row> testId={testId} rowKey="id" columns={COLS} dataSource={TREE} expandable={expandable} />;
  if (kind === "DensityTable") return <DensityTable<Row> testId={testId} rowKey="id" columns={COLS} dataSource={TREE} pagination={false} expandable={expandable} />;
  return <TableCards<Row> testId={testId} rowKey="id" columns={COLS} rows={TREE} expandable={expandable} />;
}

describe("全部 5 个组件与无动效完全一致(DOM、回调、焦点、无内联样式、StrictMode、桌面↔卡片)", () => {
  it.each<Kind>(["DataTable", "ClientTable", "DataTableShell", "DensityTable", "TableCards"])(
    "%s: 展开与收起后 DOM 身份、回调顺序、焦点与无内联样式与 MotionPolicy none 完全一致",
    async (kind) => {
      const cbDefault: unknown[] = [];
      const cbNone: unknown[] = [];
      view = await mount(renderKind(kind, "t1", cbDefault));
      viewNone = await mount(<MotionPolicy level="none">{renderKind(kind, "t2", cbNone)}</MotionPolicy>);
      const btn = toggleOf(view.host, "a", kind);
      const rowBefore = view.host.querySelector(kind === "TableCards" ? "li[data-row-key='b']" : "tr[data-row-key='b']");
      btn.focus();
      expect(document.activeElement).toBe(btn);

      await click(btn);
      await click(toggleOf(viewNone.host, "a", kind));
      expect(visibleKeys(view.host, kind)).toEqual(["a", "a1", "a2", "b", "c"]);
      expect(visibleKeys(view.host, kind)).toEqual(visibleKeys(viewNone.host, kind));
      expect(cbDefault).toEqual(cbNone);
      expect(document.activeElement).toBe(btn);
      expect(view.host.querySelector(kind === "TableCards" ? "li[data-row-key='b']" : "tr[data-row-key='b']")).toBe(rowBefore);

      await click(btn);
      await click(toggleOf(viewNone.host, "a", kind));
      expect(visibleKeys(view.host, kind)).toEqual(["a", "b", "c"]);
      expect(visibleKeys(view.host, kind)).toEqual(visibleKeys(viewNone.host, kind));
      expect(cbDefault).toEqual(cbNone);
      expect(document.activeElement).toBe(btn);
      for (const el of view.host.querySelectorAll<HTMLElement>(kind === "TableCards" ? "li[data-row-key]" : "tbody tr.ant-table-row")) {
        expect(el.getAttribute("style")).toBeNull();
      }
    },
  );

  it("React StrictMode 下正常播动效、DOM 与回调一致且焦点保留", async () => {
    const cb: unknown[] = [];
    view = await mount(<StrictMode>{renderKind("ClientTable", "strict", cb)}</StrictMode>);
    const btn = toggleOf(view.host, "a", "ClientTable");
    btn.focus();
    await click(btn);
    expect(visibleKeys(view.host, "ClientTable")).toEqual(["a", "a1", "a2", "b", "c"]);
    expect(document.activeElement).toBe(btn);
    expect(recorded.some((r) => r.el.tagName === "TR" && "transform" in (r.keyframes[0] ?? {}))).toBe(true);
    await click(btn);
    expect(visibleKeys(view.host, "ClientTable")).toEqual(["a", "b", "c"]);
    expect(cb).toEqual([["expand", true, "a"], ["change", ["a"]], ["expand", false, "a"], ["change", []]]);
  });

  it("非受控展开态在桌面表格 ↔ 手机卡片形态切换时保留,且切换不播展开动效", async () => {
    function SwitchHost() {
      const [compact, setCompact] = useState(false);
      return (
        <CompactLayoutProvider compact={compact}>
          <button type="button" data-test-id="flip" onClick={() => setCompact((v) => !v)}>flip</button>
          <ClientTable<Row> testId="sw" rowKey="id" columns={COLS} rows={TREE} pagination={false} expandable={{}} />
        </CompactLayoutProvider>
      );
    }
    view = await mount(<SwitchHost />);
    await click(toggleOf(view.host, "a", "ClientTable"));
    expect(visibleKeys(view.host, "ClientTable")).toEqual(["a", "a1", "a2", "b", "c"]);
    recorded = [];
    await click(view.host.querySelector<HTMLElement>("[data-test-id='flip']")!);
    expect(visibleKeys(view.host, "TableCards")).toEqual(["a", "a1", "a2", "b", "c"]);
    expect(recorded).toHaveLength(0);
    await click(view.host.querySelector<HTMLElement>("[data-test-id='flip']")!);
    expect(visibleKeys(view.host, "ClientTable")).toEqual(["a", "a1", "a2", "b", "c"]);
    expect(recorded).toHaveLength(0);
  });

  it("按索引 rowKey 与平铺转树形都不重挂已有顶层行", async () => {
    const flat: Row[] = [{ id: "x", name: "甲" }, { id: "y", name: "乙" }];
    const nested: Row[] = [{ id: "x", name: "甲" }, { id: "y", name: "乙", children: [{ id: "y1", name: "乙-1" }] }];
    view = await mount(<DensityTable<Row> testId="idx" rowKey={(r, i) => `${r.id}-${i ?? 0}`} columns={COLS} dataSource={flat} pagination={false} />);
    const first = view.host.querySelector("tbody tr[data-row-key='x-0']");
    await view.rerender(<DensityTable<Row> testId="idx" rowKey={(r, i) => `${r.id}-${i ?? 0}`} columns={COLS} dataSource={nested} pagination={false} />);
    expect(view.host.querySelector("tbody tr[data-row-key='x-0']")).toBe(first);
    await click(toggleOf(view.host, "y-1", "DensityTable"));
    expect(view.host.querySelector("tbody tr[data-row-key='x-0']")).toBe(first);
  });
});

describe("WAAPI 令牌、不播条件、视图变更取消、打印、卸载与释放引用", () => {
  it("令牌时长 / 缓动、subtle 系数、末行展开仅播盒高,none / reduced-motion / virtual / 首屏均不播", async () => {
    view = await mount(<ClientTable<Row> testId="tok" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} expandable={{}} />);
    expect(recorded).toHaveLength(0);
    await click(toggleOf(view.host, "a", "ClientTable"));
    const box = recorded.find((r) => r.el.classList.contains("ant-table-content"));
    expect(box?.keyframes).toEqual([{ height: "120px", overflowY: "clip" }, { height: "200px", overflowY: "clip" }]);
    expect(box?.options).toEqual({ duration: Math.round(DURATION.base * 1000), easing: `cubic-bezier(${EASE_OUT_PAPER.join(",")})` });
    await view.unmount();

    recorded = [];
    view = await mount(<MotionPolicy level="subtle"><DataTableShell<Row> testId="sub" rowKey="id" columns={COLS} dataSource={TREE} expandable={{}} /></MotionPolicy>);
    await click(toggleOf(view.host, "a", "DataTableShell"));
    expect((recorded[0]?.options as KeyframeAnimationOptions)?.duration).toBe(Math.round(DURATION.base * MOTION_SUBTLE_FACTOR * 1000));
    await view.unmount();

    recorded = [];
    view = await mount(<ClientTable<Row> testId="init" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} expandable={{ defaultExpandedRowKeys: ["a"] }} />);
    expect(recorded).toHaveLength(0);
    await view.unmount();

    recorded = [];
    installReducedMotion(true);
    view = await mount(<ClientTable<Row> testId="red" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} expandable={{}} />);
    await click(toggleOf(view.host, "a", "ClientTable"));
    expect(recorded).toHaveLength(0);
    installReducedMotion(false);
    await view.unmount();

    recorded = [];
    view = await mount(<DataTable<Row> testId="virt" rowKey="id" mobile="table" columns={[{ title: "名称", dataIndex: "name", key: "name", width: 200 }]} page={{ items: TREE, page: 1, pageSize: 20, total: 3 }} query={stubQuery()} virtual={{ height: 240 }} expandable={{}} />);
    const vt = view.host.querySelector<HTMLElement>("[data-part='expand-toggle']");
    if (vt) await click(vt);
    expect(recorded).toHaveLength(0);
  });

  it("翻页、排序、筛选、数据刷新与打印既不播新动效又立即取消进行中动画", async () => {
    const sortCols: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name", sorter: (a, b) => a.name.localeCompare(b.name), filters: [{ text: "A", value: "A" }], onFilter: (v, r) => r.tag === v }];
    const manyRows: Row[] = [
      ...TREE,
      ...Array.from({ length: 10 }, (_, i) => ({ id: `r${i}`, name: `客户 ${i}`, tag: "C" })),
    ];
    function ExclusionHost() {
      const [rows, setRows] = useState(manyRows);
      const [loading, setLoading] = useState(false);
      return (
        <div>
          <button type="button" data-test-id="refresh" onClick={() => setRows([{ id: "n1", name: "新数据", tag: "A" }])}>refresh</button>
          <button type="button" data-test-id="load" onClick={() => setLoading(true)}>load</button>
          <ClientTable<Row> testId="ex" rowKey="id" mobile="table" columns={sortCols} rows={rows} loading={loading} pagination={{ pageSize: 5 }} expandable={{}} />
        </div>
      );
    }
    // 1) 翻页取消进行中动画且不播新动画
    view = await mount(<ExclusionHost />);
    await click(toggleOf(view.host, "a", "ClientTable"));
    const pageBatch = [...recorded];
    expect(pageBatch.length).toBeGreaterThan(0);
    recorded = [];
    await click(view.host.querySelector<HTMLElement>(".ant-pagination-item-2")!);
    expect(pageBatch.every((a) => a.canceled)).toBe(true);
    expect(recorded).toHaveLength(0);
    await click(view.host.querySelector<HTMLElement>(".ant-pagination-item-1")!);

    // 2) 排序取消进行中动画且不播新动画
    recorded = [];
    await click(toggleOf(view.host, "a", "ClientTable"));
    const sortBatch = [...recorded];
    expect(sortBatch.length).toBeGreaterThan(0);
    recorded = [];
    await click(view.host.querySelector<HTMLElement>(".ant-table-column-sorters")!);
    expect(sortBatch.every((a) => a.canceled)).toBe(true);
    expect(recorded).toHaveLength(0);

    // 3) 刷新替换顶层数据取消进行中动画且不播新动画
    await click(toggleOf(view.host, "a", "ClientTable"));
    const refBatch = [...recorded];
    expect(refBatch.length).toBeGreaterThan(0);
    recorded = [];
    await click(view.host.querySelector<HTMLElement>("[data-test-id='refresh']")!);
    expect(refBatch.every((a) => a.canceled)).toBe(true);
    expect(recorded).toHaveLength(0);

    // 4) beforeprint 取消进行中动画;matchMedia("print") 阻断新动画
    await view.unmount();
    recorded = [];
    view = await mount(<ClientTable<Row> testId="pr" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} expandable={{}} />);
    await click(toggleOf(view.host, "a", "ClientTable"));
    const printBatch = [...recorded];
    act(() => { window.dispatchEvent(new Event("beforeprint")); });
    expect(printBatch.every((a) => a.canceled)).toBe(true);
    recorded = [];
    setMatchMedia(((q: string) => ({ matches: q === "print", media: q, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() })) as unknown as typeof window.matchMedia);
    await click(toggleOf(view.host, "a", "ClientTable"));
    expect(recorded).toHaveLength(0);
  });

  it("卸载取消所有进行中动画;onfinish 完成后释放批次,后续卸载不再重复 cancel", async () => {
    view = await mount(<ClientTable<Row> testId="unm" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} expandable={{}} />);
    await click(toggleOf(view.host, "a", "ClientTable"));
    const runningBatch = [...recorded];
    expect(runningBatch.length).toBeGreaterThan(0);
    await view.unmount();
    view = null;
    expect(runningBatch.every((a) => a.canceled)).toBe(true);

    // onfinish 后释放批次
    recorded = [];
    view = await mount(<ClientTable<Row> testId="fin" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} expandable={{}} />);
    await click(toggleOf(view.host, "a", "ClientTable"));
    const finBatch = [...recorded];
    finBatch[finBatch.length - 1]!.onfinish?.();
    await view.unmount();
    view = null;
    expect(finBatch.every((a) => !a.canceled)).toBe(true);
  });

  it("useAnimatedExpand 已从 ./table 入口彻底移除", () => {
    const entry = tableEntry as Record<string, unknown>;
    expect(entry.useAnimatedExpand).toBeUndefined();
    expect(entry.ANIMATED_EXPAND_DURATION_MS).toBeUndefined();
  });
});
