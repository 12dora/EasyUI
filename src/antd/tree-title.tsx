"use client";

/**
 * Tree 的节点标题:下发给 antd 的 `titleRender` 与合成的函数型标题都是稳定引用,只渲染一个小组件,
 * 由它从 context 取检索词与宿主的 `titleRender`。宿主换内联函数只换 context 值,树数据不重建;
 * 未提交的更新(挂起的 transition)不会漏进已显示的树:context 只在提交后才生效。
 */
import type { TreeDataNode } from "antd";
import { createContext, useContext, useMemo, type ReactNode } from "react";

import { HighlightText } from "../primitives/highlight-text";
import { treeNodeSubject, treeNodeText, type TreeSubject } from "./tree-filter";

/** `title` 是库算好的默认标题(检索时已带高亮);自定义标题里放进去即可保留高亮。 */
export type TreeTitleRender = (node: TreeDataNode, title: ReactNode) => ReactNode;

interface TreeTitleState {
  query: string;
  custom?: TreeTitleRender;
  getSubject?: TreeSubject;
}

const TreeTitleContext = createContext<TreeTitleState>({ query: "" });

function plainTitle(node: TreeDataNode): ReactNode {
  return typeof node.title === "function" ? node.title(node) : node.title;
}

/** 默认标题:有检索词且标题是文字时高亮命中,否则原样。 */
function defaultTitle(node: TreeDataNode, query: string, getSubject: TreeSubject | undefined): ReactNode {
  const text = query === "" ? "" : treeNodeText(node);
  return text === "" ? plainTitle(node) : <HighlightText text={text} query={query} subject={treeNodeSubject(node, getSubject)} />;
}

function NodeTitle({ node }: { node: TreeDataNode }) {
  const { query, custom, getSubject } = useContext(TreeTitleContext);
  const title = defaultTitle(node, query, getSubject);
  return custom ? custom(node, title) : title;
}

function FunctionNodeTitle({ node, title }: { node: TreeDataNode; title: ReactNode }) {
  const { custom } = useContext(TreeTitleContext);
  return custom ? custom(node, title) : title;
}

/** 下发给 antd 的 `titleRender`(模块级常量,引用恒定)。 */
export function renderTreeTitle(node: TreeDataNode): ReactNode {
  return <NodeTitle node={node} />;
}

/** 函数型标题求值后的包装(antd 不对它调用 `titleRender`)。 */
export function renderFunctionTitle(node: TreeDataNode, title: ReactNode): ReactNode {
  return <FunctionNodeTitle node={node} title={title} />;
}

export function TreeTitleProvider({ query, custom, getSubject, children }: TreeTitleState & { children: ReactNode }) {
  const value = useMemo(() => ({ query, custom, getSubject }), [query, custom, getSubject]);
  return <TreeTitleContext.Provider value={value}>{children}</TreeTitleContext.Provider>;
}
