// @vitest-environment happy-dom
/**
 * 用户风险:手机上没有表头,卡片检索框若不是同一个建议框,手机用户只能按关键词硬凑;
 * 点了候选却把打了一半的字当关键词写进去、列表点完收不起来挡住卡片,手机用户就用不下去。
 */
import type { ColumnsType } from "antd/es/table";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, fill, installReducedMotion, settle } from "../enterprise/behavior-test-utils";
import type { DataTableLabels } from "./data-table";
import { fixture, key, MULTI, show, suggestionTexts, unmountView, waitLoad, type Row } from "./search-suggest-test-utils";
import { TableCards } from "./table-cards";

const LABELS: DataTableLabels = {
  search: "检索",
  reset: "重置",
  filter: "筛选",
  sortAsc: "升序",
  sortDesc: "降序",
  empty: "暂无数据",
  pageSize: "条/页",
};

const SUGGESTIONS = "list-cards-search-q-suggestions";

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await unmountView();
});

describe("searchColumn({ suggest }) 在手机卡片工具条里", () => {
  it("检索框是同一个建议框:输入出建议,点选经 onFilters 一次写入实体 id 并清关键词;回车仍按关键词检索", async () => {
    const f = fixture();
    const out: Record<string, string[]>[] = [];
    const columns: ColumnsType<Row> = [f.columnOf("")];
    const mounted = await show(
      <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={columns} rows={[{ id: "r1", name: "示例" }]} onFilters={(next) => out.push(next)} />,
    );
    const input = byTestId(mounted.host, "list-cards-search-q") as HTMLInputElement;
    expect(input.getAttribute("role")).toBe("combobox");
    await fill(input, "示例精");
    await waitLoad();
    expect(suggestionTexts(mounted.host, SUGGESTIONS)).toEqual(["示例精工"]);
    await click(byTestId(mounted.host, `${SUGGESTIONS}-c2`));
    expect(out).toEqual([{ q: [], customer_id: ["c2"] }]);

    out.length = 0;
    await fill(input, "型号A");
    // 失焦(点空白收键盘)不提交:只有回车才按关键词检索。
    await act(async () => void input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    expect(out).toEqual([]);
    await waitLoad();
    await key(input, "Enter");
    expect(out).toEqual([{ q: ["型号A"] }]);
  });

  it("多选:聚焦即出顶层列表;输入了半截再勾选只写 id(不把半截输入当关键词),列表不关;点框外收起列表", async () => {
    const f = fixture();
    const out: Record<string, string[]>[] = [];
    const mounted = await show(
      <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={[f.columnOf("", MULTI)]} rows={[{ id: "r1", name: "示例" }]} onFilters={(next) => out.push(next)} />,
    );
    const input = byTestId(mounted.host, "list-cards-search-q") as HTMLInputElement;
    expect(mounted.host.querySelector(`[data-test-id='${SUGGESTIONS}']`)).toBeNull();
    await act(async () => void input.dispatchEvent(new FocusEvent("focusin", { bubbles: true })));
    await settle();
    expect(f.load.mock.calls[0]?.[0]).toBe("");
    expect(byTestId(mounted.host, `${SUGGESTIONS}-g1-count`).textContent).toBe("1,250");

    await fill(input, "示例");
    await waitLoad();
    await act(async () => void input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    await click(byTestId(mounted.host, `${SUGGESTIONS}-b1`));
    expect(out).toEqual([{ q: [], customer_id: ["b1"] }]);
    expect(byTestId(mounted.host, SUGGESTIONS)).toBeTruthy();

    await act(async () => void document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })));
    expect(mounted.host.querySelector(`[data-test-id='${SUGGESTIONS}']`)).toBeNull();
  });
});
