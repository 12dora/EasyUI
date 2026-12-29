"use client";

/**
 * 表格式编辑(`variant="sheet"`)的键盘:↑↓ 移到上一行 / 下一行的同一列,输入框里回车提交并下移(Shift+回车上移),
 * 展开的下拉里 Esc 只收起下拉(不再冒泡到外层弹窗 / 抽屉)。Tab / Shift+Tab、Home / End 走原生。
 *
 * - 在根节点的捕获阶段处理:数字框的 ↑↓ 步进、闭合下拉的 ↓ 展开、表单里回车的隐式提交都先被拦下,表格式里方向键只管换格;
 * - 不拦:多行文字(↑↓ 在行间移动光标)、单选组、展开的下拉 / 日期面板(↑↓ 在选项间移动、回车选中)、输入法组字中(含 Safari 的 229)、
 *   带 Alt / Ctrl / Meta / Shift 的方向键;
 * - 只在表单行之间移动(合计行不是表单行,自然跳过);目标格没有可聚焦的控件(只读格)时不动。
 */
import { useCallback, useRef, type KeyboardEvent, type RefObject } from "react";

import { isImeKeyEvent } from "../primitives/ime";
import type { EditableRow } from "./editable-table-types";

const CONTROL_SELECTOR = "input:not([type='hidden']), textarea, select, button, [tabindex]:not([tabindex='-1'])";
const TEXT_INPUT_SELECTOR = "input:not([type='hidden']):not([type='checkbox']):not([type='radio']):not([role='combobox'])";

/** antd 日期面板(没有 `aria-expanded`):焦点在日期框里、且页面上有展开的日期面板。 */
function pickerOpen(target: HTMLElement): boolean {
  return target.closest(".ant-picker") !== null && document.querySelector(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)") !== null;
}

/** 焦点在展开的下拉(或它的检索框)/ 日期面板上。 */
function expanded(target: HTMLElement): boolean {
  return target.getAttribute("aria-expanded") === "true" || pickerOpen(target);
}

/** 方向键归控件自己的:多行文字(行间移动光标)、单选组(组内切换)、展开的下拉 / 日期面板。 */
function ownsArrows(target: HTMLElement): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement && target.type === "radio") return true;
  return expanded(target);
}

type StepKeys = Pick<KeyboardEvent, "key" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey">;

/** 回车只在文字 / 数字输入框里换格(按钮、下拉、勾选上的回车照常)。 */
function enterStep(event: StepKeys, target: HTMLElement): number {
  if (!target.matches(TEXT_INPUT_SELECTOR)) return 0;
  return event.shiftKey ? -1 : 1;
}

function arrowStep(key: string): number {
  if (key === "ArrowDown") return 1;
  return key === "ArrowUp" ? -1 : 0;
}

/** 按键 → 行的步进(±1);0 = 不处理。 */
export function stepOf(event: StepKeys, target: HTMLElement): number {
  if (event.altKey || event.ctrlKey || event.metaKey) return 0;
  if (ownsArrows(target)) return 0;
  if (event.key === "Enter") return enterStep(event, target);
  return event.shiftKey ? 0 : arrowStep(event.key);
}

/** 格锚点 `rowKey:columnKey` → 两段(列 key 自己可以带冒号)。 */
function splitAnchor(anchor: string): [string, string] {
  const at = anchor.indexOf(":");
  return [anchor.slice(0, at), anchor.slice(at + 1)];
}

/** 本表(不含嵌套表)里某一格。 */
function cellOf(root: HTMLElement, anchor: string): HTMLElement | null {
  for (const cell of root.querySelectorAll<HTMLElement>("[data-editable-cell]")) {
    if (cell.getAttribute("data-editable-cell") === anchor && cell.closest(".eui-editable-table") === root) return cell;
  }
  return null;
}

/** 本表里焦点所在的格。 */
export function ownCellOf(root: HTMLElement, target: HTMLElement): HTMLElement | null {
  const cell = target.closest<HTMLElement>("[data-editable-cell]");
  return cell && cell.closest(".eui-editable-table") === root ? cell : null;
}

/** 焦点移到 `step` 行之外同一列的控件;文字输入框全选(像表格软件,接着输入即覆盖)。移动了返回 true。 */
export function moveFocus(root: HTMLElement, rows: readonly EditableRow[], anchor: string, step: number): boolean {
  const [rowKey, column] = splitAnchor(anchor);
  const index = rows.findIndex((row) => String(row.key) === rowKey);
  const target = index < 0 ? undefined : rows[index + step];
  if (!target) return false;
  const control = cellOf(root, `${target.key}:${column}`)?.querySelector<HTMLElement>(CONTROL_SELECTOR);
  if (!control) return false;
  control.focus();
  if (control instanceof HTMLInputElement && control.matches(TEXT_INPUT_SELECTOR)) control.select();
  return true;
}

export interface SheetKeysInput {
  rootRef: RefObject<HTMLElement | null>;
  rows: readonly EditableRow[];
  enabled: boolean;
}

export interface SheetKeyHandlers {
  onKeyDownCapture?: (event: KeyboardEvent<HTMLElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
}

/** 根节点的键盘处理(没开表格式时为空对象)。 */
export function useSheetKeys({ rootRef, rows, enabled }: SheetKeysInput): SheetKeyHandlers {
  const latest = useRef(rows);
  latest.current = rows;
  // 捕获阶段记下「Esc 来自展开的下拉」:冒泡回来时下拉已收起,读不到展开状态了。
  const escapeFromOpen = useRef(false);
  const onKeyDownCapture = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const root = rootRef.current;
      const target = event.target as HTMLElement;
      const cell = root ? ownCellOf(root, target) : null;
      if (!root || !cell || isImeKeyEvent(event)) return;
      escapeFromOpen.current = event.key === "Escape" && expanded(target);
      const step = stepOf(event, target);
      if (step === 0) return;
      event.preventDefault();
      event.stopPropagation();
      moveFocus(root, latest.current, cell.getAttribute("data-editable-cell") ?? "", step);
    },
    [rootRef],
  );
  const onKeyDown = useCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || !escapeFromOpen.current) return;
    escapeFromOpen.current = false;
    event.stopPropagation();
  }, []);
  return enabled ? { onKeyDownCapture, onKeyDown } : {};
}
