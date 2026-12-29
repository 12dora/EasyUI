/**
 * `searchColumn({ suggest })`:表头关键词框边打边出远程建议(客户、产品……),打开即列出顶层候选(按空串加载)。
 * 单选点一条即按它的 id 筛选;`multiple` 每行带勾选框,勾选即写入、漏斗不关;`parentOf` 把下级缩进排在上级下面,
 * `getCount` 在行右侧显示计数。回车而没有高亮建议时仍按关键词检索;列不给 `param`(关键词在别的列)时只做建议:
 * 输入只收窄候选,回车没有高亮项什么也不做,「重置」只清 `suggest.param`。
 *
 * URL 里只有 `suggest.param` 的 id:芯片文字取本页建议、进程内记过的记录(按参数名一份),
 * 都没有时 `resolveLabels` 取名字。纯数据与纯函数,渲染在 `search-suggest-box.tsx`。
 */

import type { ReactNode } from "react";

import type { EntityPickerItem, EntityPickerOptionContext } from "../antd/entity-picker";
import { groupItems, rankResults, safeLabel } from "../antd/entity-picker-options";
import type { ResolveLabels } from "../antd/entity-picker-value-label";
import type { EntityLoad } from "../antd/use-entity-search";
import { subscribeAsyncData } from "../data/async-data-cache";
import type { ChineseQuerySubject } from "../search/chinese-query";
import type { SearchSuggestLabels } from "./search-suggest-labels";
import { EMPTY_TREE, suggestTreeOf, treeRows, type SuggestTree } from "./search-suggest-tree";
import type { TableQuery } from "./table-query";

/**
 * `searchColumn({ suggest })` 的配置。显示相关的几项与 `EntityPicker` / `entityColumn` 同名同形,
 * 宿主的选择器显示包(`getLabel` / `getSubject` / `groupOf` / `renderOption` / `resolveLabels`)可直接展开进来。
 */
export interface SearchSuggest<S extends EntityPickerItem> {
  /** 选中实体的 id 写进的查询参数(如 `customer_id`,多值);在表格的 `keys` 里声明。 */
  param: string;
  /** 整个 `TableQuery`(hook 的返回值):选中 / 勾选一次 `apply` 写入。 */
  table: TableQuery;
  /** 按输入远程取建议,与 `EntityPicker load` 同一契约(新输入中止旧请求)。 */
  load: EntityLoad<S>;
  getLabel(item: S): string;
  /** 给了就在客户端按 `rankChineseHits` 重排本页,并标出拼音 / 首字母命中。 */
  getSubject?(item: S): ChineseQuerySubject;
  /** 建议列表里一行的内容;不给时显示高亮后的 `getLabel`。 */
  renderOption?(item: S, context: EntityPickerOptionContext): ReactNode;
  /** 分组标题(同 `EntityPicker groupOf`),`null` / 空串不分组。 */
  groupOf?(item: S): string | null | undefined;
  /** URL 里已有 id、漏斗打开时按 id 取回记录(芯片文字)。不给时取不到名字的显示「已删除或无权限」。 */
  resolveLabels?: ResolveLabels<S>;
  /**
   * 多选:每行带勾选框,勾 / 取消即写入 `{ [param]: ids }`(首次勾选同时清掉关键词),列表与漏斗都不关,
   * 已选的各显示为可移除的芯片。缺省单选:点一条即写入它的 id 并收起列表。
   */
  multiple?: boolean;
  /**
   * 上级 id:给了就把下级缩进排在上级下面(上级不在本页时按顶层),`groupOf` 不再生效;
   * 多选时勾上级 = 写上级 id(范围由服务端展开),勾选规则见 `search-suggest-tree.ts`。
   */
  parentOf?(item: S): string | null | undefined;
  /** 标题行(如虚拟集团):按分组标题的样式显示,同样可选。 */
  isHeader?(item: S): boolean;
  /** 行右侧的计数(如该客户在当前列表里的行数);`null` / `undefined` 不显示。 */
  getCount?(item: S): number | null | undefined;
  /** 默认 250ms。 */
  debounceMs?: number;
  /** 少于几个字时显示顶层列表(按空串加载),默认 1。 */
  minChars?: number;
  /** 缺省取 `SEARCH_SUGGEST_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<SearchSuggestLabels>;
}

/** 渲染处交给建议框的绑定:关键词草稿归漏斗 / 卡片工具条所有(「查询」按钮、失焦提交要读它)。 */
export interface SearchSuggestBinding {
  draft: string;
  onDraft: (value: string) => void;
  /** 回车而没有高亮建议:按关键词检索(与不带建议时一样);只做建议的列没有关键词,不给,回车什么也不做。 */
  onSubmit?: () => void;
  /** 一次写入若干查询参数(选中、勾选、移除芯片)。 */
  onWrite: (filters: Record<string, string[]>) => void;
  placeholder?: string;
  testId: string;
  /**
   * `header` 表头漏斗(打开即聚焦并加载顶层列表);`cards` 手机工具条(检索框,聚焦时加载顶层列表,点框外收起列表)。
   * 两处都只在回车时按关键词检索,失焦不提交:点芯片的 ×、点空白收键盘都会先让输入框失焦,失焦提交会把打了一半的字当关键词写进去。
   */
  variant: "header" | "cards";
  /**
   * 表头漏斗是否展开(antd `FilterDropdownProps.visible`)。antd 关闭漏斗时不卸载内容:收起时清掉建议列表、
   * 中止在途请求,重开时重新加载,不会冒出上次的列表或晚到的结果。手机工具条常显,不给。
   */
  visible?: boolean;
}

/** 列上留下的标记(表头漏斗与手机工具条共用);记录类型只活在 `render` 的闭包里。 */
export interface SearchSuggestMark {
  param: string;
  /** 这一列有关键词(`searchColumn` 给了 `param`);只做建议的列为 false:列上的 `filteredValue` 是选中的 id,不是关键词。 */
  keyword: boolean;
  /** URL 里有选中的 id:表头图标高亮。 */
  active: boolean;
  /** 表头漏斗写入走的 `TableQuery.apply`。 */
  apply: (filters: Record<string, string[]>) => void;
  render: (binding: SearchSuggestBinding) => ReactNode;
}

/** 列表里的一行:`index` 是在整张列表里的位置(键盘高亮),`depth` 是层级缩进(顶层 0)。 */
export interface SuggestEntry<S> {
  item: S;
  index: number;
  label: string;
  depth: number;
  header: boolean;
}

/** 一段建议:`title` 为 null 是不分组的行。 */
export interface SuggestSection<S> {
  title: string | null;
  entries: SuggestEntry<S>[];
}

export interface SuggestLayout<S> {
  sections: SuggestSection<S>[];
  flat: S[];
  /** 本页的层级(没有 `parentOf` 时为空)。 */
  tree: SuggestTree;
}

function safeHeader<S extends EntityPickerItem>(item: S, isHeader: ((item: S) => boolean) | undefined): boolean {
  try {
    return isHeader?.(item) === true;
  } catch {
    return false;
  }
}

/** 分好的行(层级或分组标题) → 列表段;取名字抛错的记录跳过。 */
function layoutOf<S extends EntityPickerItem>(groups: { title: string | null; rows: { item: S; depth: number }[] }[], config: SearchSuggest<S>, tree: SuggestTree): SuggestLayout<S> {
  const flat: S[] = [];
  const sections: SuggestSection<S>[] = [];
  for (const group of groups) {
    const entries: SuggestEntry<S>[] = [];
    for (const { item, depth } of group.rows) {
      const label = safeLabel(item, config.getLabel);
      if (label === null) continue;
      entries.push({ item, index: flat.length, label, depth, header: safeHeader(item, config.isHeader) });
      flat.push(item);
    }
    if (entries.length) sections.push({ title: group.title, entries });
  }
  return { sections, flat, tree };
}

/** 本页建议:按命中重排(与 EntityPicker 同一套),再按 `parentOf` 排层级,或按 `groupOf` 分组。 */
export function suggestSections<S extends EntityPickerItem>(query: string, items: readonly S[], config: SearchSuggest<S>): SuggestLayout<S> {
  const ranked = rankResults(query, items, config.getSubject);
  if (config.parentOf) {
    const tree = suggestTreeOf(ranked, config.parentOf);
    return layoutOf([{ title: null, rows: treeRows(ranked, tree) }], config, tree);
  }
  const groups = groupItems(ranked, items, config.groupOf).map((group) => ({ title: group.title, rows: group.items.map((item) => ({ item, depth: 0 })) }));
  return layoutOf(groups, config, EMPTY_TREE);
}

/** 记过的记录上限(按参数名一份):只为芯片文字,超出时丢最早的。 */
const MEMO_LIMIT = 200;
const MEMO = new Map<string, Map<string, EntityPickerItem>>();
let watching = false;

/**
 * 清掉记过的记录。换人 / 登出时下一个人不能从芯片上看到上一个人的客户名:`clearAsyncDataCache()` 会顺带清掉
 * (首次记录时订阅它的清空事件,壳子的换人 / 登出已调用它);宿主另有身份切换路径时一并调用本函数。
 */
export function clearSearchSuggestMemo(): void {
  MEMO.clear();
}

function watchIdentity(): void {
  if (watching) return;
  watching = true;
  subscribeAsyncData((event) => {
    if (event.kind === "clear") clearSearchSuggestMemo();
  });
}

/** 选中 / 勾选时记下本页记录:漏斗重开、列表换了一页时芯片仍有名字,不必再 `resolveLabels`。 */
export function rememberItems<S extends EntityPickerItem>(param: string, items: readonly S[]): void {
  watchIdentity();
  const memo = MEMO.get(param) ?? new Map<string, EntityPickerItem>();
  for (const item of items) {
    memo.delete(item.id);
    memo.set(item.id, item);
  }
  for (const oldest of memo.keys()) {
    if (memo.size <= MEMO_LIMIT) break;
    memo.delete(oldest);
  }
  MEMO.set(param, memo);
}

/**
 * 读出记过的记录。同一参数名可能被记录结构不同的两张表写过:按调用方的 `getLabel` 取不到名字的不交回,
 * 那个 id 照常走 `resolveLabels`。
 */
export function recallItems<S extends EntityPickerItem>(param: string, getLabel: (item: S) => string): readonly S[] {
  const items = [...(MEMO.get(param)?.values() ?? [])] as S[];
  return items.filter((item) => safeLabel(item, getLabel) !== null);
}
