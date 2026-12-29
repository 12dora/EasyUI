/**
 * FacetPanel 的纯数据部分:类型、组内检索、折叠后可见的选项、勾选切换。无 React,服务端与单测可直接导入。
 */
import { matchesChineseQuery, type ChineseQuerySubject } from "./chinese-query";

/** 一个分面选项。`count` 为命中数(服务端聚合);拼音列给了才能用拼音 / 首字母检索。 */
export interface FacetOption {
  value: string;
  label: string;
  count: number;
  /** 不可选(通常 count 为 0 且未选中);已选中的选项仍可取消。 */
  disabled?: boolean;
  /** `sanreqi` 或 `san re qi`,由服务端生成。 */
  namePinyin?: string | null;
  /** `srq`。 */
  namePinyinInitials?: string | null;
  /** 别名 / 简称(如申请人简称、IPC 小类的中文名)。 */
  aliases?: readonly string[];
}

/** 一组分面(申请人、公开年、IPC 小类…)。选中值受控,由宿主随查询一起保存。 */
export interface FacetGroup {
  key: string;
  label: string;
  options: readonly FacetOption[];
  selected: readonly string[];
  /** 组内搜索框;选项多(申请人、IPC)时打开。缺省 false。 */
  searchable?: boolean;
  /** 超过多少项收起为「更多」,缺省 8;0 = 不收起。 */
  collapseAfter?: number;
  /** 计数加载中:没有选项时画骨架,有旧选项时保留并标 `aria-busy`。 */
  loading?: boolean;
}

/** 缺省收起阈值。 */
export const FACET_COLLAPSE_AFTER = 8;

/** 选项的检索主体:名称 = 显示文字,另带拼音列与别名。 */
export function facetOptionSubject(option: FacetOption): ChineseQuerySubject {
  return {
    name: option.label,
    namePinyin: option.namePinyin,
    namePinyinInitials: option.namePinyinInitials,
    aliases: option.aliases,
  };
}

/** 组内检索:中文子串、别名、拼音 / 首字母(选项值不参与:它常是不透明的 id);空查询返回全部。 */
export function filterFacetOptions(options: readonly FacetOption[], query: string): FacetOption[] {
  if (query.trim() === "") return [...options];
  return options.filter((option) => matchesChineseQuery(query, facetOptionSubject(option)));
}

export interface FacetVisibility {
  /** 当前要画的选项(原顺序)。 */
  visible: FacetOption[];
  /** 收起的选项数(「更多（N）」);检索中或已展开为 0。 */
  hidden: number;
  /** 是否需要「更多 / 收起」开关。 */
  collapsible: boolean;
}

export interface FacetVisibilityArgs {
  options: readonly FacetOption[];
  selected: readonly string[];
  query: string;
  expanded: boolean;
  collapseAfter: number;
}

/**
 * 收起时只画前 `collapseAfter` 项,但已选中的选项总是可见(排在原位置之后的也补上),
 * 用户勾过的条件不会藏进「更多」。检索时列出全部命中,不收起。
 */
export function facetVisibility({ options, selected, query, expanded, collapseAfter }: FacetVisibilityArgs): FacetVisibility {
  if (query.trim() !== "") return { visible: filterFacetOptions(options, query), hidden: 0, collapsible: false };
  const collapsible = collapseAfter > 0 && options.length > collapseAfter;
  if (!collapsible || expanded) return { visible: [...options], hidden: 0, collapsible };
  const chosen = new Set(selected);
  const visible = options.filter((option, index) => index < collapseAfter || chosen.has(option.value));
  return { visible, hidden: options.length - visible.length, collapsible };
}

/** 勾选 / 取消一项:勾选追加到末尾,取消保留其余顺序;重复勾选不重复写入。 */
export function toggleFacetValue(selected: readonly string[], value: string, checked: boolean): string[] {
  if (checked) return selected.includes(value) ? [...selected] : [...selected, value];
  return selected.filter((item) => item !== value);
}

/** 面板里全部已选项数。 */
export function facetSelectedCount(groups: readonly FacetGroup[]): number {
  return groups.reduce((sum, group) => sum + group.selected.length, 0);
}
