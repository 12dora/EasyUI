// @vitest-environment happy-dom
/**
 * User risk: hosts rebuild the `actions` object on every render. If the table
 * rebuilt its columns each time, antd would treat them as new columns and close
 * an open header filter mid-typing. The column must stay put while its static
 * fields are unchanged, yet clicking an action must still run the latest handler.
 */
import type { ColumnsType } from "antd/es/table";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DataTable } from "./data-table";
import { useActionsColumns, type DataTableActions } from "./data-table-actions";
import { parseTableQuery, tableListParams, type Page, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const COLUMNS: ColumnsType<Row> = [{ title: "Name", dataIndex: "name", key: "name" }];
const PAGE: Page<Row> = { items: [{ id: "r1", name: "Safety" }], page: 1, pageSize: 20, total: 1 };

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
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

const seen: ColumnsType<Row>[] = [];
function Probe({ actions }: { actions?: DataTableActions<Row> }) {
  seen.push(useActionsColumns(COLUMNS, actions));
  return null;
}

function actionsOf(title: string): DataTableActions<Row> {
  return { title, width: 96, testId: "row-actions", items: (row) => [{ key: "open", label: row.name }] };
}

describe("DataTable actions column identity", () => {
  it("keeps the columns array across a new-but-equivalent actions object", async () => {
    seen.length = 0;
    view = await mount(<Probe actions={actionsOf("Actions")} />);
    await view.rerender(<Probe actions={actionsOf("Actions")} />);
    expect(seen).toHaveLength(2);
    expect(seen[1]).toBe(seen[0]);
    expect(seen[1][1]).toBe(seen[0][1]);
  });

  it("rebuilds when a static field changes, and drops the column when actions go away", async () => {
    seen.length = 0;
    view = await mount(<Probe actions={actionsOf("Actions")} />);
    await view.rerender(<Probe actions={actionsOf("Ops")} />);
    expect(seen[1]).not.toBe(seen[0]);
    expect(seen[1][1].title).toBe("Ops");
    await view.rerender(<Probe />);
    expect(seen[2]).toBe(COLUMNS);
  });

  it("runs the latest items closure after a parent state change", async () => {
    const clicks: number[] = [];
    const query = stubQuery();
    function Host() {
      const [count, setCount] = useState(0);
      return (
        <>
          <button type="button" data-test-id="bump" onClick={() => setCount((n) => n + 1)} />
          <DataTable<Row>
            testId="t"
            rowKey="id"
            columns={COLUMNS}
            page={PAGE}
            query={query}
            mobile="table"
            actions={{
              title: "Actions",
              items: () => [{ key: "go", label: "go", testId: "act", onSelect: () => clicks.push(count) }],
            }}
          />
        </>
      );
    }
    view = await mount(<Host />);
    await click(view.host.querySelector('[data-test-id="bump"]')!);
    await click(view.host.querySelector('[data-test-id="bump"]')!);
    const buttons = view.host.querySelectorAll<HTMLElement>('[data-test-id="act"]');
    await click(buttons[buttons.length - 1]);
    expect(clicks).toEqual([2]);
  });
});
