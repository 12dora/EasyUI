// @vitest-environment happy-dom
/**
 * 用户风险:有些列表的关键词 `q` 在别的列(或根本不搜这个字段),这一列只该按客户筛。
 * 若漏斗仍有「搜索」、回车仍把输入当关键词写进 `q`,用户打了半截客户名一回车,整张表被一个不相干的关键词筛空;
 * 「重置」若连带清了 `q`,会把别的列的检索一起抹掉;手机检索框若把选中的 id 当关键词显示,用户看到的是一串 id。这里逐条守住。
 */
import type { ColumnsType } from "antd/es/table";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, fill, installReducedMotion, settle } from "../enterprise/behavior-test-utils";
import type { DataTableLabels } from "./data-table";
import { dropdownProps, fixture, key, openDropdown, show, suggestionTexts, unmountView, waitLoad, type Row } from "./search-suggest-test-utils";
import { TableCards } from "./table-cards";

const LABELS: DataTableLabels = { search: "检索", reset: "重置", filter: "筛选", sortAsc: "升序", sortDesc: "降序", empty: "暂无数据", pageSize: "条/页" };

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await unmountView();
});

function inputOf(host: ParentNode): HTMLInputElement {
  return byTestId(host, "name-input") as HTMLInputElement;
}

describe("searchColumn({ suggest }) 不带 param:表头漏斗", () => {
  it("列 key 取建议参数;漏斗里没有「搜索」按钮,只有「重置」;输入只收窄候选", async () => {
    const f = fixture();
    const column = f.suggestOnlyColumnOf("");
    expect(column.key).toBe("customer_id");
    const mounted = await openDropdown(column, dropdownProps());
    await settle();
    expect(mounted.host.querySelector("[data-test-id='name-submit']")).toBeNull();
    expect(byTestId(mounted.host, "name-reset")).toBeTruthy();
    await fill(inputOf(mounted.host), "示例精");
    await waitLoad();
    expect(f.load.mock.calls.at(-1)?.[0]).toBe("示例精");
    expect(suggestionTexts(mounted.host)).toEqual(["示例精工"]);
    expect(f.patches).toEqual([]);
  });

  it("点选建议只写实体 id,从不写关键词;漏斗不关", async () => {
    const f = fixture();
    const props = dropdownProps();
    const mounted = await openDropdown(f.suggestOnlyColumnOf("q=别列的词"), props);
    await fill(inputOf(mounted.host), "示例精");
    await waitLoad();
    await click(byTestId(mounted.host, "name-suggestions-c2"));
    expect(f.patches).toEqual([{ filters: { customer_id: ["c2"] } }]);
    expect(props.close).not.toHaveBeenCalled();
    expect(inputOf(mounted.host).value).toBe("");
  });

  it("多选:勾选只写 id 集合,不带关键词键", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.suggestOnlyColumnOf("", { multiple: true }), dropdownProps());
    await settle();
    await click(byTestId(mounted.host, "name-suggestions-c2"));
    expect(f.patches).toEqual([{ filters: { customer_id: ["c2"] } }]);
  });

  it("没有高亮时回车什么也不做:不写查询、不关漏斗、不收起候选列表,但拦下外层表单提交", async () => {
    const f = fixture();
    const props = dropdownProps();
    const mounted = await openDropdown(f.suggestOnlyColumnOf(""), props);
    const input = inputOf(mounted.host);
    await fill(input, "示例");
    await waitLoad();
    const enter = await key(input, "Enter");
    expect(enter.defaultPrevented).toBe(true);
    expect(f.patches).toEqual([]);
    expect(props.close).not.toHaveBeenCalled();
    expect(props.confirm).not.toHaveBeenCalled();
    expect(props.setSelectedKeys).not.toHaveBeenCalled();
    expect(suggestionTexts(mounted.host)).toHaveLength(4);
    expect(input.value).toBe("示例");
  });

  it("有高亮时回车照常选中该项(只写 id)", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.suggestOnlyColumnOf(""), dropdownProps());
    const input = inputOf(mounted.host);
    await fill(input, "示例精");
    await waitLoad();
    await key(input, "ArrowDown");
    await key(input, "Enter");
    expect(f.patches).toEqual([{ filters: { customer_id: ["c2"] } }]);
  });

  it("antd 的选中值是建议 id:输入框不拿它当初值", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.suggestOnlyColumnOf("customer_id=c9"), dropdownProps(["c9"]));
    await settle();
    expect(inputOf(mounted.host).value).toBe("");
  });

  it("「重置」只清实体参数,别的列的关键词原样保留;关漏斗,输入清空", async () => {
    const f = fixture();
    const props = dropdownProps(["c9"]);
    const mounted = await openDropdown(f.suggestOnlyColumnOf("q=别列的词&customer_id=c9"), props);
    await fill(inputOf(mounted.host), "示例");
    await click(byTestId(mounted.host, "name-reset"));
    expect(f.patches).toEqual([{ filters: { customer_id: [] } }]);
    expect(props.close).toHaveBeenCalledTimes(1);
    expect(props.clearFilters).not.toHaveBeenCalled();
    expect(inputOf(mounted.host).value).toBe("");
  });

  it("图标只在实体参数有值时高亮;antd 受控值是选中的 id(别列筛选变更时不会把它报空)", () => {
    const f = fixture();
    expect(f.suggestOnlyColumnOf("").filtered).toBe(false);
    expect(f.suggestOnlyColumnOf("q=别列的词").filtered).toBe(false);
    const active = f.suggestOnlyColumnOf("customer_id=c2&customer_id=c9");
    expect(active.filtered).toBe(true);
    expect(active.filteredValue).toEqual(["c2", "c9"]);
    expect(f.suggestOnlyColumnOf("").filteredValue).toBeNull();
  });
});

describe("searchColumn({ suggest }) 不带 param:手机卡片", () => {
  it("检索框只做建议:已选 id 不显示成关键词;输入后回车不提交;点选只写 id", async () => {
    const f = fixture();
    const out: Record<string, string[]>[] = [];
    const columns: ColumnsType<Row> = [f.suggestOnlyColumnOf("customer_id=c9")];
    const mounted = await show(
      <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={columns} rows={[{ id: "r1", name: "示例" }]} onFilters={(next) => out.push(next)} />,
    );
    const input = byTestId(mounted.host, "list-cards-search-customer_id") as HTMLInputElement;
    expect(input.value).toBe("");
    expect(input.getAttribute("role")).toBe("combobox");

    await fill(input, "示例精");
    await waitLoad();
    await key(input, "Enter");
    expect(out).toEqual([]);
    await act(async () => void input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    expect(out).toEqual([]);

    await click(byTestId(mounted.host, "list-cards-search-customer_id-suggestions-c2"));
    expect(out).toEqual([{ customer_id: ["c2"] }]);
  });

  it("收窄用的字不留在框里:点框外收起列表即清空;已选被外部清掉(清除筛选)也清空", async () => {
    const f = fixture();
    const render = (raw: string) =>
      show(<TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={[f.suggestOnlyColumnOf(raw, { multiple: true })]} rows={[{ id: "r1", name: "示例" }]} onFilters={() => undefined} />);
    const mounted = await render("customer_id=c2");
    const input = byTestId(mounted.host, "list-cards-search-customer_id") as HTMLInputElement;
    await fill(input, "示例");
    await waitLoad();
    await act(async () => void document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })));
    expect(input.value).toBe("");

    await fill(input, "示例精");
    await waitLoad();
    await render("");
    await settle();
    expect(input.value).toBe("");
  });

  it("芯片 × 移除:只写实体参数", async () => {
    const f = fixture();
    const out: Record<string, string[]>[] = [];
    const mounted = await show(
      <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={[f.suggestOnlyColumnOf("customer_id=c9")]} rows={[{ id: "r1", name: "示例" }]} onFilters={(next) => out.push(next)} />,
    );
    await settle();
    await click(byTestId(mounted.host, "list-cards-search-customer_id-chip-c9-remove"));
    expect(out).toEqual([{ customer_id: [] }]);
  });
});
