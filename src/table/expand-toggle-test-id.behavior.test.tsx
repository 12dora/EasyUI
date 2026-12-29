// @vitest-environment happy-dom
/**
 * 用户风险:EasyUI 展开箭头没有按行的 testId,测试只能经行容器
 * `[data-test-id=行] [data-part="expand-toggle"]` 去找,行结构一变就全断。这里钉住:
 * `expandToggleTestId` 在 `ClientTable` / `DataTable` / `DensityTable` 上把按行 testId 交给 `TableExpandIcon`
 * —— 默认箭头(inline / column 版式、明细行数据格)与 EasyUI 箭头都带上,叶子行占位同样带上;
 * 手机卡片的展开开关同样带上;宿主自定义 `expandIcon` 不受影响;不给时箭头上没有 testId(与旧版一致)。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PHONE_MEDIA_QUERY } from "../primitives/use-media-query";
import { ClientTable, type ClientTableBaseProps } from "./client-table";
import { DataTable } from "./data-table";
import { withDefaultExpandIcon, withExpandToggleTestId } from "./data-table-expand";
import { DensityTable } from "./density-table";
import * as tableEntry from "./index";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  children?: Row[];
}

const ROWS: Row[] = [
  { id: "g", name: "华东集团", children: [{ id: "g1", name: "华东一厂" }] },
  { id: "c", name: "独立客户" },
];

const COLUMNS: ColumnsType<Row> = [
  { title: "客户", dataIndex: "name", key: "name" },
  { title: "编号", dataIndex: "id", key: "id" },
];

const testIdOf = (row: Row) => `toggle-${row.id}`;

let view: MountedView | null = null;

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

/** 只让手机断点命中(卡片形态);antd 的 min-width 断点一律不命中。 */
function installPhone(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: query === PHONE_MEDIA_QUERY,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

function stubQuery(): TableQuery {
  const state = parseTableQuery("", { keys: [] });
  const noop = () => undefined;
  return {
    query: state,
    filtered: false,
    listParams: tableListParams(state),
    apply: noop,
    setSearch: noop,
    setFilter: noop,
    setSort: noop,
    setPage: noop,
    setPageSize: noop,
    reset: noop,
    toListParams: () => tableListParams(state),
  };
}

function byId(id: string): HTMLElement | null {
  return view!.host.querySelector<HTMLElement>(`[data-test-id='${id}']`);
}

async function renderClientTable(overrides: Partial<ClientTableBaseProps<Row>> = {}) {
  view = await mount(<ClientTable<Row> testId="list" rowKey="id" columns={COLUMNS} rows={ROWS} expandable={{ expandedRowKeys: ["g"] }} {...overrides} />);
}

describe("expandToggleTestId — ClientTable", () => {
  it("puts the per-row testId on the default arrow and the leaf placeholder (inline)", async () => {
    await renderClientTable({ expandToggleTestId: testIdOf });
    expect(byId("toggle-g")?.getAttribute("data-part")).toBe("expand-toggle");
    expect(byId("toggle-g")?.closest("tr")?.getAttribute("data-row-key")).toBe("g");
    expect(byId("toggle-g1")?.getAttribute("data-part")).toBe("expand-placeholder");
    expect(byId("toggle-c")?.getAttribute("data-part")).toBe("expand-placeholder");
  });

  it("keeps it in the column layout", async () => {
    await renderClientTable({ expandToggleTestId: testIdOf, expandPlacement: "column" });
    const toggle = byId("toggle-g");
    expect(toggle?.getAttribute("data-part")).toBe("expand-toggle");
    expect(toggle?.closest("td")?.getAttribute("data-part")).toBe("expand-column");
  });

  it("keeps it on detail-row arrows drawn into the data cell", async () => {
    await renderClientTable({
      rows: ROWS.map(({ id, name }) => ({ id, name })),
      expandToggleTestId: testIdOf,
      expandable: { expandedRowRender: (row) => `明细 ${row.name}` },
    });
    expect(byId("toggle-g")?.getAttribute("data-part")).toBe("expand-toggle");
    expect(byId("toggle-c")?.getAttribute("data-part")).toBe("expand-toggle");
  });

  it("adds no testId when not given, and leaves a host expandIcon alone", async () => {
    await renderClientTable();
    const plain = view!.host.querySelector("tr[data-row-key='g'] [data-part='expand-toggle']");
    expect(plain?.hasAttribute("data-test-id")).toBe(false);
    await view!.unmount();
    await renderClientTable({
      expandToggleTestId: testIdOf,
      expandable: { expandedRowKeys: [], expandIcon: () => <button type="button" data-part="host-toggle" /> },
    });
    expect(view!.host.querySelector("[data-part='host-toggle']")).not.toBeNull();
    expect(byId("toggle-g")).toBeNull();
  });
});

describe("expandToggleTestId — DataTable", () => {
  it("puts the per-row testId on the default arrow", async () => {
    view = await mount(
      <DataTable<Row>
        testId="list"
        rowKey="id"
        columns={COLUMNS}
        page={{ items: ROWS, page: 1, pageSize: 20, total: ROWS.length }}
        query={stubQuery()}
        expandable={{ expandedRowKeys: ["g"] }}
        expandToggleTestId={testIdOf}
      />,
    );
    expect(byId("toggle-g")?.getAttribute("data-part")).toBe("expand-toggle");
    expect(byId("toggle-g")?.getAttribute("aria-expanded")).toBe("true");
  });
});

function EasyIconDensity() {
  const expandable = withDefaultExpandIcon<Row>({ rowExpandable: (row) => Boolean(row.children) }, undefined, ROWS);
  return (
    <DensityTable<Row>
      testId="density"
      rowKey="id"
      columns={COLUMNS}
      dataSource={ROWS}
      pagination={false}
      expandable={expandable}
      expandToggleTestId={testIdOf}
    />
  );
}

describe("expandToggleTestId — phone cards", () => {
  it("tags the ClientTable card toggle per row", async () => {
    installPhone();
    await renderClientTable({ expandToggleTestId: testIdOf });
    const toggle = byId("toggle-g");
    expect(toggle?.getAttribute("data-part")).toBe("expand-toggle");
    expect(toggle?.closest("[data-test-id='list-cards-card']")?.getAttribute("data-row-key")).toBe("g");
  });

  it("tags the DataTable card toggle per row", async () => {
    installPhone();
    view = await mount(
      <DataTable<Row>
        testId="list"
        rowKey="id"
        columns={COLUMNS}
        page={{ items: ROWS, page: 1, pageSize: 20, total: ROWS.length }}
        query={stubQuery()}
        expandable={{ expandedRowKeys: [] }}
        expandToggleTestId={testIdOf}
      />,
    );
    expect(byId("toggle-g")?.closest("[data-test-id='list-cards-card']")?.getAttribute("data-row-key")).toBe("g");
  });
});

describe("expandToggleTestId — DensityTable / EasyUI icon", () => {
  it("tags the EasyUI arrow per row", async () => {
    view = await mount(<EasyIconDensity />);
    expect(byId("toggle-g")?.getAttribute("data-part")).toBe("expand-toggle");
    expect(byId("toggle-c")?.getAttribute("data-part")).toBe("expand-placeholder");
  });

  it("leaves antd's own arrow (no EasyUI icon) untouched", async () => {
    view = await mount(<DensityTable<Row> rowKey="id" columns={COLUMNS} dataSource={ROWS} pagination={false} expandToggleTestId={testIdOf} />);
    expect(byId("toggle-g")).toBeNull();
  });
});

describe("withExpandToggleTestId", () => {
  it("returns the config unchanged without a function or an EasyUI icon", () => {
    const config = { expandIcon: () => null };
    expect(withExpandToggleTestId(config, testIdOf)).toBe(config);
    expect(withExpandToggleTestId(undefined, testIdOf)).toBeUndefined();
    expect(withExpandToggleTestId(config, undefined)).toBe(config);
  });

  it("is exported from the ./table entry", () => {
    expect(typeof tableEntry.withExpandToggleTestId).toBe("function");
  });
});
