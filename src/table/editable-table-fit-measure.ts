"use client";

/**
 * `fit` 列的实测(布局阶段,首帧绘制前):
 * - 下拉 / 选择器:格内控件经 `ContentTextsScope` 报上已选名字、选项、占位(选项平时不在 DOM 里),逐段实测文字宽 + 控件内边距与箭头位;
 * - 输入框:实测当前值(空时占位)+ 输入框内边距;
 * - 只读值、显示格(`cell: "display"`):渲染出的文字跨度(`Range` 量文字节点,不受当前列宽影响,所以量值不随列宽来回变);
 * 再加单元格左右内边距。文字统一放进一个不可见的测量盒里一次量完(一次重排)。
 */
import { useEffect, useLayoutEffect, useReducer, useState, type RefObject } from "react";

import type { ContentTextsReport, ContentTextsReporter } from "../primitives/content-sized";
import { useElementSize } from "../primitives/use-element-size";
import { widestTexts } from "../primitives/content-sized";
import type { StandardControlSize } from "../control-size-tokens";
import { displayWidth, hasLayout, hasWidth, horizontalPadding, textExtent } from "./node-text";
import { settleFitWidths, type FitWidths } from "./editable-table-fit";
import type { EditableRow } from "./editable-table-types";

/** 下拉 / 选择器的左右内边距 + 箭头位(px),同 `controlContentWidth` 的 3 / 3.25 / 3.5rem。 */
const SELECT_CHROME_PX: Readonly<Record<StandardControlSize, number>> = { sm: 48, md: 52, lg: 56 };

/** 输入框的左右内边距 + 边框(px)。 */
const INPUT_CHROME_PX = 24;

/** 每列最多实测几段不同的文字(按估算字宽取最宽的)。 */
const MEASURED_TEXTS = 32;

const TEXT_INPUT_SELECTOR = "input:not([type='hidden']):not([role='combobox']), textarea";
const CONTROL_SELECTOR = "input, textarea, select, [role='combobox']";

function sameReport(a: ContentTextsReport | undefined, b: ContentTextsReport | null): boolean {
  if (!a || !b) return !a && !b;
  return a.size === b.size && a.texts.length === b.texts.length && a.texts.every((text, index) => text === b.texts[index]);
}

/** 各格控件报上来的文字(按格 `rowKey:columnKey`);回报口按格缓存,身份不变。 */
export class FitReports {
  private readonly reports = new Map<string, ContentTextsReport>();
  private readonly reporters = new Map<string, ContentTextsReporter>();
  private listener: (() => void) | null = null;

  reporter(id: string): ContentTextsReporter {
    const existing = this.reporters.get(id);
    if (existing) return existing;
    const created: ContentTextsReporter = (report) => this.set(id, report);
    this.reporters.set(id, created);
    return created;
  }

  get(id: string): ContentTextsReport | undefined {
    return this.reports.get(id);
  }

  listen(listener: () => void): () => void {
    this.listener = listener;
    return () => {
      if (this.listener === listener) this.listener = null;
    };
  }

  /** 删掉的行:丢掉它们的回报。 */
  prune(live: ReadonlySet<string>): void {
    for (const id of [...this.reporters.keys()]) {
      if (live.has(id)) continue;
      this.reporters.delete(id);
      this.reports.delete(id);
    }
  }

  private set(id: string, report: ContentTextsReport | null): void {
    if (sameReport(this.reports.get(id), report)) return;
    if (report) this.reports.set(id, report);
    else this.reports.delete(id);
    this.listener?.();
  }
}

/** 一次量完一组文字:不可见的测量盒放在 `host` 里(继承单元格字体),量完即移除。 */
function measureTexts(host: HTMLElement, texts: readonly string[]): Map<string, number> {
  const widths = new Map<string, number>();
  if (texts.length === 0) return widths;
  const box = document.createElement("div");
  box.setAttribute("aria-hidden", "true");
  box.setAttribute("data-part", "fit-measure");
  box.style.cssText = "position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;width:max-content;white-space:pre";
  const spans = texts.map((text) => {
    const span = document.createElement("span");
    span.style.display = "block";
    span.textContent = text;
    box.appendChild(span);
    return [text, span] as const;
  });
  host.appendChild(box);
  for (const [text, span] of spans) widths.set(text, textExtent(span));
  box.remove();
  return widths;
}

/** 一格里要按文字量的一组(控件文字 + 控件自身的内边距)。 */
interface TextGroup {
  texts: readonly string[];
  chrome: number;
}

interface CellParts {
  groups: TextGroup[];
  /** 直接按 DOM 量到的内容宽(只读值、显示格)。 */
  display: number;
}

function visibleSlot(cell: HTMLElement): HTMLElement | null {
  return cell.querySelector<HTMLElement>("[data-part='editable-slot']:not([hidden])");
}

/** 落位里的控件:报了文字的用报的;输入框量值;别的控件(多选等没报文字的)不计;没有控件(显示格)量渲染出的内容。 */
function slotParts(slot: HTMLElement, report: ContentTextsReport | undefined, parts: CellParts): void {
  if (report) {
    parts.groups.push({ texts: report.texts, chrome: SELECT_CHROME_PX[report.size] });
    return;
  }
  const input = slot.querySelector<HTMLInputElement | HTMLTextAreaElement>(TEXT_INPUT_SELECTOR);
  if (input) {
    const text = input.value || input.placeholder;
    if (text) parts.groups.push({ texts: [text], chrome: INPUT_CHROME_PX });
    return;
  }
  if (!slot.querySelector(CONTROL_SELECTOR)) parts.display = Math.max(parts.display, displayWidth(slot, slot.closest<HTMLElement>("[data-editable-cell]")));
}

function cellParts(cell: HTMLElement, report: ContentTextsReport | undefined): CellParts {
  const parts: CellParts = { groups: [], display: 0 };
  for (const text of cell.querySelectorAll<HTMLElement>("[data-part='cell-text']")) parts.display = Math.max(parts.display, displayWidth(text, cell));
  const slot = visibleSlot(cell);
  if (slot) slotParts(slot, report, parts);
  // 编辑器藏着(行模式未编辑的行)时,选项宽照样算进来:进入编辑时列宽不跳。
  else if (report) parts.groups.push({ texts: report.texts, chrome: SELECT_CHROME_PX[report.size] });
  return parts;
}

function paddingOf(cell: HTMLElement): number {
  const td = cell.closest("td");
  return td ? horizontalPadding(td) : 0;
}

/** 一列的内容宽(px,未夹上下限);这一列没有格时 undefined。 */
function measureColumn(cells: readonly HTMLElement[], reports: FitReports): number | undefined {
  const first = cells[0];
  if (!first) return undefined;
  const parts = cells.map((cell) => cellParts(cell, reports.get(cell.getAttribute("data-editable-cell") ?? "")));
  const groups = parts.flatMap((part) => part.groups);
  const widths = measureTexts(first, widestTexts(groups.flatMap((group) => group.texts), MEASURED_TEXTS));
  const controls = groups.map((group) => Math.max(0, ...group.texts.map((text) => widths.get(text) ?? 0)) + group.chrome);
  return Math.ceil(Math.max(0, ...controls, ...parts.map((part) => part.display)) + paddingOf(first));
}

/** 格锚点 `rowKey:columnKey` 里的列 key(列 key 自己可以带冒号)。 */
function columnKeyOf(anchor: string | null): string | null {
  if (anchor === null) return null;
  const at = anchor.indexOf(":");
  return at < 0 ? null : anchor.slice(at + 1);
}

/** 本表(不含嵌套表)的格,按列 key 分组。 */
function cellsByColumn(root: HTMLElement): Map<string, HTMLElement[]> {
  const groups = new Map<string, HTMLElement[]>();
  for (const cell of root.querySelectorAll<HTMLElement>("[data-editable-cell]")) {
    if (cell.closest(".eui-editable-table") !== root) continue;
    const key = columnKeyOf(cell.getAttribute("data-editable-cell"));
    if (key !== null) groups.set(key, [...(groups.get(key) ?? []), cell]);
  }
  return groups;
}

export function measureFitColumns(root: HTMLElement, keys: readonly string[], reports: FitReports): FitWidths {
  const cells = cellsByColumn(root);
  const widths: Record<string, number> = {};
  for (const key of keys) {
    const width = measureColumn(cells.get(key) ?? [], reports);
    if (width !== undefined) widths[key] = width;
  }
  return widths;
}

/** 焦点所在的列(下拉开着时焦点在它的输入框上)。 */
function focusedColumnOf(root: HTMLElement): string | null {
  const active = typeof document === "undefined" ? null : document.activeElement;
  if (!active || !root.contains(active)) return null;
  return columnKeyOf(active.closest("[data-editable-cell]")?.getAttribute("data-editable-cell") ?? null);
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const NO_WIDTHS: FitWidths = {};

export interface FitWidthsInput {
  rootRef: RefObject<HTMLElement | null>;
  /** `fit` 列的 key(已排除写了 `width` 的列)。 */
  keys: readonly string[];
  rows: readonly EditableRow[];
  /** 列定义(换了就重量:`render` 可能变了)。 */
  columns: unknown;
  reports: FitReports;
  /** 表格形态(手机卡片没有表格,不量,保留上次的宽)。 */
  active: boolean;
}

/**
 * `fit` 列的实测内容宽:布局阶段量(首帧绘制前定宽),行 / 列 / 控件报的文字变化、根节点从隐藏变为显示时重量。
 * 输入框里打的字、只读列算出来的值变了不重量(列宽不跟着输入跳),下次行 / 选项变化时一并量。
 */
export function useFitWidths({ rootRef, keys, rows, columns, reports, active }: FitWidthsInput): FitWidths {
  const [widths, setWidths] = useState<FitWidths>(NO_WIDTHS);
  const [version, bump] = useReducer((count: number) => count + 1, 0);
  const signature = JSON.stringify(keys);
  const shown = useElementSize(rootRef, { select: hasWidth, enabled: active && keys.length > 0 });
  useIsomorphicLayoutEffect(() => reports.listen(bump), [reports]);
  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    const list = JSON.parse(signature) as string[];
    if (!active || !root || list.length === 0 || !hasLayout(root)) return;
    const measured = measureFitColumns(root, list, reports);
    setWidths((current) => settleFitWidths(current, measured, focusedColumnOf(root)));
  }, [active, rootRef, signature, rows, columns, reports, version, shown]);
  return widths;
}
