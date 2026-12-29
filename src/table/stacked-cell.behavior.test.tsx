// @vitest-environment happy-dom
/**
 * 用户风险:列表一格里「客户名 + 单号 · 说明」的说明很长时,把这一列撑得很宽,相邻的产品列被挤成一两个字一行,
 * 数量列被卡片边裁掉。StackedCell 的次行不参与列宽(`contain: inline-size`),单行省略并给全文 `title`。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DensityTable } from "./density-table";
import { StackedCell } from "./stacked-cell";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const CAPTION = "批次 A · 规格 100 kg · 王小明审批中 12 天 · FH-202601-0006";

describe("StackedCell", () => {
  it("secondary line does not take part in the column width and ellipsizes with the full text as title", async () => {
    view = await mount(<StackedCell testId="c" primary="浙江示例" secondary={CAPTION} />);
    const secondary = byTestId(view.host, "c-secondary");
    expect(secondary.getAttribute("data-part")).toBe("stacked-cell-secondary");
    expect(secondary.className).toContain("[contain:inline-size]");
    expect(secondary.className).toContain("truncate");
    expect(secondary.getAttribute("title")).toBe(CAPTION);
    const primary = byTestId(view.host, "c-primary");
    expect(primary.className).toContain("truncate");
    expect(primary.className).not.toContain("contain");
    expect(primary.getAttribute("title")).toBe("浙江示例");
  });

  it("renders only the primary line when secondary is empty; explicit titles win for rich nodes", async () => {
    view = await mount(
      <StackedCell
        testId="c"
        primary={<b>浙江示例</b>}
        primaryTitle="浙江示例股份有限公司"
        secondary={<i>FH-202601-0006</i>}
        secondaryTitle="发货单 FH-202601-0006"
      />,
    );
    expect(byTestId(view.host, "c-primary").getAttribute("title")).toBe("浙江示例股份有限公司");
    expect(byTestId(view.host, "c-secondary").getAttribute("title")).toBe("发货单 FH-202601-0006");
    await view.unmount();
    view = await mount(<StackedCell testId="c" primary="浙江示例" secondary="" />);
    expect(view.host.querySelector("[data-part='stacked-cell-secondary']")).toBeNull();
  });

  it("works as a table cell inside a horizontally scrolling DensityTable", async () => {
    interface Row {
      id: string;
      name: string;
      caption: string;
    }
    const rows: Row[] = [{ id: "a", name: "浙江示例", caption: CAPTION }];
    const columns = [{ key: "customer", title: "客户", width: 160, render: (_: unknown, row: Row) => <StackedCell primary={row.name} secondary={row.caption} /> }];
    view = await mount(<DensityTable<Row> rowKey="id" columns={columns} dataSource={rows} pagination={false} />);
    const cell = view.host.querySelector<HTMLElement>("tr[data-row-key='a'] [data-part='stacked-cell']")!;
    expect(cell.textContent).toContain("浙江示例");
    expect(view.host.querySelector<HTMLElement>(".ant-table-content > table")!.style.width).toBe("max-content");
  });
});
