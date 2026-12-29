// @vitest-environment happy-dom
/**
 * User risk: 列设置。用户藏掉的列、调过的顺序要在刷新后还在(跨版本加减列不丢、不报错),
 * 钉住的列与动作列不能被藏掉;手机卡片里隐藏的列同样不出现。
 */
import { describe, expect, it, vi } from "vitest";

import { byTestId, click } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import {
  COLUMNS,
  headers,
  installColumnSettingsHooks,
  openSettings,
  render,
  table,
  view,
  type Row,
} from "./column-settings-test-utils";
import {
  EMPTY_COLUMN_STATE,
  applyColumnState,
  columnStateStorageKey,
  localColumnStateStorage,
  mergeOrder,
  minWidthOf,
  resolveColumnState,
  type ColumnState,
} from "./column-state";
import type { MobileColumn } from "./table-columns";
import { tableScrollOf } from "./table-scroll";

installColumnSettingsHooks();

describe("列状态模型", () => {
  it("按 key 合并顺序:删掉的列丢弃,新加的列跟在缺省顺序里的前一列之后", () => {
    expect(mergeOrder(["a", "b", "c", "d"], ["c", "x", "a"])).toEqual(["c", "d", "a", "b"]);
    expect(mergeOrder(["new", "a"], ["a"])).toEqual(["new", "a"]);
  });

  it("钉住 / 动作 / required 列不能隐藏;未知 key 与非法宽度丢弃,宽度夹到下限", () => {
    const columns: MobileColumn<Row>[] = [...COLUMNS, { title: "编号", key: "id", required: true }];
    const saved: ColumnState = { order: ["gone"], hidden: ["actions", "id", "owner", "gone"], widths: { amount: 10, gone: 300, name: Number.NaN } };
    const resolved = resolveColumnState(columns, saved);
    expect(resolved.hidden).toEqual(["owner"]);
    expect(resolved.order).toEqual(["name", "owner", "amount"]);
    expect(resolved.widths).toEqual({ amount: minWidthOf(COLUMNS[2] as MobileColumn<Row>) });
    expect(minWidthOf(COLUMNS[2] as MobileColumn<Row>)).toBe(128);
  });

  it("排序只动未钉住的列;有用户列宽时每列都有数字宽度", () => {
    const columns = [{ title: "勾", key: "pin", fixed: "left", width: 40 }, ...COLUMNS, { title: "备注", key: "memo" }];
    const applied = applyColumnState(columns, { order: ["amount", "name"], hidden: ["owner"], widths: { name: 200 } });
    expect(applied.map((column) => column.key)).toEqual(["pin", "amount", "memo", "name", "owner", "actions"]);
    expect(applied.find((column) => column.key === "owner")?.hidden).toBe(true);
    expect(applied.map((column) => column.width)).toEqual([40, 128, 64, 200, 120, 88]);
  });

  it("缺省布局原样返回宿主列;滚动只在有用户列宽时改成数字", () => {
    expect(applyColumnState(COLUMNS, EMPTY_COLUMN_STATE)[0]).toBe(COLUMNS[0]);
    expect(tableScrollOf({ scroll: undefined, columns: COLUMNS, selection: 0, sized: false })).toEqual({ scroll: { x: "max-content" }, tableLayout: undefined });
    expect(tableScrollOf({ scroll: { y: 300 }, columns: COLUMNS, selection: 32, sized: true })).toEqual({ scroll: { y: 300, x: 160 + 120 + 128 + 88 + 32 }, tableLayout: "fixed" });
  });

  it("存储损坏 / 抛错时当作没有存过", () => {
    localStorage.setItem("broken", "{not json");
    expect(localColumnStateStorage.load("broken")).toBeNull();
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => localColumnStateStorage.save("k", { order: [], hidden: ["a"], widths: {} })).not.toThrow();
    spy.mockRestore();
  });
});

describe("列设置浮层", () => {
  it("取消勾选即隐藏该列,存进 columnStorageKey,重新挂载后仍隐藏;重置恢复", async () => {
    const onColumnStateChange = vi.fn();
    const host = await render(table({ columnSettings: true, columnStorageKey: "u1:list", onColumnStateChange }));
    expect(headers(host)).toEqual(["名称", "负责人", "金额", "操作"]);
    const panel = await openSettings(host);
    expect(panel.getAttribute("role")).toBe("dialog");
    expect(panel.getAttribute("aria-label")).toBe("列设置");
    // 动作列锁定:勾选框禁用。
    expect((byTestId(panel, "t-column-settings-item-actions") as HTMLInputElement).disabled).toBe(true);
    await click(byTestId(panel, "t-column-settings-item-owner"));
    expect(headers(host)).toEqual(["名称", "金额", "操作"]);
    expect(onColumnStateChange).toHaveBeenLastCalledWith({ order: ["name", "owner", "amount"], hidden: ["owner"], widths: {} });
    expect(JSON.parse(localStorage.getItem(columnStateStorageKey("u1:list")) ?? "null")?.hidden).toEqual(["owner"]);
    expect((byTestId(panel, "t-column-settings-all") as HTMLInputElement).indeterminate).toBe(true);

    await view?.unmount();
    const again = await render(table({ columnSettings: true, columnStorageKey: "u1:list" }));
    expect(headers(again)).toEqual(["名称", "金额", "操作"]);
    const reopened = await openSettings(again);
    await click(byTestId(reopened, "t-column-settings-reset"));
    expect(headers(again)).toEqual(["名称", "负责人", "金额", "操作"]);
    expect(localStorage.getItem(columnStateStorageKey("u1:list"))).toBeNull();
  });

  it("上移 / 下移按钮(紧凑版式)改列顺序", async () => {
    const host = await render(table({ columnSettings: true, mobile: "table" }), true);
    const panel = await openSettings(host);
    const down = panel.querySelector<HTMLButtonElement>("li button[aria-label^='下移']");
    expect(down).not.toBeNull();
    await click(down as HTMLButtonElement);
    expect(headers(host)).toEqual(["负责人", "名称", "金额", "操作"]);
  });

  it("最后一列可见列不能取消", async () => {
    const two: MobileColumn<Row>[] = [COLUMNS[0] as MobileColumn<Row>, COLUMNS[1] as MobileColumn<Row>];
    const host = await render(table({ columns: two, columnSettings: true, columnState: { order: [], hidden: ["owner"], widths: {} } }));
    const panel = await openSettings(host);
    expect((byTestId(panel, "t-column-settings-item-name") as HTMLInputElement).disabled).toBe(true);
  });

  it("受控 columnState:隐藏的列手机卡片里也不出现", async () => {
    const host = await render(table({ columnState: { order: [], hidden: ["owner"], widths: {} } }), true);
    expect(host.textContent).toContain("Registry");
    expect(host.textContent).not.toContain("负责人");
    expect(host.textContent).not.toContain("王小明");
  });

  it("有筛选值的列不能隐藏(存下的隐藏也不生效)", async () => {
    const filtered: MobileColumn<Row>[] = [COLUMNS[0] as MobileColumn<Row>, { ...(COLUMNS[1] as MobileColumn<Row>), filters: [{ text: "张三", value: "张三" }], filteredValue: ["张三"] }];
    expect(resolveColumnState(filtered, { order: [], hidden: ["owner"], widths: {} }).hidden).toEqual([]);
    const host = await render(table({ columns: filtered, columnSettings: true }));
    const panel = await openSettings(host);
    expect((byTestId(panel, "t-column-settings-item-owner") as HTMLInputElement).disabled).toBe(true);
  });

  it("钉在起始侧的锁定列排在列表上方,其余锁定列在下方", async () => {
    const pinned: MobileColumn<Row>[] = [{ title: "编号", dataIndex: "id", key: "id", fixed: "left" }, ...COLUMNS];
    const host = await render(table({ columns: pinned, columnSettings: true }));
    const panel = await openSettings(host);
    const order = Array.from(panel.querySelectorAll("[data-test-id^='t-column-settings-item-']")).map((item) => item.getAttribute("data-test-id")?.replace("t-column-settings-item-", ""));
    expect(order).toEqual(["id", "name", "owner", "amount", "actions"]);
  });

  it("换 columnStorageKey(换账号):同一帧读新键,旧状态不写进新键", async () => {
    localStorage.setItem(columnStateStorageKey("u1:list"), JSON.stringify({ order: [], hidden: ["owner"], widths: {} }));
    const host = await render(table({ columnStorageKey: "u1:list" }));
    expect(headers(host)).toEqual(["名称", "金额", "操作"]);
    await view?.rerender(<CompactLayoutProvider compact={false}>{table({ columnStorageKey: "u2:list" })}</CompactLayoutProvider>);
    expect(headers(host)).toEqual(["名称", "负责人", "金额", "操作"]);
    expect(localStorage.getItem(columnStateStorageKey("u2:list"))).toBeNull();
    expect(JSON.parse(localStorage.getItem(columnStateStorageKey("u1:list")) ?? "null")?.hidden).toEqual(["owner"]);
  });

  it("挂载时读回跨版本的存储:删掉 / 改名的列丢弃,新列按缺省位置插回", async () => {
    // `gone` = 删掉(或改名前)的列;`owner` 在存下时还不存在。
    localStorage.setItem(columnStateStorageKey("v"), JSON.stringify({ order: ["amount", "gone", "name"], hidden: ["gone"], widths: { gone: 300, amount: 200 } }));
    const host = await render(table({ columnStorageKey: "v" }));
    expect(headers(host)).toEqual(["金额", "名称", "负责人", "操作"]);
    expect(host.querySelector("table")?.style.tableLayout).toBe("fixed");
    expect(byTestId(host, "t-col-resize-amount").getAttribute("aria-valuenow")).toBe("200");
  });

  it("英文文案", async () => {
    const host = await render(table({ columnSettings: true, locale: "en" }));
    expect(byTestId(host, "t-column-settings").textContent).toContain("Columns");
  });
});
