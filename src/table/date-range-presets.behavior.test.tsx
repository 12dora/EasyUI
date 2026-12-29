// @vitest-environment happy-dom
/**
 * User risk: 「本月」「上月」算错一天,列表就悄悄少了或多了一天的单据;按浏览器时区算日历日,
 * 跨零点的用户会看到前一天的区间。没配预设的宿主,表头 / 工具条必须与旧版一模一样。
 */
import type { ColumnsType, ColumnType } from "antd/es/table";
import type { FilterDropdownProps } from "antd/es/table/interface";
import type { Dayjs } from "dayjs";
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppClockProvider } from "../clock";
import { createAppClock, type AppClock } from "../clock-core";
import { DEFAULT_DATE_RANGE_PRESETS, FILTER_DATE_RANGE_PRESETS, datePresetItems, rangePickerPresetsOf } from "../date-presets";
import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { DataTableLabels } from "./data-table";
import {
  DATE_RANGE_LABELS_EN,
  DEFAULT_DATE_RANGE_LABELS,
  dateRangeColumn,
  dateRangeLabelsOf,
  type DateRangeColumnOptions,
} from "./date-range-column";
import { TableCards } from "./table-cards";
import { parseTableQuery, tableListParams, tableQueryOf, type TableQueryConfig } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type PresetProp = { label: string; value: [Dayjs, Dayjs] }[] | undefined;
const pickerProps = vi.hoisted(() => [] as Record<string, unknown>[]);

vi.mock("antd", async (importOriginal) => {
  const actual = await importOriginal<typeof import("antd")>();
  const Original = actual.DatePicker.RangePicker;
  const RangePicker = (props: Record<string, unknown>) => {
    pickerProps.push(props);
    return <Original {...(props as object)} />;
  };
  const DatePicker = Object.assign(
    (props: Record<string, unknown>) => <actual.DatePicker {...(props as object)} />,
    actual.DatePicker,
    { RangePicker },
  );
  return { ...actual, DatePicker };
});

interface Row {
  id: string;
  submittedAt: string;
}

const CONFIG: TableQueryConfig = {
  keys: ["submittedFrom", "submittedTo"],
  dateKeys: ["submittedFrom", "submittedTo"],
};
const COLUMN: ColumnType<Row> = { title: "提交时间", dataIndex: "submittedAt" };
const CLOCK = createAppClock({ fixedDate: "2026-10-17" });
const LABELS: DataTableLabels = {
  search: "检索",
  reset: "重置",
  filter: "筛选",
  sortAsc: "升序",
  sortDesc: "降序",
  empty: "暂无数据",
  pageSize: "条/页",
};

let view: MountedView | null = null;
let filters: Record<string, string[]>[] = [];

afterEach(async () => {
  await view?.unmount();
  view = null;
  filters = [];
  pickerProps.length = 0;
});

function columnOf(extra: Partial<DateRangeColumnOptions> = {}) {
  const state = parseTableQuery("", CONFIG);
  const table = tableQueryOf(state, tableListParams(state), () => undefined, CONFIG);
  return dateRangeColumn<Row>(COLUMN, { fromKey: "submittedFrom", toKey: "submittedTo", table, testId: "submitted", ...extra });
}

async function openDropdown(column: ColumnType<Row>, clock?: AppClock) {
  const render = column.filterDropdown as (props: FilterDropdownProps) => ReactNode;
  const node = render({ close: vi.fn(), confirm: vi.fn() } as unknown as FilterDropdownProps);
  view = await mount(clock ? <AppClockProvider clock={clock}>{node}</AppClockProvider> : <>{node}</>);
}

function presetsProp(): { label: string; days: [string, string] }[] | undefined {
  const last = pickerProps[pickerProps.length - 1];
  const presets = last?.presets as PresetProp;
  return presets?.map((p) => ({ label: p.label, days: [p.value[0].format("YYYY-MM-DD"), p.value[1].format("YYYY-MM-DD")] }));
}

const EXPECTED_DEFAULT = [
  { label: "今天", days: ["2026-10-17", "2026-10-17"] },
  { label: "近 7 天", days: ["2026-10-11", "2026-10-17"] },
  { label: "本周", days: ["2026-10-12", "2026-10-18"] },
  { label: "本月", days: ["2026-10-01", "2026-10-31"] },
  { label: "上月", days: ["2026-09-01", "2026-09-30"] },
  { label: "本季度", days: ["2026-10-01", "2026-12-31"] },
  { label: "本年", days: ["2026-01-01", "2026-12-31"] },
];

describe("dateRangeColumn 预设(表头)", () => {
  it("通过 AppClockProvider 的固定日期算出 RangePicker presets", async () => {
    await openDropdown(columnOf({ presets: DEFAULT_DATE_RANGE_PRESETS }), CLOCK);
    expect(presetsProp()).toEqual(EXPECTED_DEFAULT);
  });

  it("options.clock 优先于上下文,顺序即显示顺序", async () => {
    const other = createAppClock({ fixedDate: "2020-01-01" });
    await openDropdown(columnOf({ presets: ["yesterday", "lastWeek", "last30Days"], clock: CLOCK }), other);
    expect(presetsProp()).toEqual([
      { label: "昨天", days: ["2026-10-16", "2026-10-16"] },
      { label: "上周", days: ["2026-10-05", "2026-10-11"] },
      { label: "近 30 天", days: ["2026-09-18", "2026-10-17"] },
    ]);
  });

  it("没配预设时不传 presets 属性,标记上也没有", async () => {
    const column = columnOf();
    await openDropdown(column, CLOCK);
    expect(pickerProps[pickerProps.length - 1]).not.toHaveProperty("presets");
    expect(column.dateRange).not.toHaveProperty("presets");
  });

  it("选预设只改草稿,点确定才提交两个 key", async () => {
    const applied: unknown[] = [];
    const state = parseTableQuery("", CONFIG);
    const table = tableQueryOf(state, tableListParams(state), (patch) => void applied.push(patch), CONFIG);
    const column = dateRangeColumn<Row>(COLUMN, {
      fromKey: "submittedFrom",
      toKey: "submittedTo",
      table,
      testId: "submitted",
      presets: ["lastMonth"],
      clock: CLOCK,
    });
    await openDropdown(column);
    const props = pickerProps[pickerProps.length - 1] as { onChange: (d: unknown, days: [string, string]) => void };
    await act(async () => props.onChange(null, ["2026-09-01", "2026-09-30"]));
    expect(applied).toEqual([]);
    await click(byTestId(view!.host, "submitted-submit"));
    expect(applied).toEqual([{ filters: { submittedFrom: ["2026-09-01"], submittedTo: ["2026-09-30"] } }]);
  });

  it("没有文案的预设被跳过", async () => {
    const labels = { dateRange: { presets: { today: "", thisYear: "本年" } } } as DateRangeColumnOptions["labels"];
    await openDropdown(columnOf({ presets: ["today", "thisYear"], clock: CLOCK, labels }));
    expect(presetsProp()).toEqual([{ label: "本年", days: ["2026-01-01", "2026-12-31"] }]);
  });
});

describe("共用预设(date-presets)", () => {
  it("dateRangeColumn 接受业务期间预设(上年 / 近 12 个月)", async () => {
    await openDropdown(columnOf({ presets: FILTER_DATE_RANGE_PRESETS }), CLOCK);
    expect(presetsProp()).toEqual([
      { label: "本月", days: ["2026-10-01", "2026-10-31"] },
      { label: "上月", days: ["2026-09-01", "2026-09-30"] },
      { label: "本季度", days: ["2026-10-01", "2026-12-31"] },
      { label: "本年", days: ["2026-01-01", "2026-12-31"] },
      { label: "上年", days: ["2025-01-01", "2025-12-31"] },
      { label: "近 12 个月", days: ["2025-11-01", "2026-10-17"] },
    ]);
  });

  it("datePresetItems 按顺序、跳过缺文案;rangePickerPresetsOf 给本地日历日", () => {
    const items = datePresetItems(["lastQuarter", "today", "lastYear"], { lastQuarter: "上季度", lastYear: "上年" }, CLOCK);
    expect(items).toEqual([
      { id: "lastQuarter", label: "上季度", from: "2026-07-01", to: "2026-09-30" },
      { id: "lastYear", label: "上年", from: "2025-01-01", to: "2025-12-31" },
    ]);
    const presets = rangePickerPresetsOf(items);
    expect(presets.map((p) => [p.label, p.value[0].format("YYYY-MM-DD HH:mm"), p.value[1].format("YYYY-MM-DD")])).toEqual([
      ["上季度", "2026-07-01 00:00", "2026-09-30"],
      ["上年", "2025-01-01 00:00", "2025-12-31"],
    ]);
    expect(datePresetItems(undefined, DEFAULT_DATE_RANGE_LABELS.presets, CLOCK)).toEqual([]);
  });
});

describe("dateRangeLabelsOf 预设文案合并", () => {
  it("中文缺省 / 英文整套 / 宿主 presets 原样使用", () => {
    expect(dateRangeLabelsOf().presets).toEqual(DEFAULT_DATE_RANGE_LABELS.presets);
    expect(dateRangeLabelsOf({ dateRange: DATE_RANGE_LABELS_EN }).presets).toEqual(DATE_RANGE_LABELS_EN.presets);
    expect(dateRangeLabelsOf({ dateRange: { presets: { today: "当日" } } }).presets).toEqual({ today: "当日" });
  });

  it("宿主自带 dateRange 但没有 presets:不混入中文,预设全部跳过", async () => {
    const { presets: _omit, ...legacyEn } = DATE_RANGE_LABELS_EN;
    expect(dateRangeLabelsOf({ dateRange: legacyEn }).presets).toEqual({});
    await openDropdown(columnOf({ presets: DEFAULT_DATE_RANGE_PRESETS, clock: CLOCK, labels: { dateRange: legacyEn } }));
    expect(pickerProps[pickerProps.length - 1]).not.toHaveProperty("presets");
  });

  it("宿主给了部分 presets:只用宿主那份,不混入中文缺省,缺文案的预设跳过", async () => {
    const labels = { dateRange: { confirm: "OK", presets: { today: "Today" } } } as DateRangeColumnOptions["labels"];
    const own = dateRangeLabelsOf(labels).presets;
    expect(own).toEqual({ today: "Today" });
    expect(own?.thisYear).toBeUndefined();
    await openDropdown(columnOf({ presets: ["today", "thisYear"], clock: CLOCK, labels }));
    expect(presetsProp()?.map((p) => p.label)).toEqual(["Today"]);
  });
});

async function renderCards(columns: ColumnsType<Row>, clock = CLOCK) {
  view = await mount(
    <AppClockProvider clock={clock}>
      <TableCards<Row>
        testId="list"
        rowKey="id"
        labels={LABELS}
        columns={columns}
        rows={[{ id: "a", submittedAt: "2026-10-01" }]}
        onFilters={(next) => filters.push(next)}
      />
    </AppClockProvider>,
  );
}

describe("手机工具条预设", () => {
  it("点预设一次提交两个 key", async () => {
    await renderCards([columnOf({ presets: DEFAULT_DATE_RANGE_PRESETS })]);
    const row = view!.host.querySelector("[data-part='date-range-presets']");
    expect(row).not.toBeNull();
    expect(row!.querySelectorAll("button")).toHaveLength(DEFAULT_DATE_RANGE_PRESETS.length);
    await click(byTestId(view!.host, "list-cards-range-submittedFrom-preset-lastMonth"));
    expect(filters).toEqual([{ submittedFrom: ["2026-09-01"], submittedTo: ["2026-09-30"] }]);
  });

  it("与已生效区间相同的预设标为按下,预设行排在选择器之后", async () => {
    const state = parseTableQuery("submittedFrom=2026-09-01&submittedTo=2026-09-30", CONFIG);
    const table = tableQueryOf(state, tableListParams(state), () => undefined, CONFIG);
    const column = dateRangeColumn<Row>(COLUMN, { fromKey: "submittedFrom", toKey: "submittedTo", table, presets: ["thisMonth", "lastMonth"] });
    await renderCards([column]);
    const last = byTestId(view!.host, "list-cards-range-submittedFrom-preset-lastMonth");
    const month = byTestId(view!.host, "list-cards-range-submittedFrom-preset-thisMonth");
    expect(last.getAttribute("aria-pressed")).toBe("true");
    expect(last.getAttribute("data-active")).toBe("true");
    expect(month.getAttribute("aria-pressed")).toBe("false");
    expect(last.className).toContain("easy-hit");
    const group = byTestId(view!.host, "list-cards-range-submittedFrom");
    const parts = [...group.querySelectorAll("[data-part]")].map((node) => node.getAttribute("data-part"));
    expect(parts.indexOf("date-range-inputs")).toBeLessThan(parts.indexOf("date-range-presets"));
  });

  it("没配预设时没有预设行", async () => {
    await renderCards([columnOf()]);
    expect(view!.host.querySelector("[data-part='date-range-presets']")).toBeNull();
  });
});
