"use client";

/**
 * 测宽行静默化。
 *
 * 缺省 `scroll={{ x: "max-content" }}`(`TABLE_SCROLL`)时 antd 6 在 `<tbody>` 第一行渲染一条
 * 隐藏的测宽行(`tr.ant-table-measure-row[aria-hidden]`),把每列的**整个表头标题**再渲染一遍
 * 来量宽度 —— 连同表头检索 / 筛选图标和它们的 `data-test-id`。于是宿主 Playwright 的
 * `getByTestId("q-search-icon")` 命中两个元素,严格模式直接报错。
 *
 * 这一层只做两件事,都挂在 antd 的公开扩展点 `components.body.wrapper` 上(不深引 antd 内部的
 * `TableMeasureRowContext`:宿主打包时 `antd` 可能解析到 `lib/`,深引的 `es/` 会是另一份 Context,
 * 服务端 / 客户端判定不一致):
 *
 * 1. **渲染期**:测宽行外包一层 `MeasureRowContext`,EasyUI 自己的表头部件(`HeaderTriggerIcon`)
 *    读到它就只画同尺寸的字形 —— 不带 testId、不带读屏名字。SSR 出来的 HTML 也是干净的。
 * 2. **提交后**:antd 自己的筛选触发器(`span[role=button][tabindex]`)与宿主写在标题里的 testId
 *    不归 EasyUI 渲染,在布局副作用里把测宽行标 `inert`,剥掉其中的 testId、`tabindex`、按钮角色。
 *
 * 结构与尺寸不变(图标照样占位),测出来的列宽与真表头一致。
 */

import { Children, createContext, isValidElement, useContext, useEffect, useLayoutEffect, useMemo, useRef, type ComponentType, type ElementType, type ReactNode } from "react";
import type { TableProps } from "antd";

import { Icon } from "../icons/icon";
import type { IconGlyph } from "../icons/glyphs";
import { OVERFLOW_TITLE_ATTR, watchOverflowTitles } from "./cell-overflow-title";

type TableComponents<T> = TableProps<T>["components"];

const MeasureRowContext = createContext(false);

/** 当前是否渲染在 antd 的隐藏测宽行里;表头部件据此不渲染 testId 与可交互部分。 */
export function useInTableMeasureRow(): boolean {
  return useContext(MeasureRowContext);
}

/** 测宽行里要剥掉的东西:testId(定位冲突)与能拿焦点 / 冒充按钮的属性。 */
const QUIET_SELECTOR = "[data-test-id],[tabindex],[role='button']";

/** rc-table 的测宽行元素:`<MeasureRow columnsKey onColumnResize columns />`(不量宽时是 `false`)。 */
function isMeasureRowElement(child: ReactNode): boolean {
  if (!isValidElement<{ columnsKey?: unknown; onColumnResize?: unknown }>(child)) return false;
  return Array.isArray(child.props.columnsKey) && typeof child.props.onColumnResize === "function";
}

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量(同 use-width-budget)。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

/** 测宽行就是 `tbody` 的第一个元素子节点(rc-table 先渲染它再渲染数据行);类名带 antd 前缀。 */
function measureRowOf(body: HTMLElement | null): Element | null {
  const first = body?.firstElementChild ?? null;
  if (!first || first.tagName !== "TR" || first.getAttribute("aria-hidden") !== "true") return null;
  return /-measure-row\b/.test(first.className) ? first : null;
}

/**
 * 测宽行 DOM 静默化:整行 `inert`,剥掉 testId / tabindex / 按钮角色(antd 触发器与宿主标题里的)。
 * 只在真有东西要改时才写 DOM —— MutationObserver 回调里会再调它,无谓的写入会自激。
 */
function quietRow(row: Element): void {
  if (!row.hasAttribute("inert")) row.setAttribute("inert", "");
  for (const element of row.querySelectorAll(QUIET_SELECTOR)) {
    element.removeAttribute("data-test-id");
    element.removeAttribute("tabindex");
    if (element.getAttribute("role") === "button") element.removeAttribute("role");
  }
}

const OBSERVE: MutationObserverInit = {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ["data-test-id", "tabindex", "role"],
};

/**
 * 盯住表体:一个 MutationObserver 管到底 —— 表体的直接子节点(换列时 rc-table 可能换掉整条测宽行)
 * 与当前测宽行的子树(标题里的 testId 变了、新节点);别的行怎么重渲染都不碰。返回断开函数。
 */
function watchBody(body: HTMLElement): () => void {
  let row = measureRowOf(body);
  if (row) quietRow(row);
  if (typeof MutationObserver === "undefined") return () => undefined;
  const observe = (observer: MutationObserver) => {
    observer.observe(body, { childList: true });
    if (row) observer.observe(row, OBSERVE);
  };
  const observer = new MutationObserver((records) => {
    const current = measureRowOf(body);
    if (current !== row) {
      // MutationObserver 不能单独退订一个目标:断开后按新行重挂。
      row = current;
      observer.disconnect();
      observe(observer);
      if (row) quietRow(row);
      return;
    }
    // 只是数据行增删(表体的直接子节点变了):测宽行没动,不用再扫。
    if (row && records.some((record) => record.target !== body)) quietRow(row);
  });
  observe(observer);
  return () => observer.disconnect();
}

const warnedHosts = new WeakSet<object>();

/** 宿主 wrapper 没把 `ref` 接到元素上:渲染期那一步照常,提交后的静默化做不了 —— 开发期提示一次。 */
function warnMissingRef(Inner: ElementType): void {
  if (process.env.NODE_ENV === "production" || typeof Inner === "string" || warnedHosts.has(Inner)) return;
  warnedHosts.add(Inner);
  // eslint-disable-next-line no-console -- 开发期接线提示
  console.warn(
    "[easyui/table] components.body.wrapper 没有把 ref 转发到 <tbody>:测宽行里 antd 筛选触发器与标题里的 testId 无法剥除。" +
      "请把 props.ref 接到渲染的元素上。",
  );
}

/**
 * 挂载时静默一次测宽行并挂上观察器(之后的变化由观察器处理,表体重渲染不再做布局读写);
 * 同时登记截断悬浮全文的委托监听(见 `watchOverflowTitles`,与宿主 wrapper 是否转发 ref 无关)。
 */
function useQuietMeasureRow(ref: { readonly current: HTMLElement | null }, Inner: ElementType): void {
  useLayoutEffect(() => {
    const body = ref.current;
    if (!body) {
      warnMissingRef(Inner);
      return undefined;
    }
    return watchBody(body);
  }, [ref, Inner]);
  useEffect(() => watchOverflowTitles(), []);
}

interface BodyWrapperProps {
  children?: ReactNode;
  [prop: string]: unknown;
}

/** 生成 `components.body.wrapper`:`Inner` 是宿主自己的 wrapper,缺省 `tbody`。 */
function measureSafeBody(Inner: ElementType): ComponentType<BodyWrapperProps> {
  function MeasureSafeBody({ children, ...rest }: BodyWrapperProps) {
    const ref = useRef<HTMLElement>(null);
    useQuietMeasureRow(ref, Inner);
    // 只给测宽行套 Context:展开行里嵌的表格表头不能被误判成测宽行。
    const marked = Children.map(children, (child) =>
      isMeasureRowElement(child) ? <MeasureRowContext.Provider value>{child}</MeasureRowContext.Provider> : child,
    );
    return (
      <Inner ref={ref} {...rest}>
        {marked}
      </Inner>
    );
  }
  return MeasureSafeBody;
}

const DEFAULT_BODY = measureSafeBody("tbody");
const OWN_BODIES = new WeakSet<object>([DEFAULT_BODY]);
const HOST_BODIES = new WeakMap<object, ComponentType<BodyWrapperProps>>();
const TAG_BODIES = new Map<string, ComponentType<BodyWrapperProps>>([["tbody", DEFAULT_BODY]]);

/** 宿主 wrapper → 包好的 wrapper,按组件身份 / 标签名缓存(身份一变 rc-table 就整片重挂 tbody)。 */
function wrapHostBody(host: ElementType): ComponentType<BodyWrapperProps> {
  const cached = typeof host === "string" ? TAG_BODIES.get(host) : HOST_BODIES.get(host);
  if (cached) return cached;
  const wrapped = measureSafeBody(host);
  if (typeof host === "string") TAG_BODIES.set(host, wrapped);
  else HOST_BODIES.set(host, wrapped);
  OWN_BODIES.add(wrapped);
  return wrapped;
}

interface BodyCellProps {
  children?: ReactNode;
  title?: string;
  className?: string;
  [prop: string]: unknown;
}

const TOOL_CELL_CLASS = /\b(?:ant-table-selection-column|ant-table-row-expand-icon-cell|eui-expand-column|ant-table-cell-scrollbar)\b/;
const SHADOW_CELL_CLASS = /\b(?:ant-table-cell-fix-start-shadow|ant-table-cell-fix-end-shadow|ant-table-cell-fix-start-last|ant-table-cell-fix-end-first|ant-table-cell-fix-left-last|ant-table-cell-fix-right-first)\b/;

function isToolCell(className: string | undefined, rest: Record<string, unknown>): boolean {
  if (className && TOOL_CELL_CLASS.test(className)) return true;
  const part = rest["data-part"];
  return part === "expand-column" || part === "sort-column";
}

/**
 * 表体单元格:被截断时悬浮出全文 —— 这里只给要测的格子打标记,量与设 / 去 `title` 由整页一个委托监听做
 * (指针移入 / 格内移动,按帧合并,见 `cell-overflow-title`);宿主 / antd 自己给了 `title`(如 `ellipsis` 列)就用它的,不打标记。
 */
function clippedBodyCell(Inner: ElementType): ComponentType<BodyCellProps> {
  function ClippedBodyCell({ children, title, className, ...rest }: BodyCellProps) {
    const skip = isToolCell(className, rest);
    const measure = !skip && title === undefined;
    // 固定列阴影边界格的 <td> 自身要画外侧 ::after 阴影,裸字符串/数字包进 .ant-table-cell-content 以便由内层裁剪省略。
    const content =
      !skip && className && SHADOW_CELL_CLASS.test(className) && (typeof children === "string" || typeof children === "number") ? (
        <span className="ant-table-cell-content">{children}</span>
      ) : (
        children
      );
    return (
      <Inner {...rest} className={className} title={title} {...(measure ? { [OVERFLOW_TITLE_ATTR]: "" } : {})}>
        {content}
      </Inner>
    );
  }
  return ClippedBodyCell;
}

const DEFAULT_CELL = clippedBodyCell("td");
const OWN_CELLS = new WeakSet<object>([DEFAULT_CELL]);
const HOST_CELLS = new WeakMap<object, ComponentType<BodyCellProps>>();
const TAG_CELLS = new Map<string, ComponentType<BodyCellProps>>([["td", DEFAULT_CELL]]);

function wrapHostCell(host: ElementType): ComponentType<BodyCellProps> {
  if (typeof host !== "string" && OWN_CELLS.has(host)) return host as ComponentType<BodyCellProps>;
  const cached = typeof host === "string" ? TAG_CELLS.get(host) : HOST_CELLS.get(host);
  if (cached) return cached;
  const wrapped = clippedBodyCell(host);
  if (typeof host === "string") TAG_CELLS.set(host, wrapped);
  else HOST_CELLS.set(host, wrapped);
  OWN_CELLS.add(wrapped);
  return wrapped;
}

/**
 * 给 antd `Table` 的 `components` 补上测宽行静默化的 `body.wrapper` 与截断时悬浮全文的 `body.cell`。
 *
 * `DataTable` / `ClientTable` / `DataTableShell` 已自动套用;宿主直接用 antd `Table` 配
 * `searchColumn` / `filterColumn` / `dateRangeColumn` 时传 `components={measureSafeComponents(...)}`。
 * 宿主自己的 `body.wrapper` 保留在内层(它需要把 `ref` 接到 `<tbody>` 才能做提交后的那一步,
 * 没接时开发期 `console.warn` 一次);`body` 是函数(自定义滚动体)时原样返回。
 *
 * 虚拟模式(`virtual`)不能套:rc-table 的虚拟表体把 `components.body.wrapper` 当作滚动容器
 * (缺省 `div`),套上这里的 `tbody` 包装会画出 `<div><tbody>` 的非法结构;表格组件在虚拟模式下
 * 经 `useMeasureSafeComponents(components, false)` 原样交出宿主的 `components`。虚拟表没有测宽行静默化,
 * 表头 testId 请用 `.ant-table-thead` 限定范围定位。
 */
export function measureSafeComponents<T>(components?: TableComponents<T>): TableComponents<T> {
  const body = components?.body;
  if (typeof body === "function") return components;
  const host = body?.wrapper as ElementType | undefined;
  const hostCell = body?.cell as ElementType | undefined;
  if (host && typeof host !== "string" && OWN_BODIES.has(host)) return components;
  const wrapper = host ? wrapHostBody(host) : DEFAULT_BODY;
  const cell = hostCell ? wrapHostCell(hostCell) : DEFAULT_CELL;
  return { ...components, body: { ...body, wrapper, cell } };
}

/** `measureSafeComponents` 的记忆化版本,供表格组件在渲染里调用;`enabled = false`(虚拟模式)时原样返回。 */
export function useMeasureSafeComponents<T>(components?: TableComponents<T>, enabled = true): TableComponents<T> {
  return useMemo(() => (enabled ? measureSafeComponents(components) : components), [components, enabled]);
}

export interface HeaderTriggerIconProps {
  /** 图标 testId 的前缀;图标本身是 `<testId>-icon`。 */
  testId: string;
  /** 是否高亮(有生效的检索 / 筛选)。 */
  active: boolean;
  glyph: IconGlyph;
  /** 读屏名字(检索 / 筛选 / 日期筛选)。 */
  label: string;
}

/**
 * 表头检索 / 筛选 / 日期区间的触发图标(三个列装饰器共用)。
 *
 * 测宽行里只画同尺寸的字形:不带 testId、`data-active` 和读屏名字,宽度与真表头一致。
 */
export function HeaderTriggerIcon({ testId, active, glyph, label }: HeaderTriggerIconProps) {
  const measuring = useInTableMeasureRow();
  const tone = active ? "text-bond" : "text-ink-faint";
  // 表头内联 12px 例外:14px 会撑高紧凑表头,这里用 size-3 压回 12px。
  if (measuring) {
    return (
      <span aria-hidden="true" className={tone}>
        <Icon glyph={glyph} size={14} className="size-3" />
      </span>
    );
  }
  return (
    <span data-test-id={`${testId}-icon`} data-active={active ? "true" : "false"} className={tone}>
      <Icon glyph={glyph} size={14} label={label} className="size-3" />
    </span>
  );
}
