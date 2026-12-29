// @vitest-environment happy-dom
/**
 * 用户风险:同一张表里各行动作个数不同时,每行各自居中,「上传」在这一行靠左、在下一行居中,扫读时找不到按钮。
 * 钉住:从右数第 k 个动作共用一列,列宽 = 本页该列最宽的动作,写在表格根节点上,操作列宽放得下整块;
 * 说明文字(`note`)不撑动作列;动作增减、换页后重算;每次提交只量一次;虚拟表滚进来的行只加宽。
 * happy-dom 没有排版:动作盒的宽按文字个数给(每字 12px + 14px)。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import type { RowAction } from "./row-actions";
import { applyActionTracks, outgrowsTracks, readActionTracks } from "./row-actions-grid";
import { FIT_MEASURING_CLASS } from "./table-column-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  labels: string[];
}

const LABELS = { search: "搜索", reset: "重置", filter: "筛选", sortAsc: "升序", sortDesc: "降序", empty: "暂无数据", pageSize: "条/页" };
const MENU = 24;
const widthOf = (text: string) => (text ? text.length * 12 + 14 : MENU);
const rect = (width: number) => ({ left: 0, top: 0, right: width, bottom: 24, width, height: 24, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

let view: MountedView | null = null;

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-part") === "table-root" ? 960 : 0;
    },
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains("contents")) return rect(0);
    return rect(this.closest("[data-actions-grid]") && !this.hasAttribute("data-actions-grid") ? widthOf(this.textContent ?? "") : 0);
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

const itemsOf = (row: Row): RowAction[] => row.labels.map((label) => ({ key: label, label }));

function Table({ rows, items = itemsOf }: { rows: Row[]; items?: (row: Row) => RowAction[] }) {
  return (
    <ClientTable<Row>
      testId="grid"
      rowKey="id"
      columns={[{ title: "单证", dataIndex: "id", key: "id" }]}
      rows={rows}
      labels={LABELS}
      pagination={false}
      mobile="table"
      actions={{ title: "操作", maxInline: 3, items, note: () => "已由其他部门锁定,不可操作" }}
    />
  );
}

const root = () => view!.host.querySelector<HTMLElement>("[data-part='table-root']")!;
const track = (name: number | "block") => root().style.getPropertyValue(`--eui-actions-${name}`);
const actionsColWidth = () => Number.parseFloat(Array.from(root().querySelectorAll<HTMLElement>("colgroup col")).at(-1)!.style.width);

describe("操作列按列对齐", () => {
  it("从右数同一位置共用一列:列宽取该列最宽的动作,整块宽 = 各列之和,操作列放得下", async () => {
    view = await mount(<Table rows={[{ id: "a", labels: ["上传", "生成", "豁免"] }, { id: "b", labels: ["重新上传"] }, { id: "c", labels: ["取消豁免", "上传"] }]} />);
    expect([track(1), track(2), track(3), track(4)]).toEqual(["62px", "62px", "38px", ""]);
    expect(track("block")).toBe("162px");
    expect(actionsColWidth()).toBeGreaterThanOrEqual(162);
  });

  it("超出露出上限的行:「⋯」是最右一列", async () => {
    view = await mount(<Table rows={[{ id: "a", labels: ["一", "二", "三", "四"] }]} />);
    expect([track(1), track(2), track(3), track(4)]).toEqual(["24px", "26px", "26px", "26px"]);
  });

  it("说明文字不撑动作列", async () => {
    view = await mount(<Table rows={[{ id: "a", labels: ["上传"] }, { id: "b", labels: [] }]} />);
    expect(track(1)).toBe("38px");
    expect(track("block")).toBe("38px");
  });

  it("行不变、只有动作变化时重算;动作变少时撤掉多出的列", async () => {
    const rows: Row[] = [{ id: "a", labels: [] }, { id: "b", labels: [] }];
    const with2 = (): RowAction[] => [{ key: "x", label: "生成单据" }, { key: "y", label: "忽略" }];
    const with1 = (): RowAction[] => [{ key: "y", label: "忽略" }];
    view = await mount(<Table rows={rows} items={with1} />);
    expect(track("block")).toBe("38px");
    await view.rerender(<Table rows={rows} items={with2} />);
    await act(async () => settle());
    expect([track(1), track(2)]).toEqual(["38px", "62px"]);
    await view.rerender(<Table rows={rows} items={with1} />);
    await act(async () => settle());
    expect([track(1), track(2), track("block")]).toEqual(["38px", "", "38px"]);
  });

  it("换一批行只量一次(不按行量)", async () => {
    view = await mount(<Table rows={[{ id: "a", labels: ["上传"] }]} />);
    const add = vi.spyOn(root().classList, "add");
    await view.rerender(<Table rows={Array.from({ length: 12 }, (_, index) => ({ id: `r${index}`, labels: ["上传", "生成"] }))} />);
    await act(async () => settle());
    expect(add.mock.calls.filter(([name]) => name === FIT_MEASURING_CLASS)).toHaveLength(1);
    expect(track("block")).toBe("76px");
  });
});

describe("虚拟表滚进来的行", () => {
  const cellWith = (...labels: string[]) => {
    const cell = document.createElement("div");
    cell.innerHTML = `<div data-actions-grid="">${labels.map((label) => `<button>${label}</button>`).join("")}</div>`;
    return cell;
  };

  it("放得下不重量;更宽或多一个动作才要重量,且只加宽", () => {
    const table = document.createElement("div");
    applyActionTracks(table, readActionTracks(table, [cellWith("重新上传")], false));
    expect(table.style.getPropertyValue("--eui-actions-1")).toBe("62px");
    expect(outgrowsTracks(table, [cellWith("上传")])).toBe(false);
    const next = cellWith("生成", "上传");
    expect(outgrowsTracks(table, [next])).toBe(true);
    applyActionTracks(table, readActionTracks(table, [next], true));
    expect(table.style.getPropertyValue("--eui-actions-1")).toBe("62px");
    expect(table.style.getPropertyValue("--eui-actions-2")).toBe("38px");
    expect(table.style.getPropertyValue("--eui-actions-block")).toBe("100px");
  });
});
