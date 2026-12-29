"use client";

import type { UiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { partId } from "../primitives/test-id";
import { useDefaultLabels } from "../use-default-labels";
import { FacetGroupView, type FacetHeadingLevel, type FacetPanelSize } from "./facet-panel-group";
import { FACET_PANEL_LABEL_CATALOG, type FacetPanelLabels } from "./facet-panel-labels";
import { facetSelectedCount, type FacetGroup } from "./facet-panel-model";

export { FACET_PANEL_LABEL_CATALOG, type FacetPanelLabels } from "./facet-panel-labels";
export type { FacetHeadingLevel, FacetPanelSize } from "./facet-panel-group";

export interface FacetPanelProps {
  /** 分面分组,顺序即显示顺序;每组的 `selected` 受控(通常来自 URL / 检索条件)。 */
  groups: readonly FacetGroup[];
  /** 勾选 / 取消后该组的完整选中值(勾选追加到末尾)。 */
  onChange: (groupKey: string, selected: string[]) => void;
  /** 分组「清除」;不给则以 `onChange(groupKey, [])` 清除。 */
  onClearGroup?: (groupKey: string) => void;
  /** 「清除全部」;不给则不显示该按钮(没有已选项时也不显示)。 */
  onClearAll?: () => void;
  /** 密度,缺省 `md`;窄侧栏(`CollapsibleRail`)用 `sm`。 */
  size?: FacetPanelSize;
  /** 分组标题的标题级别,缺省 3(页面 h1 → 区块 h2 → 分面 h3)。 */
  headingLevel?: FacetHeadingLevel;
  labels?: Partial<FacetPanelLabels>;
  locale?: UiLocale;
  className?: string;
  /**
   * 根 `testId`;顶部 `-summary` / `-clear-all`;每组 `-group-<key>`,组内 `-clear` / `-search` / `-options` /
   * `-option-<value>`(勾选框)/ `-more` / `-loading` / `-empty` / `-no-match`。
   */
  testId?: string;
}

interface SummaryProps {
  count: number;
  text: FacetPanelLabels;
  onClearAll?: () => void;
  testId?: string;
}

/**
 * 顶部一行:已选计数 + 清除全部。`role="status"` 的节点始终挂着(没有已选项时为空、整行视觉隐藏),
 * 读屏才能播报「已选 N 项」的变化 —— 播报区随条件挂载 / 卸载时,第一次出现的内容不会被读出。
 */
function Summary({ count, text, onClearAll, testId }: SummaryProps) {
  const empty = count === 0;
  return (
    <div className={empty ? "sr-only" : "flex min-h-6 items-center gap-2 px-1.5"} data-part="facet-summary">
      <span className="min-w-0 flex-1 truncate text-caption text-ink-soft tabular-nums" role="status" data-test-id={partId(testId, "summary")}>
        {empty ? "" : text.selected(count)}
      </span>
      {onClearAll && !empty ? (
        <Button variant="ghost" size="xs" onClick={onClearAll} testId={partId(testId, "clear-all")}>
          {text.clearAll}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * 分面筛选面板(检索结果页左栏):多组多选勾选框 + 命中计数,组内中文 / 拼音检索,选项多时「更多 / 收起」,
 * 计数加载中画骨架。已选值受控,与列表上方的条件胶囊(`FilterBar chips`)同源,两边自然同步。
 * 宽度跟随容器,放进 `CollapsibleRail` / `SplitPane` 侧栏即可;全键盘可达(Tab 到勾选框,空格切换)。
 */
export function FacetPanel({ groups, onChange, onClearGroup, onClearAll, size = "md", headingLevel = 3, labels, locale, className = "", testId }: FacetPanelProps) {
  const text = useDefaultLabels(FACET_PANEL_LABEL_CATALOG, labels, locale);
  return (
    <div role="region" aria-label={text.panel} className={`relative flex min-w-0 flex-col gap-4 ${className}`.trim()} data-part="facet-panel" data-test-id={testId}>
      <Summary count={facetSelectedCount(groups)} text={text} onClearAll={onClearAll} testId={testId} />
      {groups.map((group) => (
        <FacetGroupView
          key={group.key}
          group={group}
          size={size}
          headingLevel={headingLevel}
          text={text}
          onChange={onChange}
          onClearGroup={onClearGroup}
          testId={partId(testId, `group-${group.key}`)}
        />
      ))}
    </div>
  );
}
