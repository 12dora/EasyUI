"use client";

import type { ReactNode } from "react";

import { DEFAULT_TABLE_DEFAULTS, useTableDefaults } from "../table-defaults";
import { hasContent } from "./has-content";

/**
 * 事实网格:卡片里的「名上值下」小事实(开票 / 回款 / 应收 / 逾期 …),固定多列。
 *
 * - 语义是 `<dl>`,每项 `div` 包 `dt`(12px 次要色)/ `dd`(14px,数字等宽)。
 * - 行缝 = `--ui-desc-row-gap`、列缝 = `--ui-desc-col-gap`(与 DescriptionList 同一组变量,随「行距」偏好:
 *   紧凑 4 / 12、适中 6 / 16、宽松 10 / 24)。卡片之间的列缝 `--ui-gap-lg` 是给卡片用的,放在卡片里面太松 ——
 *   所以不要拿 StatGrid 排卡片里的事实。
 * - `columns`(缺省 2):固定列数,不随卡片宽度变(放在 1/3 宽的小卡里也是 2 列);3 / 4 列留给整宽的卡片,
 *   手机(视口 < 48rem)上一律 2 列。
 * - 每项 `span="full"` 占满一行(卡片的主数字放第一项);`emphasize` = 16px 半粗(合计 / 关键数)。
 * - 空值(`null` / `undefined` / `""` / `false`)显示弱化占位,缺省跟随 `TableDefaultsProvider` 的 `emptyPlaceholder`;`0` 算值。
 * - 与 DescriptionList 的分工:DescriptionList `grid` 按自身宽度在 1 / 2 列之间切(详情页基本信息);
 *   FactGrid 是小卡里固定多列的数字事实。KPI 卡(可点、带涨跌 / 趋势)仍用 StatCard + StatGrid。
 * testId:根 `testId`(在 `<dl>` 上);项 `${testId}-item-<key>`。巡检按 `data-part="fact-grid"` 认它(行缝上限)。
 */
export type FactGridColumns = 2 | 3 | 4;

export interface FactGridItem {
  key: string;
  label: ReactNode;
  value: ReactNode;
  /** `"full"` = 占满一行。 */
  span?: "full";
  /** 合计 / 关键数:值用 `text-section-title font-semibold`。 */
  emphasize?: boolean;
}

export interface FactGridProps {
  items: readonly FactGridItem[];
  /** 列数,缺省 2;3 / 4 列在手机上退回 2 列。 */
  columns?: FactGridColumns;
  /** 空值占位;缺省 `TableDefaultsProvider` 的 `emptyPlaceholder`(「—」)。 */
  fallback?: ReactNode;
  /** 清单的可读名称(卡片标题已说明时不必给)。 */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  className?: string;
  testId?: string;
}

// 完整字面量,保证 Tailwind 扫描得到。
const COLUMN_CLASS: Record<FactGridColumns, string> = {
  2: "grid-cols-2",
  3: "grid-cols-3 max-md:grid-cols-2",
  4: "grid-cols-4 max-md:grid-cols-2",
};

const GRID_CLASS = "grid min-w-0 gap-x-[var(--ui-desc-col-gap,12px)] gap-y-[var(--ui-desc-row-gap,4px)] text-body";
const VALUE_CLASS = "min-w-0 break-words text-ink tabular-nums [&_a]:text-caption";

export function FactGrid({ items, columns = 2, fallback, className = "", testId, ...aria }: FactGridProps) {
  const defaults = useTableDefaults();
  const empty = fallback ?? defaults.emptyPlaceholder ?? DEFAULT_TABLE_DEFAULTS.emptyPlaceholder;
  return (
    <dl
      className={`${GRID_CLASS} ${COLUMN_CLASS[columns]} ${className}`.trim()}
      aria-label={aria["aria-label"]}
      aria-labelledby={aria["aria-labelledby"]}
      data-part="fact-grid"
      data-columns={columns}
      data-test-id={testId}
    >
      {items.map((item) => (
        <div
          key={item.key}
          className={`flex min-w-0 flex-col gap-0.5${item.span === "full" ? " col-span-full" : ""}`}
          data-part="fact-grid-item"
          data-span={item.span}
          data-emphasize={item.emphasize ? "" : undefined}
          data-test-id={testId ? `${testId}-item-${item.key}` : undefined}
        >
          <dt className="min-w-0 text-caption text-ink-soft">{item.label}</dt>
          <dd className={item.emphasize ? `${VALUE_CLASS} text-section-title font-semibold` : VALUE_CLASS}>
            {hasContent(item.value) ? item.value : <span className="text-ink-faint">{empty}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
