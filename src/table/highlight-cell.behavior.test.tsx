// @vitest-environment happy-dom
/**
 * 用户风险:表头搜「wxm」筛出了王小明,但单元格里什么都没标,用户看不出为何命中;
 * 富节点 / 合并单元格被高亮包装弄坏;没关键字时列被改动。直接调用列的 render 渲染校验。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { clientQueryState, clientSearchColumn, searchColumn, withEllipsis, type MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  pinyin: string;
  initials: string;
}

const ROW: Row = { id: "1", name: "王小明", pinyin: "wangxiaoming", initials: "wxm" };
const NAME: MobileColumn<Row> = { title: "姓名", dataIndex: "name" };

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function cell(column: MobileColumn<Row>, value: unknown = ROW.name): unknown {
  return column.render ? column.render(value, ROW, 0) : value;
}

async function marks(node: unknown): Promise<string[]> {
  view = await mount(<div>{node as ReactNode}</div>);
  return Array.from(view.host.querySelectorAll("mark[data-part='hit']")).map((el) => el.textContent ?? "");
}

describe("searchColumn / clientSearchColumn — keyword highlight", () => {
  it("searchColumn marks the active keyword in a text cell", async () => {
    const column = searchColumn(NAME, { param: "name", query: clientQueryState("name", "小明") });
    expect(await marks(cell(column))).toEqual(["小明"]);
  });

  it("clientSearchColumn with subject marks initials hits on the name", async () => {
    const column = clientSearchColumn(NAME, { param: "name", value: "wxm", subject: (r) => ({ name: r.name, namePinyin: r.pinyin, namePinyinInitials: r.initials }) });
    expect(await marks(cell(column))).toEqual(["王小明"]);
  });

  it("highlights the string returned by a host render", async () => {
    const column = searchColumn<Row>({ ...NAME, render: (_v, r) => `${r.name}(在职)` }, { param: "name", query: clientQueryState("name", "在职") });
    expect(await marks(cell(column))).toEqual(["在职"]);
  });

  it("leaves rich nodes and misses untouched", async () => {
    const rich = <b>王小明</b>;
    const column = searchColumn<Row>({ ...NAME, render: () => rich }, { param: "name", query: clientQueryState("name", "小明") });
    expect(cell(column)).toBe(rich);
    const miss = searchColumn(NAME, { param: "name", query: clientQueryState("name", "张") });
    expect(await marks(cell(miss))).toEqual([]);
    expect(view?.host.textContent).toBe("王小明");
  });

  it("empty text cells stay empty (cards hide the field)", () => {
    const column = searchColumn<Row>({ ...NAME, render: () => "" }, { param: "name", query: clientQueryState("name", "小明") });
    expect(cell(column)).toBe("");
  });

  it("without a keyword the render is not wrapped", () => {
    const column = searchColumn(NAME, { param: "name", query: clientQueryState("name", "") });
    expect(column.render).toBeUndefined();
  });
});

describe("searchColumn × withEllipsis — order-free", () => {
  const query = clientQueryState("name", "小明");
  const LONG: MobileColumn<Row> = { ...NAME, render: (_v, r) => `${r.name}(华东区重点客户)` };
  const orders: Array<[string, () => MobileColumn<Row>]> = [
    ["withEllipsis(searchColumn(c))", () => withEllipsis(searchColumn(LONG, { param: "name", query }), 240)],
    ["searchColumn(withEllipsis(c))", () => searchColumn(withEllipsis(LONG, 240), { param: "name", query })],
  ];

  it.each(orders)("%s: hit is marked, the clamp holds the full text, no native title / Tab stop / popover while it fits", async (_name, build) => {
    const column = build();
    expect(column.width).toBe(240);
    expect(column.ellipsis).toBe(false);
    expect(await marks(cell(column))).toEqual(["小明"]);
    const clamp = view!.host.querySelector<HTMLElement>('[data-part="clamp-cell"]')!;
    expect(clamp.textContent).toBe("王小明(华东区重点客户)");
    expect(clamp.hasAttribute("title")).toBe(false);
    expect(clamp.hasAttribute("tabindex")).toBe(false);
    expect(view!.host.querySelector("[aria-describedby]")).toBeNull();
  });

  it("clientSearchColumn subject inside withEllipsis still marks pinyin hits once", async () => {
    const subject = (r: Row) => ({ name: r.name, namePinyin: r.pinyin, namePinyinInitials: r.initials });
    const inner = withEllipsis(clientSearchColumn(NAME, { param: "name", value: "wxm", subject }), 240);
    const outer = clientSearchColumn(withEllipsis(NAME, 240), { param: "name", value: "wxm", subject });
    for (const column of [inner, outer]) {
      expect(await marks(cell(column))).toEqual(["王小明"]);
      expect(view!.host.querySelectorAll('[data-part="clamp-cell"]')).toHaveLength(1);
      await view!.unmount();
      view = null;
    }
  });

  it("clearing the keyword removes the highlight but keeps the clamp", async () => {
    const searched = searchColumn(withEllipsis(NAME, 240), { param: "name", query });
    const cleared = searchColumn(searched, { param: "name", query: clientQueryState("name", "") });
    expect(await marks(cell(cleared))).toEqual([]);
    expect(view!.host.querySelector('[data-part="clamp-cell"]')?.textContent).toBe("王小明");
  });

  it("a host render set after decorating becomes the new base", async () => {
    const decorated = searchColumn(withEllipsis(NAME, 240), { param: "name", query });
    const overridden: MobileColumn<Row> = { ...decorated, render: () => "张三" };
    const again = withEllipsis(overridden, 200);
    expect(await marks(cell(again))).toEqual([]);
    expect(view!.host.querySelector('[data-part="clamp-cell"]')?.textContent).toBe("张三");
  });
});
