// @vitest-environment happy-dom
/**
 * User risk: 宿主想全站统一「长文本截两行」「空值显示 -」「卡片保留空字段」,只能逐列 / 逐表传参,
 * 漏一处就观感不一;反过来,挂了 Provider 后单列显式参数被压掉,或没挂 Provider 的宿主默认值变了。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EasyUIProvider } from "../easy-ui-provider";
import { TableDefaultsProvider, type TableDefaults } from "../table-defaults";
import { dateColumn } from "./column-presets";
import type { DataTableLabels } from "./data-table";
import { TableCards } from "./table-cards";
import { withEllipsis, type MobileColumn, type WithEllipsisOptions } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  note: string;
  due: string | null;
}

const ROW: Row = { id: "a", name: "华东区续约", note: "季度复盘", due: null };
const LABELS: DataTableLabels = { search: "检索", reset: "重置", filter: "筛选", sortAsc: "升序", sortDesc: "降序", empty: "暂无数据", pageSize: "条/页" };

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function reset() {
  await view?.unmount();
  view = null;
}

function wrap(node: ReactNode, defaults?: TableDefaults): ReactNode {
  return defaults ? <TableDefaultsProvider {...defaults}>{node}</TableDefaultsProvider> : node;
}

async function clampLines(defaults?: TableDefaults, options?: WithEllipsisOptions) {
  const column = withEllipsis<Row>({ title: "备注", dataIndex: "note" }, 240, options);
  view = await mount(<>{wrap(column.render?.(ROW.note, ROW, 0) as ReactNode, defaults)}</>);
  return view.host.querySelector("[data-part='clamp-cell']")?.getAttribute("data-lines");
}

async function emptyText(defaults?: TableDefaults, fallback?: string) {
  const column = dateColumn<Row>({ title: "到期", key: "due" }, { pick: (row) => row.due, fallback });
  view = await mount(<>{wrap(column.render?.(null, ROW, 0) as ReactNode, defaults)}</>);
  return view.host.querySelector("[data-part='cell-empty']")?.textContent;
}

const CARD_COLUMNS: MobileColumn<Row>[] = [
  { title: "名称", dataIndex: "name", key: "name" },
  { title: "备注", dataIndex: "note", key: "note" },
  dateColumn<Row>({ title: "到期", key: "due" }, { pick: (row) => row.due }),
];

async function cardTerms(node: (cards: ReactNode) => ReactNode, hideEmptyFields?: boolean) {
  const cards = <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={CARD_COLUMNS} rows={[ROW]} hideEmptyFields={hideEmptyFields} />;
  view = await mount(<>{node(cards)}</>);
  return Array.from(view.host.querySelectorAll("[data-test-id='list-cards-card'] dt"), (dt) => dt.textContent ?? "");
}

describe("TableDefaultsProvider", () => {
  it("没挂 Provider 时保持库内缺省:1 行 / 「—」/ 卡片隐藏空字段", async () => {
    expect(await clampLines()).toBe("1");
    await reset();
    expect(await emptyText()).toBe("—");
    await reset();
    expect(await cardTerms((cards) => cards)).toEqual(["备注"]);
  });

  it("ellipsisLines 改变未显式传 lines 的列,显式 lines 仍然优先", async () => {
    expect(await clampLines({ ellipsisLines: 2 })).toBe("2");
    await reset();
    expect(await clampLines({ ellipsisLines: 2 }, { lines: 1 })).toBe("1");
  });

  it("emptyPlaceholder 改变预设列占位,列上的 fallback 仍然优先", async () => {
    expect(await emptyText({ emptyPlaceholder: "-" })).toBe("-");
    await reset();
    expect(await emptyText({ emptyPlaceholder: "-" }, "未填")).toBe("未填");
  });

  it("配置的占位在卡片上仍按占位隐藏", async () => {
    expect(await cardTerms((cards) => wrap(cards, { emptyPlaceholder: "-" }))).toEqual(["备注"]);
  });

  it("hideEmptyFields 改变卡片缺省,表格属性仍然优先", async () => {
    expect(await cardTerms((cards) => wrap(cards, { hideEmptyFields: false }))).toEqual(["备注", "到期"]);
    await reset();
    expect(await cardTerms((cards) => wrap(cards, { hideEmptyFields: false }), true)).toEqual(["备注"]);
  });

  it("嵌套时逐键合并,内层没给的键沿用外层", async () => {
    const column = withEllipsis<Row>({ title: "备注", dataIndex: "note" }, 240);
    view = await mount(
      <TableDefaultsProvider ellipsisLines={2}>
        <TableDefaultsProvider hideEmptyFields={false}>{column.render?.(ROW.note, ROW, 0) as ReactNode}</TableDefaultsProvider>
      </TableDefaultsProvider>,
    );
    expect(view.host.querySelector("[data-part='clamp-cell']")?.getAttribute("data-lines")).toBe("2");
  });

  it("EasyUIProvider tableDefaults 挂上这一层,不给则不挂", async () => {
    const column = withEllipsis<Row>({ title: "备注", dataIndex: "note" }, 240);
    const cell = () => column.render?.(ROW.note, ROW, 0) as ReactNode;
    view = await mount(<EasyUIProvider tableDefaults={{ ellipsisLines: 2 }}>{cell()}</EasyUIProvider>);
    expect(view.host.querySelector("[data-part='clamp-cell']")?.getAttribute("data-lines")).toBe("2");
    await reset();
    view = await mount(
      <TableDefaultsProvider ellipsisLines={2}>
        <EasyUIProvider locale="en">{cell()}</EasyUIProvider>
      </TableDefaultsProvider>,
    );
    expect(view.host.querySelector("[data-part='clamp-cell']")?.getAttribute("data-lines")).toBe("2");
  });
});
