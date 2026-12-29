"use client";

/**
 * 手机卡片工具条里的实体筛选(`entityColumn`):标题 + 与表头同一个远程选择器,选中即提交、清除即撤掉。
 * 放在「筛选」折叠区里,与日期区间 / 枚举筛选同排;改动走表头那份筛选契约(`filterPatchOf`)。
 */

import { useEntityColumnLabels } from "./entity-column-filter";
import { columnKeyOf, columnTitleText, filterValuesOf } from "./table-cards-columns";
import type { MobileColumn } from "./table-columns";

interface CardsEntityFiltersProps<T> {
  columns: readonly MobileColumn<T>[];
  /** 已经是卡片根的 test id(`<testId>-cards`)。 */
  testId: string;
  onApply: (param: string, values: readonly string[]) => void;
}

/** 每个实体列一组控件;testId `<cards>-entity-<param>`,选择器 `-picker`。 */
export function CardsEntityFilters<T>({ columns, testId, onApply }: CardsEntityFiltersProps<T>) {
  return columns.map((column) => {
    const param = columnKeyOf(column);
    return (
      <CardsEntityFilter
        key={param}
        column={column}
        testId={`${testId}-entity-${param}`}
        onChange={(id) => onApply(param, id ? [id] : [])}
      />
    );
  });
}

interface CardsEntityFilterProps<T> {
  column: MobileColumn<T>;
  testId: string;
  onChange: (id: string | null) => void;
}

function CardsEntityFilter<T>({ column, testId, onChange }: CardsEntityFilterProps<T>) {
  const filter = column.entityFilter;
  const labels = useEntityColumnLabels(filter ?? {});
  if (!filter) return null;
  const title = columnTitleText(column);
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={title} data-test-id={testId}>
      <span className="text-caption text-ink-faint">{title}</span>
      <div className="min-w-0 flex-1">
        {filter.renderPicker({ value: filterValuesOf(column)[0] ?? null, onChange, testId: `${testId}-picker`, placeholder: labels.placeholder })}
      </div>
    </div>
  );
}

/** 生效中的实体筛选数(「筛选」开关上的徽标计数)。 */
export function activeEntityCount<T>(columns: readonly MobileColumn<T>[]): number {
  return columns.filter((column) => filterValuesOf(column).length > 0).length;
}
