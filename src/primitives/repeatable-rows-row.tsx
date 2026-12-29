"use client";

import { Fragment, useCallback, useId, useState, type CSSProperties, type ReactNode } from "react";

import { Icon } from "../icons/icon";
import type { MotionProp, MotionSpec } from "../motion-policy";
import { ExitCollapse } from "./exit-collapse";
import { FieldErrorDisplayProvider } from "./field-context";
import { flattenCells, isEmptyCell, warnColumnMismatch } from "./repeatable-rows-columns";
import { useElementSize } from "./use-element-size";
import { useStaggerEnter, type PresenceEntry } from "./use-presence-list";

/** 行内字段的排版:`inline` = 一行一排、行尾删除钮;`cards` = 每行一张卡片(行号 + 删除钮的标题行,字段在下)。 */
export type RepeatableRowsLayout = "inline" | "cards";
/**
 * 列标签的可见范围(不可见时仍给读屏):
 * - `always`:每行都显示;
 * - `first`:第一行始终显示(宽时当表头),其余行只在字段叠成单列时显示;
 * - `narrow`:只在字段叠成单列时显示(宽时表头在别处,例如接在另一组首行之后的续行)。
 */
export type RepeatableRowsLabelMode = "always" | "first" | "narrow";
/** 叠成单列的档位:组件窄于 xs 20rem / sm 30rem / md 40rem / lg 44rem 时叠;`never` 不叠。 */
export type RepeatableRowsWrap = "never" | "xs" | "sm" | "md" | "lg";

export interface RepeatableRowRender<T> {
  item: T;
  /** 行在 `items` 里的位置;退场中的行是它被删前的显示位置,不要拿来改数据。 */
  index: number;
  key: string;
  exiting: boolean;
  onExited: () => void;
  /** 删掉本行(退场中的行、已到 `min`、组件 `disabled` 时为空操作)。 */
  remove: () => void;
  /** 组件 `disabled`(只读):宿主据此禁用行内控件或改成纯文本。 */
  disabled: boolean;
  /** `${testId}-row-${key}`,宿主给行内字段拼 `${testId}-<字段>`。 */
  testId?: string;
  /**
   * 给了 `columnLabels` 时:第 `column` 列标签节点的 id,控件可用 `aria-labelledby` 直接取它当名称;该列没有标签时为 `undefined`。
   * 调用过它的列,列容器不再是以标签命名的 `group`(控件自己已用标签命名,避免读屏把列名念两遍)。
   */
  columnLabelId?: (column: number) => string | undefined;
}

/**
 * 行尾删除位:`button` 可删;`placeholder` 已到 `min` 但行数还会变(行内排版留同宽空位,增删行时字段列宽不跳);
 * `none` 只读(`disabled`)或已到 `min` 且行数固定(`max <= min`),不占位。
 */
export type RemoveSlot = "button" | "placeholder" | "none";

/** 同一组件内所有行共用的排版与文案。 */
export interface RowFrame<T> {
  layout: RepeatableRowsLayout;
  fieldsClass: string;
  /** 宿主给了 `minRowWidth` 且字段区窄于它时的类:恒为单列(不带任何宽档类);没给 `minRowWidth` 时 undefined。 */
  stackedFieldsClass: string | undefined;
  /** 宿主给的 `minRowWidth`(各列下限之和,px;列间距由组件补);缺省 undefined = 只按 `wrapAt` 档叠。 */
  minRowWidth: number | undefined;
  fieldsStyle: CSSProperties | undefined;
  /** 宿主给的列模板(开发期核对轨道数与列数);缺省等分时 undefined。 */
  columns: string | undefined;
  columnLabels: readonly ReactNode[] | undefined;
  /** 必填列的位置:列标签前加与 Field 标签相同的星号。 */
  requiredColumns: ReadonlySet<number>;
  labelMode: RepeatableRowsLabelMode;
  wrapAt: RepeatableRowsWrap;
  rowTitle: (position: number) => string;
  removeLabel: (position: number) => string;
  /** 行尾删除位;到 `min` / 只读时删除钮不渲染。 */
  removeSlot: RemoveSlot;
  disabled: boolean;
  motion: MotionProp | undefined;
  renderRow: (row: RepeatableRowRender<T>) => ReactNode;
  onRemove: (key: string) => void;
  testId: string | undefined;
}

export interface RowProps<T> {
  entry: PresenceEntry<T>;
  index: number;
  /** 父组件挂载后才出现的行才有入场规格;首屏行为 null。 */
  enterSpec: MotionSpec | null;
  frame: RowFrame<T>;
}

const REMOVE_CLASS =
  "easy-hit flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-faint " +
  "hover:bg-[rgb(var(--signal))]/[0.08] hover:text-[rgb(var(--signal-ink))] " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]";
/** 已到 `min` 时删除钮的同宽空位(只占位,不可见、不给读屏)。 */
const REMOVE_PLACEHOLDER_CLASS = "size-8 shrink-0";

const CARD_CLASS = "flex min-w-0 flex-col gap-2 rounded-[var(--radius-surface,0.5rem)] border border-hairline bg-paper p-3";
const LABEL_CLASS = "text-caption text-ink-soft";
/** 有标签的格子:标签在上、控件在下,内容贴顶。 */
const CELL_CLASS = "flex min-w-0 flex-col justify-start gap-1";

/** 宽时只给读屏的标签类;断点与 `wrapAt` 一致。完整字面量,Tailwind 才扫得到。 */
const NARROW_ONLY: Record<RepeatableRowsWrap, string> = {
  // 从不叠成单列:「只在叠成单列时可见」的标签始终只给读屏。
  never: "sr-only",
  xs: "@min-[20rem]/workspace:sr-only",
  sm: "ws-sm:sr-only",
  md: "ws-md:sr-only",
  lg: "ws-lg:sr-only",
};

export function partTestId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

/** 列标签在本行的可见性类:空串 = 可见;`ws-*:sr-only` = 宽时只给读屏。 */
function labelVisibilityClass(mode: RepeatableRowsLabelMode, index: number, wrapAt: RepeatableRowsWrap, stacked: boolean): string {
  // 已按 `minRowWidth` 叠成单列:各行都是单列,「只在叠成单列时可见」的标签直接可见。
  if (stacked || mode === "always" || (mode === "first" && index === 0)) return "";
  return NARROW_ONLY[wrapAt];
}

interface RemoveButtonProps {
  slot: Exclude<RemoveSlot, "none">;
  label: string;
  onClick: () => void;
  testId: string | undefined;
}

/** 行尾删除位:可删时是删除钮,已到 `min` 时是同宽空位(行内排版)。 */
function RemoveButton({ slot, label, onClick, testId }: RemoveButtonProps) {
  if (slot === "placeholder") return <span aria-hidden="true" className={REMOVE_PLACEHOLDER_CLASS} data-part="repeatable-rows-remove-placeholder" />;
  return (
    <button
      type="button"
      className={REMOVE_CLASS}
      aria-label={label}
      title={label}
      onClick={onClick}
      data-part="repeatable-rows-remove"
      data-test-id={testId}
    >
      <Icon glyph="x" />
    </button>
  );
}

interface CellsProps {
  cells: readonly ReactNode[];
  labels: readonly ReactNode[];
  labelClass: string;
  idOf: (column: number) => string;
  /** renderRow 里调用过 `columnLabelId` 的列:控件已由标签命名。 */
  wired: ReadonlySet<number>;
  required: ReadonlySet<number>;
}

/** 必填星号:与 Field 标签同一写法(标签前、`--signal-ink`、对读屏隐藏 —— 必填由控件的 aria-required 表达)。 */
function RequiredMark() {
  return (
    <span aria-hidden="true" className="me-1 text-[rgb(var(--signal-ink))]" data-part="required-mark">
      *
    </span>
  );
}

/** 一列的标签行:有标签画标签(必填列带星号),没有标签垫一个同高的不可见占位(不换行空格:普通空格会折叠成零高),控件与有标签的列同一条顶边。 */
function CellLabel({ label, id, className, required }: { label: ReactNode; id: string; className: string; required: boolean }) {
  if (label === undefined || label === null) {
    return (
      <span aria-hidden="true" className={`invisible ${className}`} data-part="repeatable-rows-label-spacer">
        {"\u00a0"}
      </span>
    );
  }
  return (
    <span id={id} className={className} data-part="repeatable-rows-column-label">
      {required ? <RequiredMark /> : null}
      {label}
    </span>
  );
}

/**
 * 每列包一层:标签在上、字段在下,格子顶对齐(控件顶边在同一条线上,控件下方的提示 / 错误只撑高本列)。
 * 宿主没接 `columnLabelId` 的列,列容器是以标签命名的 group(读屏也能听到列名);接了的列不加 group,控件自己以标签命名就够。
 * 空列照样占住自己的轨道、带本列标签(列还在,只是这一行没有内容),不加 group。
 */
function LabeledCells({ cells, labels, labelClass, idOf, wired, required }: CellsProps) {
  const labelClasses = `${LABEL_CLASS} ${labelClass}`.trim();
  return (
    <>
      {cells.map((cell, column) => {
        const label = labels[column];
        const empty = isEmptyCell(cell);
        const named = !empty && label !== undefined && label !== null && !wired.has(column);
        const group = named ? { role: "group", "aria-labelledby": idOf(column) } : {};
        return (
          <div key={column} {...group} className={CELL_CLASS} data-part="repeatable-rows-cell" data-empty={empty ? "true" : undefined}>
            <CellLabel label={label} id={idOf(column)} className={labelClasses} required={required.has(column)} />
            {empty ? null : cell}
          </div>
        );
      })}
    </>
  );
}

/** 没有列标签时的空列:占住自己的轨道(后面的列不前移),不可见内容。 */
function EmptyCell() {
  return <div aria-hidden="true" className="min-w-0" data-part="repeatable-rows-cell" data-empty="true" />;
}

/** 没有列标签:每列原样放进行网格(不加包装层),空列渲染空格子。 */
function PlainCells({ cells }: { cells: readonly ReactNode[] }) {
  return <>{cells.map((cell, column) => (isEmptyCell(cell) ? <EmptyCell key={column} /> : <Fragment key={column}>{cell}</Fragment>))}</>;
}

/** 字段区的列间距(px):读真实计算样式(`gap-x-3` 随根字号),非 grid / 读不到时 0。 */
function columnGapOf(element: Element | null): number {
  if (!element || typeof getComputedStyle !== "function") return 0;
  return Number.parseFloat(getComputedStyle(element).columnGap) || 0;
}

/**
 * 字段区窄于「各列下限之和(宿主给的 `minRowWidth`)+ 列间距」时 true。量的是本行字段区自己的内容宽:
 * 行内排版已扣掉行尾删除位,卡片排版已扣掉卡片内边距与边框,列间距按真实计算样式乘 (列数 − 1) 补上,
 * 所以宿主只报各列下限,库自己的固定开销不用宿主猜,也不依赖根字号。字段区宽与行内容无关(`flex-1 min-w-0`,列溢出也不撑大它),叠 / 不叠不会互相反复触发。
 * 首帧(未测到、SSR、量到 0 即未布局)先按叠成单列排:layout 阶段同步量一次,首次绘制前就切到真实排法,宽容器上不会先画出被裁的一行。
 */
function useMinRowStacked(minRowWidth: number | undefined, columnCount: number) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const select = useCallback(
    (size: { width: number }, previous: boolean | undefined) => {
      if (size.width <= 0) return previous ?? true;
      return size.width < (minRowWidth ?? 0) + Math.max(0, columnCount - 1) * columnGapOf(element);
    },
    [minRowWidth, columnCount, element],
  );
  const narrow = useElementSize(element, { enabled: minRowWidth !== undefined, axis: "width", shared: true, select });
  return { stacked: minRowWidth !== undefined && narrow !== false, ref: setElement };
}

function useRowContent<T>({ entry, index, frame }: RowProps<T>, remove: () => void, rowTestId: string | undefined) {
  const baseId = useId();
  const labels = frame.columnLabels;
  const idOf = (column: number) => `${baseId}-col-${column}`;
  // 记下 renderRow 取过标签 id 的列(只对有标签的列给 id,无标签列给 undefined,aria-labelledby 不会指空)。
  const wired = new Set<number>();
  const columnLabelId = (column: number): string | undefined => {
    const label = labels?.[column];
    if (label === undefined || label === null) return undefined;
    wired.add(column);
    return idOf(column);
  };
  const content = frame.renderRow({
    item: entry.item,
    index,
    key: entry.key,
    exiting: entry.exiting,
    onExited: entry.onExited,
    remove,
    disabled: frame.disabled,
    testId: rowTestId,
    columnLabelId: labels ? columnLabelId : undefined,
  });
  const cells = flattenCells(content);
  const minStack = useMinRowStacked(frame.minRowWidth, cells.length);
  const labelClass = labelVisibilityClass(frame.labelMode, index, frame.wrapAt, minStack.stacked);
  if (index === 0) warnColumnMismatch(cells.length, frame.columns, labels, frame.testId);
  // 行内排版一行一排:行内无标签的字段报错不撑高本行,改为控件红框 + 悬停 / 聚焦浮出(Field `errorDisplay`);卡片排版照常在控件下方。
  const fields = (
    <div
      ref={minStack.ref}
      className={minStack.stacked && frame.stackedFieldsClass ? frame.stackedFieldsClass : frame.fieldsClass}
      style={frame.fieldsStyle}
      data-part="repeatable-rows-fields"
      data-min-stacked={minStack.stacked ? "true" : undefined}
    >
      <FieldErrorDisplayProvider value={frame.layout === "inline" ? "tooltip" : null}>
        {labels ? <LabeledCells cells={cells} labels={labels} labelClass={labelClass} idOf={idOf} wired={wired} required={frame.requiredColumns} /> : <PlainCells cells={cells} />}
      </FieldErrorDisplayProvider>
    </div>
  );
  // 行内排版下,有可见标签的行给删除钮垫一个同高的占位,删除钮与控件顶边对齐(只给读屏时占位同样收起)。
  const spacer = labels ? (
    <span aria-hidden="true" className={`invisible ${LABEL_CLASS} ${labelClass}`.trim()} data-part="repeatable-rows-remove-spacer">
      {" "}
    </span>
  ) : null;
  return { fields, spacer };
}

function InlineRowBody({ fields, spacer, removeButton }: { fields: ReactNode; spacer: ReactNode; removeButton: ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-2">
      {fields}
      {removeButton ? (
        <div className="flex shrink-0 flex-col gap-1">
          {spacer}
          {removeButton}
        </div>
      ) : null}
    </div>
  );
}

function CardRowBody({ title, fields, removeButton }: { title: string; fields: ReactNode; removeButton: ReactNode }) {
  const titleId = useId();
  return (
    <div role="group" aria-labelledby={titleId} className={CARD_CLASS} data-part="repeatable-rows-card">
      <div className="flex min-w-0 items-center justify-between gap-2" data-part="repeatable-rows-card-header">
        <span id={titleId} className="text-caption font-medium text-ink-soft" data-part="repeatable-rows-row-title">
          {title}
        </span>
        {removeButton}
      </div>
      {fields}
    </div>
  );
}

/** 卡片排版的标题行两端对齐,不需要占位。 */
function removeSlotOf<T>(frame: RowFrame<T>): RemoveSlot {
  return frame.layout === "cards" && frame.removeSlot === "placeholder" ? "none" : frame.removeSlot;
}

export function RepeatableRow<T>(props: RowProps<T>) {
  const { entry, index, enterSpec, frame } = props;
  const enter = useStaggerEnter({ spec: enterSpec, parentEntry: false, index });
  const remove = () => {
    if (!entry.exiting) frame.onRemove(entry.key);
  };
  const rowTestId = partTestId(frame.testId, `row-${entry.key}`);
  const { fields, spacer } = useRowContent(props, remove, rowTestId);
  const slot = removeSlotOf(frame);
  const removeButton =
    slot === "none" ? null : <RemoveButton slot={slot} label={frame.removeLabel(index + 1)} onClick={remove} testId={partTestId(frame.testId, `remove-${entry.key}`)} />;
  return (
    <ExitCollapse exiting={entry.exiting} onExited={entry.onExited} motion={frame.motion}>
      <div
        className={`min-w-0 pb-2 ${enter?.className ?? ""}`.trim()}
        style={enter?.style}
        onAnimationEnd={enter?.onAnimationEnd}
        inert={entry.exiting || undefined}
        data-part="repeatable-rows-row"
        data-row-key={entry.key}
        data-exiting={entry.exiting ? "true" : undefined}
        data-test-id={rowTestId}
      >
        {frame.layout === "cards" ? (
          <CardRowBody title={frame.rowTitle(index + 1)} fields={fields} removeButton={removeButton} />
        ) : (
          <InlineRowBody fields={fields} spacer={spacer} removeButton={removeButton} />
        )}
      </div>
    </ExitCollapse>
  );
}
