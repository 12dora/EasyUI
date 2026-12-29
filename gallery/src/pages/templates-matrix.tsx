import { PageHeader } from "@easy-enterprise/ui";
import { DensityTable, rangeSelectionCellProps, rangeSelectionEdges, type TableColumns } from "@easy-enterprise/ui/table";
import { ListPageTemplate } from "@easy-enterprise/ui/templates";
import type { TableProps } from "antd";

/*
 * 贴边列表 + 密集矩阵(0.87):正文区里一行汇总文字在表格之上,表格用 `cellPaddingInline={2}` 收窄中间格子。
 * 巡检要点:汇总行与筛选条同一左缘(`list-flush-body-text`),首列文字离卡片内缘仍有表格边距(`list-flush-cell-inset`),
 * 表格本身贴到卡片内缘(`list-flush-edge`)。宿主不要在 `onCell` 里写 padding —— 那样首列会贴到卡片边框。
 */

interface MealRow {
  key: string;
  date: string;
  counts: readonly number[];
}

const PEOPLE = ["王小明", "张三", "李四", "赵六", "周七", "吴八", "郑九", "钱十"] as const;

const MEAL_ROWS: readonly MealRow[] = Array.from({ length: 6 }, (_, day) => ({
  key: `d${day + 1}`,
  date: `11-${String(day + 1).padStart(2, "0")}`,
  counts: PEOPLE.map((_, person) => (day + person) % 3),
}));

const MEAL_COLUMNS: NonNullable<TableProps<MealRow>["columns"]> = [
  { title: "日期", dataIndex: "date", key: "date", width: 72 },
  ...PEOPLE.map((name, index) => ({
    title: name,
    key: `p${index}`,
    width: 56,
    align: "center" as const,
    render: (_: unknown, row: MealRow) => row.counts[index] || "—",
  })),
];

const MEAL_TOTAL = MEAL_ROWS.reduce((sum, row) => sum + row.counts.reduce((a, b) => a + b, 0), 0);

/** 费用明细式的矩阵页:贴边卡片表面,正文 = 汇总行 + 密集矩阵。 */
export function MatrixListTemplateDemo() {
  return (
    <ListPageTemplate testId="tpl-matrix" framed="always" surface={{ flush: true }} header={<PageHeader title="费用明细" subtitle="按日期 × 人员的用餐次数。" />}>
      <p className="py-2 text-body text-ink-soft" data-test-id="tpl-matrix-summary">
        11 月 1 日至 6 日,共 {MEAL_TOTAL} 餐。
      </p>
      <DensityTable<MealRow> testId="tpl-matrix-table" rowKey="key" columns={MEAL_COLUMNS} dataSource={[...MEAL_ROWS]} pagination={false} density="compact" cellPaddingInline={2} />
    </ListPageTemplate>
  );
}

/*
 * 日历式矩阵的分割线(0.87):行 = 当月每天,`rowDivider` 在每个周一之前画一条加粗行线(分周);
 * 列组「王小明」写 `divider: "end"`,组表头与组里最后一列的表体同一条加粗竖线。线的粗细 / 颜色走表格的 CSS 变量,宿主不写 border。
 */
interface DayRow {
  key: string;
  date: string;
  weekday: number;
  lunch: readonly [number, number];
  dinner: readonly [number, number];
}

const WEEKDAY_LABELS = ["日", "一", "二", "三", "四", "五", "六"] as const;

const DAY_ROWS: readonly DayRow[] = Array.from({ length: 30 }, (_, index) => {
  const day = index + 1;
  return {
    key: `n${day}`,
    date: `11-${String(day).padStart(2, "0")}`,
    weekday: new Date(Date.UTC(2026, 10, day)).getUTCDay(),
    lunch: [day % 2, (day + 1) % 2],
    dinner: [day % 3 === 0 ? 1 : 0, day % 4 === 0 ? 1 : 0],
  };
});

const mealCell = (count: number) => (count > 0 ? count : "—");

/*
 * 框选 + 分割线同框(0.90.1):演示里选中 11-08(周日)到 11-10(周二)里王小明的午 / 晚与张三的午,中间的 11-09 是周一(带 `rowDivider`),
 * 选中格在分割线行里也要有淡底与描边,巡检 / 视觉对比覆盖「分割线行里的选区」。选区下标 = 显示顺序(行 = 数据行,列 = 叶子列)。
 */
const SELECTED_ROWS = [7, 9] as const;
const SELECTED_COLS = [2, 4] as const;
const isDemoSelected = (row: number, col: number) => row >= SELECTED_ROWS[0] && row <= SELECTED_ROWS[1] && col >= SELECTED_COLS[0] && col <= SELECTED_COLS[1];
const selectable = (col: number) => ({ onCell: (_row: DayRow, index?: number) => rangeSelectionCellProps(rangeSelectionEdges(isDemoSelected, index ?? -1, col)) });

const DAY_COLUMNS: TableColumns<DayRow> = [
  { title: "日期", dataIndex: "date", key: "date", width: 72 },
  { title: "星期", key: "weekday", width: 56, render: (_: unknown, row: DayRow) => WEEKDAY_LABELS[row.weekday] },
  {
    title: "王小明",
    key: "p0",
    divider: "end",
    children: [
      { title: "午", key: "p0-lunch", width: 44, align: "center", render: (_: unknown, row: DayRow) => mealCell(row.lunch[0]), ...selectable(2) },
      { title: "晚", key: "p0-dinner", width: 44, align: "center", render: (_: unknown, row: DayRow) => mealCell(row.dinner[0]), ...selectable(3) },
    ],
  },
  {
    title: "张三",
    key: "p1",
    children: [
      { title: "午", key: "p1-lunch", width: 44, align: "center", render: (_: unknown, row: DayRow) => mealCell(row.lunch[1]), ...selectable(4) },
      { title: "晚", key: "p1-dinner", width: 44, align: "center", render: (_: unknown, row: DayRow) => mealCell(row.dinner[1]), ...selectable(5) },
    ],
  },
];

/** 周一之前分周:第一行由表格自己忽略。 */
const beforeMonday = (row: DayRow) => row.weekday === 1;

/** 日历式矩阵:行 = 天(周一前加粗行线),一个列组结束侧加粗竖线。 */
export function CalendarDividerMatrixDemo() {
  return (
    <ListPageTemplate testId="tpl-calendar" framed="always" surface={{ flush: true }} header={<PageHeader title="用餐日历" subtitle="2026 年 11 月,按周分隔。" />}>
      <DensityTable<DayRow> testId="tpl-calendar-table" rowKey="key" columns={DAY_COLUMNS} dataSource={[...DAY_ROWS]} pagination={false} density="compact" cellPaddingInline={2} rowDivider={beforeMonday} />
    </ListPageTemplate>
  );
}
