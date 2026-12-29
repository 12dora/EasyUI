"use client";

/**
 * 即时生效的多栏开关栅格:名称(+ 说明)在左、Switch 在右,与 FormGrid 同一套等宽列
 * (`repeat(auto-fill, minmax(C, 1fr))`),同宽的开关栅格与表单栅格列线重合。标签长短只在格内换行,不改变列数。需保存的布尔请用 FieldSwitch。
 */
import type { CSSProperties } from "react";
import { useId } from "react";

import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { FORM_COLUMN_MIN, FORM_GRID_GAP_VAR } from "./form-grid-frame";
import { Switch } from "./switch";
import { TOGGLE_GRID_LABEL_CATALOG, type ToggleGridLabels } from "./toggle-grid-labels";

export type { ToggleGridLabels } from "./toggle-grid-labels";


export interface ToggleGridItem {
  key: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  /**
   * 切换在途(写回服务端中):开关 `aria-busy` + `aria-disabled`、点击 / 空格不再回调,但**不用原生 disabled**,
   * 键盘焦点留在开关上(同 Button `busy`)。
   */
  busy?: boolean;
}

export interface ToggleGridProps {
  items: readonly ToggleGridItem[];
  onChange: (key: string, next: boolean) => void;
  labels?: Partial<ToggleGridLabels>;
  locale?: UiLocale;
  "aria-label"?: string;
  testId?: string;
  className?: string;
}

/** 列最小宽 C 与间距 G 取 FormGrid 的同一对常量(缺省 `gap="md"`),开关栅格与表单栅格落在同一套列线上。 */
const ROOT_VARS = {
  "--form-col": FORM_COLUMN_MIN,
  "--form-gap": FORM_GRID_GAP_VAR.md,
} as CSSProperties;

/** busy:外观同禁用(淡化),指针换成进行中。 */
const BUSY_SWITCH = "aria-busy:cursor-progress aria-busy:opacity-50";

/** 窄于 30rem 单列拉满;更宽与 FormGrid 同一模板:等宽列 auto-fill、最小 C、等分拉伸,列距 G。 */
const TRACKS =
  "grid w-full min-w-0 grid-cols-1 gap-[var(--form-gap)] @min-[30rem]/workspace:grid-cols-[repeat(auto-fill,minmax(var(--form-col),1fr))]";

interface CellProps {
  item: ToggleGridItem;
  onChange: (key: string, next: boolean) => void;
  testId?: string;
}

function ToggleGridCell({ item, onChange, testId }: CellProps) {
  const uid = useId();
  const controlId = `${uid}-switch`;
  const descriptionId = item.description ? `${uid}-desc` : undefined;
  const locked = Boolean(item.disabled || item.busy);
  return (
    <div className="flex min-w-0 items-center justify-between gap-3" data-part="toggle-grid-cell">
      <div className="min-w-0">
        <label htmlFor={controlId} className={`text-body text-ink ${locked ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
          {item.label}
        </label>
        {item.description ? (
          <p id={descriptionId} className="text-caption text-ink-soft">
            {item.description}
          </p>
        ) : null}
      </div>
      <Switch
        id={controlId}
        checked={item.checked}
        disabled={item.disabled}
        aria-disabled={locked || undefined}
        aria-busy={item.busy || undefined}
        className={BUSY_SWITCH}
        onChange={(next) => {
          if (!item.busy) onChange(item.key, next);
        }}
        aria-label={item.label}
        aria-describedby={descriptionId}
        testId={testId ? `${testId}-${item.key}` : undefined}
      />
    </div>
  );
}

export function ToggleGrid({ items, onChange, labels: labelsProp, locale, "aria-label": ariaLabel, testId, className = "" }: ToggleGridProps) {
  const labels = useDefaultLabels(TOGGLE_GRID_LABEL_CATALOG, labelsProp, locale);
  return (
    <div
      className={`easy-workspace w-full min-w-0 ${className}`.trim()}
      style={ROOT_VARS}
      role="group"
      aria-label={ariaLabel ?? labels.group}
      data-part="toggle-grid"
      data-form-grid=""
      data-test-id={testId}
    >
      <div className={TRACKS}>
        {items.map((item) => (
          <ToggleGridCell key={item.key} item={item} onChange={onChange} testId={testId} />
        ))}
      </div>
    </div>
  );
}
