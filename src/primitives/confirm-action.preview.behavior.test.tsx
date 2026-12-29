// @vitest-environment happy-dom
/**
 * 用户风险:写入外部系统(ERP)的确认框只写一句「确认写入 ERP」、按钮却叫「生成草稿」,用户看不到要写什么就点了。
 * 这里钉住:`preview` 摘要在独立滚动区(有读屏名、可聚焦)、在说明之后后果之前,有摘要时缺省 lg,
 * 确认按钮写动作本身;`ConfirmFacts` 是要素网格,`ConfirmLines` 数值列右对齐、合计行首列写「合计」。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ConfirmAction, ConfirmFacts, ConfirmLines } from "./confirm-action";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function q<T extends Element = HTMLElement>(selector: string): T {
  const node = document.body.querySelector<T>(selector);
  if (!node) throw new Error(`缺少节点 ${selector}`);
  return node;
}

interface Line {
  id: string;
  model: string;
  qty: string;
  amount: string;
}

const LINES: Line[] = [
  { id: "1", model: "示例商品 A", qty: "10 件", amount: "¥1,000.00" },
  { id: "2", model: "示例商品 B", qty: "20 件", amount: "¥4,000.00" },
];

const COLUMNS = [
  { key: "model", title: "客户型号", render: (row: Line) => row.model },
  { key: "qty", title: "数量", numeric: true, render: (row: Line) => row.qty },
  { key: "amount", title: "价税合计", numeric: true, render: (row: Line) => row.amount },
];

function preview() {
  return (
    <>
      <ConfirmFacts
        testId="facts"
        items={[
          { key: "type", label: "单据", value: "销售订单" },
          { key: "customer", label: "客户", value: "示例客户" },
          { key: "date", label: "日期", value: "2026-11-24" },
        ]}
      />
      <ConfirmLines<Line> testId="lines" aria-label="明细" columns={COLUMNS} rows={LINES} rowKey={(row) => row.id} totals={{ qty: "30 件", amount: "¥5,000.00" }} />
    </>
  );
}

describe("ConfirmAction preview", () => {
  it("renders the summary in its own labelled, focusable scroll region between description and consequences; lg by default", async () => {
    const onConfirm = vi.fn();
    view = await mount(
      <ConfirmAction
        open
        onClose={() => undefined}
        title="写入 ERP 销售订单"
        description="合同未回传双签"
        preview={preview()}
        consequences={["写入后在 ERP 生成销售订单并审核"]}
        labels={{ confirm: "写入 ERP" }}
        tone="primary"
        onConfirm={onConfirm}
        testId="write"
      />,
    );
    const region = q("[data-part='confirm-preview']");
    expect(region.getAttribute("role")).toBe("region");
    expect(region.getAttribute("aria-label")).toBe("确认内容");
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.getAttribute("data-test-id")).toBe("write-preview");
    expect(region.className).toContain("overflow-y-auto");
    expect(region.className).toContain("max-h-");
    const body = q("[data-part='confirm-action']");
    const parts = Array.from(body.children).map((node) => node.getAttribute("data-part"));
    expect(parts).toEqual(["confirm-description", "confirm-preview", "confirm-consequences"]);
    expect(q("[role='dialog']").className).toContain("max-w-3xl");
    const submit = q<HTMLButtonElement>("[data-test-id='write-actions-submit']");
    expect(submit.textContent?.trim()).toBe("写入 ERP");
    await click(submit);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("an explicit size wins over the preview default; English region label", async () => {
    view = await mount(<ConfirmAction open onClose={() => undefined} title="Write" preview={<p>x</p>} size="xl" locale="en" onConfirm={() => undefined} />);
    expect(q("[role='dialog']").className).toContain("max-w-5xl");
    expect(q("[data-part='confirm-preview']").getAttribute("aria-label")).toBe("Summary");
  });

  it("without preview the dialog stays sm and renders no region", async () => {
    view = await mount(<ConfirmAction open onClose={() => undefined} title="删除" onConfirm={() => undefined} />);
    expect(q("[role='dialog']").className).toContain("max-w-md");
    expect(document.body.querySelector("[data-part='confirm-preview']")).toBeNull();
  });
});

describe("ConfirmFacts / ConfirmLines", () => {
  it("ConfirmFacts is a 3-column FactGrid by default", async () => {
    view = await mount(<ConfirmFacts testId="facts" items={[{ key: "customer", label: "客户", value: "示例客户" }]} />);
    const grid = q("[data-part='confirm-facts'] [data-part='fact-grid']");
    expect(grid.getAttribute("data-columns")).toBe("3");
    expect(q("[data-test-id='facts-item-customer']").textContent).toContain("示例客户");
  });

  it("ConfirmLines: numeric columns right-aligned and nowrap, text columns keep a CJK min width, totals row labelled", async () => {
    view = await mount(<ConfirmLines<Line> testId="lines" columns={COLUMNS} rows={LINES} rowKey={(row) => row.id} totals={{ qty: "30 件", amount: "¥5,000.00" }} />);
    const root = q("[data-test-id='lines']");
    expect(root.getAttribute("data-part")).toBe("confirm-lines");
    expect(root.className).toContain("overflow-x-auto");
    const headers = Array.from(root.querySelectorAll("thead th"));
    expect(headers.map((th) => th.textContent)).toEqual(["客户型号", "数量", "价税合计"]);
    expect(headers[1]!.className).toContain("text-right");
    const row = q("[data-test-id='lines-row-2']");
    const cells = row.querySelectorAll("td");
    expect(cells[0]!.className).toContain("min-w-[4em]");
    expect(cells[1]!.className).toContain("text-right");
    expect(cells[1]!.className).toContain("tabular-nums");
    expect(cells[2]!.className).toContain("whitespace-nowrap");
    const total = q("[data-test-id='lines-total']");
    expect(total.querySelector("th")?.textContent).toBe("合计");
    expect(total.querySelector("th")?.getAttribute("scope")).toBe("row");
    expect(Array.from(total.querySelectorAll("td")).map((td) => td.textContent)).toEqual(["30 件", "¥5,000.00"]);
  });

  it("ConfirmLines without totals has no footer; English total label", async () => {
    view = await mount(<ConfirmLines<Line> columns={COLUMNS} rows={LINES} rowKey={(row) => row.id} />);
    expect(document.body.querySelector("tfoot")).toBeNull();
    await view.unmount();
    view = await mount(<ConfirmLines<Line> locale="en" columns={COLUMNS} rows={LINES} rowKey={(row) => row.id} totals={{ amount: "¥1" }} />);
    expect(q("[data-part='confirm-lines-total'] th").textContent).toBe("Total");
  });
});
