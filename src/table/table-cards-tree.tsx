"use client";

/**
 * 手机卡片里的可展开 / 树形行 —— 与表格形态读同一份 antd `expandable`。
 *
 * - 能否展开:给了 `rowExpandable` 就听它的;否则看行上 `childrenColumnName`(默认 `children`)
 *   是不是数组 —— 懒加载的宿主先给空数组,展开时在 `onExpand` 里补子行;
 * - 展开状态:给了 `expandedRowKeys` 就受控,否则卡片自己记(起点是 `defaultExpandedRowKeys`);
 * - 展开后:子行以缩进卡片排在父卡片下面(可以再展开,缩进逐级累加);没有子行数组但给了
 *   `expandedRowRender` 时,把它的内容放进同样缩进的一块里。
 *
 * 子卡片不带选择框:手机上的全选 / 计数只按顶层行算,与分页一致。
 *
 * 展开 / 收起状态立即反映到 DOM(无离开态、无延迟卸载);展开 / 收起时的位移动效由 `TableCards` 层的
 * `TableExpandMotion` 统一驱动。
 *
 * 子卡片默认不加额外样式(设计规范没有"子卡片"这一档,缩进已经表达了层级);宿主按
 * `data-depth` / `data-child` 选择器,或 `rowClassName` / `cardClassName` 自己加。
 */

import type { TableProps } from "antd/es/table";
import type { ExpandableConfig } from "antd/es/table/interface";
import { useMemo, useState, type ReactNode } from "react";

import { CardExpandToggle, hasNestedRows, type ExpandLabels, type ExpandToggleLabel, type ExpandToggleTestId } from "./data-table-expand";
import { rowCanExpand } from "./row-toggle";
import type { CardRowKey } from "./table-cards-columns";

/** antd 默认缩进 15px;卡片里取 16px,和卡片间距同一刻度。 */
const DEFAULT_CARD_INDENT = 16;

/** 卡片专用的类名钩子:`depth` 0 = 顶层,`index` 是在同级里的序号。 */
export type CardClassName<T extends object> = (record: T, info: { depth: number; index: number }) => string | undefined;

interface CardClassOptions<T extends object> {
  record: T;
  index: number;
  depth: number;
  rowClassName?: TableProps<T>["rowClassName"];
  cardClassName?: CardClassName<T>;
}

/**
 * 表格行交互专用的类,卡片上没有对应行为:`cursor-pointer`(行类名里的手形指针只属于表格行;
 * 卡片整张可点切换由 `expandable.toggleOnRowClick` 自己带指针)。卡片要指针手势就写在 `cardClassName` 里(不过滤)。
 */
function cardRowClass(value: string | undefined): string {
  return value ? value.split(/\s+/).filter((name) => name && name !== "cursor-pointer").join(" ") : "";
}

/**
 * 卡片根的附加类名:先 `rowClassName`(与 antd 同签名,`indent` = 层级;滤掉表格行交互专用的类),
 * 再 `cardClassName`,后者排在后面,同权重的工具类由它说了算。都没给时返回空串,卡片外观不变。
 */
export function cardClassOf<T extends object>({ record, index, depth, rowClassName, cardClassName }: CardClassOptions<T>): string {
  const row = typeof rowClassName === "function" ? rowClassName(record, index, depth) : rowClassName;
  return [cardRowClass(row), cardClassName?.(record, { depth, index })].filter(Boolean).join(" ");
}

export interface CardTree<T extends object> {
  enabled: boolean;
  /** 是否渲染展开箭头按钮(`showExpandColumn: false` 时隐藏)。 */
  showToggle: boolean;
  canExpand: (record: T) => boolean;
  isOpen: (key: CardRowKey) => boolean;
  toggle: (record: T, key: CardRowKey) => void;
  childrenOf: (record: T) => readonly T[] | null;
  renderExpanded: (record: T, index: number, depth: number) => ReactNode;
  indent: number;
  labels?: ExpandLabels;
  /** 按行的读屏名字;给了就压过 `labels`。 */
  toggleLabel?: ExpandToggleLabel<T>;
  /** 展开开关按行的 `data-test-id`(与表格箭头同一个 `expandToggleTestId`)。 */
  toggleTestId?: ExpandToggleTestId<T>;
}

export interface UseCardTreeOptions<T extends object> {
  expandable: ExpandableConfig<T> | undefined;
  rows: readonly T[];
  labels: ExpandLabels | undefined;
  toggleLabel?: ExpandToggleLabel<T>;
  toggleTestId?: ExpandToggleTestId<T>;
}

/** 卡片的展开状态与读法;没给 `expandable` 且数据没有 `children` 时 `enabled: false`,卡片照旧平铺。 */
export function useCardTree<T extends object>({ expandable, rows, labels, toggleLabel, toggleTestId }: UseCardTreeOptions<T>): CardTree<T> {
  const [localKeys, setLocalKeys] = useState<readonly CardRowKey[]>(
    () => (expandable?.defaultExpandedRowKeys ?? []) as CardRowKey[],
  );
  const config = expandable ?? {};
  const controlled = config.expandedRowKeys !== undefined;
  const keys = (config.expandedRowKeys as readonly CardRowKey[] | undefined) ?? localKeys;
  const column = config.childrenColumnName ?? "children";
  const hasChildren = useMemo(() => hasNestedRows(rows, column), [rows, column]);
  const childrenOf = (record: T) => {
    const value = (record as Record<string, unknown>)[column];
    return Array.isArray(value) ? (value as T[]) : null;
  };
  return {
    enabled: Boolean(expandable) || hasChildren,
    showToggle: config.showExpandColumn !== false,
    canExpand: (record) => rowCanExpand(expandable, record),
    isOpen: (key) => keys.includes(key),
    toggle: (record, key) => {
      const open = !keys.includes(key);
      const next = open ? [...keys, key] : keys.filter((entry) => entry !== key);
      if (!controlled) setLocalKeys(next);
      config.onExpand?.(open, record);
      config.onExpandedRowsChange?.(next);
    },
    childrenOf,
    renderExpanded: (record, index, depth) => config.expandedRowRender?.(record, index, depth, true) ?? null,
    indent: config.indentSize ?? DEFAULT_CARD_INDENT,
    labels,
    toggleLabel,
    toggleTestId,
  };
}

interface BranchProps<T extends object> {
  record: T;
  index: number;
  depth: number;
  rowKeyValue: CardRowKey;
  tree: CardTree<T>;
  keyOf: (record: T, index: number) => CardRowKey;
  /** 画一张卡;`toggle` 是标题行最前面的展开开关(不可展开时为 null),`depth` 0 = 顶层,大于 0 是子卡片。 */
  renderCard: (record: T, index: number, rowKeyValue: CardRowKey, toggle: ReactNode, depth: number) => ReactNode;
}

function branchVisible<T extends object>(open: boolean, tree: CardTree<T>, record: T): boolean {
  if (!open) return false;
  const children = tree.childrenOf(record);
  return children === null || children.length > 0;
}

/** 一张卡 + 展开时缩进排在它下面的子卡片(递归);收起时立即从 DOM 移除。 */
export function CardBranch<T extends object>({ record, index, depth, rowKeyValue, tree, keyOf, renderCard }: BranchProps<T>) {
  const expandable = tree.enabled && tree.canExpand(record);
  const open = expandable && tree.isOpen(rowKeyValue);
  // 懒加载空分支(children: [])在子行到达前不渲染空 li,避免 flex gap-2 多出一条空缝。
  const showBranch = branchVisible(open, tree, record);
  const toggle = expandable && tree.showToggle ? (
    <CardExpandToggle
      open={open}
      labels={tree.labels}
      label={tree.toggleLabel?.(record, open)}
      testId={tree.toggleTestId?.(record)}
      onToggle={() => tree.toggle(record, rowKeyValue)}
    />
  ) : null;
  return (
    <>
      {renderCard(record, index, rowKeyValue, toggle, depth)}
      {showBranch ? (
        <li
          className="m-0 list-none p-0"
          style={{ paddingLeft: tree.indent }}
          data-part="card-children"
          data-parent-key={String(rowKeyValue)}
          data-depth={depth + 1}
        >
          <ExpandedContent record={record} index={index} depth={depth} tree={tree} keyOf={keyOf} renderCard={renderCard} />
        </li>
      ) : null}
    </>
  );
}

function ExpandedContent<T extends object>({ record, index, depth, tree, keyOf, renderCard }: Omit<BranchProps<T>, "rowKeyValue">) {
  const children = tree.childrenOf(record);
  if (!children) return <div className="paper-card p-3">{tree.renderExpanded(record, index, depth + 1)}</div>;
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {children.map((child, childIndex) => {
        const key = keyOf(child, childIndex);
        return (
          <CardBranch<T>
            key={String(key)}
            record={child}
            index={childIndex}
            depth={depth + 1}
            rowKeyValue={key}
            tree={tree}
            keyOf={keyOf}
            renderCard={renderCard}
          />
        );
      })}
    </ul>
  );
}
