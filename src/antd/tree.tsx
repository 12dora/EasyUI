"use client";

/**
 * `Tree`:展示 / 可勾选 / 可选中的树(antd `Tree` 的薄适配),用于权限、目录、分类这类整棵树直接摆在页面上的场景。
 * 下拉里选树节点用 `TreePicker`(`TreeSelect`);本件不带输入框与过滤框。
 *
 *   <Tree aria-label="部门" treeData={nodes} checkable checkedKeys={keys} onCheck={(next) => setKeys(next as Key[])} filterValue={query} />
 *
 * - 节点:antd `TreeDataNode`(`key` / `title` / `children` / `disabled` / `selectable` / `isLeaf` …);
 * - 勾选 / 选中 / 展开:`checkedKeys` / `selectedKeys` / `expandedKeys` 受控,`default*` 非受控;`loadData` 异步取子级(叶子标 `isLeaf`);
 * - `filterValue`:关键字命中的节点标题用 `HighlightText` 标出,命中节点的祖先自动展开;
 *   用户手动展开 / 折叠后不再跟着检索走。`filterMode` 缺省 `"highlight"`:只展开 + 标出,不隐藏其余节点;
 *   `"hide"`:隐藏未命中的节点,保留命中节点的祖先与命中节点的整棵子树;`"hide"` + `checkable` 时勾选与父子传导按完整的树计算
 *   (被隐藏的已勾选节点保留,父节点不因可见子节点全选而误判全选),`filterMode` 不要在挂载后切换;
 * - `getSubject(node)`:返回名称字符串,或 `{ name, namePinyin, namePinyinInitials }`(拼音列由宿主提供,`cai wu` 与 `caiwu` 等价);
 *   不给时只按字符串 / 数字标题匹配,不含拼音;自定义(ReactNode)标题必须给它才能被检索。`getSubject` 宜用稳定引用(`titleRender` 可内联,换引用不重建树);
 * - `titleRender(node, title)`:第二个参数是库算好的默认标题(检索时已带高亮),自定义标题里放进去即可保留高亮;
 *   高亮只作用于字符串 / 数字标题,函数 / ReactNode 标题原样给出(函数型标题先求值再交给它);
 * - `icon` / `showIcon` / `switcherIcon`:节点图标(`showIcon` 时节点上的 `icon` 字段或统一的 `icon` 属性)、展开开关图标;`onRightClick` 右键节点;
 * - `virtual`:缺省 `"auto"` —— 给了 `height` 且节点数超过 `TREE_VIRTUAL_THRESHOLD`(200)才虚拟滚动;`true` / `false` 强制;
 * - 行高、选中底色、悬停底色、勾选框取主题(控件高度 token、操作色浅底),与列表行一致;缺省整行可点(`blockNode`);
 * - 无障碍:`aria-label` / `aria-labelledby` 落在 `role="tree"` 元素上,与 `testId`(`data-test-id`)同一元素;
 * - 属性收口:只转发 `TreeProps` 写明的属性与 `aria-*` / `data-*`,antd 的其余属性(`draggable`、`filterTreeNode`…)即使被展开进来也不生效。
 */

import { Tree as AntdTree, type TreeDataNode, type TreeProps as AntdTreeProps } from "antd";
import { useMemo, type Key } from "react";

import { useOwnedCheck } from "./tree-check";
import { useTreeExpansion } from "./tree-expansion";
import { TREE_VIRTUAL_THRESHOLD, countTreeNodes, filterTreeData, wrapFunctionTitles, type TreeSubject } from "./tree-filter";
import { TreeTitleProvider, renderFunctionTitle, renderTreeTitle, type TreeTitleRender } from "./tree-title";

export { TREE_VIRTUAL_THRESHOLD } from "./tree-filter";
export type { TreeDataNode } from "antd";
export type { TreeSubject } from "./tree-filter";
export type { TreeTitleRender } from "./tree-title";

/** 检索方式:`highlight` 只展开命中的祖先并标出命中;`hide` 另外隐藏未命中的节点。 */
export type TreeFilterMode = "highlight" | "hide";

export interface TreeProps {
  treeData: TreeDataNode[];
  checkable?: boolean;
  /** 受控勾选;`checkStrictly` 时可给 `{ checked, halfChecked }`。 */
  checkedKeys?: AntdTreeProps["checkedKeys"];
  defaultCheckedKeys?: Key[];
  /** `onCheck(keys, info)`:`info.checked` 为本次是勾选还是取消,`info.node` 为被点的节点。 */
  onCheck?: AntdTreeProps["onCheck"];
  /** 勾选不在父子之间传导。 */
  checkStrictly?: boolean;
  selectedKeys?: Key[];
  defaultSelectedKeys?: Key[];
  onSelect?: AntdTreeProps["onSelect"];
  /** 允许选中节点;缺省 true。 */
  selectable?: boolean;
  /** 多选节点;缺省单选。 */
  multiple?: boolean;
  expandedKeys?: Key[];
  defaultExpandedKeys?: Key[];
  defaultExpandAll?: boolean;
  /** 用户展开 / 折叠;`keys` 是完整的展开集合(含检索自动展开的祖先)。 */
  onExpand?: AntdTreeProps["onExpand"];
  /** 异步取子级:返回的 Promise 完成后宿主更新 `treeData`。 */
  loadData?: AntdTreeProps["loadData"];
  /** 关键字;命中节点标题高亮,命中节点的祖先自动展开。 */
  filterValue?: string;
  /** 缺省 `"highlight"`;`"hide"` 隐藏未命中的节点(保留命中节点的祖先与子树)。 */
  filterMode?: TreeFilterMode;
  /** 节点的检索内容:名称字符串,或带 `namePinyin` / `namePinyinInitials` 的对象;缺省取字符串 / 数字标题(无拼音)。用稳定引用。 */
  getSubject?: TreeSubject;
  /** 自定义节点标题,见 {@link TreeTitleRender};可内联,换引用不重建树。 */
  titleRender?: TreeTitleRender;
  /** 缺省 `"auto"`,见文件头。 */
  virtual?: boolean | "auto";
  /** 虚拟滚动或固定可视高度(px)时必填。 */
  height?: number;
  /** 显示节点图标(节点的 `icon` 字段或统一的 `icon`);缺省不显示。 */
  showIcon?: boolean;
  icon?: AntdTreeProps["icon"];
  /** 展开 / 折叠开关的图标。 */
  switcherIcon?: AntdTreeProps["switcherIcon"];
  /** 右键节点;宿主自行弹出菜单。 */
  onRightClick?: AntdTreeProps["onRightClick"];
  /** 连接线;缺省无。 */
  showLine?: boolean;
  disabled?: boolean;
  /** 整行可点;缺省 true。 */
  blockNode?: boolean;
  /** 无可见标题时用 `aria-label`,有标题元素时用 `aria-labelledby`。 */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  testId?: string;
  className?: string;
}

function resolveVirtual(virtual: boolean | "auto", height: number | undefined, count: () => number): boolean {
  if (virtual !== "auto") return virtual;
  return height !== undefined && count() > TREE_VIRTUAL_THRESHOLD;
}

/** 原样转发给 antd 的属性(`TreeProps` 里除展开 / 检索 / 虚拟滚动 / 行块 / 测试标识外的那些)。 */
const FORWARDED_KEYS: ReadonlySet<string> = new Set([
  "checkable",
  "checkedKeys",
  "defaultCheckedKeys",
  "onCheck",
  "checkStrictly",
  "selectedKeys",
  "defaultSelectedKeys",
  "onSelect",
  "selectable",
  "multiple",
  "loadData",
  "showLine",
  "disabled",
  "showIcon",
  "icon",
  "switcherIcon",
  "onRightClick",
]);

/**
 * 转发 `TreeProps` 写明的属性与 `aria-*` / `data-*`;展开进来的 antd 属性(`draggable`…)不会到 antd。
 * 没给的属性不写成 `undefined` 键:rc-tree 按「键是否存在」判断受控,`checkedKeys: undefined` 会让 `defaultCheckedKeys` 失效。
 */
function forwardedTreeProps(props: object): Partial<AntdTreeProps> {
  const picked: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (value !== undefined && (FORWARDED_KEYS.has(key) || key.startsWith("aria-") || key.startsWith("data-"))) picked[key] = value;
  }
  return picked as Partial<AntdTreeProps>;
}

export function Tree(props: TreeProps) {
  const {
    treeData,
    filterValue = "",
    filterMode = "highlight",
    getSubject,
    titleRender: customTitleRender,
    expandedKeys,
    defaultExpandedKeys,
    defaultExpandAll = false,
    onExpand,
    virtual = "auto",
    height,
    blockNode = true,
    testId,
    className,
  } = props;
  const expansion = useTreeExpansion({ treeData, expandedKeys, defaultExpandedKeys, defaultExpandAll, filterValue, getSubject });
  const query = filterValue.trim();
  const hasCustom = customTitleRender !== undefined;
  const shownData = useMemo(() => {
    const visible = filterMode === "hide" && query !== "" ? filterTreeData(treeData, query, getSubject) : treeData;
    // 只看「有没有」宿主的 titleRender:换内联函数只改 context,树数据不重建。
    return hasCustom ? wrapFunctionTitles(visible, renderFunctionTitle) : visible;
  }, [filterMode, query, treeData, getSubject, hasCustom]);
  const ownedCheck = useOwnedCheck({
    enabled: filterMode === "hide" && props.checkable === true && props.checkStrictly !== true,
    treeData,
    checkedKeys: props.checkedKeys,
    defaultCheckedKeys: props.defaultCheckedKeys,
    onCheck: props.onCheck,
  });
  const isVirtual = useMemo(() => resolveVirtual(virtual, height, () => countTreeNodes(shownData)), [virtual, height, shownData]);
  return (
    <TreeTitleProvider query={query} custom={customTitleRender} getSubject={getSubject}>
      <AntdTree
        {...forwardedTreeProps(props)}
        {...ownedCheck}
        treeData={shownData}
        expandedKeys={expansion.keys}
        autoExpandParent={false}
        onExpand={(keys, info) => {
          expansion.commit(keys);
          onExpand?.(keys, info);
        }}
        titleRender={query !== "" || hasCustom ? renderTreeTitle : undefined}
        virtual={isVirtual}
        height={height}
        blockNode={blockNode}
        className={className}
        data-test-id={testId}
      />
    </TreeTitleProvider>
  );
}
