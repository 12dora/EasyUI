"use client";

/**
 * 列宽预算的运行时一半:用 `useElementSize` 量表格根节点(`.eui-table`)的宽度。
 * - 防遮挡保护(开发与生产一致):有固定列(`fixed`)且定宽列合计超出根节点宽度时返回 `overflowing = true`,
 *   由表格切数字 `scroll.x` 与 `.eui-table-overflow-x`,不受 `NODE_ENV` 或 `widthBudget={false}` 影响;
 *   无固定列时始终返回 `false`,保持 `scroll.x = "max-content"`。
 * - 预算提示 / 上报(受 `widthBudget` / `TableWidthBudgetProvider` 控制):超出时开发期 `console.warn`
 *   (只在有固定列时;同一表格实例 + 同一列宽签名只提示一次),给了 `onOverflow` 就在「放得下 → 放不下」时交给宿主。
 *
 * 量根节点而不是视口 / AppShell `<main>`:表格常放在卡片、分栏里, 真正框住它的是根节点 ——
 * 它是普通块级盒子, 宽度由父容器决定, 表格内容超出时在 antd 内层横向滚动, 根节点本身不被撑宽。
 *
 * 量到 0(服务端、未布局)时什么都不做;无固定列且无需上报时连观察都不挂。
 */
import { useEffect, useRef, type RefObject } from "react";

import { useElementSize } from "../primitives/use-element-size";

import { useTableWidthBudget } from "./width-budget-provider";
import {
  budgetWidths,
  hasFixedColumn,
  resolveWidthBudget,
  widthBudgetMessage,
  widthBudgetOverflow,
  widthSignature,
  type ColumnWidthEntry,
  type WidthBudget,
  type WidthColumn,
} from "./width-budget";

// 库以源码发布, 由宿主打包器把 `process.env.NODE_ENV` 内联成字面量;本仓库不带 Node 类型, 这里只声明用到的那一点。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

export interface WidthBudgetOptions {
  testId: string;
  /** 表格实际渲染的列(含操作列、展开箭头列)。 */
  columns: readonly WidthColumn[] | undefined;
  /** 勾选列宽(`selectionWidthOf(rowSelection)`), 0 = 没有勾选列。 */
  selection: number;
  /** 当前是表格形态(手机卡片形态传 `false`)。 */
  active: boolean;
  /** 表格的 `widthBudget` 属性。 */
  budget: WidthBudget | false | undefined;
  /** 缺省 = 任一侧的固定列都触发防遮挡;`"right"` = 只认右固定列(左固定的矩阵表保持 `max-content` 横向滚动,`DensityTable` 用)。 */
  fixedSide?: "right";
}

interface Latest {
  testId: string;
  widths: ColumnWidthEntry[];
  fixed: boolean;
  onOverflow: WidthBudget["onOverflow"];
}

interface CheckState {
  /** 这份状态对应的「列宽签名 + testId」;换了就重新算「放得下 → 放不下」。 */
  scope: string;
  /** 当前处于超出状态的列宽签名;放得下时清空, 下次超出才再上报。 */
  overflowing: string | null;
}

function checkOverflow(container: number, latest: Latest, state: CheckState, warned: { current: string | null }): void {
  const { testId, widths, fixed } = latest;
  const info = widthBudgetOverflow({ testId, widths, fixed, container });
  if (!info) {
    state.overflowing = null;
    return;
  }
  // 只在「放得下 → 放不下」(或列宽变了)时上报;拖动改宽时的每一帧不重复调。
  const signature = widthSignature(widths);
  if (state.overflowing === signature) return;
  state.overflowing = signature;
  latest.onOverflow?.(info);
  // 没有固定列时超出只是横向滚动(宽报表常态), 不在控制台提示。
  if (process.env.NODE_ENV !== "production" && fixed && warned.current !== signature) {
    warned.current = signature;
    // eslint-disable-next-line no-console -- 开发期列宽预算提示
    console.warn(widthBudgetMessage(info));
  }
}

function shouldReport(active: boolean, resolved: WidthBudget | null, fixed: boolean): boolean {
  if (!active || resolved === null) return false;
  return (process.env.NODE_ENV !== "production" && fixed) || resolved.onOverflow !== undefined;
}

/** 在表格根节点上检查列宽预算并返回固定列防遮挡是否激活;`DataTable` / `ClientTable` / `DataTableShell` 共用。 */
export function useWidthBudget(ref: RefObject<HTMLElement | null>, options: WidthBudgetOptions): boolean {
  const context = useTableWidthBudget();
  const { testId, columns, selection, active, budget, fixedSide } = options;
  const resolved = resolveWidthBudget(budget, context);
  const onOverflow = resolved?.onOverflow;
  const fixed = active && hasFixedColumn(columns, fixedSide);
  const report = shouldReport(active, resolved, fixed);
  const enabled = fixed || report;
  const widths = enabled ? budgetWidths({ columns, selection, extra: resolved?.extra }) : [];
  const signature = `${widthSignature(widths)}|fixed:${fixed}`;
  const latest = useRef<Latest>({ testId, widths, fixed, onOverflow });
  const warned = useRef<string | null>(null);
  const state = useRef<CheckState>({ scope: "", overflowing: null });
  // 只跟踪宽度:表格高度随加载 / 展开 / 行退场频繁变化,不该每次带着整张表重渲染
  const { width } = useElementSize(ref, { enabled, axis: "width" });
  const overflowing = fixed && widthBudgetOverflow({ testId, widths, fixed: true, container: width }) !== null;
  useEffect(() => {
    latest.current = { testId, widths, fixed, onOverflow };
  });
  useEffect(() => {
    const scope = `${testId}|${signature}`;
    if (state.current.scope !== scope) state.current = { scope, overflowing: null };
    if (!report || width <= 0) return;
    checkOverflow(width, latest.current, state.current, warned);
  }, [report, width, signature, testId]);
  return overflowing;
}
