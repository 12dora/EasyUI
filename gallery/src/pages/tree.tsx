"use client";

import { Input } from "@easy-enterprise/ui";
import { Tree, type TreeDataNode } from "@easy-enterprise/ui/antd";
import { Icon } from "@easy-enterprise/ui/icons";
import { useMemo, useState, type Key, type ReactNode } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * Tree 陈列页:可勾选 / 可选中 / 受控展开、检索展开 + 高亮 / 隐藏、节点图标与自定义标题、异步取子级、大树虚拟滚动、连接线。
 * 下拉里选树节点见「树选择器」;本页是直接摆在页面上的树。
 */

const ORG: TreeDataNode[] = [
  {
    key: "hq",
    title: "总部",
    children: [
      { key: "hr", title: "人力资源部" },
      { key: "fin", title: "财务部", children: [{ key: "ap", title: "应付组" }, { key: "ar", title: "应收组" }] },
    ],
  },
  { key: "sales", title: "销售中心", children: [{ key: "east", title: "华东区" }, { key: "south", title: "华南区" }] },
  { key: "rd", title: "研发中心", disabled: true },
];

function CheckableDemo() {
  const [checked, setChecked] = useState<Key[]>(["hr"]);
  return (
    <Demo title="勾选" description="checkable + 受控 checkedKeys;勾父即整组(父子传导),禁用节点不可点。">
      <div className="flex flex-col gap-2">
        <Tree
          aria-label="部门(勾选)"
          treeData={ORG}
          checkable
          defaultExpandAll
          checkedKeys={checked}
          onCheck={(next) => setChecked(Array.isArray(next) ? next : next.checked)}
          testId="demo-tree-checkable"
        />
        <p className="text-caption text-ink-faint">{`已勾选:${checked.join("、") || "无"}`}</p>
      </div>
    </Demo>
  );
}

function SelectableDemo() {
  const [selected, setSelected] = useState<Key[]>(["fin"]);
  const [expanded, setExpanded] = useState<Key[]>(["hq"]);
  return (
    <Demo title="选中与受控展开" description="selectedKeys / expandedKeys 受控;选中底色取操作色浅底,与列表选中行一致。">
      <div className="flex flex-col gap-2">
        <Tree aria-label="部门(选中)" treeData={ORG} selectedKeys={selected} onSelect={setSelected} expandedKeys={expanded} onExpand={setExpanded} testId="demo-tree-selectable" />
        <p className="text-caption text-ink-faint">{`选中:${selected.join("、") || "无"};展开:${expanded.join("、") || "无"}`}</p>
      </div>
    </Demo>
  );
}

function FilterDemo() {
  const [query, setQuery] = useState("应付");
  return (
    <Demo
      title="检索"
      description="filterValue:命中节点的祖先自动展开、命中文字标出;手动展开 / 折叠后不再跟随检索。filterMode 缺省 highlight 保留其余节点,hide 隐藏未命中的节点(保留命中节点的祖先与子树)。"
    >
      <div className="flex flex-col gap-2">
        <Input aria-label="检索部门" value={query} onChange={(event) => setQuery(event.target.value)} className="max-w-xs" testId="demo-tree-filter-input" />
        <StateGrid columns={2}>
          <Variant label="highlight(缺省)">
            <Tree aria-label="部门(检索标出)" treeData={ORG} filterValue={query} testId="demo-tree-filter" />
          </Variant>
          <Variant label="hide">
            <Tree aria-label="部门(检索隐藏)" treeData={ORG} filterValue={query} filterMode="hide" testId="demo-tree-filter-hide" />
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

const FILES: TreeDataNode[] = [
  {
    key: "docs",
    title: "文档",
    icon: <Icon glyph="folder" />,
    children: [
      { key: "spec", title: "规格书.pdf", icon: <Icon glyph="file" /> },
      { key: "notes", title: "会议纪要.docx", icon: <Icon glyph="file" /> },
    ],
  },
  { key: "img", title: "图片", icon: <Icon glyph="folder" />, children: [{ key: "logo", title: "标识.png", icon: <Icon glyph="file" /> }] },
];

function childCountTitle(node: TreeDataNode, title: ReactNode): ReactNode {
  return (
    <span className="inline-flex items-center gap-1">
      {title}
      {node.children ? <span className="text-caption text-ink-faint">{`(${node.children.length})`}</span> : null}
    </span>
  );
}

function IconDemo() {
  const [query, setQuery] = useState("");
  return (
    <Demo title="图标与自定义标题" description="showIcon + 节点 icon 字段、switcherIcon 换开关图标;titleRender(node, title) 的 title 已带检索高亮,可内联;onRightClick 右键节点。">
      <div className="flex max-w-xs flex-col gap-2">
        <Input aria-label="检索文件" value={query} onChange={(event) => setQuery(event.target.value)} testId="demo-tree-icons-input" />
        <Tree
          aria-label="文件"
          treeData={FILES}
          showIcon
          switcherIcon={<Icon glyph="chevronDown" size={14} />}
          titleRender={(node, title) => childCountTitle(node, title)}
          filterValue={query}
          defaultExpandAll
          onRightClick={({ node }) => setQuery(String(node.title ?? ""))}
          testId="demo-tree-icons"
        />
        <p className="text-caption text-ink-faint">右键节点,把其名称填入检索框。</p>
      </div>
    </Demo>
  );
}

function lazyChildren(parent: string): TreeDataNode[] {
  return [1, 2, 3].map((index) => ({ key: `${parent}-${index}`, title: `${parent} 的子级 ${index}`, isLeaf: parent.split("-").length >= 2 }));
}

function withChildren(nodes: TreeDataNode[], key: Key, children: TreeDataNode[]): TreeDataNode[] {
  return nodes.map((node) => (node.key === key ? { ...node, children } : { ...node, children: node.children ? withChildren(node.children, key, children) : undefined }));
}

function LazyDemo() {
  const [data, setData] = useState<TreeDataNode[]>([
    { key: "a", title: "分类 A" },
    { key: "b", title: "分类 B" },
  ]);
  return (
    <Demo title="异步取子级" description="loadData:展开时才取子级(这里延迟 400 ms),叶子标 isLeaf。">
      <Tree
        aria-label="分类(异步)"
        treeData={data}
        loadData={async (node) => {
          await new Promise((resolve) => window.setTimeout(resolve, 400));
          setData((current) => withChildren(current, node.key, lazyChildren(String(node.key))));
        }}
        testId="demo-tree-lazy"
      />
    </Demo>
  );
}

function bigTree(): TreeDataNode[] {
  return Array.from({ length: 30 }, (_, group) => ({
    key: `g${group}`,
    title: `分组 ${group + 1}`,
    children: Array.from({ length: 20 }, (_, item) => ({ key: `g${group}-${item}`, title: `条目 ${group + 1}-${item + 1}` })),
  }));
}

function BigDemo() {
  const data = useMemo(bigTree, []);
  return (
    <Demo title="大树与连接线" description="virtual 缺省 auto:节点数超过 200 且给了 height 才虚拟滚动(此处 630 个节点,高度 240)。">
      <StateGrid columns={2}>
        <Variant label="虚拟滚动(630 节点)">
          <Tree aria-label="大树" treeData={data} height={240} defaultExpandAll testId="demo-tree-big" />
        </Variant>
        <Variant label="连接线">
          <Tree aria-label="部门(连接线)" treeData={ORG} showLine defaultExpandAll testId="demo-tree-line" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function TreePage() {
  return (
    <div data-gallery-page="tree" className="flex flex-col gap-8">
      <CheckableDemo />
      <SelectableDemo />
      <FilterDemo />
      <IconDemo />
      <LazyDemo />
      <BigDemo />
    </div>
  );
}
