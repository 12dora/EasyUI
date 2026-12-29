// @vitest-environment happy-dom
/**
 * 用户风险:手机卡片上表头检索一生效,标题列的勾选框读屏名就退回成行 id(UUID),
 * 纯空白 / `—` 的占位字段又冒出来成了空行。检索高亮后的单元格(`HighlightText`)与截断外壳
 * 在两种装饰顺序下,卡片的标题文字、勾选框名、占位隐藏都与无检索时一致。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TableCards } from "./table-cards";
import { cellOf, cellText, isEmptyCell } from "./table-cards-columns";
import { clientQueryState, searchColumn, withEllipsis, type MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  note: string;
  amount: string;
}

const ROW: Row = { id: "6f1c2b9e-uuid", name: "王小明", note: "   ", amount: "—" };

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

type Decorate = (column: MobileColumn<Row>, keyword: string) => MobileColumn<Row>;

const search = (column: MobileColumn<Row>, keyword: string) =>
  searchColumn(column, { param: String(column.dataIndex), query: clientQueryState(String(column.dataIndex), keyword) });

const orders: Array<[string, Decorate]> = [
  ["withEllipsis(searchColumn(c))", (column, keyword) => withEllipsis(search(column, keyword), 200)],
  ["searchColumn(withEllipsis(c))", (column, keyword) => search(withEllipsis(column, 200), keyword)],
];

function columns(decorate: Decorate, keyword: string): MobileColumn<Row>[] {
  return [
    decorate({ title: "姓名", dataIndex: "name", key: "name" }, keyword),
    decorate({ title: "备注", dataIndex: "note", key: "note" }, keyword),
    decorate({ title: "金额", dataIndex: "amount", key: "amount" }, keyword),
  ];
}

describe.each(orders)("cards with search active: %s", (_name, decorate) => {
  it.each([
    ["hit", "小明"],
    ["miss", "赵"],
  ])("title text on a %s", (_kind, keyword) => {
    const [name, note, amount] = columns(decorate, keyword);
    expect(cellText(cellOf(name, ROW, 0))).toBe("王小明");
    expect(isEmptyCell(cellOf(note, ROW, 0))).toBe(true);
    expect(isEmptyCell(cellOf(amount, ROW, 0))).toBe(true);
  });

  it("selection checkbox is named by the title, placeholder fields stay hidden", async () => {
    view = await mount(
      <TableCards<Row>
        testId="list"
        rowKey="id"
        columns={columns(decorate, "小明")}
        rows={[ROW]}
        rowSelection={{ selectedRowKeys: [], onChange: () => undefined }}
      />,
    );
    const card = view.host.querySelector<HTMLElement>("[data-test-id='list-cards-card']")!;
    const checkbox = card.querySelector("input[type='checkbox']")!;
    expect(checkbox.getAttribute("aria-label")).toMatch(/王小明$/);
    expect(Array.from(card.querySelectorAll("dt"), (node) => node.textContent)).toEqual([]);
  });
});
