"use client";

/**
 * `searchColumn` 的分面:同一个表头漏斗里,关键词输入框下面一排分段切换(全部 / 集团 / 独立、在用 / 已停用 / 全部),
 * 写自己的查询参数(单值),与关键词一起由「搜索」提交、由「重置」清掉。
 *
 * 关键词与分面是**两个**查询参数,antd 的表头筛选通道一列只报一个 key(同 `dateRangeColumn` 的处境),
 * 所以带分面的检索列经 `TableQuery.apply` 一次写两个参数(一次历史记录,回到第 1 页),不走 antd 的 `confirm`。
 *
 * 缺省值:分面的「基线」= `defaultValue` → 表格默认筛选(`useTableQueryWith` 的 `defaults.filters[param]`)→ `""`。
 * 选中基线不算筛选(图标不亮);参数缺省时显示基线。值为 `""` 的选项 = 不带参数(不限)。
 * 表格声明了默认筛选的参数:当前查询里没有它(条件被清掉,列表不再按它过滤)时显示「不限」(`""`),
 * 不显示基线 —— 显示必须与列表一致。这种参数的「全部」须是显式值(如 `all`):不带参数的 URL 刷新后
 * 会回到默认值,所以选项里不许有 `""`;`defaultValue` 也不许与表格默认值不同(干净 URL 下图标会亮)。
 * 两种写法开发期都会报错。
 */

import { SegmentedToggle } from "../primitives/segmented-toggle";
import type { MobileColumn } from "./table-columns";
import type { TableQuery } from "./table-query";

export interface SearchFacetOption {
  value: string;
  label: string;
}

/** `searchColumn({ facet })` 的配置。 */
export interface SearchFacet {
  /** 查询参数名(如 `group_type`);在表格的 `keys` 里声明。 */
  param: string;
  options: readonly SearchFacetOption[];
  /** 读屏名(分段组的名字),如「客户类型」。 */
  label: string;
  /** 参数缺省时代表的选项;不给时取表格默认筛选,再缺省 `""`。 */
  defaultValue?: string;
  /** 整个 `TableQuery`(hook 的返回值):关键词与分面一次 `apply` 写入。 */
  table: TableQuery;
}

/** 列上留给渲染处(表头漏斗、手机工具条)的分面状态。 */
export interface SearchFacetState {
  param: string;
  label: string;
  options: readonly SearchFacetOption[];
  /** 当前显示的选项(参数缺省时 = 基线)。 */
  value: string;
  /** 基线:选中它不算筛选,「重置」回到它。 */
  baseline: string;
  /** 当前值不是基线:表头图标高亮、手机「筛选」计数。 */
  active: boolean;
  /** 选项 → 要写进查询参数的值(`""` 或无需落 URL 的基线 → `[]`)。 */
  valuesOf: (value: string) => string[];
  /** 一次写入关键词列与分面(带分面的表头漏斗用)。 */
  apply: (filters: Record<string, string[]>) => void;
}

/** 配置 + 当前查询 → 分面状态。 */
export function searchFacetStateOf(facet: SearchFacet): SearchFacetState {
  const query = facet.table.query;
  const tableDefault = query.defaultFilters?.[facet.param]?.[0] ?? "";
  const baseline = facet.defaultValue ?? tableDefault;
  warnFacetDefaults(facet, tableDefault);
  // 表格默认值被清掉 = 列表不按它过滤:显示「不限」,不显示基线。
  const value = query.filters[facet.param]?.[0] ?? (tableDefault ? "" : baseline);
  // 等于表格默认值的照写(序列化时省略,刷新后由默认值补回);其余基线与「不限」都不落参数。
  const valuesOf = (next: string) => (next === "" || (next === baseline && next !== tableDefault) ? [] : [next]);
  return {
    param: facet.param,
    label: facet.label,
    options: facet.options,
    value,
    baseline,
    active: value !== baseline,
    valuesOf,
    apply: (filters) => facet.table.apply({ filters }),
  };
}

const warnedFacets = new Set<string>();

/** 开发期接线检查:带表格默认值的分面不能有 `""` 选项,`defaultValue` 不能与表格默认值不同(每个参数报一次)。 */
function warnFacetDefaults(facet: SearchFacet, tableDefault: string): void {
  if (process.env.NODE_ENV === "production" || !tableDefault || warnedFacets.has(facet.param)) return;
  const emptyOption = facet.options.some((option) => option.value === "");
  const conflicting = facet.defaultValue !== undefined && facet.defaultValue !== tableDefault;
  if (!emptyOption && !conflicting) return;
  warnedFacets.add(facet.param);
  // eslint-disable-next-line no-console -- 开发期接线提示
  console.error(
    `[easyui/searchColumn] 分面「${facet.param}」有表格默认值「${tableDefault}」:` +
      (emptyOption ? "「全部」要用显式值(如 all),不能是 \"\"(不带参数的 URL 会回到默认值)。" : "") +
      (conflicting ? `defaultValue「${facet.defaultValue}」与表格默认值不同,干净 URL 下图标会亮。` : ""),
  );
}

interface FacetToggleProps {
  state: Pick<SearchFacetState, "label" | "options">;
  value: string;
  testId: string;
  onChange: (value: string) => void;
  /** 手机工具条里撑满一行。 */
  block?: boolean;
}

/** 分面的分段切换(表头漏斗与手机工具条共用)。 */
export function SearchFacetToggle({ state, value, testId, onChange, block }: FacetToggleProps) {
  return (
    <SegmentedToggle
      value={value}
      options={state.options}
      aria-label={state.label}
      testId={testId}
      size="sm"
      block={block}
      onChange={onChange}
    />
  );
}

interface CardsFacetTogglesProps<T> {
  /** 卡片工具条的检索列;带 `searchFacet` 的才出分面。 */
  columns: readonly MobileColumn<T>[];
  /** 已经是卡片根的 test id(`<testId>-cards`);分面 `<cards>-facet-<param>`。 */
  testId: string;
  onApply: (param: string, values: readonly string[]) => void;
}

/** 手机卡片工具条:检索列的分面,检索框下面同一排分段切换,选中即提交(走表头那份筛选契约)。 */
export function CardsFacetToggles<T>({ columns, testId, onApply }: CardsFacetTogglesProps<T>) {
  return columns.flatMap(({ searchFacet: facet }) =>
    facet
      ? [
          <SearchFacetToggle
            key={facet.param}
            state={facet}
            value={facet.value}
            testId={`${testId}-facet-${facet.param}`}
            onChange={(value) => onApply(facet.param, facet.valuesOf(value))}
            block
          />,
        ]
      : [],
  );
}
