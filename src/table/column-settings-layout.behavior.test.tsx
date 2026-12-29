// @vitest-environment happy-dom
/**
 * 用户风险:列设置浮层太松(256px 宽、每列一张带边框的卡片、36px 行),十几列要滚好几屏;
 * 收紧时又容易把键盘排序、锁定列对齐、触屏拖柄命中区弄丢。这里钉住紧凑版式的类名与行为。
 */
import { act } from "react";
import { describe, expect, it } from "vitest";

import { byTestId } from "../enterprise/behavior-test-utils";
import { COLUMNS, headers, installColumnSettingsHooks, openSettings, render, table, type Row } from "./column-settings-test-utils";
import type { MobileColumn } from "./table-columns";

installColumnSettingsHooks();

const classes = (element: Element | null) => (element?.getAttribute("class") ?? "").split(/\s+/);

async function key(element: Element, value: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));
  });
}

describe("列设置浮层 — 紧凑版式", () => {
  it("面板 224px、4px 内边距;表头行 28px,「显示」不带表单行的 36px 最小高度", async () => {
    const panel = await openSettings(await render(table({ columnSettings: true })));
    expect(classes(panel)).toEqual(expect.arrayContaining(["w-56", "p-1"]));
    expect(classes(panel)).not.toContain("gap-2");
    const all = byTestId(panel, "t-column-settings-all").closest("label");
    expect(classes(all)).toContain("min-h-0");
    const header = all?.parentElement?.parentElement ?? null;
    expect(classes(header)).toEqual(expect.arrayContaining(["h-7", "px-2"]));
  });

  it("可排序行:28px(px-2 py-1)、无边框卡片、悬停底色、行间无间距;拖柄 14px 图标在 20px 框里并保留触屏命中区", async () => {
    const panel = await openSettings(await render(table({ columnSettings: true })));
    const list = byTestId(panel, "t-column-settings-list");
    expect(classes(list)).not.toContain("gap-2");
    const row = list.querySelector("li");
    expect(classes(row)).toEqual(expect.arrayContaining(["px-2", "py-1", "hover:bg-ink/[0.04]"]));
    expect(classes(row)).not.toContain("border");
    const handle = byTestId(panel, "t-column-settings-list-sort-handle-name");
    expect(classes(handle)).toEqual(expect.arrayContaining(["h-5", "w-5", "easy-hit"]));
    expect(handle.querySelector("svg")?.getAttribute("width")).toBe("14");
    expect(classes(byTestId(panel, "t-column-settings-item-name").closest("label"))).toContain("min-h-0");
  });

  it("锁定列与可排序行同一行距,左侧留 20px 拖柄位对齐", async () => {
    const pinned: MobileColumn<Row>[] = [{ title: "编号", dataIndex: "id", key: "id", fixed: "left" }, ...COLUMNS];
    const panel = await openSettings(await render(table({ columns: pinned, columnSettings: true })));
    const locked = byTestId(panel, "t-column-settings-item-id").closest("li");
    expect(classes(locked)).toEqual(expect.arrayContaining(["px-2", "py-1"]));
    expect(classes(locked?.querySelector("span[aria-hidden='true']") ?? null)).toEqual(expect.arrayContaining(["h-5", "w-5"]));
  });

  it("紧凑版式(上移下移在行尾):锁定列不留拖柄位", async () => {
    const pinned: MobileColumn<Row>[] = [{ title: "编号", dataIndex: "id", key: "id", fixed: "left" }, ...COLUMNS];
    const panel = await openSettings(await render(table({ columns: pinned, columnSettings: true, mobile: "table" }), true));
    expect(byTestId(panel, "t-column-settings-item-id").closest("li")?.querySelector("span[aria-hidden='true']")).toBeNull();
  });

  it("键盘排序照旧:拖柄上空格拿起、↓ 移动、回车放下", async () => {
    const host = await render(table({ columnSettings: true }));
    const panel = await openSettings(host);
    const handle = byTestId(panel, "t-column-settings-list-sort-handle-name");
    await key(handle, " ");
    expect(handle.getAttribute("aria-pressed")).toBe("true");
    await key(handle, "ArrowDown");
    await key(handle, "Enter");
    expect(headers(host)).toEqual(["负责人", "名称", "金额", "操作"]);
  });
});
