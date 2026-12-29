"use client";

/**
 * Header date-range filter — the fourth column decorator, next to
 * `searchColumn` / `filterColumn` / `sortColumn`.
 *
 * A range is **two** URL keys (`submittedFrom` / `submittedTo`), while antd's
 * header filter channel (`filteredValue` → `onChange(filters)`) carries one
 * value list per column key. Squeezing both bounds into one key would leak a
 * made-up parameter into the request, so this decorator writes through the
 * `TableQuery` it is given (one `apply` = one history write, page back to 1)
 * and keeps antd's own channel empty (`filteredValue: null`, a synthetic
 * column key). The funnel state is driven by antd's `filtered` flag instead.
 *
 * Both bounds are inclusive days in `YYYY-MM-DD`; either may be left open.
 * The phone cards toolbar reads the `dateRange` marker this puts on the column
 * and renders two antd single-day `DatePicker`s for it (see `table-cards-toolbar.tsx`).
 */

import { DatePicker } from "antd";
import type { FilterDropdownProps } from "antd/es/table/interface";
import dayjs, { type Dayjs } from "dayjs";
import { useState, type KeyboardEvent } from "react";

import type { AppClock } from "../clock-core";
import { DatePresetButtons, rangePickerPresetsOf, useDatePresetItems, type DatePresetLabels } from "../date-presets";
import type { DatePresetId } from "../format-date";
import { Button } from "../primitives/button";
import { defaultLabelsOf, type UiLocale } from "../label-locale";
import { useUiLocale } from "../ui-locale";
import { memoHeader, signatureOf } from "./header-memo";
import { withFittedHeaderWidth } from "./node-text";
import type { MobileColumn, TableHeaderLabels } from "./table-columns";
import { DATE_RANGE_LABEL_CATALOG } from "./table-labels";
import { HeaderTriggerIcon } from "./table-measure";
import { dateRangeFilters, isIsoDay, sameFilterValues, type TableQuery, type TableQueryState } from "./table-query";

/** The day format of the URL, the request and the picker. */
export const DATE_RANGE_DAY_FORMAT = "YYYY-MM-DD";

/** Copy for the range dropdown and its phone-toolbar twin. */
export interface DateRangeLabels {
  /** Apply button (确定). */
  confirm: string;
  /** Clear button (重置) — removes both bounds. */
  reset: string;
  /** Start input placeholder / accessible name (开始日期). */
  start: string;
  /** End input placeholder / accessible name (结束日期). */
  end: string;
  /** Accessible name of the header icon. */
  filter: string;
  /** 预设区间文案(今天 / 近 7 天 …);缺文案的预设不显示。 */
  presets?: DatePresetLabels;
  /** 预设按钮组的读屏名(快捷区间)。 */
  quickRanges?: string;
}

// 中英默认文案住在纯数据的 `table-labels.ts`(按 `locale` 取值时不与本文件互相 import),这里按原名再导出。
export { DATE_RANGE_LABELS_EN, DEFAULT_DATE_RANGE_LABELS } from "./table-labels";


/**
 * What a date-range column carries for the phone cards toolbar: which keys it
 * owns, the applied bounds (`""` = open) and its resolved copy.
 */
export interface DateRangeFilter {
  fromKey: string;
  toKey: string;
  from: string;
  to: string;
  labels: DateRangeLabels;
  /** 列声明的预设(顺序即显示顺序);缺省 = 不显示预设。 */
  presets?: readonly DatePresetId[];
  /** 列显式给的时钟;缺省读 `useAppClock()`。 */
  clock?: AppClock;
  /**
   * 列工厂没给 `locale` 时才有:渲染处(表头下拉、表头图标、手机工具条)按 `UiLocaleProvider`
   * 用这份宿主文案重取 `labels`(见 `useDateRangeLabels`);`labels` 本身是中文兜底。
   */
  followUiLocale?: { labels?: Partial<TableHeaderLabels> };
}

/** 渲染处取区间文案要的两样:工厂解析好的 `labels` 与(没给 `locale` 时)跟随应用语言的来源。 */
export type DateRangeLabelSource = Pick<DateRangeFilter, "labels" | "followUiLocale">;

/**
 * 区间文案在渲染处的最终值:列工厂不是组件、读不到 `UiLocaleProvider`,
 * 所以没给 `locale` 的列在这里按应用语言重取;给了 `locale` 或没有 Provider 时原样用工厂的 `labels`。
 */
export function useDateRangeLabels(source: DateRangeLabelSource): DateRangeLabels {
  const uiLocale = useUiLocale();
  if (!source.followUiLocale || !uiLocale) return source.labels;
  return dateRangeLabelsOf(source.followUiLocale.labels, uiLocale);
}

export interface DateRangeColumnOptions {
  /** URL / request key of the inclusive start day (e.g. `submittedFrom`). Declare it in the table's `keys`. */
  fromKey: string;
  /** URL / request key of the inclusive end day (e.g. `submittedTo`). Declare it in the table's `keys`. */
  toKey: string;
  /**
   * The whole `TableQuery` (the hook's return value, not `.query`): a range
   * writes two keys in one `apply`, which antd's one-key filter channel cannot.
   */
  table: TableQuery;
  /**
   * The same table catalogue `searchColumn` gets (`t.common.table`): `reset`
   * and `filter` are taken from it, `labels.dateRange` overrides the rest.
   * Anything missing falls back to the `locale` defaults (`DATE_RANGE_LABEL_CATALOG`).
   */
  labels?: Partial<TableHeaderLabels>;
  /**
   * 缺省文案的语言(`zh-CN` / `en`);没给的键落到该语言的缺省。不给时跟随渲染处的
   * `UiLocaleProvider`,再缺省中文。
   */
  locale?: UiLocale;
  /** Dropdown test id, default `<fromKey>-range`; picker `-picker`, buttons `-submit` / `-reset`, icon `-icon`. */
  testId?: string;
  /** 预设区间(顺序即显示顺序;没有文案的跳过)。缺省不显示预设,外观同旧版。 */
  presets?: readonly DatePresetId[];
  /** 计算预设用的时钟;缺省读下拉内的 `useAppClock()`(列工厂不是组件,不能调 hook)。 */
  clock?: AppClock;
}

/**
 * Table catalogue → resolved range copy (`locale` default ← host `reset` / `filter` ← host `dateRange`).
 * `locale` 缺省 `zh-CN`;英文宿主传 `"en"`,缺的键落到英文默认值而不是中文。
 */
export function dateRangeLabelsOf(labels?: Partial<TableHeaderLabels>, locale?: string): DateRangeLabels {
  const base = defaultLabelsOf(DATE_RANGE_LABEL_CATALOG, locale);
  return {
    ...base,
    ...(labels?.reset ? { reset: labels.reset } : {}),
    ...(labels?.filter ? { filter: labels.filter } : {}),
    ...labels?.dateRange,
    presets: presetLabelsOf(labels?.dateRange, base),
  };
}

/**
 * 预设文案:宿主完全没给 `dateRange` → 当前语言的缺省;给了 `presets` → 原样只用宿主那份(不混入缺省,
 * 没写文案的预设跳过);给了 `dateRange` 却没有 `presets`(0.3.0 之前写的英文目录)→ 预设全部跳过。
 */
function presetLabelsOf(dateRange: Partial<DateRangeLabels> | undefined, base: DateRangeLabels): DateRangeLabels["presets"] {
  if (!dateRange) return { ...base.presets };
  return { ...dateRange.presets };
}

/** The column key antd files this column under — never a real query key. */
function dateRangeColumnKey(fromKey: string, toKey: string): string {
  return `${fromKey}..${toKey}`;
}

/** Applied day of one key (`""` when open or malformed). */
function dayOf(state: TableQueryState, key: string): string {
  const value = state.filters[key]?.[0] ?? "";
  return isIsoDay(value) ? value : "";
}

/** A bound the user set — a declared default for the key does not count (same rule as `filterColumn`). */
function isCustomDay(state: TableQueryState, key: string): boolean {
  const values = state.filters[key] ?? [];
  return values.length > 0 && !sameFilterValues(values, state.defaultFilters?.[key] ?? []);
}

/**
 * Header date-range filter: an antd `RangePicker` plus reset / confirm inside
 * the funnel, writing `fromKey` / `toKey` as `YYYY-MM-DD`.
 *
 * The icon lights up when either bound is set; reset removes both keys; every
 * change goes back to page 1 (it is an ordinary filter patch).
 *
 * Build columns inside `useMemo`; a host that rebuilds them every render gets the same
 * header parts back while params, both bounds and the `table` / `clock` references are unchanged.
 */
export function dateRangeColumn<T>(column: MobileColumn<T>, options: DateRangeColumnOptions): MobileColumn<T> {
  return withFittedHeaderWidth({ ...column, ...dateRangeHeaderParts<T>(options) });
}

/** 区间列的表头部件:参数、两端取值与 `table` / `clock` 引用都不变时复用同一份(见 `header-memo`)。 */
function dateRangeHeaderParts<T>(options: DateRangeColumnOptions): Partial<MobileColumn<T>> {
  const { fromKey, toKey, table, presets, clock } = options;
  const state = table.query;
  const testId = options.testId ?? `${fromKey}-range`;
  const from = dayOf(state, fromKey);
  const to = dayOf(state, toKey);
  const active = isCustomDay(state, fromKey) || isCustomDay(state, toKey);
  const signature = signatureOf(testId, from, to, active, options.labels, options.locale, presets);
  return memoHeader(`range:${fromKey}:${toKey}:${testId}`, signature, [table, clock], () => {
    const labels = dateRangeLabelsOf(options.labels, options.locale);
    // 工厂里不能调 hook:没给 `locale` 时把宿主文案带给渲染处,由它按应用语言重取。
    const copy: DateRangeLabelSource = options.locale ? { labels } : { labels, followUiLocale: { labels: options.labels } };
    const apply = (nextFrom: string, nextTo: string) => table.apply({ filters: dateRangeFilters(fromKey, toKey, nextFrom, nextTo) });
    return {
      key: dateRangeColumnKey(fromKey, toKey),
      dateRange: { fromKey, toKey, from, to, ...copy, ...(presets ? { presets } : {}), ...(clock ? { clock } : {}) },
      // antd's filter channel stays empty on purpose (see the file header):
      // the synthetic key only ever reports `[]`, which clears nothing real.
      filteredValue: null,
      filtered: active,
      filterOnClose: false,
      filterDropdown: (props: FilterDropdownProps) => (
        <DateRangeDropdown close={props.close} from={from} to={to} copy={copy} testId={testId} presets={presets} clock={clock} onApply={apply} />
      ),
      filterIcon: () => <DateRangeIcon copy={copy} testId={testId} active={active} />,
    };
  });
}

/** 表头图标:读屏名字随应用语言(见 `useDateRangeLabels`)。 */
function DateRangeIcon({ copy, testId, active }: { copy: DateRangeLabelSource; testId: string; active: boolean }) {
  const labels = useDateRangeLabels(copy);
  // 与漏斗 / 放大镜同一个部件:测宽行里的副本不带 testId 与读屏名字。
  return <HeaderTriggerIcon testId={testId} active={active} glyph="calendar" label={labels.filter} />;
}

interface DropdownProps {
  close: () => void;
  from: string;
  to: string;
  copy: DateRangeLabelSource;
  testId: string;
  presets?: readonly DatePresetId[];
  clock?: AppClock;
  onApply: (from: string, to: string) => void;
}

/**
 * RangePicker `onChange` day strings → draft. antd hands over `null` (not a
 * pair) when the clear icon wipes both ends, so this must not index blindly.
 */
export function rangeDraftOf(days: readonly [string, string] | null | undefined): [string, string] {
  return [days?.[0] ?? "", days?.[1] ?? ""];
}

/**
 * Enter in a date input must not submit the host's outer `<form>` (tables often
 * sit inside one) — same guard as the keyword dropdown / cards search box.
 * The picker still sees the key first (React bubbles inner → outer).
 */
export function swallowEnter(event: KeyboardEvent<HTMLElement>): void {
  if (event.key === "Enter") event.preventDefault();
}

function toDay(value: string): Dayjs | null {
  // dayjs reads a bare `YYYY-MM-DD` as a local calendar day (no UTC shift), which is what the picker shows.
  return value ? dayjs(value) : null;
}

/**
 * The funnel body. The picked range is a local draft until 确定 — same rule as
 * the keyword dropdown (writing the URL on every click floods the back button).
 * The draft follows the applied range when it changes from outside.
 */
function DateRangeDropdown({ close, from, to, copy, testId, presets, clock, onApply }: DropdownProps) {
  const labels = useDateRangeLabels(copy);
  const presetItems = useDatePresetItems(presets, labels.presets, clock);
  const applied = `${from}|${to}`;
  const [seen, setSeen] = useState(applied);
  const [draft, setDraft] = useState<[string, string]>([from, to]);
  if (seen !== applied) {
    setSeen(applied);
    setDraft([from, to]);
  }
  const apply = () => {
    onApply(draft[0], draft[1]);
    close();
  };
  const reset = () => {
    setDraft(["", ""]);
    onApply("", "");
    close();
  };
  return (
    <div className="space-y-2 p-2" data-test-id={testId}>
      <div data-test-id={`${testId}-picker`} onKeyDown={swallowEnter}>
        <DatePicker.RangePicker
          value={[toDay(draft[0]), toDay(draft[1])]}
          format={DATE_RANGE_DAY_FORMAT}
          // Open-ended ranges: "since the 1st" / "up to the 15th" are real questions.
          allowEmpty={[true, true]}
          placeholder={[labels.start, labels.end]}
          // 选预设只改草稿,仍由「确定」提交。
          {...(presetItems.length > 0 ? { presets: rangePickerPresetsOf(presetItems) } : {})}
          // No `getPopupContainer`: antd's `.ant-table-filter-dropdown` is
          // `overflow: hidden`, so a panel mounted inside it is clipped. The
          // panel portals to `document.body` and still counts as "inside" the
          // funnel: both are @rc-component/trigger popups, and the picker's
          // trigger registers its panel with the enclosing dropdown's trigger
          // (TriggerContext `registerSubPopup`), whose outside-click check
          // (`inPopupOrChild`) covers sub-popups. antd's z-index context
          // stacks the nested panel above the dropdown.
          onChange={(_dates, days) => setDraft(rangeDraftOf(days as [string, string] | null))}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="outline" onClick={reset} testId={`${testId}-reset`}>
          {labels.reset}
        </Button>
        <Button type="button" size="sm" variant="primary" onClick={apply} testId={`${testId}-submit`}>
          {labels.confirm}
        </Button>
      </div>
    </div>
  );
}

/** 390px 宽下两行大致放得下的预设数。 */
const PRESET_WRAP_LIMIT = 6;

interface PresetChipsProps {
  ids: readonly DatePresetId[] | undefined;
  labels: DateRangeLabels;
  clock?: AppClock;
  testId: string;
  /** 已生效区间;与某个预设相同时该按钮标为按下。 */
  from: string;
  to: string;
  onPick: (from: string, to: string) => void;
}

/**
 * 手机工具条的预设行:一排小号描边按钮,最多折两行,再多则横向滚动(390px 宽也放得下)。
 * 没有可显示的预设时不渲染。
 */
export function DateRangePresetChips({ ids, labels, clock, testId, from, to, onPick }: PresetChipsProps) {
  const items = useDatePresetItems(ids, labels.presets, clock);
  if (items.length === 0) return null;
  // 少量预设自然折行;较多时固定两行按列排开,超出部分横向滚动。
  const layout =
    items.length > PRESET_WRAP_LIMIT
      ? "grid auto-cols-max grid-flow-col grid-rows-2 overflow-x-auto"
      : "flex flex-wrap";
  return (
    <div className={`${layout} w-full gap-1`} data-part="date-range-presets" role="group" aria-label={labels.quickRanges}>
      <DatePresetButtons items={items} from={from} to={to} testId={testId} onPick={(item) => onPick(item.from, item.to)} />
    </div>
  );
}
