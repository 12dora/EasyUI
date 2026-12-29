"use client";

/**
 * 列设置浮层:勾选显隐、拖动 / 上移下移调顺序、重置。按钮 + `AnchoredPopover`(点外面 / Esc 关闭并还焦)
 * + `SortableList`(拖柄、键盘、读屏播报、紧凑版式的上移下移都是它的)。
 *
 * 钉住的列、`required` 列、动作列勾选框禁用、不能拖动(钉在起始侧的排在列表上方,其余在下方,同表格);
 * 有筛选值的列不能隐藏(隐藏后表头筛选控件消失、筛选照样生效);最后一列可见列不能再取消。
 * 组件本身不持有状态:`value` + `onChange`(表格的 `columnSettings` 自动接好;宿主把按钮放在自己的
 * 工具条上时,用 `useColumnState` 拿状态,同一份交给表格的 `columnState`)。
 */

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { ColumnsType } from "antd/es/table";

import { Icon } from "../icons/icon";
import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { AnchoredPopover } from "../primitives/anchored-popover";
import { Button } from "../primitives/button";
import { Checkbox } from "../primitives/checkbox";
import { SortableList } from "../sortable/sortable-list";
import { useCompactLayout } from "../primitives/use-compact-layout";
import { reorderKeys } from "../sortable/sortable-model";
import { useDefaultLabels } from "../use-default-labels";
import { COLUMN_SETTINGS_LABEL_CATALOG, type ColumnSettingsLabels } from "./column-settings-labels";
import { EMPTY_COLUMN_STATE, isEmptyColumnState, resolveColumnState, settingsItemsOf, type ColumnSettingsItem, type ColumnState } from "./column-state";

export interface ColumnSettingsProps<T> {
  /** 表格的列(未经列状态处理的那一份)。 */
  columns: ColumnsType<T>;
  value: ColumnState;
  onChange: (next: ColumnState) => void;
  labels?: Partial<ColumnSettingsLabels>;
  locale?: UiLocale;
  /** 拖动排序的让位动效(同 `SortableList`)。 */
  motion?: MotionProp;
  /** 触发按钮 → `data-test-id`;浮层 `${testId}-panel`,全选 `-all`,重置 `-reset`,每列勾选框 `-item-<key>`。 */
  testId?: string;
}

// 紧凑浮层:224px 宽、4px 内边距;表头行与每一列都是 28px 行(与 `SortableList variant="compact"` 同一行距)。
const PANEL_CLASS = "flex w-56 max-h-96 flex-col overflow-y-auto rounded-[var(--radius-control)] border border-ink/10 bg-paper p-1 outline-none";
const HEADER_CLASS = "mb-1 flex h-7 shrink-0 items-center gap-1 border-b border-hairline px-2";
const LOCKED_CLASS = "flex items-center gap-1 rounded-[var(--radius-control)] px-2 py-1 text-body text-ink";
/** 勾选框行:去掉表单行的 32px 最小高度(`!`:Checkbox 自带的 `min-h-8` 在样式表里排在 `min-h-0` 之后,不加压不过)。 */
const CHECK_ROW_CLASS = "min-h-0 w-full";

function part(testId: string | undefined, name: string): string | undefined {
  return testId ? `${testId}-${name}` : undefined;
}

interface Model {
  movable: ColumnSettingsItem[];
  locked: ColumnSettingsItem[];
  /** 钉在起始侧的锁定列(列表上方)/ 其余锁定列(列表下方)。 */
  before: ColumnSettingsItem[];
  after: ColumnSettingsItem[];
  hidden: Set<string>;
  resolved: ColumnState;
}

function useModel<T>(columns: ColumnsType<T>, value: ColumnState): Model {
  return useMemo(() => {
    const resolved = resolveColumnState(columns, value);
    const items = settingsItemsOf(columns);
    const byId = new Map(items.map((item) => [item.id, item]));
    const movable = resolved.order.flatMap((id) => byId.get(id) ?? []);
    const locked = items.filter((item) => item.locked);
    const before = locked.filter((item) => item.start);
    const after = locked.filter((item) => !item.start);
    return { movable, locked, before, after, hidden: new Set(resolved.hidden), resolved };
  }, [columns, value]);
}

/** 「显示」全选框:半选时 `indeterminate`。 */
function AllCheckbox({ label, checked, mixed, onChange, testId }: { label: string; checked: boolean; mixed: boolean; onChange: (next: boolean) => void; testId?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return <Checkbox ref={ref} label={label} checked={checked} onChange={(event) => onChange(event.target.checked)} wrapperClassName="min-h-0" testId={testId} />;
}

/** 拖柄位的占位(20px 框,同紧凑拖柄):表头与锁定列的勾选框与可排序项对齐。紧凑版式(上移下移在行尾)不占位。 */
function GripSpace({ compact }: { compact: boolean }) {
  return compact ? null : <span aria-hidden="true" className="inline-flex h-5 w-5 shrink-0" />;
}

/** 锁定列(不能拖动):左侧留出拖柄的位置,与可排序项对齐。 */
function LockedList({ items, row, compact }: { items: readonly ColumnSettingsItem[]; row: (item: ColumnSettingsItem) => ReactNode; compact: boolean }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col">
      {items.map((item) => (
        <li key={item.id} className={LOCKED_CLASS}>
          <GripSpace compact={compact} />
          <div className="min-w-0 flex-1">{row(item)}</div>
        </li>
      ))}
    </ul>
  );
}

interface PanelProps<T> extends ColumnSettingsProps<T> {
  labels: ColumnSettingsLabels;
}

function SettingsPanel<T>({ columns, value, onChange, labels, locale, motion, testId }: PanelProps<T>) {
  const { movable, locked, before, after, hidden, resolved } = useModel(columns, value);
  const compact = useCompactLayout();
  const visibleCount = movable.length - hidden.size + locked.length;
  const toggle = (id: string, show: boolean) => {
    const next = show ? resolved.hidden.filter((key) => key !== id) : [...resolved.hidden, id];
    onChange({ ...resolved, hidden: next });
  };
  // 全部隐藏时至少留一列(没有锁定列时留第一列)。
  const toggleAll = (show: boolean) => {
    const keep = locked.length > 0 ? [] : movable.slice(0, 1).map((item) => item.id);
    const hideable = movable.filter((item) => !item.filtered && !keep.includes(item.id)).map((item) => item.id);
    onChange({ ...resolved, hidden: show ? [] : hideable });
  };
  const row = (item: ColumnSettingsItem): ReactNode => {
    const shown = !hidden.has(item.id);
    return (
      <Checkbox
        label={item.title}
        checked={item.locked || shown}
        disabled={item.locked || item.filtered || (shown && visibleCount <= 1)}
        onChange={(event) => toggle(item.id, event.target.checked)}
        wrapperClassName={CHECK_ROW_CLASS}
        testId={part(testId, `item-${item.id}`)}
      />
    );
  };
  return (
    <>
      <div className={HEADER_CLASS}>
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <GripSpace compact={compact} />
          <AllCheckbox label={labels.show} checked={hidden.size === 0} mixed={hidden.size > 0 && hidden.size < movable.length} onChange={toggleAll} testId={part(testId, "all")} />
        </div>
        <Button variant="ghost" size="xs" disabled={isEmptyColumnState(resolved)} onClick={() => onChange(EMPTY_COLUMN_STATE)} testId={part(testId, "reset")}>
          {labels.reset}
        </Button>
      </div>
      <LockedList items={before} row={row} compact={compact} />
      {movable.length > 0 ? (
        <SortableList
          items={movable}
          itemKey={(item) => item.id}
          renderItem={(item) => row(item)}
          onReorder={(from, to) => onChange({ ...resolved, order: reorderKeys(resolved.order, from, to) })}
          compact={compact}
          variant="compact"
          locale={locale}
          motion={motion}
          aria-label={labels.columnSettings}
          testId={part(testId, "list")}
        />
      ) : null}
      <LockedList items={after} row={row} compact={compact} />
    </>
  );
}

/** 列设置按钮 + 浮层。 */
export function ColumnSettings<T>(props: ColumnSettingsProps<T>) {
  const labels = useDefaultLabels(COLUMN_SETTINGS_LABEL_CATALOG, props.labels, props.locale);
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (open) panelRef.current?.querySelector<HTMLElement>("input:not([disabled]),button:not([disabled])")?.focus();
  }, [open]);
  return (
    <>
      <Button
        ref={anchorRef}
        variant="ghost"
        size="sm"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
        testId={props.testId}
      >
        <Icon glyph="table" size={14} />
        {labels.columnSettings}
      </Button>
      <AnchoredPopover
        ref={panelRef}
        open={open}
        anchorRef={anchorRef}
        placement="bottom-end"
        onDismiss={() => setOpen(false)}
        id={panelId}
        role="dialog"
        aria-label={labels.columnSettings}
        className={PANEL_CLASS}
        testId={part(props.testId, "panel")}
      >
        <SettingsPanel {...props} labels={labels} />
      </AnchoredPopover>
    </>
  );
}
