"use client";

import type { UiLocale } from "../label-locale";
import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";

import { Icon } from "../icons/icon";
import { useEntryOnce, useMotion, type MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { Button } from "./button";
import { FormGridScope } from "./form-grid-frame";
import { REPEATABLE_ROWS_LABEL_CATALOG, type RepeatableRowsLabels } from "./repeatable-rows-labels";
import {
  RepeatableRow,
  partTestId,
  type RepeatableRowRender,
  type RepeatableRowsLabelMode,
  type RepeatableRowsLayout,
  type RepeatableRowsWrap,
  type RemoveSlot,
  type RowFrame,
} from "./repeatable-rows-row";
import { usePresenceList } from "./use-presence-list";

export type { RepeatableRowsLabels } from "./repeatable-rows-labels";
export type { RepeatableRowRender, RepeatableRowsLabelMode, RepeatableRowsLayout, RepeatableRowsWrap } from "./repeatable-rows-row";

/**
 * 可增删的条件行(关键词条件、联系人、明细规则):每行一组字段 + 行尾删除钮,末尾「添加一行」。
 *
 * - 行 uid 由调用方 `getKey` 给(新行在 `createItem` 里带上),库不造隐藏计数器;key 不变,行内输入状态就不丢。
 * - 删除:从 `items` 去掉后由 `usePresenceList` 把行留在原位收起(`ExitCollapse`),播完才真正移除;
 *   `motion="none"` / 系统减少动效时立即移除。挂载后新加的行播入场,首屏已有的行不播。
 *   `rowMotion={{ enter: false }}` / `{{ exit: false }}` 只关其中一段(键名与表格 `rowMotion` 一致)。
 * - 排版:行内字段是 CSS grid,`columns` 写入 `--easy-repeatable-cols`;根节点自身是 `workspace` 容器,
 *   窄于 `wrapAt` 档(按本组件宽度,不按视口)时字段叠成单列;`"xs"` 给检查器、侧栏等窄容器,`"never"` 任何宽度都不叠。
 *   `layout="cards"` 每行一张卡片:标题行放行号与删除钮。
 *   `minRowWidth`(px,各列下限之和)再加一道门槛:本行字段区窄于它 + 列间距也叠成单列,不论 `wrapAt`;首帧未量到先叠,量到后首次绘制前切换。
 * - 列:renderRow 的每个顶层节点 / Fragment 子节点是一列,**空节点也是一列**(渲染空格子、占住自己的轨道):
 *   条件列写 `{show && <X/>}`,关掉时留空格子,后面的列不错位;整列不要时节点、`columnLabels` 项与 `columns` 轨道一起去掉。
 *   列数与模板轨道数 / 标签项数对不上时开发期报错(见 `repeatable-rows-columns.ts`)。
 * - 列标签:`columnLabels` 按列给标签(按位置对应),`labelMode` 决定哪些行可见,其余行只给读屏;`requiredColumns` 的列标签前加必填星号(与 Field 标签同一写法)。
 *   格子顶对齐:同一行各列的控件顶边在同一条线上(没有标签的列垫同高的不可见标签),控件下方的提示 / 说明只撑高本列。
 * - 校验错误:行内排版里无标签的 Field / FormField 错误缺省浮出(`errorDisplay="tooltip"`:控件红框,悬停 / 聚焦时在上方显示原文),
 *   不占版面、不撑高本行;卡片排版与带可见标签的字段照常显示在控件下方。
 * - 栅格上下文:根节点重置为「不在栅格里」(`FormGridScope value={false}`),行内的 Field / FormField 不留空标签带、不取跨度类;
 *   行内要排字段时嵌一个 FormGrid(重新打开自己的栅格)。
 *   `first` 首行当表头、叠成单列时逐行可见;`narrow` 只在叠成单列时可见。命名二选一:在 renderRow 里调用 `row.columnLabelId(column)` 给控件 `aria-labelledby`(该列容器不再是 group),
 *   或者不接,由以标签命名的列容器 group 承担。
 * - 键盘:删除后焦点落到下一行(没有则上一行)的删除钮,删光则落到添加控件;添加后焦点进新行第一个控件
 *   (自定义添加控件经 `add` 渲染函数拿到同一个 `api.add`,行为一致)。
 *   只在宿主按原样接受 `onChange` 时移焦点(拒绝 / 改写结果则不动焦点);`add={false}` 删光时焦点落到根节点。
 * - `disabled` = 只读:不渲染添加控件与删除钮(卡片排版只剩「第 N 行」标题与字段,行内排版没有行尾列),
 *   `row.disabled` 交给宿主禁用行内控件或改成纯文本(库不改写宿主控件)。
 * - 已到 `min` 行时不渲染删除钮(不是禁用态):行内排版留同宽空位,行数再增时字段列宽不跳;
 *   `max <= min`(行数固定)时连空位也不留。删除后若已到 `min`,焦点落到原目标行的第一个字段。
 */
/** 行进出场分段开关(键名与表格 `rowMotion` 一致);只关一段时另一段照常,时长 / 档位仍由 `motion` 决定。 */
export interface RepeatableRowsMotion {
  /** 挂载后新加的行播入场。默认 true。 */
  enter?: boolean;
  /** 删掉的行原位收起后再移除;false = 立即移除。默认 true。 */
  exit?: boolean;
}

/** 添加控件拿到的接口;默认添加钮也只用它。 */
export interface RepeatableRowsAddApi {
  /** 追加 `createItem()` 的新行,提交后焦点进新行第一个控件;到 `max` 时为空操作。 */
  add: () => void;
  /** 未到 `max`。 */
  canAdd: boolean;
}

export interface RepeatableRowsProps<T> {
  items: readonly T[];
  getKey: (item: T) => string;
  onChange: (items: T[]) => void;
  /** 只渲染行内字段;删除钮由组件放在行尾。 */
  renderRow: (row: RepeatableRowRender<T>) => ReactNode;
  createItem: () => T;
  /** 行数上限,到顶后 `canAdd` 为 false(默认添加钮禁用);缺省不限。 */
  max?: number;
  /** 至少保留的行数,到底后不渲染删除钮。默认 0。 */
  min?: number;
  /**
   * 只读(详情 / 预览 / 保存中锁定):不渲染添加控件(默认与自定义 `add` 都不渲染)、不渲染删除钮也不留空位;
   * `row.disabled` 为 true,宿主据此禁用行内控件或改成纯文本。行内容照常显示、可读。
   */
  disabled?: boolean;
  /** 行内字段的 grid 模板(如 `"8rem minmax(0,1fr) 6rem"`),写入 `--easy-repeatable-cols`;缺省各字段等分。 */
  columns?: string;
  /**
   * 本组件窄于该档(xs 20rem / sm 30rem / md 40rem / lg 44rem,按本组件所在工作区容器宽度)时字段叠成单列;
   * `"never"` 任何宽度都排一行(检查器里的短字段对)。默认 `"lg"`。
   */
  wrapAt?: RepeatableRowsWrap;
  /**
   * 各列下限之和(CSS px,如 `columns` 里各 `minmax(Npx, …)` 的 N 相加):本行字段区窄于「它 + 列间距」时叠成单列,**不论 `wrapAt` 档**;
   * 不窄于时仍按 `wrapAt` 档(窄于该档照旧叠)。用于列有各自下限、下限之和超过 `wrapAt` 档的场景,不用宿主再包外壳改叠放门槛。
   * 只填列下限之和:列间距(`gap-x-3`,按真实计算样式 × (列数 − 1))、行尾删除位、卡片内边距与边框由组件自己扣
   * (量的是字段区自己的内容宽,不依赖根字号)。行内与卡片排版、`columns` 与等分、`renderRow` 都适用,`wrapAt="never"` 时同样生效;
   * `labelMode` 的 `first` / `narrow` 标签按叠成单列处理(可见)。首帧未量到(含服务端渲染)先按叠成单列排,
   * layout 阶段同步量一次、首次绘制前切换,不会先画出被裁的一行。缺省 = 只按 `wrapAt` 档,行为不变。
   */
  minRowWidth?: number;
  /** `inline`(默认)一行一排、行尾删除钮;`cards` 每行一张卡片(行号 + 删除钮的标题行,字段在下)。 */
  layout?: RepeatableRowsLayout;
  /** 各列标签(与 renderRow 的顶层节点一一对应,项数 = 列数);缺省不加标签。 */
  columnLabels?: readonly ReactNode[];
  /** 必填列的位置(从 0 起):列标签前加必填星号。控件自己仍写 `aria-required`。 */
  requiredColumns?: readonly number[];
  /** 列标签可见范围,默认 `"always"`:见 `RepeatableRowsLabelMode`。没有 `columnLabels` 时无效。 */
  labelMode?: RepeatableRowsLabelMode;
  /** 动效档位 / 预设 / 局部规格;缺省跟随 MotionPolicy。`"none"` 关掉进出场。 */
  motion?: MotionProp;
  /** 只关入场或退场:`{ exit: false }` 删除立即移除、新行仍播入场。 */
  rowMotion?: RepeatableRowsMotion;
  /** `false` 隐藏添加控件;渲染函数替换默认添加钮,用 `api.add` / `api.canAdd`。 */
  add?: false | ((api: RepeatableRowsAddApi) => ReactNode);
  labels?: Partial<RepeatableRowsLabels>;
  locale?: UiLocale;
  testId?: string;
  className?: string;
}

/** 完整字面量,Tailwind 才扫得到;勿改成拼接。 */
const WRAP_COLUMNS: Record<RepeatableRowsWrap, string> = {
  never: "grid-cols-[var(--easy-repeatable-cols)]",
  // xs 不在全局 ws-* 档位里:直接写同名容器 workspace 的容器查询。
  xs: "@min-[20rem]/workspace:grid-cols-[var(--easy-repeatable-cols)]",
  sm: "ws-sm:grid-cols-[var(--easy-repeatable-cols)]",
  md: "ws-md:grid-cols-[var(--easy-repeatable-cols)]",
  lg: "ws-lg:grid-cols-[var(--easy-repeatable-cols)]",
};
const WRAP_EVEN: Record<RepeatableRowsWrap, string> = {
  never: "grid-flow-col auto-cols-fr",
  xs: "@min-[20rem]/workspace:grid-flow-col @min-[20rem]/workspace:auto-cols-fr",
  sm: "ws-sm:grid-flow-col ws-sm:auto-cols-fr",
  md: "ws-md:grid-flow-col ws-md:auto-cols-fr",
  lg: "ws-lg:grid-flow-col ws-lg:auto-cols-fr",
};

const FOCUSABLE = "input, select, textarea, button, [contenteditable='true'], [tabindex]:not([tabindex='-1'])";

/** 下一次提交后要聚焦的目标:某行第一个控件 / 某行删除钮 / 添加控件(没有可聚焦的添加控件时落到根节点)。 */
type FocusTarget = { kind: "field" | "remove"; key: string } | { kind: "add" };

/**
 * 排队的焦点 + 它等的那次改动(改动后应有的完整 key 序列):下一次提交的 key 序列与之不同
 * (宿主拒绝 / 改写了 onChange)就丢弃,不会在之后无关的改动里突然抢焦点。
 */
interface PendingFocus {
  target: FocusTarget;
  expected: string;
}

/** key 序列的比较串(\u0000 分隔,key 里出现普通字符不会撞)。 */
function keySignature(keys: readonly string[]): string {
  return keys.join("\u0000");
}

function findRow(root: HTMLElement, key: string): HTMLElement | undefined {
  return Array.from(root.querySelectorAll<HTMLElement>("[data-part='repeatable-rows-row']")).find((row) => row.dataset.rowKey === key);
}

function locate(root: HTMLElement, target: FocusTarget): HTMLElement | null {
  if (target.kind === "add") return root.querySelector("[data-part='repeatable-rows-add-slot']")?.querySelector<HTMLElement>(FOCUSABLE) ?? root;
  const row = findRow(root, target.key);
  if (!row) return null;
  // 字段只在字段区里找:卡片排版的删除钮在标题行,排在字段之前。
  const field = () => row.querySelector("[data-part='repeatable-rows-fields']")?.querySelector<HTMLElement>(FOCUSABLE) ?? null;
  // 删除后已到 min:删除钮不再渲染,落到该行第一个字段。
  if (target.kind === "remove") return row.querySelector<HTMLElement>("[data-part='repeatable-rows-remove']") ?? field();
  return field();
}

/** 删除后焦点去处:同位置的下一行,没有则上一行,删光则添加控件(`add={false}` 时是根节点,不掉到 body)。 */
function focusAfterRemove(remaining: readonly string[], removedIndex: number): FocusTarget {
  const key = remaining[removedIndex] ?? remaining[removedIndex - 1];
  return key === undefined ? { kind: "add" } : { kind: "remove", key };
}

/** 每次提交后只消费一次排队的焦点,且只在 key 序列正是预期结果时才移焦点。 */
function useFocusAfterCommit(root: RefObject<HTMLDivElement | null>, keys: readonly string[]) {
  const pending = useRef<PendingFocus | null>(null);
  useEffect(() => {
    const queued = pending.current;
    pending.current = null;
    if (!queued || !root.current || keySignature(keys) !== queued.expected) return;
    locate(root.current, queued.target)?.focus();
  });
  return pending;
}

interface RowActions {
  canAdd: boolean;
  canRemove: boolean;
  add: () => void;
  remove: (key: string) => void;
}

function useRowActions<T>(props: RepeatableRowsProps<T>, root: RefObject<HTMLDivElement | null>): RowActions {
  const { items, getKey, onChange, createItem, max, min = 0, disabled = false } = props;
  const keys = items.map(getKey);
  const pending = useFocusAfterCommit(root, keys);
  const canAdd = !disabled && (max === undefined || items.length < max);
  const canRemove = !disabled && items.length > min;
  return {
    canAdd,
    canRemove,
    add: () => {
      if (!canAdd) return;
      const item = createItem();
      const key = getKey(item);
      pending.current = { target: { kind: "field", key }, expected: keySignature([...keys, key]) };
      onChange([...items, item]);
    },
    remove: (key) => {
      const index = keys.indexOf(key);
      if (!canRemove || index < 0) return;
      const remaining = keys.filter((other) => other !== key);
      pending.current = { target: focusAfterRemove(remaining, index), expected: keySignature(remaining) };
      onChange(items.filter((item) => getKey(item) !== key));
    },
  };
}

/** 默认添加钮:虚线描边;与自定义添加控件用同一个 api。不写 size:跟随所在的控件尺寸(放进字段控件槽时与同行输入框同高)。 */
function defaultAdd(label: string, layout: RepeatableRowsLayout, testId: string | undefined) {
  // 卡片排版:添加钮与卡片同宽,像「下一张卡片」的占位。
  const width = layout === "cards" ? "w-full" : "self-start";
  return function renderDefaultAdd(api: RepeatableRowsAddApi) {
    return (
      <Button variant="outline" className={`${width} border-dashed`} disabled={!api.canAdd} onClick={api.add} data-part="repeatable-rows-add" testId={partTestId(testId, "add")}>
        <Icon glyph="plus" />
        {label}
      </Button>
    );
  };
}

interface AddSlotProps {
  render: (api: RepeatableRowsAddApi) => ReactNode;
  api: RepeatableRowsAddApi;
}

function AddSlot({ render, api }: AddSlotProps) {
  return (
    <div className="flex min-w-0" data-part="repeatable-rows-add-slot">
      {render(api)}
    </div>
  );
}

/** 恒为单列的字段区类(`minRowWidth` 判定为窄时用,不带任何宽档类);完整字面量。 */
const STACKED_FIELDS = "grid min-w-0 flex-1 grid-cols-1 items-start gap-x-3 gap-y-2";

function fieldsLayout(columns: string | undefined, wrapAt: RepeatableRowsWrap, minRowWidth: number | undefined) {
  const wide = columns === undefined ? WRAP_EVEN[wrapAt] : WRAP_COLUMNS[wrapAt];
  return {
    stackedClassName: minRowWidth === undefined ? undefined : STACKED_FIELDS,
    className: `grid min-w-0 flex-1 items-start ${wrapAt === "never" ? "" : "grid-cols-1 "}gap-x-3 gap-y-2 ${wide}`,
    style: columns === undefined ? undefined : ({ "--easy-repeatable-cols": columns } as CSSProperties),
  };
}

/** 行尾删除位:可删 → 删除钮;只读 → 不占位;已到 min → 行数还会变时留空位,行数固定时不占位。 */
function removeSlotFor<T>({ min = 0, max, disabled = false }: RepeatableRowsProps<T>, canRemove: boolean): RemoveSlot {
  if (canRemove) return "button";
  return !disabled && (max === undefined || max > min) ? "placeholder" : "none";
}

function rowFrameOf<T>(props: RepeatableRowsProps<T>, text: RepeatableRowsLabels, removeSlot: RemoveSlot, onRemove: (key: string) => void): RowFrame<T> {
  const { columns, wrapAt = "lg", layout = "inline", columnLabels, requiredColumns, labelMode = "always", motion, renderRow, testId, disabled = false, minRowWidth } = props;
  const fields = fieldsLayout(columns, wrapAt, minRowWidth);
  return {
    layout,
    fieldsClass: fields.className,
    stackedFieldsClass: fields.stackedClassName,
    minRowWidth,
    fieldsStyle: fields.style,
    columns,
    columnLabels,
    requiredColumns: new Set(requiredColumns ?? []),
    labelMode,
    wrapAt,
    rowTitle: text.row,
    removeLabel: text.remove,
    removeSlot,
    disabled,
    motion,
    renderRow,
    onRemove,
    testId,
  };
}

/** 行退场 / 入场各自的动效档:rowMotion 关掉的一侧为 none,其余跟随 motion。 */
function rowMotionLevels<T>(motion: RepeatableRowsProps<T>["motion"], rowMotion: RepeatableRowsProps<T>["rowMotion"]) {
  return {
    exit: rowMotion?.exit === false ? ("none" as const) : motion,
    enter: rowMotion?.enter === false ? ("none" as const) : motion,
  };
}

export function RepeatableRows<T>(props: RepeatableRowsProps<T>) {
  const { items, getKey, layout = "inline", motion, rowMotion, add, labels, locale, testId, className, disabled } = props;
  const root = useRef<HTMLDivElement>(null);
  const text = useDefaultLabels(REPEATABLE_ROWS_LABEL_CATALOG, labels, locale);
  const levels = rowMotionLevels(motion, rowMotion);
  const entries = usePresenceList(items, getKey, { motion: levels.exit });
  const enterSpec = useMotion("enter", levels.enter);
  const parentEntry = useEntryOnce();
  const actions = useRowActions(props, root);
  const frame = rowFrameOf(props, text, removeSlotFor(props, actions.canRemove), actions.remove);
  // 只读不渲染添加控件(默认与自定义都不渲染)。
  const renderAdd = disabled ? false : add === undefined ? defaultAdd(items.length > 0 ? text.addAnother : text.add, layout, testId) : add;
  let live = 0;
  return (
    <div
      ref={root}
      tabIndex={-1}
      className={`easy-workspace flex min-w-0 flex-col focus:outline-none ${className ?? ""}`.trim()}
      data-part="repeatable-rows"
      data-layout={layout}
      data-disabled={disabled ? "true" : undefined}
      data-test-id={testId}
    >
      <FormGridScope value={false}>
        {entries.map((entry, displayIndex) => (
          <RepeatableRow key={entry.key} entry={entry} index={entry.exiting ? displayIndex : live++} enterSpec={parentEntry ? null : enterSpec} frame={frame} />
        ))}
        {renderAdd === false ? null : <AddSlot render={renderAdd} api={{ add: actions.add, canAdd: actions.canAdd }} />}
      </FormGridScope>
    </div>
  );
}
