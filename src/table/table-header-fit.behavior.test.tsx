// @vitest-environment happy-dom
/**
 * User risk: 列表页表头标题被预设窄列宽或宿主显式小 width 截断(「钉钉状态」→「钉钉状」)、
 * 排序/筛选/检索图标压在表头文字上,或表体多段内容(编码 + 名称、长单号)溢出遮挡右邻列;
 * 用户主动拖窄列宽时则应允许缩到列类型下限并出省略号 + title 悬浮提示。
 */
import { Form } from "antd";
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInputNumber } from "../antd/field-adapter-number";
import { FormField } from "../antd/form-field";
import { hoverCell } from "./cell-overflow-test-support";
import { ClientTable } from "./client-table";
import { defineStatusMap } from "../primitives/status-badge";
import { COLUMN_WIDTH, dateColumn, metricColumn, statusColumn, tagColumnWidth } from "./column-presets";
import { headerMinWidthOf, minWidthOf, resizeFloorOf } from "./column-state";
import { DataTable } from "./data-table";
import { dateRangeColumn } from "./date-range-column";
import { EditableTable } from "./editable-table";
import type { EditableColumn } from "./editable-table-types";
import { clientSearchColumn, filterColumn, searchColumn, sortColumn } from "./table-columns";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  code: string;
  name: string;
  status: string;
  day: string;
  rate: number;
}

const ROWS: Row[] = [
  { id: "1", code: "FH-202610-0008", name: "上海示例国际货运代理有限公司", status: "active", day: "2026-10-27", rate: 0.95 },
];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function stubQuery(): TableQuery {
  const state = parseTableQuery("", { keys: ["q", "status", "from", "to"] });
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

describe("headerMinWidthOf and column presets / decorators", () => {
  it("computes header minimum width from CJK/ASCII title units + padding + icon slots", () => {
    expect(headerMinWidthOf({ title: "" })).toBe(0);
    // 4 个汉字 = 8 units → 8 * 7 = 56px(14px 半粗汉字实测 14px)+ 20px 内边距 = 76px
    const plain = headerMinWidthOf({ title: "钉钉状态" });
    expect(plain).toBe(76);
    // 加上排序(12 + 4)+ 筛选(20 + 4)
    const decorated = headerMinWidthOf({ title: "钉钉状态", sorter: true, filters: [{ text: "正常", value: "ok" }] });
    expect(decorated).toBe(76 + 16 + 24);
  });

  it("keeps preset width when short header fits, and raises width when header + icons need more", () => {
    const query = stubQuery();
    const shortStatus = statusColumn<Row>({ title: "状态", key: "status" }, { pick: (r) => r.status, labels: { active: "正常" } });
    expect(shortStatus.width).toBe(COLUMN_WIDTH.status);

    const longDecorated = sortColumn(
      filterColumn(
        statusColumn<Row>({ title: "钉钉审批流转状态", key: "status" }, { pick: (r) => r.status, labels: { active: "正常" } }),
        { param: "status", query: query.query, options: [{ text: "正常", value: "active" }] },
      ),
      "status",
      query.query,
    );
    expect(longDecorated.width).toBeGreaterThan(COLUMN_WIDTH.status);
    expect(longDecorated.width).toBe(headerMinWidthOf(longDecorated));

    const dateRange = dateRangeColumn<Row>(
      dateColumn<Row>({ title: "预计最晚交货结算日期", key: "day" }, { pick: (r) => r.day }),
      { fromKey: "from", toKey: "to", table: query },
    );
    expect(dateRange.width).toBeGreaterThan(COLUMN_WIDTH.date);
    expect(dateRange.width).toBe(headerMinWidthOf(dateRange));

    const metric = metricColumn<Row>({ title: "历史综合准时交付达成率", key: "rate" }, { pick: (r) => r.rate });
    expect(metric.width).toBeGreaterThan(COLUMN_WIDTH.percent);
  });
});

describe("DataTable and ClientTable header fit and user resize", () => {
  it("raises explicit narrow width to fit header + icons by default, and titles body cells only when truncated", async () => {
    const query = stubQuery();
    const columns = [
      searchColumn<Row>(
        {
          title: "关联外贸发货单号",
          key: "code",
          width: 60,
          render: (_v, row) => (
            <div>
              <span>{row.code}</span>
              <span>{row.name}</span>
            </div>
          ),
        },
        { param: "q", query: query.query },
      ),
      { title: "单据调整待处理状态说明", dataIndex: "status", key: "status" },
    ];
    view = await mount(
      <DataTable<Row>
        testId="dt"
        rowKey="id"
        columns={columns}
        page={{ items: ROWS, page: 1, pageSize: 20, total: 1 }}
        query={query}
      />,
    );
    const cols = view.host.querySelectorAll("colgroup col");
    const firstWidth = Number.parseInt((cols[0] as HTMLElement)?.style.width ?? "0", 10);
    expect(firstWidth).toBeGreaterThanOrEqual(headerMinWidthOf(columns[0]!));

    const bodyCells = Array.from(view.host.querySelectorAll<HTMLElement>("tbody tr.ant-table-row td"));
    expect(bodyCells[0]?.hasAttribute("title")).toBe(false);
    const wrapper = bodyCells[0]!.firstElementChild as HTMLElement;
    wrapper.style.overflowX = "hidden";
    Object.defineProperty(wrapper, "clientWidth", { configurable: true, value: 60 });
    Object.defineProperty(wrapper, "scrollWidth", { configurable: true, value: 320 });
    await hoverCell(bodyCells[0]!);
    expect(bodyCells[0]?.getAttribute("title")).toBe("FH-202610-0008上海示例国际货运代理有限公司");
    await hoverCell(bodyCells[1]!);
    expect(bodyCells[1]?.hasAttribute("title")).toBe(false);
  });

  it("allows user column resize narrower than a long header down to resizeFloorOf, adding title + data-header-resized", async () => {
    const col = clientSearchColumn<Row>(
      { title: "内部往来单位关联客户编码名称", dataIndex: "name", key: "name", width: 100, resizable: true },
      { param: "q", value: "" },
    );
    expect(resizeFloorOf(col)).toBe(64);
    expect(minWidthOf(col)).toBeGreaterThan(180);

    view = await mount(<ClientTable<Row> testId="ct" rowKey="id" mobile="table" columns={[col]} rows={ROWS} />);
    const handle = byTestId(view.host, "ct-col-resize-q");
    const defaultWidth = Number(handle.getAttribute("aria-valuenow"));
    // 唯一一列既是首列也是末列:按表格边距算表头需求。
    expect(defaultWidth).toBe(minWidthOf(col, true));
    expect(handle.getAttribute("aria-valuemin")).toBe("64");

    const th = handle.closest("th")!;
    expect(th.getAttribute("data-header-resized")).toBeNull();

    // 用户按 Shift+ArrowLeft 四次(-256px)主动把列拖窄到 64px 下限:
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", shiftKey: true, bubbles: true }));
      });
    }

    expect(handle.getAttribute("aria-valuenow")).toBe("64");
    expect(th.getAttribute("data-header-resized")).toBe("true");
    expect(th.getAttribute("title")).toBe("内部往来单位关联客户编码名称");
    expect(th.querySelector("[data-part='header-title']")).not.toBeNull();
  });
});

interface LineItem {
  code: string;
  qty: number;
}

function EditableHarness({ columns }: { columns: ReadonlyArray<EditableColumn<LineItem>> }) {
  const [form] = Form.useForm<{ lines: LineItem[] }>();
  return (
    <Form form={form} initialValues={{ lines: [{ code: "MAT-2026-000998877", qty: 5 }] }}>
      <EditableTable<LineItem> testId="et" name="lines" mobile="table" columns={columns} newRow={() => ({ code: "", qty: 1 })} />
    </Form>
  );
}

describe("状态 / 标签列按内容定宽(COLUMN_WIDTH.tag、tagColumnWidth、statusColumn width: \"fit\")", () => {
  const STAGE = defineStatusMap({
    to_sign: { label: "待签收", tone: "warning" },
    to_invoice: { label: "待开票", tone: "warning" },
    to_collect: { label: "待回款", tone: "progress" },
    settled: { label: "已结清", tone: "none" },
  });

  it("tagColumnWidth:最宽徽标(12px 字 + 14px 外框)+ 单元格内边距 20,取到 4px 栅格;空文案回落 COLUMN_WIDTH.tag", () => {
    // 3 个汉字:6 units × 6 = 36 + 14 + 20 = 70 → 72(= COLUMN_WIDTH.tag)。
    expect(tagColumnWidth(["待签收", "待开票"])).toBe(72);
    expect(COLUMN_WIDTH.tag).toBe(72);
    // 4 个汉字:48 + 14 + 20 = 82 → 84;5 个汉字:60 + 34 = 94 → 96;都比通用状态列窄。
    expect(tagColumnWidth(["审批通过"])).toBe(84);
    expect(tagColumnWidth(["等待财务复核"])).toBeGreaterThan(COLUMN_WIDTH.status);
    expect(tagColumnWidth(["部分已回款"])).toBe(96);
    // 拉丁字母按 1 unit:Paid = 4 × 6 + 34 = 58 → 60。
    expect(tagColumnWidth(["Paid"])).toBe(60);
    // 正常态是 14px 正文纯文字,没有徽标外框:4 个汉字 = 8 × 7 + 20 = 76。
    expect(tagColumnWidth([], { plain: ["正常营业"] })).toBe(76);
    expect(tagColumnWidth(["草稿"], { plain: ["正常营业"] })).toBe(76);
    expect(tagColumnWidth([])).toBe(COLUMN_WIDTH.tag);
  });

  it("statusColumn width: \"fit\" 按 map 的全部文案定宽(正常态按纯文字),比通用 104 窄;缺省与数字宽度不变", () => {
    const fit = statusColumn<Row>({ title: "进度", key: "status" }, { pick: (r) => r.status, map: STAGE, width: "fit" });
    // 徽标「待签收」70 → 72;纯文字「已结清」6 × 7 + 20 = 62;取宽者。
    expect(fit.width).toBe(72);
    expect(fit.width).toBeLessThan(COLUMN_WIDTH.status);
    expect(fit.kind).toBe("status");
    const byLabels = statusColumn<Row>({ title: "状态", key: "status" }, { pick: (r) => r.status, labels: { a: "审批通过", b: "草稿" }, width: "fit" });
    expect(byLabels.width).toBe(84);
    // COLUMN_WIDTH.status 没有全局收窄:缺省仍是 104;数字宽度照旧原样使用。
    expect(COLUMN_WIDTH.status).toBe(104);
    expect(statusColumn<Row>({ title: "进度", key: "status" }, { pick: (r) => r.status, map: STAGE }).width).toBe(104);
    expect(statusColumn<Row>({ title: "进度", key: "status" }, { pick: (r) => r.status, map: STAGE, width: COLUMN_WIDTH.tag }).width).toBe(72);
  });

  it("按内容定宽永远不小于表头需求:长标题、排序 + 筛选图标槽都会把列抬宽", () => {
    const query = stubQuery();
    const longTitle = statusColumn<Row>({ title: "钉钉审批流转状态", key: "status" }, { pick: (r) => r.status, map: STAGE, width: "fit" });
    expect(longTitle.width).toBe(headerMinWidthOf({ title: "钉钉审批流转状态" }));
    expect(longTitle.width).toBeGreaterThan(72);
    const decorated = sortColumn(
      filterColumn(statusColumn<Row>({ title: "进度", key: "status" }, { pick: (r) => r.status, map: STAGE, width: "fit" }), {
        param: "status",
        query: query.query,
        options: [{ text: "待签收", value: "to_sign" }],
      }),
      "status",
      query.query,
    );
    // 「进度」28 + 20 + 排序 16 + 筛选 24 = 88 > 72。
    expect(decorated.width).toBe(88);
    expect(decorated.width).toBe(headerMinWidthOf(decorated));
  });
});

describe("EditableTable header fit and read-only cell clipping", () => {
  it("raises preset width for long required headers and wraps read-only cell text with ellipsis (title only on truncation)", async () => {
    const columns: EditableColumn<LineItem>[] = [
      { key: "code", title: "关联物料编码与规格", kind: "code" },
      {
        key: "qty",
        title: "本次建议实发申请数量",
        kind: "quantity",
        required: true,
        editor: (fieldPath) => (
          <FormField name={fieldPath} label="数量">
            <FieldInputNumber testId="qty-input" />
          </FormField>
        ),
      },
    ];
    view = await mount(<EditableHarness columns={columns} />);
    const cols = view.host.querySelectorAll("colgroup col");
    const qtyWidth = Number.parseInt((cols[1] as HTMLElement)?.style.width ?? "0", 10);
    expect(qtyWidth).toBeGreaterThan(104);
    expect(qtyWidth).toBe(headerMinWidthOf({ title: "本次建议实发申请数量", required: true }));

    const readOnlySpan = view.host.querySelector("[data-test-id='et-row-0-cell-code'] [data-part='cell-text']");
    expect(readOnlySpan).not.toBeNull();
    expect(readOnlySpan?.hasAttribute("title")).toBe(false);
    expect(readOnlySpan?.className).toContain("text-ellipsis");
  });
});
