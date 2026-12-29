"use client";

import type { TableProps } from "antd";
import { useCallback, useMemo, type AnimationEvent, type CSSProperties, type HTMLAttributes, type Key, type RefObject } from "react";

import { useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { useFlipLayout } from "../primitives/use-flip-layout";
import { usePresenceList } from "../primitives/use-presence-list";
import { ROW_ENTER_ANIMATION, ROW_ENTER_CLASS, useRowEnter } from "./row-motion-enter";
import { exitDescendants, useContainerExitVars, useExitTimers, useExitTracker, useListReplaced } from "./row-motion-exit";
import { ROW_FLASH_ANIMATION, ROW_FLASH_CLASS, useRowFlash } from "./row-motion-flash";
import type { TransientKeys } from "./row-motion-transient";
import { consumeExpandCommit } from "./table-expand-motion";

export { ROW_ENTER_CLASS } from "./row-motion-enter";
export { ROW_FLASH_CLASS } from "./row-motion-flash";

/**
 * useRowMotion —— 表格行 / 手机卡片的行动画(DensityTable、DataTable、ClientTable、TableCards 共用一份):
 *
 * - 进入(`enter`,默认开):已有行的列表里新增的行淡入一次(enter 档)。
 * - 退出(`exit`,默认 `"auto"`):数据里消失的行先留在原位播退场(淡出 + 上移几像素,exit 档),播完才移除;
 *   受控口径 `{ rowKeys, onExited }`:宿主仍保留这些行,本钩子给它们播退场,播完回调,宿主再删。
 *   退场行的树形子行与 `expandedRowRender` 展开行一起退场。退场行 `inert` + `aria-hidden`、不可点击。
 * - 重排(`reorder`,默认开):增删 / 换序后其余行从旧位置平移到新位置(FLIP,state 档,只动 transform)。
 * - 状态闪烁(`flash`,默认关):给「状态签名」函数,同一行签名变了底色闪一次(state 档)。
 *
 * 首批数据(含空表 → 有数据)与整页替换(翻页 / 换筛选:新列表与上一个非空列表没有共同行;多行列表整个清空,
 * 如翻页加载时 `page` 先置 `null`、筛选无结果)既不入场也不退场,
 * 所以分页表格可以放心打开。动效 none / `motion="none"` / 系统减少动态:不播,行立即增删(受控口径下一拍回调)。
 */
export interface RowExitControl {
  /** 这些 key 的行播退场(宿主仍保留在数据里)。 */
  rowKeys: readonly Key[];
  /** 退场播完(或兜底计时到点):宿主此时从数据里删掉这一行。 */
  onExited: (key: Key) => void;
}

/** `"auto"` = 数据里消失的行自动播退场;对象 = 受控退场;`false` = 不播。 */
export type RowExit = "auto" | false | RowExitControl;

/** 行动画选项(四张表格组件的 `rowMotion` 属性与 `useRowMotion` 同一形状)。 */
export interface RowMotionOptions<T> {
  /** 新增行淡入一次。默认 true。 */
  enter?: boolean;
  /** 行退场口径。默认 `"auto"`。 */
  exit?: RowExit;
  /** 增删 / 换序后其余行平移补位。默认 true。 */
  reorder?: boolean;
  /** 状态签名:同一行的返回值变了(`Object.is`)就闪一次底色,例如 `(row) => row.status`。默认不闪。 */
  flash?: (record: T) => unknown;
  /** 动效覆盖(级别 / 预设名 / 局部规格);缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
}

export interface UseRowMotionOptions<T> extends RowMotionOptions<T> {
  /** FLIP 的容器(表格 / 卡片列表的根节点);缺省由钩子创建并通过 `containerRef` 返回。 */
  containerRef?: RefObject<HTMLElement | null>;
  /**
   * 树形子行字段(退场行带走子行用),缺省 `"children"`,与 antd 一致。
   * `false` = 子项渲染在行自己的元素里(手机卡片),随父元素一起淡出,不再单独打类。
   */
  childrenColumnName?: string | false;
}

export type RowMotionProps = HTMLAttributes<HTMLElement>;

export interface RowMotion<T> {
  /** 交给表格的 `dataSource`(含仍在退场的行);没有退场行时就是传入的数组本身。 */
  rows: readonly T[];
  /** 正在退场的顶层行 key(字符串化)。 */
  exitingRowKeys: ReadonlySet<string>;
  isExiting: (record: T) => boolean;
  /** 退场 / 入场 / 闪烁行的属性(类名、CSS 变量、inert、animationend);其余行为空对象。 */
  rowProps: (record: T) => RowMotionProps;
  /** 包一层 antd `onRow`:宿主的属性照旧,再叠上 `rowProps`(类名拼接、style 合并、animationend 串联)。 */
  withRowMotion: (onRow?: TableProps<T>["onRow"]) => NonNullable<TableProps<T>["onRow"]>;
  /** 挂到表格 / 卡片列表根节点上(传了 `containerRef` 选项时就是它)。 */
  containerRef: RefObject<HTMLElement | null>;
}

/** antd `rowKey`(字段名或函数)→ 取 key 的函数。 */
export function rowKeyGetter<T extends object>(rowKey: string | ((record: T) => Key)): (record: T) => Key {
  if (typeof rowKey === "function") return rowKey;
  return (record) => (record as Record<string, unknown>)[rowKey] as Key;
}

export const ROW_EXIT_CLASS = "eui-row-exit";
const ROW_EXIT_ANIMATION = "eui-row-exit";
const ROW_SELECTOR = "tr[data-row-key], li[data-row-key]";
const FALLBACK_SLACK_MS = 50;
/** 闪烁时长 = state 档时长 × 6(默认档约 1 秒,subtle 随档缩短):要停留到能被看见。 */
const FLASH_HOLD = 6;
const EMPTY: readonly never[] = [];
const NO_FAMILY: ReadonlySet<string> = new Set();

/** 表格行的 transform 加在单元格上(tr 上不可靠);卡片 `li` 自己动。 */
function flipTargets(item: HTMLElement): readonly HTMLElement[] {
  return item.tagName === "TR" ? (Array.from(item.children) as HTMLElement[]) : [item];
}

/**
 * 动效规格 → 行上的 CSS 变量(`hold` 拉长时长,闪烁用)。变量注册为不继承,table.css 让 `> td` 显式 `inherit`。
 */
function motionVars(spec: MotionSpec | null, hold = 1): CSSProperties | undefined {
  if (!spec) return undefined;
  return {
    "--easy-motion-duration": `${Math.round(spec.duration * hold * 1000)}ms`,
    "--easy-motion-distance": `${spec.distance}px`,
    "--easy-motion-ease": `cubic-bezier(${spec.ease.join(", ")})`,
  } as CSSProperties;
}

function fallbackOf(spec: MotionSpec | null, hold = 1): number {
  return spec ? Math.round(spec.duration * hold * 1000) + FALLBACK_SLACK_MS : 0;
}

function chainAnimationEnd(
  first: ((event: AnimationEvent<HTMLElement>) => void) | undefined,
  second: ((event: AnimationEvent<HTMLElement>) => void) | undefined,
): ((event: AnimationEvent<HTMLElement>) => void) | undefined {
  if (!first || !second) return first ?? second;
  return (event) => {
    first(event);
    second(event);
  };
}

/** 宿主 onRow 属性 + 行动画属性:类名拼接、style 合并(宿主优先)、animationend 串联,其余宿主值优先。 */
export function mergeRowMotionProps(host: RowMotionProps | undefined, own: RowMotionProps): RowMotionProps {
  if (!host) return own;
  if (!own.className) return host;
  return {
    ...own,
    ...host,
    className: [own.className, host.className].filter(Boolean).join(" "),
    style: { ...own.style, ...host.style },
    onAnimationEnd: chainAnimationEnd(host.onAnimationEnd, own.onAnimationEnd),
  };
}

/** 一次性类(入场 / 闪烁):播完对应 keyframes 摘掉。 */
function transientProps(key: string, transient: TransientKeys, className: string, animation: string, style: CSSProperties | undefined): RowMotionProps | null {
  if (!transient.keys.has(key)) return null;
  return {
    className,
    style,
    onAnimationEnd: (event) => {
      if (event.animationName === animation) transient.finish(key);
    },
  };
}

function exitProps(style: CSSProperties | undefined, onDone: (() => void) | undefined): RowMotionProps {
  return {
    className: ROW_EXIT_CLASS,
    style,
    inert: true,
    "aria-hidden": true,
    onAnimationEnd: onDone
      ? (event) => {
          if (event.animationName === ROW_EXIT_ANIMATION) onDone();
        }
      : undefined,
  };
}

interface RowSpecs {
  exit: MotionSpec | null;
  move: MotionSpec | null;
  enter: MotionSpec | null;
}

function useRowSpecs(motion: MotionProp | undefined): RowSpecs {
  return { exit: useMotion("exit", motion), move: useMotion("state", motion), enter: useMotion("enter", motion) };
}

/** 自动退场:usePresenceList 留住消失的行;整页替换或未开时不留。 */
function useAutoExit<T>(source: readonly T[], stringKey: (record: T) => string, options: UseRowMotionOptions<T>) {
  const sourceKeys = useMemo(() => source.map(stringKey), [source, stringKey]);
  const replaced = useListReplaced(sourceKeys);
  const auto = (options.exit ?? "auto") === "auto" && !replaced;
  const entries = usePresenceList(source, stringKey, { motion: auto ? options.motion : "none" });
  const control = typeof options.exit === "object" && options.exit ? options.exit : undefined;
  const tracker = useExitTracker(entries, control?.rowKeys, control?.onExited);
  const rows = useMemo(() => (entries.some((entry) => entry.exiting) ? entries.map((entry) => entry.item) : source), [entries, source]);
  return { sourceKeys, tracker, rows };
}

export function useRowMotion<T extends object>(rows: readonly T[] | undefined, keyOf: (record: T) => Key, options: UseRowMotionOptions<T> = {}): RowMotion<T> {
  const source = rows ?? EMPTY;
  const specs = useRowSpecs(options.motion);
  const stringKey = useCallback((record: T) => String(keyOf(record)), [keyOf]);
  const exit = useAutoExit(source, stringKey, options);
  const { tracker } = exit;
  const finish = useExitTimers(tracker, fallbackOf(specs.exit));
  const containerRef = useFlipLayout({
    spec: options.reorder === false ? null : specs.move,
    selector: ROW_SELECTOR,
    targetsOf: flipTargets,
    containerRef: options.containerRef,
    // 仅当本次提交由展开动效接管时跳过重排 FLIP,已展开父行下的子行重排照常播 FLIP。
    skip: consumeExpandCommit,
  });
  useContainerExitVars(containerRef, specs.exit);
  const childrenField = options.childrenColumnName ?? "children";
  const family = useMemo(
    () => (childrenField === false ? NO_FAMILY : exitDescendants(exit.rows, tracker.keys, stringKey, childrenField)),
    [exit.rows, tracker.keys, stringKey, childrenField],
  );
  const enter = useRowEnter(exit.sourceKeys, options.enter !== false && specs.enter !== null, fallbackOf(specs.enter));
  const flash = useRowFlash({ rows: source, keyOf: stringKey, signatureOf: options.flash, enabled: specs.move !== null, fallbackMs: fallbackOf(specs.move, FLASH_HOLD) });
  const vars = useMemo(() => ({ exit: motionVars(specs.exit), enter: motionVars(specs.enter), flash: motionVars(specs.move, FLASH_HOLD) }), [specs.exit, specs.enter, specs.move]);
  const rowProps = useCallback(
    (record: T): RowMotionProps => {
      const key = stringKey(record);
      if (tracker.keys.has(key)) return exitProps(vars.exit, () => finish(key));
      if (family.has(key)) return exitProps(vars.exit, undefined);
      return (
        transientProps(key, enter, ROW_ENTER_CLASS, ROW_ENTER_ANIMATION, vars.enter) ??
        transientProps(key, flash, ROW_FLASH_CLASS, ROW_FLASH_ANIMATION, vars.flash) ??
        {}
      );
    },
    [stringKey, tracker, family, finish, enter, flash, vars],
  );
  const withRowMotion = useCallback(
    (onRow?: TableProps<T>["onRow"]): NonNullable<TableProps<T>["onRow"]> =>
      (record, index) => mergeRowMotionProps(onRow?.(record, index), rowProps(record)),
    [rowProps],
  );
  return {
    rows: exit.rows,
    exitingRowKeys: tracker.keys,
    isExiting: (record) => tracker.keys.has(stringKey(record)),
    rowProps,
    withRowMotion,
    containerRef,
  };
}
