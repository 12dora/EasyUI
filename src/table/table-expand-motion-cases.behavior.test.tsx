// @vitest-environment happy-dom
/**
 * 展开动效专项回归测试:
 * 1. rowMotion={true} 展开时不触发 cell FLIP,只有 tr 播 WAAPI(无双重位移);
 * 2. 勾选框 / 行内链接等普通交互后刷新已展开分支子行不误播;
 * 3. 懒加载按分支跟踪:B 分支新增子行不消耗 A 分支待播状态,外部无关点击不覆盖,A 到达时正常播(无 1s 窗口),关闭后清除;
 * 4. antdProps.title 全部展开与行内按钮受控切换明细均正常播;
 * 5. scroll.y 含纵向滚动(scrollTop=100)时上方行不误平移、下方行仅按子行增量平移、不播盒高;
 * 6. 嵌套表格:外层盒高动画进行中内层展开,外层盒高取消旧动画并重定到新自然高度;
 * 7. TableCards 空懒加载分支(children: [])不渲染空 card-children 容器,子行到达后渲染并播动效;
 * 8. TableCards 窗口化(> 200 行)不播展开动效;
 * 9. 移动 + 新增合计超过 60 行(如 40 + 40 = 80)触发视口裁剪。
 */
import type { ColumnsType } from "antd/es/table";
import { act, useState, type Key } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DataTableShell } from "./data-table-shell";
import { DensityTable } from "./density-table";
import { TableCards } from "./table-cards";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row { id: string; name: string; children?: Row[]; }
const COLS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name" }];

interface RecordedAnim { el: HTMLElement; keyframes: Keyframe[]; options: KeyframeAnimationOptions | number | undefined; canceled: boolean; onfinish: (() => void) | null; }
const ROW_H = 40;
let recorded: RecordedAnim[] = [];
const realAnimate = HTMLElement.prototype.animate;
const realRect = HTMLElement.prototype.getBoundingClientRect;
const realInnerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");

const isBodyRow = (tr: Element): tr is HTMLElement =>
  tr instanceof HTMLElement && !tr.classList.contains("ant-table-measure-row") && tr.style.display !== "none";

function tableMockRect(el: HTMLElement): DOMRect | null {
  if (el.classList.contains("ant-table-content") || el.classList.contains("ant-table-body")) {
    return new DOMRect(0, 0, 600, Array.from(el.querySelectorAll(":scope > table > tbody > tr")).filter(isBodyRow).length * ROW_H);
  }
  if (el.tagName === "TR" && el.parentElement?.tagName === "TBODY") {
    const idx = Array.from(el.parentElement.children).filter(isBodyRow).indexOf(el);
    return new DOMRect(0, Math.max(0, idx) * ROW_H - (el.closest<HTMLElement>(".ant-table-body")?.scrollTop ?? 0), 600, ROW_H);
  }
  return null;
}

function cardMockRect(el: HTMLElement): DOMRect | null {
  if (el.tagName === "UL" && el.closest('[data-part="cards-body"]')) {
    return new DOMRect(0, 0, 360, el.querySelectorAll("li[data-row-key]").length * ROW_H);
  }
  if (el.tagName === "LI" && el.hasAttribute("data-row-key")) {
    const items = Array.from(el.closest('[data-part="cards-body"]')?.querySelectorAll<HTMLElement>("ul li[data-row-key]") ?? []);
    return new DOMRect(0, Math.max(0, items.indexOf(el)) * ROW_H, 360, ROW_H);
  }
  return null;
}

function installMocks(viewHeight = 400): void {
  recorded = [];
  Object.defineProperty(window, "innerHeight", { configurable: true, value: viewHeight });
  HTMLElement.prototype.getBoundingClientRect = function rectOf(this: HTMLElement): DOMRect {
    if (this.tagName === "TD") return this.closest("tr")?.getBoundingClientRect() ?? realRect.call(this);
    return tableMockRect(this) ?? cardMockRect(this) ?? realRect.call(this);
  };
  HTMLElement.prototype.animate = function mockAnimate(this: HTMLElement, keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions): Animation {
    const entry: RecordedAnim = { el: this, keyframes: Array.isArray(keyframes) ? keyframes : [], options, canceled: false, onfinish: null };
    recorded.push(entry);
    return { cancel: () => { entry.canceled = true; }, get onfinish() { return entry.onfinish; }, set onfinish(fn: (() => void) | null) { entry.onfinish = fn; } } as unknown as Animation;
  };
}

let view: MountedView | null = null;
beforeEach(() => { installReducedMotion(false); installMocks(); });
afterEach(async () => {
  await view?.unmount();
  view = null;
  HTMLElement.prototype.animate = realAnimate;
  HTMLElement.prototype.getBoundingClientRect = realRect;
  if (realInnerHeight) Object.defineProperty(window, "innerHeight", realInnerHeight);
  installReducedMotion(false);
});

const toggleOf = (host: ParentNode, key: string): HTMLElement => {
  const el = host.querySelector<HTMLElement>(`tr[data-row-key='${key}'] [data-part='expand-toggle'], li[data-row-key='${key}'] [data-part='expand-toggle']`);
  if (!el) throw new Error(`missing toggle ${key}`);
  return el;
};

describe("展开动效回归:rowMotion 不双重位移、非展开交互不误播、按分支懒加载、受控控件、scroll.y", () => {
  it("rowMotion={true} 展开树形行时只播 tr 动画,td 不播 FLIP 重排", async () => {
    const rows: Row[] = [
      { id: "a", name: "甲", children: [{ id: "a1", name: "甲-1" }] },
      { id: "b", name: "乙" },
    ];
    function Host() {
      const [keys, setKeys] = useState<Key[]>([]);
      return <ClientTable<Row> testId="rm" rowKey="id" mobile="table" columns={COLS} rows={rows} pagination={false} rowMotion expandable={{ expandedRowKeys: keys, onExpandedRowsChange: (n) => setKeys([...n]) }} />;
    }
    view = await mount(<Host />);
    recorded = [];
    await click(toggleOf(view.host, "a"));
    expect(recorded.some((r) => r.el.tagName === "TR" && "transform" in (r.keyframes[0] ?? {}))).toBe(true);
    expect(recorded.some((r) => r.el.tagName === "TD")).toBe(false);
    expect(view.host.querySelector<HTMLElement>("tr[data-row-key='b'] td")!.style.transform).toBe("");
  });

  it("点击勾选框或普通单元格后刷新已展开父行的子行不误播动效", async () => {
    let addChild: () => void = () => undefined;
    function Host() {
      const [rows, setRows] = useState<Row[]>([
        { id: "a", name: "甲", children: [{ id: "a1", name: "甲-1" }] },
        { id: "b", name: "乙" },
      ]);
      const [sel, setSel] = useState<Key[]>([]);
      addChild = () => setRows((cur) => cur.map((r) => (r.id === "a" ? { ...r, children: [...(r.children ?? []), { id: "a2", name: "甲-2" }] } : r)));
      return <ClientTable<Row> testId="chk" rowKey="id" mobile="table" columns={COLS} rows={rows} pagination={false} rowSelection={{ selectedRowKeys: sel, onChange: (k) => setSel(k) }} expandable={{ defaultExpandedRowKeys: ["a"] }} />;
    }
    view = await mount(<Host />);
    await click(view.host.querySelector<HTMLElement>("tr[data-row-key='b'] input[type='checkbox']")!);
    recorded = [];
    await act(async () => { addChild(); });
    expect(recorded).toHaveLength(0);
  });

  it("懒加载按分支隔离(B 新增子行与外部无关点击均不破坏 A;关闭 A 后清除)", async () => {
    let updateB: () => void = () => undefined;
    let deliverA: () => void = () => undefined;
    function Host() {
      const [rows, setRows] = useState<Row[]>([
        { id: "a", name: "空分组 A", children: [] },
        { id: "b", name: "已开分组 B", children: [{ id: "b1", name: "B-1" }] },
        { id: "c", name: "独立" },
      ]);
      const [keys, setKeys] = useState<Key[]>(["b"]);
      const [ping, setPing] = useState(0);
      updateB = () => setRows((cur) => cur.map((r) => (r.id === "b" ? { ...r, children: [...(r.children ?? []), { id: "b2", name: "B-2" }] } : r)));
      deliverA = () => setRows((cur) => cur.map((r) => (r.id === "a" ? { ...r, children: [{ id: "a1", name: "A-1" }] } : r)));
      return (
        <div>
          <button type="button" data-test-id="ext" onClick={() => setPing((n) => n + 1)}>外部 {ping}</button>
          <ClientTable<Row> testId="lazy" rowKey="id" mobile="table" columns={COLS} rows={rows} pagination={false} expandable={{ expandedRowKeys: keys, onExpandedRowsChange: (n) => setKeys([...n]) }} />
        </div>
      );
    }
    view = await mount(<Host />);
    await click(toggleOf(view.host, "a"));
    expect(recorded).toHaveLength(0);
    // B 收到新子行不播,也不消耗 A 的待播状态
    await act(async () => { updateB(); });
    expect(recorded).toHaveLength(0);
    // 点击表格外无关按钮不覆盖 A 的待播状态
    await click(view.host.querySelector<HTMLElement>("[data-test-id='ext']")!);
    expect(recorded).toHaveLength(0);
    // A 的子行到达 → 正常播
    await act(async () => { deliverA(); });
    expect(recorded.filter((r) => "transform" in (r.keyframes[0] ?? {})).map((r) => r.el.getAttribute("data-row-key"))).toContain("c");

    // 展开 A 后未等子行到达就收起 A → 忘记 A,后续到达不再播
    await view.unmount();
    recorded = [];
    view = await mount(<Host />);
    await click(toggleOf(view.host, "a"));
    await click(toggleOf(view.host, "a"));
    await act(async () => { deliverA(); });
    expect(recorded).toHaveLength(0);
  });
});

describe("展开动效回归:受控控件与 scroll.y 滚动偏移", () => {
  it("antdProps.title 全部展开按钮与单元格内受控按钮切换明细均正常播动效", async () => {
    function Host() {
      const [keys, setKeys] = useState<Key[]>([]);
      const cols: ColumnsType<Row> = [
        { title: "名称", dataIndex: "name", key: "name" },
        { title: "操作", key: "act", render: (_, r) => <button type="button" data-test-id={`act-${r.id}`} onClick={() => setKeys((cur) => (cur.includes(r.id) ? cur.filter((k) => k !== r.id) : [...cur, r.id]))}>明细</button> },
      ];
      return (
        <ClientTable<Row>
          testId="ctrl"
          rowKey="id"
          mobile="table"
          columns={cols}
          rows={[{ id: "x", name: "甲" }, { id: "y", name: "乙" }]}
          pagination={false}
          antdProps={{ title: () => <button type="button" data-test-id="all" onClick={() => setKeys(["x", "y"])}>全部展开</button> }}
          expandable={{ expandedRowKeys: keys, expandedRowRender: (r) => <span>{r.name}</span>, showExpandColumn: false }}
        />
      );
    }
    view = await mount(<Host />);
    await click(view.host.querySelector<HTMLElement>("[data-test-id='all']")!);
    expect(recorded.some((r) => r.el.tagName === "TR" && "transform" in (r.keyframes[0] ?? {}))).toBe(true);
    recorded = [];
    await click(view.host.querySelector<HTMLElement>("[data-test-id='act-x']")!);
    expect(recorded.some((r) => r.el.tagName === "TR" && "transform" in (r.keyframes[0] ?? {}))).toBe(true);
  });

  it("scroll.y 懒加载期间纵向滚动 100px 时,上方行不位移、下方行仅按子行高度位移、不播盒高", async () => {
    let deliver: () => void = () => undefined;
    function Host() {
      const [rows, setRows] = useState<Row[]>([
        { id: "top", name: "顶部行" },
        { id: "g", name: "分组", children: [] },
        { id: "tail", name: "底部行" },
      ]);
      const [keys, setKeys] = useState<Key[]>([]);
      deliver = () => setRows((cur) => cur.map((r) => (r.id === "g" ? { ...r, children: [{ id: "g1", name: "子项" }] } : r)));
      return <ClientTable<Row> testId="sy" rowKey="id" mobile="table" columns={COLS} rows={rows} pagination={false} scroll={{ x: 600, y: 200 }} expandable={{ expandedRowKeys: keys, onExpandedRowsChange: (n) => setKeys([...n]) }} />;
    }
    view = await mount(<Host />);
    await click(toggleOf(view.host, "g"));
    const scrollBox = view.host.querySelector<HTMLElement>(".ant-table-body")!;
    scrollBox.scrollTop = 100;
    recorded = [];
    await act(async () => { deliver(); });
    const moves = recorded.filter((r) => "transform" in (r.keyframes[0] ?? {}));
    expect(moves.map((m) => m.el.getAttribute("data-row-key"))).toEqual(["tail"]);
    expect(moves[0]!.keyframes[0]).toEqual({ transform: `translateY(${-ROW_H}px)` });
    expect(recorded.filter((r) => r.el.classList.contains("ant-table-body"))).toHaveLength(0);
  });
});

describe("嵌套重定、空懒加载卡片、窗口化卡片与 60 行合并阈值", () => {
  it("外层盒高动画进行中内层展开,外层盒高动画被取消并重定目标高度", async () => {
    const innerRows: Row[] = [{ id: "i1", name: "内-1", children: [{ id: "i1a", name: "内-1a" }] }, { id: "i2", name: "内-2" }];
    const outerRows: Row[] = [{ id: "o1", name: "外-1" }, { id: "o2", name: "外-2" }];
    view = await mount(
      <ClientTable<Row>
        testId="outer"
        rowKey="id"
        mobile="table"
        columns={COLS}
        rows={outerRows}
        pagination={false}
        expandable={{ expandedRowRender: () => <ClientTable<Row> testId="inner" rowKey="id" mobile="table" columns={COLS} rows={innerRows} pagination={false} expandable={{}} /> }}
      />,
    );
    await click(toggleOf(view.host, "o1"));
    const outerBox = view.host.querySelector<HTMLElement>("[data-test-id='outer'] .ant-table-content")!;
    const firstOuterBoxAnim = recorded.find((r) => r.el === outerBox)!;
    expect(firstOuterBoxAnim).toBeDefined();
    const initialTarget = Number.parseFloat(String(firstOuterBoxAnim.keyframes[1]?.height));
    // 不触发 onfinish(外层仍在动画中),立即展开内层
    await click(view.host.querySelector<HTMLElement>("[data-test-id='inner'] tr[data-row-key='i1'] [data-part='expand-toggle']")!);
    expect(firstOuterBoxAnim.canceled).toBe(true);
    const retargeted = recorded.filter((r) => r.el === outerBox);
    expect(retargeted.length).toBe(2);
    expect(Number.parseFloat(String(retargeted[1]!.keyframes[1]?.height))).toBe(initialTarget + ROW_H);
  });

  it("TableCards 懒加载空分支(children: [])在子行到达前不渲染空容器,到达后渲染并播动效", async () => {
    let deliver: () => void = () => undefined;
    function Host() {
      const [rows, setRows] = useState<Row[]>([{ id: "g", name: "空分组", children: [] }, { id: "c", name: "同级卡" }]);
      const [keys, setKeys] = useState<Key[]>([]);
      deliver = () => setRows((cur) => cur.map((r) => (r.id === "g" ? { ...r, children: [{ id: "g1", name: "子卡" }] } : r)));
      return <TableCards<Row> testId="lc" rowKey="id" columns={COLS} rows={rows} expandable={{ expandedRowKeys: keys, onExpandedRowsChange: (n) => setKeys([...n]) }} />;
    }
    view = await mount(<Host />);
    await click(toggleOf(view.host, "g"));
    expect(view.host.querySelector("[data-part='card-children']")).toBeNull();
    expect(recorded).toHaveLength(0);
    await act(async () => { deliver(); });
    expect(view.host.querySelector("[data-part='card-children'][data-parent-key='g']")).not.toBeNull();
    expect(recorded.some((r) => "transform" in (r.keyframes[0] ?? {}))).toBe(true);
  });

  it("TableCards 超过 200 行窗口化后不播展开动效", async () => {
    const big: Row[] = [
      { id: "p0", name: "父卡", children: [{ id: "p0-1", name: "子卡" }] },
      ...Array.from({ length: 210 }, (_, i) => ({ id: `r-${i}`, name: `卡 ${i}` })),
    ];
    view = await mount(<TableCards<Row> testId="win" rowKey="id" columns={COLS} rows={big} expandable={{}} />);
    expect(view.host.querySelector('[data-part="cards-body"] ul')?.getAttribute("data-windowed")).toBe("true");
    recorded = [];
    await click(toggleOf(view.host, "p0"));
    expect(recorded).toHaveLength(0);
  });

  it("移动 40 行 + 新增 40 行(单项均 ≤ 60、合计 80 > 60)触发视口裁剪", async () => {
    const rows: Row[] = [
      { id: "p", name: "分组", children: Array.from({ length: 40 }, (_, i) => ({ id: `k-${i}`, name: `子 ${i}` })) },
      ...Array.from({ length: 40 }, (_, i) => ({ id: `t-${i}`, name: `尾 ${i}` })),
    ];
    view = await mount(<ClientTable<Row> testId="bulk" rowKey="id" mobile="table" columns={COLS} rows={rows} pagination={false} expandable={{}} />);
    recorded = [];
    await click(toggleOf(view.host, "p"));
    const rowAnims = recorded.filter((r) => r.el.tagName === "TR");
    expect(rowAnims.length).toBeGreaterThan(0);
    expect(rowAnims.length).toBeLessThan(30);
  });
});

describe("专项回归:嵌套中途折叠重定、受控 filteredValue 取消、已展开子行重排 FLIP、bigint 卡片懒加载", () => {
  it("内层展开 100px 后中途(40px 处)收起,外层盒高重定回原目标而非偏高 60px", async () => {
    const innerRows: Row[] = [
      { id: "i1", name: "内-1", children: [{ id: "i1a", name: "a" }, { id: "i1b", name: "b" }] },
      { id: "i2", name: "内-2" },
    ];
    const outerRows: Row[] = [{ id: "o1", name: "外-1" }, { id: "o2", name: "外-2" }];
    view = await mount(
      <ClientTable<Row>
        testId="outer2"
        rowKey="id"
        mobile="table"
        columns={COLS}
        rows={outerRows}
        pagination={false}
        expandable={{ expandedRowRender: () => <ClientTable<Row> testId="inner2" rowKey="id" mobile="table" columns={COLS} rows={innerRows} pagination={false} expandable={{}} /> }}
      />,
    );
    await click(toggleOf(view.host, "o1"));
    const outerBox = view.host.querySelector<HTMLElement>("[data-test-id='outer2'] .ant-table-content")!;
    const innerBox = view.host.querySelector<HTMLElement>("[data-test-id='inner2'] .ant-table-content")!;
    const outerInitTarget = Number.parseFloat(String(recorded.find((r) => r.el === outerBox)!.keyframes[1]?.height));

    // 内层展开(+80px:2 行 * 40px):外层目标 +80px
    const innerBtn = view.host.querySelector<HTMLElement>("[data-test-id='inner2'] tr[data-row-key='i1'] [data-part='expand-toggle']")!;
    await click(innerBtn);
    const outerAfterExpand = recorded.filter((r) => r.el === outerBox);
    expect(Number.parseFloat(String(outerAfterExpand.at(-1)!.keyframes[1]?.height))).toBe(outerInitTarget + 2 * ROW_H);

    // 模拟内层仅走了 30px(视觉高 = 80 + 30 = 110px)时立刻收起;收起取消旧动画后恢复自然高度 80px
    const origGetRect = HTMLElement.prototype.getBoundingClientRect;
    let calls = 0;
    HTMLElement.prototype.getBoundingClientRect = function patched(this: HTMLElement): DOMRect {
      if (this === innerBox && calls === 0) { calls += 1; return new DOMRect(0, 0, 600, 110); }
      return origGetRect.call(this);
    };
    await click(innerBtn);
    HTMLElement.prototype.getBoundingClientRect = origGetRect;

    const innerCollapseAnim = recorded.filter((r) => r.el === innerBox).at(-1)!;
    expect(innerCollapseAnim.keyframes[0]?.height).toBe("110px");
    expect(innerCollapseAnim.keyframes[1]?.height).toBe("80px");
    const outerFinal = recorded.filter((r) => r.el === outerBox).at(-1)!;
    expect(Number.parseFloat(String(outerFinal.keyframes[1]?.height))).toBe(outerInitTarget);
  });

  it("直接变更列受控 filteredValue(不换 rows / page / onChange)立即取消进行中的展开动画", async () => {
    const data: Row[] = [
      { id: "a", name: "甲", children: [{ id: "a1", name: "甲-1" }] },
      { id: "b", name: "乙" },
    ];
    for (const kind of ["client", "density", "shell"] as const) {
      recorded = [];
      function FilterHost() {
        const [fv, setFv] = useState<string[] | null>(null);
        const cols: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name", filteredValue: fv, onFilter: (v, r) => r.id === v }];
        return (
          <div>
            <button type="button" data-test-id="filt" onClick={() => setFv(["b"])}>filt</button>
            {kind === "client" && <ClientTable<Row> testId="f-ct" rowKey="id" mobile="table" columns={cols} rows={data} pagination={false} expandable={{}} />}
            {kind === "density" && <DensityTable<Row> testId="f-dt" rowKey="id" columns={cols} dataSource={data} pagination={false} expandable={{}} />}
            {kind === "shell" && <DataTableShell<Row> testId="f-sh" rowKey="id" columns={cols} dataSource={data} expandable={{}} />}
          </div>
        );
      }
      view = await mount(<FilterHost />);
      const btn = view.host.querySelector<HTMLElement>("tr[data-row-key='a'] [data-part='expand-toggle'], tr[data-row-key='a'] button.ant-table-row-expand-icon")!;
      await click(btn);
      const batch = [...recorded];
      expect(batch.length).toBeGreaterThan(0);
      recorded = [];
      await click(view.host.querySelector<HTMLElement>("[data-test-id='filt']")!);
      expect(batch.every((a) => a.canceled)).toBe(true);
      expect(recorded).toHaveLength(0);
      await view.unmount();
      view = null;
    }
  });
});

describe("专项回归:已展开子行重排 FLIP 与 bigint 卡片懒加载", () => {
  it("rowMotion 开启时,重排已展开父行下的子行正常播 FLIP,展开 / 收起父行不叠加 FLIP", async () => {
    const descOffsetTop = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop");
    Object.defineProperty(HTMLElement.prototype, "offsetTop", {
      configurable: true,
      get(this: HTMLElement) {
        if (this.tagName === "TR" && this.parentElement?.tagName === "TBODY") {
          return Math.max(0, Array.from(this.parentElement.children).filter(isBodyRow).indexOf(this)) * ROW_H;
        }
        return 0;
      },
    });
    try {
      let swapChildren: () => void = () => undefined;
      function Host() {
        const [rows, setRows] = useState<Row[]>([
          { id: "a", name: "甲", children: [{ id: "a1", name: "甲-1" }, { id: "a2", name: "甲-2" }] },
          { id: "b", name: "乙" },
        ]);
        swapChildren = () => setRows((cur) => cur.map((r) => (r.id === "a" ? { ...r, children: [...(r.children ?? [])].reverse() } : r)));
        return <ClientTable<Row> testId="flip-ch" rowKey="id" mobile="table" columns={COLS} rows={rows} pagination={false} rowMotion expandable={{ defaultExpandedRowKeys: ["a"] }} />;
      }
      view = await mount(<Host />);
      recorded = [];
      await act(async () => { swapChildren(); });
      expect(recorded.some((r) => r.el.tagName === "TD")).toBe(true);

      recorded = [];
      await click(toggleOf(view.host, "a"));
      expect(recorded.some((r) => r.el.tagName === "TR")).toBe(true);
      expect(recorded.some((r) => r.el.tagName === "TD")).toBe(false);
    } finally {
      if (descOffsetTop) Object.defineProperty(HTMLElement.prototype, "offsetTop", descOffsetTop);
      else delete (HTMLElement.prototype as { offsetTop?: number }).offsetTop;
    }
  });

  it("TableCards 打开 bigint 空分支后,子行到达时正常触发懒加载展开动效", async () => {
    interface BigRow { id: bigint; name: string; children?: BigRow[]; }
    const bigCols: ColumnsType<BigRow> = [{ title: "名称", dataIndex: "name", key: "name" }];
    let deliver: () => void = () => undefined;
    function Host() {
      const [rows, setRows] = useState<BigRow[]>([{ id: 7n, name: "空分组", children: [] }, { id: 8n, name: "同级卡" }]);
      deliver = () => setRows((cur) => cur.map((r) => (r.id === 7n ? { ...r, children: [{ id: 70n, name: "子卡" }] } : r)));
      return <TableCards<BigRow> testId="big-lazy" rowKey="id" columns={bigCols} rows={rows} expandable={{}} />;
    }
    view = await mount(<Host />);
    await click(toggleOf(view.host, "7"));
    expect(recorded).toHaveLength(0);
    await act(async () => { deliver(); });
    expect(recorded.some((r) => "transform" in (r.keyframes[0] ?? {}))).toBe(true);
  });
});
