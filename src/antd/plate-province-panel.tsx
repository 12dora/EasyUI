"use client";

/**
 * `PlateInput` 的省份面板与尾字面板(同一个字格面板):锚定浮层里的 `listbox`,省份常用一组在前、其余一组,尾字一行;每格是 `option`(按钮)。
 * 键盘:漫游 tabindex(面板里只有一个可 Tab 的省份),← / → 前后一个,↑ / ↓ 按实际排版找上下一行最近的一个(常用组与其余组之间、
 * 触屏下改列数都对),Home / End 首尾,回车 / 空格选中;Esc 关闭(全库层栈),由宿主把焦点还给输入框;Tab 离开面板即关闭。
 * 触屏(粗指针)下每个省份 ≥ 44px 命中区,列数从 8 收成 6,面板不超出手机宽度。
 */

import { useEffect, useMemo, useState, type KeyboardEvent, type FocusEvent } from "react";

import { PLATE_SUFFIX_CHOICES, orderedProvinces } from "../plate/plate";
import { verticalStepOf } from "../primitives/action-menu-keys";
import { AnchoredPopover } from "../primitives/anchored-popover";
import type { DismissReason } from "../primitives/anchored-popover-hooks";
import { partId } from "../primitives/test-id";
import type { PlateInputLabels } from "./plate-input-labels";

/** 面板关闭的原因:Esc、点外面、Tab 离开面板。 */
export type ProvincePanelCloseReason = DismissReason | "leave";

export interface ProvincePanelProps {
  open: boolean;
  anchorRef: { current: HTMLElement | null };
  id: string;
  current: string;
  frequent: readonly string[] | undefined;
  labels: PlateInputLabels;
  /** 打开时把焦点放进面板(键盘打开);鼠标打开时焦点留在输入框。 */
  focusOnOpen: boolean;
  onPick: (province: string) => void;
  onClose: (reason: ProvincePanelCloseReason) => void;
  testId?: string;
}

/** 完整字面量,Tailwind 才扫得到。 */
const PANEL_CLASS = "rounded-[var(--radius-control)] border border-ink/10 bg-paper py-1 text-body text-ink outline-none";
const GRID_CLASS = "grid grid-cols-8 gap-1 px-2 pointer-coarse:grid-cols-6";
const CELL_CLASS =
  "inline-flex size-7 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border-0 bg-transparent p-0 text-body text-ink hover:bg-paper-deep aria-selected:bg-primary/10 aria-selected:text-primary focus-visible:outline-2 focus-visible:outline-primary pointer-coarse:size-11";
const GROUP_TITLE_CLASS = "px-3 pt-1 pb-1 text-caption text-ink-soft";
function cellsOf(panel: HTMLElement): HTMLElement[] {
  return [...panel.querySelectorAll<HTMLElement>("[role='option']")];
}

/** ↑ / ↓:上 / 下一行(按排版,不按序号)里横向中心最近的一个;没有就不动。 */
function verticalTarget(cells: readonly HTMLElement[], from: number, down: boolean): number {
  const origin = cells[from]?.getBoundingClientRect();
  if (!origin) return from;
  const centre = origin.left + origin.width / 2;
  const rows = cells.map((cell, index) => ({ index, rect: cell.getBoundingClientRect() })).filter(({ rect }) => (down ? rect.top > origin.top + 1 : rect.top < origin.top - 1));
  if (rows.length === 0) return from;
  const rowTop = down ? Math.min(...rows.map(({ rect }) => rect.top)) : Math.max(...rows.map(({ rect }) => rect.top));
  const row = rows.filter(({ rect }) => Math.abs(rect.top - rowTop) <= 1);
  const distance = (rect: DOMRect) => Math.abs(rect.left + rect.width / 2 - centre);
  return row.reduce((best, item) => (distance(item.rect) < distance(best.rect) ? item : best)).index;
}

function nextIndex(key: string, cells: readonly HTMLElement[], from: number): number | undefined {
  const last = cells.length - 1;
  if (key === "ArrowRight") return Math.min(last, from + 1);
  if (key === "ArrowLeft") return Math.max(0, from - 1);
  if (key === "Home") return 0;
  if (key === "End") return last;
  const step = verticalStepOf(key);
  return step === null ? undefined : verticalTarget(cells, from, step > 0);
}

/** 面板里的一格:`value` 选中后回调的值,`text` 显示的字(缺省同 `value`)。 */
interface CharOption {
  value: string;
  text?: string;
}

interface CharCellsProps {
  options: readonly CharOption[];
  offset: number;
  focusIndex: number;
  current: string;
  onPick: (value: string) => void;
  part: string;
  testId?: string;
  testPrefix: string;
}

function CharCells({ options, offset, focusIndex, current, onPick, part, testId, testPrefix }: CharCellsProps) {
  return (
    <div className={GRID_CLASS}>
      {options.map((option, index) => (
        <button
          key={option.value || "none"}
          type="button"
          role="option"
          aria-selected={option.value === current}
          tabIndex={offset + index === focusIndex ? 0 : -1}
          className={CELL_CLASS}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onPick(option.value)}
          data-index={offset + index}
          data-part={part}
          data-test-id={partId(testId, `${testPrefix}-${option.value || "none"}`)}
        >
          {option.text ?? option.value}
        </button>
      ))}
    </div>
  );
}

/** 键盘:漫游焦点 + 回车 / 空格选中(按钮的回车 / 空格本就触发 click,这里只管方向键)。 */
function useRoving(open: boolean, start: number, focusOnOpen: boolean, id: string) {
  const [focusIndex, setFocusIndex] = useState(start);
  useEffect(() => {
    if (!open) return;
    setFocusIndex(start);
    if (!focusOnOpen) return;
    const panel = document.getElementById(id);
    panel?.querySelector<HTMLElement>(`[data-index='${start}']`)?.focus({ preventScroll: true });
  }, [open, start, focusOnOpen, id]);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const cells = cellsOf(event.currentTarget);
    const from = cells.indexOf(document.activeElement as HTMLElement);
    if (from < 0) return;
    const next = nextIndex(event.key, cells, from);
    if (next === undefined) return;
    event.preventDefault();
    setFocusIndex(next);
    cells[next]?.focus();
  };
  return { focusIndex, onKeyDown };
}

interface CharGroup {
  /** 组标题(也是读屏组名);只有一组时不写。 */
  label?: string;
  options: readonly CharOption[];
}

interface CharPanelProps extends Omit<ProvincePanelProps, "frequent" | "labels"> {
  label: string;
  groups: readonly CharGroup[];
  /** 格子的 data-part。 */
  part: string;
  /** 浮层 test id 后缀(`${testId}-${panelPart}`)与格子 test id 前缀(`${testId}-${cellPrefix}-${value}`)。 */
  panelPart: string;
  cellPrefix: string;
}

/** 字格面板(省份 / 尾字共用):分组的格子,漫游焦点,选一个即由宿主关闭。 */
function PlateCharPanel(props: CharPanelProps) {
  const { open, anchorRef, id, current, label, groups, focusOnOpen, onPick, onClose, part, panelPart, cellPrefix, testId } = props;
  const all = useMemo(() => groups.flatMap((group) => group.options.map((option) => option.value)), [groups]);
  const start = Math.max(0, all.indexOf(current));
  const roving = useRoving(open, start, focusOnOpen, id);
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && (event.currentTarget.contains(next) || anchorRef.current?.contains(next))) return;
    onClose("leave");
  };
  let offset = 0;
  const sections = groups.map((group) => {
    const cells = <CharCells options={group.options} offset={offset} focusIndex={roving.focusIndex} current={current} onPick={onPick} part={part} testId={testId} testPrefix={cellPrefix} />;
    offset += group.options.length;
    if (!group.label) return <div key="all">{cells}</div>;
    return (
      <div key={group.label} role="group" aria-label={group.label}>
        <div className={GROUP_TITLE_CLASS} aria-hidden="true">
          {group.label}
        </div>
        {cells}
      </div>
    );
  });
  return (
    <AnchoredPopover open={open} anchorRef={anchorRef} onDismiss={onClose} returnFocus={false} className={PANEL_CLASS} testId={partId(testId, panelPart)}>
      <div id={id} role="listbox" aria-label={label} onKeyDown={roving.onKeyDown} onBlur={onBlur}>
        {sections}
      </div>
    </AnchoredPopover>
  );
}

const asOptions = (chars: readonly string[]): CharOption[] => chars.map((value) => ({ value }));

/** 省份面板:常用一组在前,其余一组;选一个即关闭。 */
export function ProvincePanel({ frequent, labels, ...rest }: ProvincePanelProps) {
  const groups = useMemo(() => {
    const ordered = orderedProvinces(frequent);
    if (ordered.frequent.length === 0) return [{ options: asOptions(ordered.others) }];
    return [
      { label: labels.frequent, options: asOptions(ordered.frequent) },
      { label: labels.others, options: asOptions(ordered.others) },
    ];
  }, [frequent, labels.frequent, labels.others]);
  return <PlateCharPanel {...rest} label={labels.pickProvince} groups={groups} part="plate-province-option" panelPart="provinces" cellPrefix="province" />;
}

export type SuffixPanelProps = Omit<ProvincePanelProps, "frequent">;

/** 尾字面板:`PLATE_SUFFIX_CHOICES`(挂 / 超)一行,已有尾字时末尾多一格「无」(去掉尾字)。 */
export function SuffixPanel({ labels, current, ...rest }: SuffixPanelProps) {
  const groups = useMemo(() => {
    const options: CharOption[] = asOptions(PLATE_SUFFIX_CHOICES);
    return [{ options: current ? [...options, { value: "", text: labels.noSuffix }] : options }];
  }, [current, labels.noSuffix]);
  return <PlateCharPanel {...rest} current={current} label={labels.pickSuffix} groups={groups} part="plate-suffix-option" panelPart="suffixes" cellPrefix="suffix" />;
}
