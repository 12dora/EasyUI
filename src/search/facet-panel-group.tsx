"use client";

import { useId, useState, type ChangeEvent } from "react";

import { formatNumber } from "../format";
import { Button } from "../primitives/button";
import { Checkbox } from "../primitives/checkbox";
import { CollapseReveal } from "../primitives/collapse-reveal";
import { DisclosureChevron } from "../primitives/disclosure-chevron";
import { HighlightText } from "../primitives/highlight-text";
import { SearchInput } from "../primitives/search-input";
import { Skeleton } from "../primitives/skeleton";
import { partId } from "../primitives/test-id";
import { FACET_COLLAPSE_AFTER, facetVisibility, toggleFacetValue, type FacetGroup, type FacetOption } from "./facet-panel-model";
import type { FacetPanelLabels } from "./facet-panel-labels";

export type FacetPanelSize = "sm" | "md";
export type FacetHeadingLevel = 2 | 3 | 4;

/** 两档密度:sm 用于窄侧栏(行高 28px、说明字号),md 为缺省(行高 32px、正文字号)。 */
const SIZE_CLASS: Record<FacetPanelSize, { row: string; text: string }> = {
  sm: { row: "min-h-7", text: "text-caption" },
  md: { row: "min-h-8", text: "text-body" },
};

const ROW_CLASS = "flex w-full min-w-0 items-center gap-2 rounded-[var(--radius-control)] px-1.5";
const COUNT_CLASS = "ml-auto shrink-0 pl-2 text-caption text-ink-faint tabular-nums";
const NOTE_CLASS = "px-1.5 py-1 text-caption text-ink-faint";

export interface FacetGroupViewProps {
  group: FacetGroup;
  size: FacetPanelSize;
  headingLevel: FacetHeadingLevel;
  text: FacetPanelLabels;
  onChange: (groupKey: string, selected: string[]) => void;
  onClearGroup?: (groupKey: string) => void;
  testId?: string;
}

interface OptionRowProps {
  option: FacetOption;
  checked: boolean;
  query: string;
  size: FacetPanelSize;
  onToggle: (value: string, checked: boolean) => void;
  testId?: string;
}

/** 选项行内容:勾选框 + 名称(检索命中标出)+ 计数(千分位、等宽数字)。整行是 `<label>`,点名称即勾选。 */
function OptionLabel({ option, checked, query, size, onToggle, testId }: OptionRowProps) {
  // 已选中的选项即使计数变 0 也要能取消,不随 disabled 锁死。
  const disabled = Boolean(option.disabled) && !checked;
  const state = disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-ink/[0.04]";
  return (
    <label className={`${ROW_CLASS} ${SIZE_CLASS[size].row} ${SIZE_CLASS[size].text} ${state}`} title={option.label} data-part="facet-option">
      <Checkbox
        checked={checked}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onToggle(option.value, event.target.checked)}
        testId={testId}
      />
      <HighlightText text={option.label} query={query} subject={option} className="min-w-0 flex-1 truncate text-ink" />
      <span className={COUNT_CLASS} data-part="facet-count">{formatNumber(option.count)}</span>
    </label>
  );
}

interface GroupHeaderProps {
  group: FacetGroup;
  headingId: string;
  headingLevel: FacetHeadingLevel;
  text: FacetPanelLabels;
  onClear: () => void;
  testId?: string;
}

function GroupHeader({ group, headingId, headingLevel, text, onClear, testId }: GroupHeaderProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div className="flex min-h-6 min-w-0 items-center gap-2 px-1.5">
      <Heading id={headingId} className="min-w-0 flex-1 truncate text-caption font-medium text-ink-soft" title={group.label}>
        {group.label}
      </Heading>
      {group.selected.length > 0 ? (
        <Button variant="ghost" size="xs" aria-label={text.clearGroupLabel(group.label)} onClick={onClear} testId={partId(testId, "clear")}>
          {text.clearGroup}
        </Button>
      ) : null}
    </div>
  );
}

interface MoreToggleProps {
  expanded: boolean;
  hidden: number;
  listId: string;
  text: FacetPanelLabels;
  onToggle: () => void;
  testId?: string;
}

function MoreToggle({ expanded, hidden, listId, text, onToggle, testId }: MoreToggleProps) {
  return (
    <Button variant="ghost" size="xs" className="self-start tabular-nums" aria-expanded={expanded} aria-controls={listId} onClick={onToggle} testId={testId}>
      {expanded ? text.less : text.more(hidden)}
      <DisclosureChevron open={expanded} glyph="chevronDown" size={14} />
    </Button>
  );
}

interface OptionListProps {
  group: FacetGroup;
  options: readonly FacetOption[];
  visibleKeys: ReadonlySet<string>;
  query: string;
  size: FacetPanelSize;
  listId: string;
  text: FacetPanelLabels;
  onToggle: (value: string, checked: boolean) => void;
  testId?: string;
}

/**
 * 选项列表 / 加载骨架 / 无选项 / 无命中。
 * 哪些选项可见只由 `facetVisibility` 给出(`visibleKeys`):全部选项按原始顺序留在同一 `<ul>` 内,
 * 每行稳定包在 `<CollapseReveal as="li">` 中,展开勾选既不改顺序也不换父节点(焦点不丢失)。
 */
function OptionList({ group, options, visibleKeys, query, size, listId, text, onToggle, testId }: OptionListProps) {
  if (group.loading && group.options.length === 0) {
    return <div className="px-1.5 py-1" aria-busy="true" data-test-id={partId(testId, "loading")}><Skeleton lines={4} /></div>;
  }
  if (group.options.length === 0) return <p className={NOTE_CLASS} data-test-id={partId(testId, "empty")}>{text.empty}</p>;
  if (options.length === 0) return <p className={NOTE_CLASS} role="status" data-test-id={partId(testId, "no-match")}>{text.noMatch}</p>;
  const chosen = new Set(group.selected);
  return (
    <ul id={listId} className={`flex flex-col ${group.loading ? "opacity-60" : ""}`} aria-busy={group.loading || undefined} data-test-id={partId(testId, "options")}>
      {options.map((option) => (
        <CollapseReveal key={option.value} as="li" open={visibleKeys.has(option.value)} className="easy-collapse-overflow-open">
          <OptionLabel option={option} checked={chosen.has(option.value)} query={query} size={size} onToggle={onToggle} testId={partId(testId, `option-${option.value}`)} />
        </CollapseReveal>
      ))}
    </ul>
  );
}

/** 一组分面:标题(+ 清除)· 组内搜索 · 选项 · 更多 / 收起。展开与检索词是组内状态,不进宿主查询。 */
export function FacetGroupView({ group, size, headingLevel, text, onChange, onClearGroup, testId }: FacetGroupViewProps) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const headingId = useId();
  const listId = useId();
  const collapseAfter = group.collapseAfter ?? FACET_COLLAPSE_AFTER;
  const view = facetVisibility({ options: group.options, selected: group.selected, query, expanded, collapseAfter });
  const fullView = facetVisibility({ options: group.options, selected: group.selected, query, expanded: true, collapseAfter });
  const visibleKeys = new Set(view.visible.map((option) => option.value));
  const toggle = (value: string, checked: boolean) => onChange(group.key, toggleFacetValue(group.selected, value, checked));
  const clear = () => (onClearGroup ? onClearGroup(group.key) : onChange(group.key, []));
  return (
    <section role="group" aria-labelledby={headingId} className="flex min-w-0 flex-col gap-1" data-part="facet-group" data-test-id={testId}>
      <GroupHeader group={group} headingId={headingId} headingLevel={headingLevel} text={text} onClear={clear} testId={testId} />
      {group.searchable && group.options.length > 0 ? (
        <div data-part="facet-search">
          <SearchInput value={query} onChange={setQuery} debounceMs={0} submitButton={false} size="sm" width="full" placeholder={text.search(group.label)} testId={partId(testId, "search")} />
        </div>
      ) : null}
      <OptionList group={group} options={fullView.visible} visibleKeys={visibleKeys} query={query} size={size} listId={listId} text={text} onToggle={toggle} testId={testId} />
      {view.collapsible && (expanded || view.hidden > 0) ? (
        <MoreToggle expanded={expanded} hidden={view.hidden} listId={listId} text={text} onToggle={() => setExpanded((value) => !value)} testId={partId(testId, "more")} />
      ) : null}
    </section>
  );
}
