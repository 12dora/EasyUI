"use client";

/**
 * `FieldSelect` 选项的说明与附注(下拉里的展示,已选值框不变):
 * - `description`:标签下方的淡色第二行(同 `FieldAutoComplete` 的选项说明);
 * - `meta`:选项右侧右对齐的附注槽,接 `ReactNode`(宿主渲染的指标值等),库不规定内容;
 * - 已选值框只显示 `label`(单行规则不变),`title` 也是 `label`;
 * - 开了搜索(`showSearch`)且宿主没给 `filterOption` / `optionFilterProp` 时,按 label、说明文字(字符串时)与取值过滤(含拼音 / 首字母);
 *   宿主给了 `optionFilterProp` 就按它(要匹配说明写 `["label", "description"]`);
 * - `subject`:选项自带检索主体(含 `namePinyin` / `namePinyinInitials`,选项文字里没有拼音,只能由宿主给);
 *   有任一选项带它且宿主没定过滤方式时,搜索按它过滤并按相关度排序(`rankChineseHits` 同一口径),不带的选项仍按 label / 说明 / 取值;
 * - 宿主自己给了 `optionRender` 时以宿主为准。
 *
 * 本文件是 `.ts`(用 createElement):`package.json` 的 `./antd/*` 通配只暴露 `.tsx`,`hasOptionMeta` / `optionMetaProps` 因此不进公共 API;
 * 只有 `FieldSelectOption` 类型经 `antd/index` 对外。
 */

import type { SelectProps } from "antd";
import type { DefaultOptionType } from "antd/es/select";
import { createElement, type ReactNode } from "react";

import { chineseHitRank, matchesChineseQuery, type ChineseQuerySubject } from "../search/chinese-query";
import { fieldNamesOf, type ResolvedOption } from "./field-select-options";

/** `FieldSelect` 的选项对象:`SelectProps["options"]` 的一项,多出下拉里的说明与附注。 */
export interface FieldSelectOption extends DefaultOptionType {
  /** 标签下方的第二行(如「中英文 · 200 段盲审」);已选值框里不显示,字符串时参与搜索。 */
  description?: ReactNode;
  /** 右对齐的附注槽(如宿主渲染的指标值);已选值框里不显示。 */
  meta?: ReactNode;
  /** 搜索用的检索主体(如 `{ name, namePinyin, namePinyinInitials }`):「wxm」能搜到「王小明」;不显示。 */
  subject?: ChineseQuerySubject;
}

type OptionRender = NonNullable<SelectProps["optionRender"]>;
type ShowSearch = SelectProps["showSearch"];

function present(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

/** 有任一选项带说明 / 附注:才接管下拉里的选项渲染。 */
function hasOptionMeta(options: readonly ResolvedOption[]): boolean {
  return options.some((option) => present(option.description) || present(option.meta));
}

function textOf(node: unknown): string {
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}

function OptionBody({ label, description, meta }: { label: ReactNode; description: ReactNode; meta: ReactNode }) {
  return createElement(
    "div",
    { className: "flex min-w-0 items-start gap-3" },
    createElement(
      "div",
      { className: "min-w-0 flex-1" },
      createElement("div", { className: "truncate" }, label),
      present(description)
        ? createElement("div", { "data-part": "option-description", className: "truncate text-caption text-ink-soft" }, description)
        : null,
    ),
    present(meta) ? createElement("div", { "data-part": "option-meta", className: "shrink-0 text-caption tabular-nums" }, meta) : null,
  );
}

const renderOption: OptionRender = (item) => {
  const data = item.data as { description?: ReactNode; meta?: ReactNode };
  const label = typeof item.label === "number" ? item.label : item.label || (item.value as ReactNode);
  if (!present(data.description) && !present(data.meta)) return label;
  return createElement(OptionBody, { label, description: data.description, meta: data.meta });
};

type FilterOption = (input: string, option?: DefaultOptionType) => boolean;
type FilterSort = (left: DefaultOptionType, right: DefaultOptionType, info: { searchValue: string }) => number;

/** 有任一选项带 `subject`:搜索改按它过滤、按相关度排序。 */
function hasOptionSubject(options: readonly ResolvedOption[]): boolean {
  return options.some((option) => option.subject !== undefined && option.subject !== null);
}

/** 选项自带的检索主体,没有时由 label、字符串说明与取值拼成。 */
function subjectOf(option: DefaultOptionType, names: ReturnType<typeof fieldNamesOf>): ChineseQuerySubject {
  const record = option as Record<string, unknown>;
  const own = record.subject as ChineseQuerySubject | null | undefined;
  if (own) return own;
  return { name: textOf(record[names.label]), aliases: [textOf(record.description)], codes: [textOf(record[names.value])] };
}

function filterOf(names: ReturnType<typeof fieldNamesOf>): FilterOption {
  return (input, option) => (option ? matchesChineseQuery(input, subjectOf(option, names)) : false);
}

/** 过滤后的顺序:完全相同 > 别名 > 名称 > 编码 > 拼音 > 首字母,同档保持原顺序(排序稳定)。 */
function sortOf(names: ReturnType<typeof fieldNamesOf>): FilterSort {
  const rankOf = (option: DefaultOptionType, query: string) => chineseHitRank(query, subjectOf(option, names)) ?? Number.MAX_SAFE_INTEGER;
  return (left, right, { searchValue }) => (searchValue.trim() ? rankOf(left, searchValue) - rankOf(right, searchValue) : 0);
}

/** 多选形态(`multiple` / `tags`):值是数组。`FieldSelect` 与搜索配置共用的唯一判定。 */
export function isMultipleMode(mode: SelectProps["mode"]): boolean {
  return mode === "multiple" || mode === "tags";
}

/** 搜索配置:`showSearch` 为 true / 对象,或多选 / 标签模式(antd 缺省带搜索)。 */
function searchConfig(select: SelectProps): Exclude<ShowSearch, boolean | undefined> | null {
  const { showSearch, mode } = select;
  if (showSearch === true || (showSearch === undefined && isMultipleMode(mode))) return {};
  return typeof showSearch === "object" ? showSearch : null;
}

/** 宿主没定过滤方式时,搜索框同时匹配 label 与说明文字;带 `subject` 时按它过滤并排序(宿主给了 `filterSort` 以宿主为准)。 */
function searchProps(select: SelectProps, ranked: boolean): Pick<SelectProps, "showSearch"> | null {
  const config = searchConfig(select);
  if (!config) return null;
  const decided = config.filterOption !== undefined || config.optionFilterProp !== undefined;
  if (decided || select.filterOption !== undefined || select.optionFilterProp !== undefined) return null;
  const names = fieldNamesOf(select.fieldNames);
  const hostSort = config.filterSort ?? select.filterSort;
  const sort = ranked && !hostSort ? { filterSort: sortOf(names) } : {};
  return { showSearch: { ...config, filterOption: filterOf(names), ...sort } };
}

/**
 * 带说明 / 附注 / 检索主体的选项:返回要并进 Select 的 props(说明 / 附注 → `optionRender`;缺省的中文检索)。
 * 都没有时返回空对象,下拉与搜索与原来一致;宿主自己给了 `optionRender` 时渲染归宿主,检索照常接管。
 */
export function optionMetaProps(select: SelectProps, options: readonly ResolvedOption[]): Pick<SelectProps, "optionRender" | "showSearch"> {
  const meta = hasOptionMeta(options);
  const ranked = hasOptionSubject(options);
  if (!ranked && (select.optionRender || !meta)) return {};
  const render = meta && !select.optionRender ? { optionRender: renderOption } : {};
  return { ...render, ...searchProps(select, ranked) };
}
