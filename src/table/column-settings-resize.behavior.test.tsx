// @vitest-environment happy-dom
/**
 * User risk: 拖动列宽。拖过列宽后表格必须改成定宽布局(否则 `max-content` 会把宽度撑回去),
 * 拖柄在键盘上可用、读屏能听到当前宽度;取消拖动要还原,不能写入。
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { byTestId, click } from "../enterprise/behavior-test-utils";
import {
  ALL_WIDTHS,
  COLUMNS,
  ROWS,
  firstCol,
  frame,
  installColumnSettingsHooks,
  key,
  pointer,
  render,
  stubHeaderWidth,
  table,
  type Row,
} from "./column-settings-test-utils";
import { applyColumnState, resolveColumnState } from "./column-state";
import { DataTableShell } from "./data-table-shell";
import { SIZED_TABLE_CLASS, tableScrollOf } from "./table-scroll";
import type { MobileColumn } from "./table-columns";

installColumnSettingsHooks();

describe("拖动列宽", () => {
  it("resizable 列的表头有拖柄:separator + 当前宽度;←/→ 改宽并切到定宽布局", async () => {
    const onColumnStateChange = vi.fn();
    const host = await render(table({ onColumnStateChange }));
    const handle = byTestId(host, "t-col-resize-name");
    expect(handle.getAttribute("role")).toBe("separator");
    expect(handle.getAttribute("aria-valuenow")).toBe("160");
    expect(handle.getAttribute("aria-label")).toBe("拖动调整列宽 名称");
    expect(host.querySelector("[data-test-id='t-col-resize-owner']")).toBeNull();
    // 测宽行里没有第二份拖柄。
    expect(host.querySelectorAll("[data-test-id='t-col-resize-name']")).toHaveLength(1);
    expect(host.querySelector("table")?.style.tableLayout).not.toBe("fixed");

    await key(handle, "ArrowRight");
    expect(onColumnStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ widths: { name: 176 } }));
    expect(byTestId(host, "t-col-resize-name").getAttribute("aria-valuenow")).toBe("176");
    expect(host.querySelector("table")?.style.tableLayout).toBe("fixed");

    await key(byTestId(host, "t-col-resize-name"), "ArrowLeft", true);
    // 下限 = 列宽预设 / 64px。
    expect(byTestId(host, "t-col-resize-name").getAttribute("aria-valuenow")).toBe("112");
    await key(byTestId(host, "t-col-resize-amount"), "ArrowLeft");
    expect(byTestId(host, "t-col-resize-amount").getAttribute("aria-valuenow")).toBe("128");
  });

  it("拖柄上的点击不触发表头排序", async () => {
    const sorted: MobileColumn<Row>[] = [{ ...(COLUMNS[0] as MobileColumn<Row>), sorter: (a, b) => a.name.localeCompare(b.name) }];
    const onSortChange = vi.fn();
    const host = await render(table({ columns: sorted, onSortChange }));
    await click(byTestId(host, "t-col-resize-name"));
    expect(onSortChange).not.toHaveBeenCalled();
  });

  it("指针拖动:松手才写进列状态", async () => {
    const onColumnStateChange = vi.fn();
    const host = await render(table({ onColumnStateChange }));
    const handle = byTestId(host, "t-col-resize-name");
    await pointer(handle, "pointerdown", 100);
    await pointer(byTestId(host, "t-col-resize-name"), "pointermove", 150);
    await frame();
    expect(onColumnStateChange).not.toHaveBeenCalled();
    expect(byTestId(host, "t-col-resize-name").getAttribute("aria-valuenow")).toBe("210");
    expect(firstCol(host).style.width).toBe("210px");
    await pointer(byTestId(host, "t-col-resize-name"), "pointerup", 150);
    expect(onColumnStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ widths: { name: 210 } }));
    expect(firstCol(host).style.width).toBe("210px");
  });

  it("拖动中只写 <col>,不重渲染表格;每帧最多写一次", async () => {
    let renders = 0;
    const counted: MobileColumn<Row>[] = [{ ...(COLUMNS[0] as MobileColumn<Row>), render: (value: string) => ((renders += 1), value) }, ...COLUMNS.slice(1)];
    const onColumnStateChange = vi.fn();
    const host = await render(table({ columns: counted, columnState: ALL_WIDTHS, onColumnStateChange }));
    const before = renders;
    const handle = byTestId(host, "t-col-resize-name");
    const tableWidth = host.querySelector("table")?.style.width;
    await pointer(handle, "pointerdown", 100);
    const raf = vi.spyOn(window, "requestAnimationFrame");
    act(() => {
      handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 120, pointerId: 1, bubbles: true }));
      handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 140, pointerId: 1, bubbles: true }));
    });
    expect(raf).toHaveBeenCalledTimes(1);
    raf.mockRestore();
    await frame();
    expect(firstCol(host).style.width).toBe("140px");
    expect(host.querySelector("table")?.style.width).toBe(`${Number.parseFloat(tableWidth ?? "0") + 40}px`);
    expect(renders).toBe(before);
    expect(onColumnStateChange).not.toHaveBeenCalled();
    await pointer(handle, "pointerup", 140);
    expect(onColumnStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ widths: expect.objectContaining({ name: 140 }) }));
  });
});

describe("拖动列宽 · 取消", () => {
  it.each([
    ["pointercancel", (handle: HTMLElement) => pointer(handle, "pointercancel", 160)],
    ["lostpointercapture", (handle: HTMLElement) => pointer(handle, "lostpointercapture", 160)],
    ["Esc", () => key(document.body, "Escape")],
  ])("%s 取消拖动:还原宽度,不写入", async (_name, cancel) => {
    const onColumnStateChange = vi.fn();
    const host = await render(table({ columnState: ALL_WIDTHS, onColumnStateChange }));
    const handle = byTestId(host, "t-col-resize-name");
    await pointer(handle, "pointerdown", 100);
    await pointer(handle, "pointermove", 160);
    await frame();
    expect(firstCol(host).style.width).toBe("160px");
    await cancel(handle);
    await pointer(handle, "pointerup", 160);
    expect(onColumnStateChange).not.toHaveBeenCalled();
    expect(firstCol(host).style.width).toBe("100px");
    expect(handle.getAttribute("aria-valuenow")).toBe("100");
  });

  it("还没有用户列宽时取消:退回缺省布局", async () => {
    const host = await render(table());
    const handle = byTestId(host, "t-col-resize-name");
    await pointer(handle, "pointerdown", 100);
    expect(host.querySelector("table")?.style.tableLayout).toBe("fixed");
    await pointer(handle, "pointercancel", 100);
    expect(host.querySelector("table")?.style.tableLayout).not.toBe("fixed");
  });
});

describe("拖动列宽 · 量宽与列组", () => {
  it("画出来的宽度大于存下的宽度时,按键与拖动都从存下的宽度起算;定宽时表格不撑满", async () => {
    const spy = stubHeaderWidth(400);
    try {
      const onColumnStateChange = vi.fn();
      const host = await render(table({ columnState: ALL_WIDTHS, onColumnStateChange }));
      expect(host.firstElementChild?.className).toContain(SIZED_TABLE_CLASS);
      const handle = byTestId(host, "t-col-resize-name");
      await key(handle, "ArrowLeft");
      expect(onColumnStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ widths: expect.objectContaining({ name: 84 }) }));
      await pointer(handle, "pointerdown", 100);
      await pointer(handle, "pointermove", 130);
      await frame();
      expect(firstCol(host).style.width).toBe("130px");
      await pointer(handle, "pointerup", 130);
      expect(onColumnStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ widths: expect.objectContaining({ name: 130 }) }));
    } finally {
      spy.mockRestore();
    }
  });

  it("定宽类在 table.css 里覆盖内容表 / 分离表头(scroll.y、sticky)/ 表体三处,展开行里的嵌套表恢复 100%", () => {
    const css = readFileSync(resolve(import.meta.dirname, "table.css"), "utf8").replace(/\s+/g, " ");
    for (const part of ["content", "header", "body"]) {
      expect(css).toContain(`.${SIZED_TABLE_CLASS} .ant-table-${part} > table`);
      expect(css).toContain(`.${SIZED_TABLE_CLASS} .ant-table-expanded-row .ant-table-${part} > table`);
    }
  });

  it("拿起时切到定宽、在原位松手:aria-valuenow 是起始宽度,不是列定义的旧宽度", async () => {
    const spy = stubHeaderWidth(220);
    try {
      const host = await render(table());
      const handle = byTestId(host, "t-col-resize-name");
      await pointer(handle, "pointerdown", 100);
      await pointer(handle, "pointerup", 100);
      expect(byTestId(host, "t-col-resize-name").getAttribute("aria-valuenow")).toBe("220");
    } finally {
      spy.mockRestore();
    }
  });

  it("virtual 与 resizable 列同用:开发期抛错", () => {
    const columns = [{ key: "g", children: [{ key: "a", width: 100, resizable: true }] }];
    expect(() => tableScrollOf({ scroll: undefined, columns, selection: 0, sized: false, virtualHeight: 300 })).toThrow(/resizable/);
  });

  it("aria:有上限与带单位的读法;还没调过宽时聚焦报量到的宽度", async () => {
    const spy = stubHeaderWidth(220);
    try {
      const host = await render(table());
      const handle = byTestId(host, "t-col-resize-name");
      expect(handle.getAttribute("aria-valuemax")).toBe("1600");
      expect(handle.getAttribute("aria-valuetext")).toBe("160px");
      expect(host.firstElementChild?.className).not.toContain(SIZED_TABLE_CLASS);
      await act(async () => handle.focus());
      expect(byTestId(host, "t-col-resize-name").getAttribute("aria-valuenow")).toBe("220");
    } finally {
      spy.mockRestore();
    }
  });

  it("列组:组里的叶子列也有数字宽度和拖柄", async () => {
    const grouped = [
      { title: "基本", key: "basic", children: [COLUMNS[0] as MobileColumn<Row>, { title: "负责人", dataIndex: "owner", key: "owner" }] },
      COLUMNS[2] as MobileColumn<Row>,
    ];
    const applied = applyColumnState(grouped, { order: [], hidden: [], widths: { amount: 200, owner: 90, basic: 500 } });
    const children = (applied[0] as { children: MobileColumn<Row>[] }).children;
    expect(children.map((column) => column.width)).toEqual([160, 90]);
    expect(resolveColumnState(grouped, { order: [], hidden: [], widths: { owner: 90, basic: 500 } }).widths).toEqual({ owner: 90 });
    const onColumnStateChange = vi.fn();
    const host = await render(table({ columns: grouped, columnState: { order: [], hidden: [], widths: { amount: 200 } }, onColumnStateChange }));
    expect(host.querySelector("thead [data-col-id='owner']")).not.toBeNull();
    await key(byTestId(host, "t-col-resize-name"), "ArrowRight");
    expect(onColumnStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ widths: { amount: 200, name: 176 } }));
  });

  it("DataTableShell 同一套", async () => {
    const host = await render(<DataTableShell<Row> testId="s" rowKey="id" columns={COLUMNS} dataSource={ROWS} columnState={{ order: [], hidden: [], widths: { name: 240 } }} />);
    expect(byTestId(host, "s-col-resize-name").getAttribute("aria-valuenow")).toBe("240");
    expect(host.querySelector("table")?.style.tableLayout).toBe("fixed");
  });
});
