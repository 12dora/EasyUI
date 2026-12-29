"use client";

/**
 * 卡片列表的工具条 —— 手机上没有表头,检索 / 筛选 / 排序得有地方站。
 *
 * 它不持有任何状态:筛选的当前值从列定义上读(`filteredValue`),排序的当前值是传进来的 `sort`;
 * 改动原样交给 `onFilters` / `onSortChange`,也就是表头那条一模一样的契约。宿主因此
 * 分不出这次改动来自表头还是卡片,URL、请求、回退键的行为完全一致。
 *
 * 下拉用的是 EasyUI 自己的原生 `Select` 而不是 antd Select:手机上原生下拉会拉起系统
 * 选择器(滚轮 / 全屏列表),比浮层里的虚拟列表好按,也不用再把一层 portal 塞进卡片流。
 */

import { DatePicker } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useState, type ReactNode } from "react";
import type { ColumnsType } from "antd/es/table";
import type { ColumnFilterItem } from "antd/es/table/interface";

import { useControlSize } from "../control-size";
import { ANTD_CONTROL_SIZE } from "../control-size-tokens";
import { Button } from "../primitives/button";
import { Input, Select } from "../primitives/field";
import { FieldControlProvider } from "../primitives/field-context";
import { FilterToggleChip } from "../primitives/filter-bar";
import type { DataTableLabels } from "./data-table";
import { TableCardsFilterPanel } from "./table-cards-filter-panel";
import { DATE_RANGE_DAY_FORMAT, DateRangePresetChips, swallowEnter, useDateRangeLabels, type DateRangeFilter } from "./date-range-column";
import { activeEntityCount, CardsEntityFilters } from "./entity-column-cards";
import { CardsFacetToggles } from "./search-facet";
import {
  columnKeyOf,
  columnTitleText,
  dateRangePatchOf,
  dateRangesOf,
  entityColumnsOf,
  filterPatchOf,
  filterValuesOf,
  keywordOf,
  optionColumnsOf,
  searchColumnsOf,
  searchPatchOf,
  sortColumnsOf,
  sortKeyOf,
} from "./table-cards-columns";
import type { SearchSuggestMark } from "./search-suggest";
import type { MobileColumn } from "./table-columns";
import type { TableSort } from "./table-query";
import { isSubmitEnter } from "./keyword-filter-dropdown";

/** 卡片列表自己的几句文案(表格里没有对应控件,所以不在 `DataTableLabels` 的必填集里)。 */
export interface TableCardsLabels {
  /** 排序下拉的名字与"未排序"选项。 */
  sort: string;
  /** 枚举筛选的"不限"选项。 */
  all: string;
  /** 本页全选复选框。 */
  selectAll: string;
  /** 单行选择框的读屏名字前缀(后面接这一行的标题)。 */
  select: string;
  /** 手机上收起全部筛选控件的那个开关(旁边带生效筛选数徽标)。 */
  filters: string;
}

// 宿主只需要覆盖自己关心的那几句:`DataTableLabels.cards` 收的是 `Partial<TableCardsLabels>`,
// 由 `TableCards` 与缺省文案合并。以后往这里加一句文案,也就不会把所有宿主一起编译坏。

// 中英缺省文案在 `table-labels.ts`(`TABLE_CARDS_LABEL_CATALOG`),按 `locale` 选底再合并宿主覆盖;这里按原名再导出。
export { DEFAULT_TABLE_CARDS_LABELS } from "./table-labels";

// 高度 / 字号跟随 ControlSizeProvider(缺省 md 32px):检索框、开关、排序、日期、重置同一档,一行一个高度。
const CONTROL_CLASS = "min-w-28 flex-1";

interface ToolbarProps<T extends object> {
  /** 已经是卡片根的 test id(`<testId>-cards`)。 */
  testId: string;
  columns: ColumnsType<T>;
  labels: DataTableLabels;
  cardLabels: TableCardsLabels;
  onFilters?: (filters: Record<string, string[]>) => void;
  sort: TableSort | null;
  /** 排序下拉是否保留"未排序"这一项。 */
  clearable: boolean;
  onSortChange: (sort: TableSort | null) => void;
}

export function TableCardsToolbar<T extends object>({
  testId,
  columns,
  labels,
  cardLabels,
  onFilters,
  sort,
  clearable,
  onSortChange,
}: ToolbarProps<T>) {
  const { searches, ranges, options, entities } = filterControlsOf(columns, onFilters !== undefined);
  const sortable = sortColumnsOf(columns);
  if ([searches, ranges, options, entities, sortable].every((list) => list.length === 0)) return null;
  const applyFilter = (param: string, values: readonly string[]) => onFilters?.(filterPatchOf(columns, param, values));
  const sortControl =
    sortable.length > 0 ? (
      <CardsSort
        columns={sortable}
        labels={labels}
        sortLabel={cardLabels.sort}
        testId={`${testId}-sort`}
        sort={sort}
        clearable={clearable}
        onChange={onSortChange}
      />
    ) : null;
  const hasFilters = ranges.length > 0 || options.length > 0 || entities.length > 0;
  return (
    // 工具栏的检索 / 筛选 / 排序控件自带名字,不接管外层 Field 的连线。
    <FieldControlProvider value={null}>
      <div className="mb-3 flex flex-col gap-2 empty:hidden" data-test-id={`${testId}-toolbar`}>
        {searches.map((column) => (
          <CardsSearch
            key={columnKeyOf(column)}
            applied={keywordOf(column)}
            // 输入框自己就是"检索"这件事的可见形态,名字该是被检索的那一列(或列自带的提示语)。
            placeholder={column.searchPlaceholder ?? columnTitleText(column)}
            testId={`${testId}-search-${columnKeyOf(column)}`}
            suggest={column.searchSuggest}
            onApply={(value) => submitSearch(column, value, () => onFilters?.(searchPatchOf(columns, column, value)))}
            onWrite={(filters) => onFilters?.({ ...filterPatchOf(columns, columnKeyOf(column), filterValuesOf(column)), ...filters })}
          />
        ))}
        <CardsFacetToggles columns={searches} testId={testId} onApply={applyFilter} />
        {hasFilters ? (
          // 筛选控件收进「筛选」开关后面;排序下拉站在开关同一行的右侧,不跟着折叠。
          <TableCardsFilterPanel
            testId={testId}
            label={cardLabels.filters}
            activeCount={activeFilterCount(ranges, options) + activeEntityCount(entities)}
            aside={sortControl}
          >
            <CardsEntityFilters columns={entities} testId={testId} onApply={applyFilter} />
            <CardsFilterControls
              columns={columns}
              ranges={ranges}
              options={options}
              all={cardLabels.all}
              testId={testId}
              onFilters={onFilters}
              onApply={applyFilter}
            />
          </TableCardsFilterPanel>
        ) : (
          sortControl && <div className="flex flex-wrap items-center gap-2">{sortControl}</div>
        )}
      </div>
    </FieldControlProvider>
  );
}

/** 检索框提交:受控检索列(`controlledSearchColumn`)交给它的 `onSearch`,其余走表格的筛选回调。 */
function submitSearch<T>(column: MobileColumn<T>, value: string, fallback: () => void): void {
  if (column.searchSubmit) column.searchSubmit(value);
  else fallback();
}

/** 生效中的(被折叠的)筛选数:有值的枚举列 + 至少一端有值的日期区间。检索框常显,不计。 */
function activeFilterCount<T extends object>(
  ranges: FilterControls<T>["ranges"],
  options: FilterControls<T>["options"],
): number {
  const optionCount = options.filter((column) => filterValuesOf(column).length > 0).length;
  return optionCount + ranges.filter((range) => Boolean(range.from || range.to)).length;
}

interface FilterControlsProps<T extends object> {
  columns: ColumnsType<T>;
  ranges: FilterControls<T>["ranges"];
  options: FilterControls<T>["options"];
  all: string;
  testId: string;
  onFilters?: (filters: Record<string, string[]>) => void;
  onApply: (param: string, values: readonly string[]) => void;
}

/** 折叠区里的全部筛选控件:日期区间、多选芯片、单选下拉(一行排开)。 */
function CardsFilterControls<T extends object>({ columns, ranges, options, all, testId, onFilters, onApply }: FilterControlsProps<T>) {
  // 多选筛选走横排的开关芯片:原生 <select multiple> 在手机上是个被裁成两行的列表框,按不动。
  const chips = options.filter((column) => column.filterMultiple === true);
  const picks = options.filter((column) => column.filterMultiple !== true);
  return (
    <>
      <CardsDateRanges ranges={ranges} columns={columns} testId={testId} onFilters={onFilters} />
      {chips.map((column) => (
        <CardsChips
          key={columnKeyOf(column)}
          column={column}
          all={all}
          testId={`${testId}-filter-${columnKeyOf(column)}`}
          onChange={(values) => onApply(columnKeyOf(column), values)}
        />
      ))}
      {picks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {picks.map((column) => (
            <CardsFilter
              key={columnKeyOf(column)}
              column={column}
              all={all}
              testId={`${testId}-filter-${columnKeyOf(column)}`}
              onChange={(values) => onApply(columnKeyOf(column), values)}
            />
          ))}
        </div>
      )}
    </>
  );
}

/** 工具条上的筛选类控件;没有 `onFilters` 时一个都不给(改了也没处交)。 */
interface FilterControls<T extends object> {
  searches: readonly MobileColumn<T>[];
  ranges: readonly (DateRangeFilter & { title: string })[];
  options: readonly MobileColumn<T>[];
  /** 实体筛选列(`entityColumn`):远程选择器,收在「筛选」折叠区最前。 */
  entities: readonly MobileColumn<T>[];
}

function filterControlsOf<T extends object>(columns: ColumnsType<T>, enabled: boolean): FilterControls<T> {
  if (!enabled) return { searches: [], ranges: [], options: [], entities: [] };
  return {
    searches: searchColumnsOf(columns),
    ranges: dateRangesOf(columns),
    options: optionColumnsOf(columns),
    entities: entityColumnsOf(columns),
  };
}

interface DateRangesProps<T extends object> {
  ranges: FilterControls<T>["ranges"];
  columns: ColumnsType<T>;
  testId: string;
  onFilters?: (filters: Record<string, string[]>) => void;
}

/** 每个日期区间列一组控件;改动走 `dateRangePatchOf`(两个 key 一起写,其余受控筛选列照旧带上)。 */
function CardsDateRanges<T extends object>({ ranges, columns, testId, onFilters }: DateRangesProps<T>) {
  return ranges.map((range) => (
    <CardsDateRange
      key={`${range.fromKey}..${range.toKey}`}
      range={range}
      testId={`${testId}-range-${range.fromKey}`}
      onApply={(from, to) => onFilters?.(dateRangePatchOf(columns, range, from, to))}
    />
  ));
}

interface SearchProps {
  applied: string;
  placeholder: string;
  testId: string;
  /** `searchColumn({ suggest })`:检索框换成同一个建议框(芯片、建议列表)。 */
  suggest?: SearchSuggestMark;
  onApply: (value: string) => void;
  /** 建议框的写入(选中、勾选、移除芯片),其余受控筛选列照旧带上。 */
  onWrite: (filters: Record<string, string[]>) => void;
}

/**
 * 一列一个检索框。输入是本地草稿,回车或失焦才提交 —— 和表头漏斗里的输入框同一条规矩
 * (每敲一个字就写一次 URL 会把回退键淹掉)。已应用值被外部改掉时草稿跟随重置。
 */
function CardsSearch({ applied, placeholder, testId, suggest, onApply, onWrite }: SearchProps) {
  const [draft, setDraft] = useState(applied);
  const [seen, setSeen] = useState(applied);
  if (seen !== applied) {
    setSeen(applied);
    setDraft(applied);
  }
  const apply = () => {
    const value = draft.trim();
    if (value !== applied) onApply(value);
  };
  // 建议模式只在回车时提交关键词:点芯片 ×、点空白收键盘都会先失焦,失焦提交会把半截输入当关键词写进去;只带建议的列没有关键词,回车不提交。
  if (suggest) return suggest.render({ draft, onDraft: setDraft, onSubmit: suggest.keyword ? apply : undefined, onWrite, placeholder, testId, variant: "cards" });
  return (
    <Input
      type="search"
      value={draft}
      placeholder={placeholder}
      aria-label={placeholder}
      data-test-id={testId}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={apply}
      onKeyDown={(event) => {
        // 表格常落在宿主的 <form> 里:回车只提交检索,不能顺带把外层表单交出去。
        if (!isSubmitEnter(event)) return;
        event.preventDefault();
        apply();
      }}
    />
  );
}

interface DateRangeProps {
  range: DateRangeFilter & { title: string };
  testId: string;
  onApply: (from: string, to: string) => void;
}

/** URL 里的 `YYYY-MM-DD` 按本地日历日读(dayjs 不做 UTC 偏移),和选择器显示的同一天。 */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** URL 里可能是任意字符串(`?from=abc`);不是合法日期就当开放端,不显示 Invalid Date。 */
function dayOf(value: string): Dayjs | null {
  if (!ISO_DAY.test(value)) return null;
  const day = dayjs(value);
  // dayjs 宽松解析会把 2026-13-45 滚到别的月份,回写比对一次才算真合法。
  return day.isValid() && day.format(DATE_RANGE_DAY_FORMAT) === value ? day : null;
}

interface DayPickerProps {
  value: string;
  /** 另一端;用来禁掉会让区间倒挂的日子,并让面板默认翻到那一月。 */
  bound: string;
  side: "from" | "to";
  placeholder: string;
  "aria-label": string;
  testId: string;
  onPick: (day: string) => void;
}

function CardsDayPicker({ value, bound, side, placeholder, "aria-label": ariaLabel, testId, onPick }: DayPickerProps) {
  const disabledDate = (day: Dayjs) => {
    if (!dayOf(bound)) return false;
    const text = day.format(DATE_RANGE_DAY_FORMAT);
    return side === "from" ? text > bound : text < bound;
  };
  const size = useControlSize();
  return (
    <DatePicker
      className="min-w-0 flex-1"
      size={ANTD_CONTROL_SIZE[size]}
      value={dayOf(value)}
      defaultPickerValue={dayOf(bound) ?? undefined}
      format={DATE_RANGE_DAY_FORMAT}
      inputReadOnly
      allowClear
      placeholder={placeholder}
      aria-label={ariaLabel}
      data-test-id={testId}
      disabledDate={disabledDate}
      // 不设 getPopupContainer:工具条在 CollapseReveal(overflow: hidden)里,挂在里面会被裁掉,留在 document.body。
      onChange={(_date, day) => onPick(typeof day === "string" ? day : "")}
    />
  );
}

/**
 * 日期区间(`dateRangeColumn`):两个 antd 单日选择器,选完即提交。不用原生 `type="date"`:
 * 它按系统 / 浏览器语言显示(英文系统的钉钉里是 `mm/dd/yyyy`),这里固定 `YYYY-MM-DD`,
 * 语言跟宿主的 antd ConfigProvider;`inputReadOnly` 避免手机弹出软键盘。
 *
 * 两端各自可空(开放区间);`disabledDate` 不给出倒挂的区间,万一倒挂,
 * `dateRangePatchOf` 也会把两端对调后再交出去。有值时给一个重置按钮同时清掉两个 key。
 */
function CardsDateRange({ range, testId, onApply }: DateRangeProps) {
  const { from, to, title } = range;
  const labels = useDateRangeLabels(range);
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={title} data-test-id={testId}>
      <span className="text-caption text-ink-faint">{title}</span>
      <div className="flex min-w-0 flex-1 items-center gap-1.5" data-part="date-range-inputs" onKeyDown={swallowEnter}>
        <CardsDayPicker
          value={from}
          bound={to}
          side="from"
          placeholder={labels.start}
          aria-label={`${title} ${labels.start}`}
          testId={`${testId}-from`}
          onPick={(day) => onApply(day, to)}
        />
        <span aria-hidden="true" className="text-ink-faint">
          –
        </span>
        <CardsDayPicker
          value={to}
          bound={from}
          side="to"
          placeholder={labels.end}
          aria-label={`${title} ${labels.end}`}
          testId={`${testId}-to`}
          onPick={(day) => onApply(from, day)}
        />
      </div>
      {(from || to) && (
        <Button variant="ghost" className="shrink-0" testId={`${testId}-reset`} onClick={() => onApply("", "")}>
          {labels.reset}
        </Button>
      )}
      {/* 预设行在标题与选择器之后另起一行(w-full),标题不会独占一行。 */}
      <DateRangePresetChips
        ids={range.presets}
        labels={labels}
        clock={range.clock}
        testId={testId}
        from={from}
        to={to}
        onPick={onApply}
      />
    </div>
  );
}

interface FilterProps<T extends object> {
  column: MobileColumn<T>;
  all: string;
  testId: string;
  onChange: (values: string[]) => void;
}

/** 单选枚举筛选:原生下拉 + 一个"不限"选项。 */
function CardsFilter<T extends object>({ column, all, testId, onChange }: FilterProps<T>) {
  const values = filterValuesOf(column);
  const title = columnTitleText(column);
  return (
    <Select
      className={CONTROL_CLASS}
      value={values[0] ?? ""}
      aria-label={title}
      data-test-id={testId}
      onChange={(event) => onChange(event.target.value ? [event.target.value] : [])}
    >
      <option value="">{`${title}:${all}`}</option>
      {flattenFilters(column.filters ?? []).map((item) => (
        <option key={item.value} value={item.value}>
          {item.label}
        </option>
      ))}
    </Select>
  );
}

/**
 * 多选枚举筛选:一排可换行的开关芯片(FilterToggleChip,与工具条同一控件档、控件圆角;触屏命中区由 easy-hit 补到 44px)。
 *
 * 原生 `<select multiple>` 在手机上会被浏览器压成一个两行高的列表框 —— 选项看不全、
 * 多选要长按、清空更没法做。芯片则是直接能按的一行:每次开关都把**当前整个选中数组**交出去,
 * 走的还是表头那份筛选契约;"全部"就是清空。
 */
function CardsChips<T extends object>({ column, all, testId, onChange }: FilterProps<T>) {
  const values = filterValuesOf(column);
  const title = columnTitleText(column);
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={title}>
      <span className="text-caption text-ink-faint">{title}</span>
      <FilterToggleChip label={all} pressed={values.length === 0} testId={`${testId}-all`} onToggle={() => onChange([])} />
      {flattenFilters(column.filters ?? []).map((item) => {
        const on = values.includes(item.value);
        return (
          <FilterToggleChip
            key={item.value}
            label={item.label}
            pressed={on}
            testId={`${testId}-${item.value}`}
            onToggle={() => onChange(on ? values.filter((value) => value !== item.value) : [...values, item.value])}
          />
        );
      })}
    </div>
  );
}

interface SortProps<T extends object> {
  columns: readonly MobileColumn<T>[];
  labels: DataTableLabels;
  sortLabel: string;
  testId: string;
  sort: TableSort | null;
  clearable: boolean;
  onChange: (sort: TableSort | null) => void;
}

/**
 * 一个下拉盖住全部可排序列 × 两个方向。
 *
 * "未排序"这一项只在 `clearable` 时保留(或者当前压根没排序 —— 那它就是下拉的占位):
 * `DataTable` 的排序不许清,URL 里没有"显式未排序"的槽位,清掉下次刷新就被默认排序顶回来。
 */
function CardsSort<T extends object>({ columns, labels, sortLabel, testId, sort, clearable, onChange }: SortProps<T>) {
  // 当前排序键可能压根不在这几列里(后端默认排序的列没做成表头排序列):那就显示"未排序",
  // 而不是让原生下拉停在一个不存在的选项上(渲染成空白)。
  const known = sort ? columns.some((column) => sortKeyOf(column) === sort.key) : false;
  const active = sort !== null && known;
  return (
    <Select
      className={CONTROL_CLASS}
      value={active ? `${sort.key}:${sort.order}` : ""}
      aria-label={sortLabel}
      data-test-id={testId}
      onChange={(event) => onChange(parseSortValue(event.target.value))}
    >
      {(clearable || !active) && <option value="">{sortLabel}</option>}
      {columns.flatMap((column) => sortOptionsOf(column, labels))}
    </Select>
  );
}

/** 一列 → 升/降两个选项。 */
function sortOptionsOf<T extends object>(column: MobileColumn<T>, labels: DataTableLabels): ReactNode[] {
  const key = sortKeyOf(column);
  const title = columnTitleText(column);
  return [
    <option key={`${key}:asc`} value={`${key}:asc`}>{`${title} · ${labels.sortAsc}`}</option>,
    <option key={`${key}:desc`} value={`${key}:desc`}>{`${title} · ${labels.sortDesc}`}</option>,
  ];
}

/** `<key>:<asc|desc>` → 排序;空串或无法识别的值都当"未排序"。 */
function parseSortValue(raw: string): TableSort | null {
  const cut = raw.lastIndexOf(":");
  if (cut <= 0) return null;
  const order = raw.slice(cut + 1);
  if (order !== "asc" && order !== "desc") return null;
  return { key: raw.slice(0, cut), order };
}

interface FilterItem {
  value: string;
  label: string;
}

/** antd 的 `filters`(可嵌套)拍平成原生 `<option>`;非字符串的 `text` 退回 value。 */
function flattenFilters(items: readonly ColumnFilterItem[]): FilterItem[] {
  const flat: FilterItem[] = [];
  for (const item of items) {
    const value = String(item.value ?? "");
    if (item.children?.length) {
      flat.push(...flattenFilters(item.children));
      continue;
    }
    flat.push({ value, label: typeof item.text === "string" ? item.text : value });
  }
  return flat;
}
