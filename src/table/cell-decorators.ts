/**
 * 列单元格装饰(检索高亮、截断)的统一管线:与包装顺序无关。
 *
 * 每个装饰器只登记自己那一格的变换,`render` 每次都按固定顺序重建:
 * 原始 render → 内容变换(`highlight`)→ 外壳变换(`clamp`)。
 * 于是 `withEllipsis(searchColumn(c))` 与 `searchColumn(withEllipsis(c))` 得到同一个 render。
 *
 * 原始 render 只记一次(存在列上的私有 symbol 下,随 `{ ...column }` 一起复制)。
 * 宿主若在装饰之后自己换了 `render`,那个 render 就是新的原始 render,之前登记的变换作废(已被宿主覆盖)。
 */
import { isValidElement, type ReactNode } from "react";
import type { ColumnType } from "antd/es/table";

type CellRender<T> = NonNullable<ColumnType<T>["render"]>;

/** 一格变换:拿上一步的内容与这一行,返回新内容。 */
export type CellTransform<T> = (content: unknown, record: T, index: number) => unknown;

/** 固定顺序:先改内容,再加外壳。 */
const SLOT_ORDER = ["highlight", "clamp"] as const;
export type CellSlot = (typeof SLOT_ORDER)[number];

interface CellPipeline<T> {
  readonly base: CellRender<T> | undefined;
  /** 上次重建出的 render;列上的 render 不是它 = 宿主换过 render。 */
  readonly composed: CellRender<T> | undefined;
  readonly transforms: Partial<Record<CellSlot, CellTransform<T>>>;
}

const CELL_PIPELINE = Symbol("easyui.cellPipeline");

type Decorated<T> = ColumnType<T> & { [CELL_PIPELINE]?: CellPipeline<T> };

/** 没有 `render` 时 antd 直接渲染原始值;对象 / 布尔等 React 不认的值转成字符串,免得抛错。 */
export function displayValue(value: unknown): ReactNode {
  if (typeof value === "string" || typeof value === "number" || isValidElement(value) || Array.isArray(value)) {
    return value as ReactNode;
  }
  return value === null || value === undefined ? null : String(value);
}

function pipelineOf<T>(column: Decorated<T>): CellPipeline<T> {
  const prev = column[CELL_PIPELINE];
  if (prev && prev.composed === column.render) return prev;
  return { base: column.render, composed: column.render, transforms: {} };
}

function compose<T>(base: CellRender<T> | undefined, transforms: Partial<Record<CellSlot, CellTransform<T>>>): CellRender<T> | undefined {
  const steps = SLOT_ORDER.map((slot) => transforms[slot]).filter((step): step is CellTransform<T> => step !== undefined);
  if (steps.length === 0) return base;
  return (value: unknown, record: T, index: number) => {
    let content: unknown = base ? base(value, record, index) : displayValue(value);
    for (const step of steps) content = step(content, record, index);
    return content as ReturnType<CellRender<T>>;
  };
}

/** 登记(或用 `undefined` 撤掉)一格变换,并按固定顺序重建列的 `render`。 */
export function withCellTransform<T, C extends ColumnType<T>>(column: C, slot: CellSlot, transform: CellTransform<T> | undefined): C {
  const prev = pipelineOf<T>(column as Decorated<T>);
  const transforms = { ...prev.transforms, [slot]: transform };
  const render = compose(prev.base, transforms);
  const pipeline: CellPipeline<T> = { base: prev.base, composed: render, transforms };
  return { ...column, render, [CELL_PIPELINE]: pipeline } as C;
}
