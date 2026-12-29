"use client";

/**
 * 表单栅格的唯一几何(等宽列栅格,同 Ant Design Form 栅格 / ProForm grid / SAP Fiori 表单):
 * FormGrid / FormLayout / FormSection 的正文都是同一种「等宽列」栅格。
 *
 * - 列最小宽 C = `FORM_COLUMN_MIN_REM`(12rem),间距 G = `gap` 档的 `--ui-gap-*`(随「行距」偏好切换);
 *   两者以 `--form-col` / `--form-gap` 写在栅格根节点上,巡检(`form-grid-lines`)与 ToggleGrid 读同一对变量。
 * - 栅格 `grid-template-columns: repeat(auto-fill, minmax(C, 1fr))`:列数 = floor((W+G)/(C+G)),等分拉伸铺满容器。
 *   2xl 抽屉(正文 ≈ 800–920px)两档行距都是 4 列,xl / lg 对话框 3 / 2 列。
 * - 字段跨 `1` 列(缺省)、`2` 列(长名称、标签输入、区间 / 日期时间)或 `full` 整行;格子**不会**长过自己的跨度,
 *   一行放不下就换行,行尾剩下的列留空 —— 字段宽度只看列宽,不看同行邻居,上下行的边缘落在同一套列线上。
 * - 栅格自身窄于 30rem(`workspace.sm`,手机 / 窄抽屉)时单列,每个字段整行。≥ 30rem 一定有 ≥ 2 列
 *   (2·C + 最宽 G ≤ 30rem,`breakpoints.test.ts` 核对),所以 `2` 不需要单独的保底档;两列栅格里 `2` 就是整行。
 * - 弹性跨度:`span={2} minSpan={1}` 的格子(长名称的单值选择 / 输入)只在「收成 1 列能把下一行唯一的字段提上来」时
 *   收成 1 列;下一行 ≥ 2 个字段、下一行整行或没有下一行都不动,只收不放、仍落在列线上。格子带 `data-form-span-min="1"`,
 *   布局副作用(`form-grid-flex.ts`,本骨架挂在栅格节点上)按解析后的列数规划,收窄时写 `data-form-span-shrunk`,收窄类据此改跨 1 列。
 * - 无标签行:本骨架另按格子实际顶边分视觉行,一行里没有显示上方标签的格子时写 `data-form-row-unlabeled`,无标签字段的空标签带据此收起
 *   (见下方 `useFormGridUnlabeledRows`)。
 * - 不带跨度类的直接子项(内层 FormGrid、提示条、宿主自己的块)缺省整行(零优先级 `:where`,任何跨度类都盖得过)。
 * - 跨度类只作用于栅格节点(`data-form-grid-body`)的**直接**子项(`[[data-form-grid-body]>&]`):Field 被宿主自己的
 *   `<div className="grid …">` 包住时类还在、但不生效,不会在宿主网格里跨出隐式列。要在栅格里放非字段块用 `FormGridItem`。
 *
 * 类名必须是字面量,宿主 Tailwind 才扫描得到;阈值由 `breakpoints.test.ts` 与 `CLASS_BREAKPOINTS` 核对。
 */

import { createContext, useContext, useLayoutEffect, useRef, type ComponentType, type CSSProperties, type ReactNode, type RefObject } from "react";

import { FORM_COLUMN_MIN_REM } from "../breakpoints";
import type { FieldViewProps } from "./field-views";
import { cancelRead, observeGridSize, readNextFrame, readSoon } from "./form-grid-batch";
import { useFormGridFlex } from "./form-grid-flex";

export type FormGridGap = "sm" | "md" | "lg";
/**
 * 栅格子项跨几列:`1`(缺省,输入、选择、实体选择、日期、时间、数字、开关、勾选)、`2`(长名称、标签输入、区间、日期时间)、
 * `full` 整行(多行文本、地址、上传、勾选组、穿梭框、明细行 / 可编辑表格、提示条)。单列栅格里一律整行。
 */
export type FormGridSpan = 1 | 2 | "full";
/**
 * 弹性跨度的下限:只有 `1`,只对 `span={2}` 有意义(其余跨度忽略)。声明了的 2 列格子在「收成 1 列能把下一行唯一的字段提上来」时收成 1 列。
 * 用于长名称的单值选择 / 输入(客户、供应商法定名称);区间、日期时间、标签输入不要声明。
 */
export type FormGridMinSpan = 1;

/**
 * 间距档 → 间距值,写进根节点的 `--form-gap`(行距 = 列距 = G)。走 `--ui-gap-*`,不写死像素:
 * 这三个变量由「行距」偏好(设置 → 外观)在 `<html data-ui-density>` 上整体切换。兜底像素 = 紧凑档(4 / 4 / 8),只服务没引 theme.css 的宿主。
 */
export const FORM_GRID_GAP_VAR: Readonly<Record<FormGridGap, string>> = {
  sm: "var(--ui-gap-sm,4px)",
  md: "var(--ui-gap-md,4px)",
  lg: "var(--ui-gap-lg,8px)",
};

/** 列最小宽 C,写进根节点的 `--form-col`。 */
export const FORM_COLUMN_MIN = `${FORM_COLUMN_MIN_REM}rem`;

/**
 * 栅格本体:窄于 30rem 单列;≥ 30rem 列 auto-fill、最小 C、等分拉伸铺满容器;不带跨度类的直接子项整行。
 */
const FORM_GRID_BODY_CLASS =
  "grid grid-cols-1 gap-[var(--form-gap)] " +
  "@min-[30rem]/workspace:grid-cols-[repeat(auto-fill,minmax(var(--form-col),1fr))] @min-[30rem]/workspace:[:where(&>*)]:col-span-full";

/**
 * 跨度 → 类(静态字面量)。窄于 30rem 栅格单列,不加跨列类(单列里跨列会生成隐式列)。
 * 每个类都限定「栅格节点的直接子项」(`[[data-form-grid-body]>&]`):隔着宿主包装层的 Field 不跨列。
 */
const FORM_GRID_SPAN_CLASS: Readonly<Record<`${FormGridSpan}`, string>> = {
  1: "@min-[30rem]/workspace:[[data-form-grid-body]>&]:col-span-1",
  2: "@min-[30rem]/workspace:[[data-form-grid-body]>&]:col-span-2",
  full: "@min-[30rem]/workspace:[[data-form-grid-body]>&]:col-span-full",
};

/**
 * 收窄类(静态字面量):带 `data-form-span-shrunk` 的格子跨 1 列(比跨度类多一个属性选择器,优先级更高)。
 * 只加在声明了 `minSpan` 的 2 列格子上;标记由 `form-grid-flex.ts` 写。
 */
const FORM_GRID_SHRINK_CLASS = "@min-[30rem]/workspace:[[data-form-grid-body]>&[data-form-span-shrunk]]:col-span-1";

/** 生效的下限:只有 `span` 为 2 时才有。 */
function effectiveMinSpan(span: FormGridSpan, minSpan: FormGridMinSpan | undefined): FormGridMinSpan | undefined {
  return span === 2 && minSpan === 1 ? 1 : undefined;
}

/** 跨度 → 类表的键(`1` → `"1"`)。 */
function spanKey(span: FormGridSpan): `${FormGridSpan}` {
  return String(span) as `${FormGridSpan}`;
}

/** 跨度的类(纯函数);缺省 `1`。`span` 2 且 `minSpan` 1 时另带收窄类。 */
export function formGridSpanClass(span: FormGridSpan | undefined, minSpan?: FormGridMinSpan): string {
  const resolved = span ?? 1;
  const base = FORM_GRID_SPAN_CLASS[spanKey(resolved)];
  return effectiveMinSpan(resolved, minSpan) ? `${base} ${FORM_GRID_SHRINK_CLASS}` : base;
}

/** 是否处在表单栅格的直接格子位置。栅格根设为 true,`FormGridItem`、Field 的控件槽与 RepeatableRows 把它的内容重置为 false。 */
const FormGridContext = createContext(false);

/**
 * 栅格格子位置的 Provider:库内 FormGrid 骨架设 true;`FormGridItem`、Field / FormField 的控件槽、RepeatableRows / EditableTable 的根设 false。
 * 宿主自写的复合控件(一组输入框、自绘明细)若会直接放进栅格,根上同样包 `<FormGridScope value={false}>`:里面的 Field 不留标签带、不取跨度类。
 */
export const FormGridScope = FormGridContext.Provider;

/** 当前是否在表单栅格(FormGrid / FormLayout / FormSection 正文)的格子位置:Field 据此固定一行标签带并取跨度类。 */
export function useInFormGrid(): boolean {
  return useContext(FormGridContext);
}

/** 算式项的版式件收到的 props:Field 的视图 props + 所占列号。 */
export type FormulaTermViewProps = FieldViewProps & { formulaColumn: number };

/**
 * `FormulaRow` 交给每个算式项的东西:所占栅格列号(1 起,算子占偶数列)与画这一项的版式件。
 * Field 读到它就交给 `Term` 画(版式件随 `FormulaRow` 自己的模块走,不进 Field 的首屏);不在算式行里为 null。
 * 放在栅格上下文旁:Field 本来就引这个模块,不为一个上下文多连一个文件。
 */
export interface FormulaTerm {
  column: number;
  Term: ComponentType<FormulaTermViewProps>;
}

const FormulaTermContext = createContext<FormulaTerm | null>(null);

/** 算式项上下文;Field 的控件槽把它重置为 null(控件里嵌套的 Field 不当算式项)。 */
export const FormulaTermProvider = FormulaTermContext.Provider;

export function useFormulaTerm(): FormulaTerm | null {
  return useContext(FormulaTermContext);
}

/** 跨度类(Hook):在栅格格子位置时按跨度取类,否则空串。宿主自己的格子用 `useFormGridCellProps`(巡检要读跨度)。 */
export function useFormGridSpanClass(span: FormGridSpan | undefined, minSpan?: FormGridMinSpan): string {
  return useInFormGrid() ? formGridSpanClass(span, minSpan) : "";
}

/** `useFormGridCellProps` 的结果:展开到格子根节点上。不在栅格里时全是空值(不跨列)。 */
export interface FormGridCellProps {
  className: string;
  /** 声明的跨度(`"1"` / `"2"` / `"full"`):巡检 `form-grid-lines` 据此核对格子没有宽过跨度。 */
  "data-form-span"?: `${FormGridSpan}`;
  /** 弹性下限(只在 `span` 2 + `minSpan` 1 时有):布局副作用据此可能写 `data-form-span-shrunk`。 */
  "data-form-span-min"?: "1";
}

/**
 * 栅格格子的属性(Hook):跨度类 + `data-form-span`(声明的跨度)+ 弹性下限 `data-form-span-min`(`span` 2 + `minSpan` 1 时)。
 * Field 与 `FormGridItem` 用它;宿主自己排进栅格的格子也用它,而不是只拿 `formGridSpanClass`。
 */
export function useFormGridCellProps(span: FormGridSpan | undefined, minSpan?: FormGridMinSpan): FormGridCellProps {
  const inGrid = useInFormGrid();
  if (!inGrid) return { className: "" };
  const resolved = span ?? 1;
  const min = effectiveMinSpan(resolved, minSpan);
  const cell: FormGridCellProps = { className: formGridSpanClass(resolved, min), "data-form-span": spanKey(resolved) };
  if (min) cell["data-form-span-min"] = "1";
  return cell;
}

/* ---------- 无标签行(空标签带收起) ---------- */

/**
 * 无标签行:无标签字段的空标签带(`data-part="field-label-band"`)只为与**同一视觉行**带标签的格子顶边对齐。
 * 列数由宽度决定,字段自己不知道是否独占一行,所以由栅格节点按实际位置分行:
 *
 * - 格子(与巡检 `forms.cellsOf` 同口径):直接子项,`display: contents` 的包装层往里展开;绝对 / 固定定位、
 *   隐藏 / 不占位(盒子为空)的不参与。格子按顶边分视觉行(整行格子自然独占一行)。
 * - 一行里没有任何格子显示上方标签 → 该行每个格子写 `data-form-row-unlabeled`,标签带类
 *   (`field.tsx` 的 `LABEL_BAND_CLASS`)据此隐藏;有标签的行撤掉标记,带照留(无标签勾选仍与同行输入框顶边对齐)。
 * - 「显示上方标签」(与巡检 `kit.visible` 同口径:标签有盒子且未 `visibility: hidden`):Field 格子只看**自己**的标签行
 *   (直接子节点 `data-part="field-label"`,`sr-only` 的 hidden 版式不算),控件里嵌的字段(明细行、内层栅格)不算;
 *   非整行的非 Field 格子(`FormGridItem`、宿主自排的块)里有可见的字段标签就按有标签算 —— 库不知道它的控件顶边在哪,保守留带;
 *   整行(`data-form-span="full"`)的非 Field 格子独占一行、不决定别人的带,不扫描。
 * - 不会循环:收起带只改格子高度,不改格子落在哪一行(自动放置只看跨度与列数),重算得到同样的分组、不再写属性;
 *   观察的属性不含标记自己。
 * - 栅格里没有空标签带时标记不起作用,不读排版、不写标记。
 * - 挂载时在绘制前算好(打开即是终态,不闪),一页多个栅格的读写合批(`form-grid-batch.ts`);之后尺寸变化(ResizeObserver,列数随宽度变)与
 *   格子 / 标签变化(MutationObserver,只观察分行依赖的节点,见 `observeCells`)合并到下一帧(仍在该帧绘制前)。
 *   没有 ResizeObserver(SSR / 测试环境)或量不到布局时什么也不做:带照留。
 */

/** 行内没有带上方标签的格子:布局副作用写在格子上,标签带类据此隐藏。 */
const FORM_ROW_UNLABELED_ATTR = "data-form-row-unlabeled";

/** 可见的上方标签行(hidden 版式的 sr-only 标签带 `data-label-band="hidden"`,不算)。 */
const TOP_LABEL = '[data-part="field-label"]:not([data-label-band="hidden"])';

/** 同一视觉行的顶边容差(px):同行格子拉伸对齐,顶边相同;亚像素取整留余量。 */
const ROW_TOLERANCE_PX = 1;

type View = Window & typeof globalThis;

function isField(cell: Element): boolean {
  return cell.getAttribute("data-part") === "field";
}

/** 整行的非 Field 格子:独占一行,不决定别人的带,不扫描、不观察子树。 */
function isFullItem(cell: Element): boolean {
  return !isField(cell) && cell.getAttribute("data-form-span") === "full";
}

/** 标签真的画出来了(同巡检 `kit.visible`):有盒子且未 `visibility: hidden`。 */
function rendersBox(el: Element, view: View): boolean {
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && view.getComputedStyle(el).visibility !== "hidden";
}

/** 格子是否显示上方标签:Field 只看自己的标签行(直接子节点),非整行的非 Field 格子看里面有没有可见标签。 */
function hasTopLabel(cell: Element, view: View): boolean {
  if (isField(cell)) return Array.from(cell.children).some((child) => child.matches(TOP_LABEL) && rendersBox(child, view));
  if (isFullItem(cell)) return false;
  return Array.from(cell.querySelectorAll(TOP_LABEL)).some((label) => rendersBox(label, view));
}

interface PlacedCell {
  el: Element;
  top: number;
  labeled: boolean;
}

/** 绝对 / 固定定位:不占栅格格子(同 `form-grid-flex.ts` 的放置判断与巡检 `forms.cellsOf`)。 */
function isOutOfFlow(style: CSSStyleDeclaration): boolean {
  return style.position === "absolute" || style.position === "fixed";
}

/**
 * 收集格子(`display: contents` 包装层往里展开):`all` 是可能带标记的全部格子(用于撤旧标记),
 * `placed` 是参与分行的(在流内、有盒子)及其顶边。
 */
function collectCells(parent: Element, view: View, all: Element[], placed: PlacedCell[]): void {
  for (const el of Array.from(parent.children)) {
    const style = view.getComputedStyle(el);
    if (style.display === "contents") {
      collectCells(el, view, all, placed);
      continue;
    }
    all.push(el);
    if (isOutOfFlow(style)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    placed.push({ el, top: rect.top, labeled: hasTopLabel(el, view) });
  }
}

/** 按顶边分视觉行,返回无标签行里的格子。 */
function unlabeledCells(cells: readonly PlacedCell[]): Set<Element> {
  const rows: Array<{ top: number; cells: PlacedCell[] }> = [];
  for (const cell of cells) {
    const row = rows.find((r) => Math.abs(r.top - cell.top) <= ROW_TOLERANCE_PX);
    if (row) row.cells.push(cell);
    else rows.push({ top: cell.top, cells: [cell] });
  }
  const out = new Set<Element>();
  for (const row of rows) {
    if (row.cells.some((cell) => cell.labeled)) continue;
    for (const cell of row.cells) out.add(cell.el);
  }
  return out;
}

function writeUnlabeled(child: Element, unlabeled: boolean): void {
  if (unlabeled === child.hasAttribute(FORM_ROW_UNLABELED_ATTR)) return;
  if (unlabeled) child.setAttribute(FORM_ROW_UNLABELED_ATTR, "");
  else child.removeAttribute(FORM_ROW_UNLABELED_ATTR);
}

/** 只为空标签带服务:栅格里没有带就没有可收的。 */
const LABEL_BAND = '[data-part="field-label-band"]';

/**
 * 读栅格节点的实际分行,返回写 / 撤无标签标记的函数(只在变化时写)。量不到布局(全部格子盒子为空)时撤掉全部标记。
 * 没有空标签带、也没有残留标记时不读排版,返回 `null`。
 */
function readUnlabeledRows(body: HTMLElement, view: View): (() => void) | null {
  if (!body.querySelector(`${LABEL_BAND},[${FORM_ROW_UNLABELED_ATTR}]`)) return null;
  const all: Element[] = [];
  const placed: PlacedCell[] = [];
  collectCells(body, view, all, placed);
  const marked = unlabeledCells(placed);
  return () => {
    for (const cell of all) writeUnlabeled(cell, marked.has(cell));
    // 展开掉的 `display: contents` 包装层不是格子,撤掉可能残留的标记
    const cells = new Set(all);
    for (const child of Array.from(body.children)) if (!cells.has(child)) writeUnlabeled(child, false);
  };
}

/** 格子上会改变分行 / 格子身份的属性(不含无标签标记自己;`data-form-span-shrunk` 由弹性跨度副作用写)。 */
const CELL_ATTRIBUTES = ["data-part", "data-form-span", "data-form-span-shrunk", "hidden", "style", "class"];
/** Field 格子直接子节点:标签行出现 / 消失(标签有无切换时 React 复用节点只改 `data-part`)、hidden 版式切换。 */
const LABEL_ROW_ATTRIBUTES = ["data-part", "data-label-band", "hidden"];
/** 非整行非 Field 格子的子树:里面的字段标签增删、显隐。 */
const ITEM_SUBTREE_ATTRIBUTES = [...CELL_ATTRIBUTES, "data-label-band"];

/**
 * 只观察分行依赖的节点(不观察栅格子树):栅格节点的直接子项增删;每个格子自己的属性与直接子项;
 * Field 格子再看直接子节点的标签属性(控件槽里一概不看);非整行的非 Field 格子看自己的子树;整行非 Field 格子不看子树;
 * `display: contents` 包装层往里展开。先 `disconnect` 再整体重挂,移除的格子不再留在观察里。返回挂上的格子(含包装层)。
 */
function observeCells(observer: MutationObserver, body: HTMLElement, view: View): Set<Node> {
  observer.disconnect();
  observer.observe(body, { childList: true });
  const wired = new Set<Node>([body]);
  const wire = (parent: Element) => {
    for (const cell of Array.from(parent.children)) {
      wired.add(cell);
      if (isField(cell)) {
        observer.observe(cell, { childList: true, attributes: true, attributeFilter: CELL_ATTRIBUTES });
        for (const child of Array.from(cell.children)) observer.observe(child, { attributes: true, attributeFilter: LABEL_ROW_ATTRIBUTES });
      } else if (view.getComputedStyle(cell).display === "contents") {
        observer.observe(cell, { childList: true, attributes: true, attributeFilter: CELL_ATTRIBUTES });
        wire(cell);
      } else if (isFullItem(cell)) {
        observer.observe(cell, { attributes: true, attributeFilter: CELL_ATTRIBUTES });
      } else {
        observer.observe(cell, { childList: true, subtree: true, attributes: true, attributeFilter: ITEM_SUBTREE_ATTRIBUTES });
      }
    }
  };
  wire(body);
  return wired;
}

/**
 * 栅格节点的无标签行副作用(FormGridFrame 用,排在弹性跨度副作用之后:先定收窄、再按实际位置分行)。
 * 没有 ResizeObserver 时整段不装:没有布局引擎就量不出分行,带照留。
 */
function useFormGridUnlabeledRows(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const body = ref.current;
    const view = body?.ownerDocument.defaultView;
    if (!body || !view || typeof view.ResizeObserver !== "function") return undefined;
    let width: number | null = null;
    let wired = new Set<Node>();
    /** 栅格节点 / 格子 / 包装层自身变了(刚挂载、增删子项、换身份或跨度):下次测量时重挂观察。 */
    let rewire = true;
    const mutations = typeof view.MutationObserver === "function"
      ? new view.MutationObserver((records) => {
        if (records.some((record) => wired.has(record.target))) rewire = true;
        readNextFrame(view, "row", read);
      })
      : null;
    const read = () => {
      width ??= body.clientWidth;
      if (mutations && rewire) wired = observeCells(mutations, body, view);
      rewire = false;
      return readUnlabeledRows(body, view);
    };
    readSoon("row", read);
    const stopResize = observeGridSize(view, body, () => width, () => readNextFrame(view, "row", read));
    return () => {
      mutations?.disconnect();
      stopResize?.();
      cancelRead(view, "row", read);
    };
  }, [ref]);
}

/** 根部件名 → 栅格节点的部件名。写成 `{ part: "…" }` 字面量表而不是拼模板:data-part 词表(api-surface)与巡检选择器只认静态值。 */
const FORM_GRID_BODY_PART = {
  "form-grid": { part: "form-grid-body" },
  "form-layout": { part: "form-layout-body" },
  "form-section-grid": { part: "form-section-grid-body" },
} as const;

export interface FormGridFrameProps {
  children: ReactNode;
  gap: FormGridGap;
  className?: string;
  style?: CSSProperties;
  testId?: string;
  /** 根节点附加属性(`data-*`);栅格节点另带 `data-part="${part}-body"`(见 `FORM_GRID_BODY_PART`)。 */
  rootProps?: Record<`data-${string}`, string | number | undefined>;
  part: keyof typeof FORM_GRID_BODY_PART;
  /** 栅格之后、仍在根节点(工作区容器)内的节点,如 FormLayout 的吸底操作条。 */
  after?: ReactNode;
}

/**
 * FormGrid / FormLayout / FormSection 共用的两层骨架:外层 `easy-workspace`(`container: workspace / inline-size`)
 * 量**栅格自己的宽度**并带 `--form-col` / `--form-gap` 与 `data-form-grid`;内层是列栅格。容器查询只作用于后代,
 * 所以容器与栅格是两个节点。`testId` / `className` / `style` 落在外层;宿主 `style` 可改写这两个变量 ——
 * `--form-col` 不要超过 14rem:「≥ 30rem 一定有 2 列」靠 2·C + 最宽 G(2rem)≤ 30rem,更宽时 30rem 起可能只有 1 列,`span={2}` 会生成隐式列。
 *
 * 外层带 `w-full min-w-0`:inline-size 容器的宽度不由内容撑开,必须由父级给出确定宽度 ——
 * 放在收缩包裹的父级(`w-fit`、`inline-flex`、无宽度的绝对定位盒)里会塌成 0 宽。
 */
export function FormGridFrame({ children, gap, className, style, testId, rootProps, part, after }: FormGridFrameProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useFormGridFlex(bodyRef);
  useFormGridUnlabeledRows(bodyRef);
  const vars = { "--form-col": FORM_COLUMN_MIN, "--form-gap": FORM_GRID_GAP_VAR[gap], ...style } as CSSProperties;
  return (
    <FormGridScope value>
      <div
        className={`easy-workspace w-full min-w-0 ${className ?? ""}`.trim()}
        style={vars}
        data-part={part}
        data-form-grid=""
        data-test-id={testId}
        {...rootProps}
      >
        <div ref={bodyRef} className={FORM_GRID_BODY_CLASS} data-part={FORM_GRID_BODY_PART[part].part} data-form-grid-body="">
          {children}
        </div>
        {after ? <FormGridScope value={false}>{after}</FormGridScope> : null}
      </div>
    </FormGridScope>
  );
}
