/**
 * RepeatableRows 的列契约:renderRow 的每个顶层节点(Fragment / 数组逐层展开)是一列,**空节点也是一列**(渲染空格子、占住自己的轨道),
 * 所以 `columns` 模板的轨道数、`columnLabels` 的项数与列数必须一致。整列不要时三处一起去掉(不出这个节点、不写这个标签、模板少一条轨道);
 * 条件列关掉时写 `{show && <X/>}`(空格子)而轨道照留。对不上时开发期报一次错(生产构建不检查)。
 */
import { Fragment, isValidElement, type ReactNode } from "react";

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量(同 table-measure)。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

/**
 * renderRow 的结果拆成列:Fragment / 数组逐层展开,每个顶层节点是一列。
 * 按位置拆、空节点(`null` / `false` / `undefined` / 空串)占住自己的列位:条件列关掉时后面的列不错位、不换 key。
 */
export function flattenCells(node: ReactNode): ReactNode[] {
  if (Array.isArray(node)) return node.flatMap((child: ReactNode) => flattenCells(child));
  if (isValidElement<{ children?: ReactNode }>(node) && node.type === Fragment) return flattenCells(node.props.children);
  return [node];
}

export function isEmptyCell(cell: ReactNode): boolean {
  return cell === null || cell === undefined || typeof cell === "boolean" || cell === "";
}

/** 按顶层括号拆模板(`minmax(0,1fr) 6rem` → 两段)。 */
function topLevelTokens(template: string): string[] {
  const tokens: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of template.trim()) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (/\s/.test(ch) && depth === 0) {
      if (current) tokens.push(current);
      current = "";
    } else current += ch;
  }
  if (current) tokens.push(current);
  return tokens;
}

/** 模板的显式轨道数;含 `repeat(auto-fill / auto-fit, …)` 或读不懂时 null(不检查)。 */
export function templateTrackCount(template: string): number | null {
  let total = 0;
  for (const token of topLevelTokens(template)) {
    if (token.startsWith("[")) continue;
    const repeat = /^repeat\((.*)\)$/.exec(token);
    if (!repeat) {
      total += 1;
      continue;
    }
    const comma = repeat[1].indexOf(",");
    const times = Number(repeat[1].slice(0, comma).trim());
    const inner = templateTrackCount(repeat[1].slice(comma + 1));
    if (!Number.isInteger(times) || inner === null) return null;
    total += times * inner;
  }
  return total;
}

const warned = new Set<string>();

/** 对不上的部分(文案片段);都对得上返回空串。 */
function mismatchText(cells: number, tracks: number | null, labels: number | null): string {
  const trackOff = tracks !== null && tracks !== cells ? `columns 模板有 ${tracks} 条轨道;` : "";
  const labelOff = labels !== null && labels !== cells ? `columnLabels 有 ${labels} 项;` : "";
  return trackOff + labelOff;
}

/** 开发期接线检查:列数与模板轨道数 / 列标签项数不一致时报一次(按组件 testId + 三个数)。 */
export function warnColumnMismatch(cells: number, columns: string | undefined, labels: readonly ReactNode[] | undefined, testId: string | undefined): void {
  if (process.env.NODE_ENV === "production") return;
  const tracks = columns === undefined ? null : templateTrackCount(columns);
  const text = mismatchText(cells, tracks, labels ? labels.length : null);
  const key = [testId, cells, tracks, labels?.length].join("|");
  if (!text || warned.has(key)) return;
  warned.add(key);
  const name = testId ? `RepeatableRows ${testId}` : "RepeatableRows";
  // eslint-disable-next-line no-console -- 开发期接线提示
  console.error(`[easyui/${name}] renderRow 给出 ${cells} 列(空节点也算一列,渲染空格子):${text}整列不要时把节点、标签与轨道一起去掉。`);
}
