/**
 * EntityPicker 的选项整理(重排、分组、选项内容);同一套也供表头检索建议(`searchColumn({ suggest })`)用,
 * 两处的排序、分组与命中高亮因此一致。`.ts` 用 createElement:`./antd/*` 通配只暴露 `.tsx`,这里不进公共 API。
 */
import type { SelectProps } from "antd";
import { createElement, type ReactNode } from "react";

import { HighlightText } from "../primitives/highlight-text";
import { rankChineseHits, type ChineseQuerySubject } from "../search/chinese-query";
import type { EntityPickerItem, EntityPickerLabels, EntityPickerOptionContext, EntityPickerProps } from "./entity-picker";

export type PickerOption = NonNullable<SelectProps["options"]>[number];

/** 整理选项用到的宿主 props(只取这几项,调用方可按它们做 memo 键)。 */
export type OptionSourceProps<T extends EntityPickerItem> = Pick<EntityPickerProps<T>, "getLabel" | "getSubject" | "groupOf" | "excludeIds"> & {
  labels?: Pick<Partial<EntityPickerLabels>, "recent">;
};

export interface BuildOptionsInput<T extends EntityPickerItem> {
  query: string;
  results: readonly T[];
  recentItems: readonly T[];
  selectedIds: readonly string[];
  props: OptionSourceProps<T>;
}

/** 给了 `getSubject` 且有关键字时按 `rankChineseHits` 重排本页。 */
export function rankResults<T extends EntityPickerItem>(query: string, results: readonly T[], getSubject?: (item: T) => ChineseQuerySubject): T[] {
  if (!getSubject || !query.trim()) return [...results];
  const hits = rankChineseHits(query, results, getSubject);
  // 服务端可能按客户端看不到的字段命中(规格、备注),未命中的保留在后,不让记录消失。
  const hitIds = new Set(hits.map((item) => item.id));
  return [...hits, ...results.filter((item) => !hitIds.has(item.id))];
}

/** 宿主的 getLabel 碰上旧结构的记录(多见于最近使用)可能抛错:返回 null,由调用方跳过该条。 */
export function safeLabel<T extends EntityPickerItem>(item: T, getLabel: (item: T) => string): string | null {
  try {
    const label = getLabel(item);
    return typeof label === "string" ? label : null;
  } catch {
    return null;
  }
}

function toOptions<T extends EntityPickerItem>(items: readonly T[], getLabel: (item: T) => string): PickerOption[] {
  const out: PickerOption[] = [];
  for (const item of items) {
    const label = safeLabel(item, getLabel);
    if (label !== null) out.push({ value: item.id, label });
  }
  return out;
}

/** allowText:关键字(trim)与任何选项 id / 名称都不相同时,把它做成一条选项;搜索中放最前便于回车。 */
export function withTypedOption(options: PickerOption[], query: string, loading: boolean): PickerOption[] {
  const typed = query.trim();
  if (!typed) return options;
  const flat = options.flatMap((option) => ("options" in option && Array.isArray(option.options) ? option.options : [option]));
  if (flat.some((option) => option.value === typed || option.label === typed)) return options;
  const own: PickerOption = { value: typed, label: typed };
  return loading ? [own, ...options] : [...options, own];
}

export function buildOptions<T extends EntityPickerItem>(input: BuildOptionsInput<T>): PickerOption[] {
  const { props, selectedIds } = input;
  const chosen = new Set(selectedIds);
  const blocked = new Set((props.excludeIds ?? []).filter((id) => !chosen.has(id)));
  const allowed = (item: T) => !blocked.has(item.id);
  const recent = input.query.trim() ? [] : input.recentItems.filter(allowed);
  const recentIds = new Set(recent.map((item) => item.id));
  const main = rankResults(input.query, input.results, props.getSubject).filter((item) => allowed(item) && !recentIds.has(item.id));
  const recentOptions = toOptions(recent, props.getLabel);
  const recentLabel = props.labels?.recent;
  const grouped = recentLabel && recentOptions.length ? [{ label: recentLabel, options: recentOptions }] : recentOptions;
  // 已选但不在本页的 id 不塞进选项(否则多选搜「李」时一串无关的已选项压在最前);名字交给 labelRender。
  return [...grouped, ...groupedOptions(main, input.results, props)];
}

/** 宿主的 groupOf 抛错时按不分组处理。 */
function safeGroup<T extends EntityPickerItem>(item: T, groupOf: (item: T) => string | null | undefined): string | null {
  try {
    const group = groupOf(item);
    return typeof group === "string" && group.trim() ? group : null;
  } catch {
    return null;
  }
}

/** 按标题收集分组成员,组内按宿主 `load` 给的顺序。 */
function membersByGroup<T extends EntityPickerItem>(items: readonly T[], loaded: readonly T[], groupOf: (item: T) => string | null | undefined) {
  const loadOrder = new Map(loaded.map((item, index) => [item.id, index]));
  const position = (item: T) => loadOrder.get(item.id) ?? Number.MAX_SAFE_INTEGER;
  const members = new Map<string, T[]>();
  for (const item of items) {
    const group = safeGroup(item, groupOf);
    if (group === null) continue;
    const list = members.get(group);
    if (list) list.push(item);
    else members.set(group, [item]);
  }
  for (const list of members.values()) list.sort((left, right) => position(left) - position(right));
  return members;
}

/** 一段选项:`title` 为 null 是不分组的单条,否则是一个分组的全部成员。 */
export interface ItemGroup<T> {
  title: string | null;
  items: T[];
}

/**
 * `groupOf`:同一标题收进一个分组,分组的位置取排序后该组第一条出现处;组内按宿主 `load` 给的顺序
 * (宿主据此把总公司排在成员前,关键字只命中成员时也不倒过来);不分组的平铺在原位。
 */
export function groupItems<T extends EntityPickerItem>(items: readonly T[], loaded: readonly T[], groupOf?: (item: T) => string | null | undefined): ItemGroup<T>[] {
  if (!groupOf) return items.map((item) => ({ title: null, items: [item] }));
  const members = membersByGroup(items, loaded, groupOf);
  const placed = new Set<string>();
  const out: ItemGroup<T>[] = [];
  for (const item of items) {
    const group = safeGroup(item, groupOf);
    if (group === null) {
      out.push({ title: null, items: [item] });
    } else if (!placed.has(group)) {
      placed.add(group);
      out.push({ title: group, items: members.get(group) ?? [] });
    }
  }
  return out;
}

function groupedOptions<T extends EntityPickerItem>(items: readonly T[], loaded: readonly T[], props: OptionSourceProps<T>): PickerOption[] {
  return groupItems(items, loaded, props.groupOf).flatMap(({ title, items: members }) => {
    const options = toOptions(members, props.getLabel);
    if (title === null) return options;
    return options.length ? [{ label: title, title, options }] : [];
  });
}

/** 选项内容的来源:宿主的 `renderOption` 与 `getSubject`,关键字取输入框里的文字(未 trim)。 */
export interface OptionContentInput<T> {
  query: string;
  getSubject?: (item: T) => ChineseQuerySubject;
  renderOption?: (item: T, context: EntityPickerOptionContext) => ReactNode;
}

/** 默认选项内容:标出关键字命中的名称;宿主的 `getSubject` 给了拼音列时拼音 / 首字母命中也能标出。 */
function highlightedLabel<T>(label: ReactNode, item: T | undefined, input: OptionContentInput<T>): ReactNode {
  if (typeof label !== "string") return label;
  let subject: ChineseQuerySubject | undefined;
  try {
    subject = item && input.getSubject ? input.getSubject(item) : undefined;
  } catch {
    subject = undefined;
  }
  return createElement(HighlightText, { text: label, query: input.query, subject });
}

/** 一条选项的内容:宿主 `renderOption`(抛错时退回名称,旧结构的最近使用记录不让整个列表崩溃),否则高亮后的名称。 */
export function optionContent<T>(item: T | undefined, label: ReactNode, input: OptionContentInput<T>): ReactNode {
  if (!input.renderOption || !item) return highlightedLabel(label, item, input);
  try {
    return input.renderOption(item, { query: input.query });
  } catch {
    return highlightedLabel(label, item, input);
  }
}

/** 选项多于此数才自动启用虚拟滚动:一页通常 20 条左右,不需要;超大目录(整库一次拉回)才值得。分组标题与选项在 rc-select 里是同一个扁平列表的行,虚拟滚动下分组照常显示。 */
export const ENTITY_VIRTUAL_THRESHOLD = 100;

/** 选项总数(分组标题不计,只数组内的选项)。 */
export function optionCountOf(options: readonly PickerOption[]): number {
  let count = 0;
  for (const option of options) count += "options" in option && Array.isArray(option.options) ? option.options.length : 1;
  return count;
}
