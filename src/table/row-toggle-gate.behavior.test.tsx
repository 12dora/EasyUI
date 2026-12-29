// @vitest-environment happy-dom
/**
 * User risk: `toggleOnRowClick` gives every expandable row a hand cursor; when the row has no toggle button to press
 * (antd's own icon on DensityTable, `showExpandColumn: false`, a host-drawn `expandIcon`) the click did nothing,
 * so the table advertised an action it could not perform. Pinned here: DensityTable toggles through antd's own button,
 * and rows without a pressable toggle get neither the cursor nor the click.
 */
import { afterEach, describe, expect, it } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DensityTable } from "./density-table";
import type { TableExpandable } from "./table-expandable";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [
  { id: "a", name: "华东集团" },
  { id: "c", name: "独立客户" },
];

let view: MountedView | null = null;
let expanded: [boolean, string][] = [];

afterEach(async () => {
  await view?.unmount();
  view = null;
  expanded = [];
});

async function renderDensity(extra: Partial<TableExpandable<Row>> = {}) {
  view = await mount(
    <DensityTable<Row>
      rowKey="id"
      columns={[{ title: "客户", dataIndex: "name", key: "name" }]}
      dataSource={ROWS}
      pagination={false}
      expandable={{
        expandedRowRender: (row) => <span>{row.name} 明细</span>,
        rowExpandable: (row) => row.id === "a",
        onExpand: (open, row) => expanded.push([open, row.id]),
        toggleOnRowClick: true,
        ...extra,
      }}
    />,
  );
}

function rowOf(key: string): HTMLElement {
  const row = view!.host.querySelector<HTMLElement>(`tr[data-row-key='${key}']`);
  if (!row) throw new Error(`Missing row ${key}`);
  return row;
}

describe("toggleOnRowClick gate", () => {
  it("DensityTable (antd's own expand icon): clicking an expandable row toggles it; the non-expandable row does nothing", async () => {
    await renderDensity();
    expect(rowOf("a").className).toContain("cursor-pointer");
    expect(rowOf("c").className).not.toContain("cursor-pointer");
    await click(rowOf("a").querySelector("td:last-child")!);
    await click(rowOf("c").querySelector("td:last-child")!);
    expect(expanded).toEqual([[true, "a"]]);
  });

  it("showExpandColumn: false → no toggle button, so no cursor and no row toggle", async () => {
    await renderDensity({ showExpandColumn: false });
    expect(rowOf("a").className).not.toContain("cursor-pointer");
    await click(rowOf("a").querySelector("td")!);
    expect(expanded).toEqual([]);
  });

  it("a host-drawn expandIcon → no cursor and no row toggle", async () => {
    await renderDensity({ expandIcon: ({ record, onExpand }) => <button type="button" data-test-id={`own-${record.id}`} onClick={(event) => onExpand(record, event)} /> });
    expect(rowOf("a").className).not.toContain("cursor-pointer");
    await click(rowOf("a").querySelector("td:last-child")!);
    expect(expanded).toEqual([]);
  });
});
