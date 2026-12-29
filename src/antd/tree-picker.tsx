"use client";

/**
 * TreePicker:部门、地区、组织这类树的选择。远程 `load` 或现成 `data`;拼音过滤;数据到达后按 `defaultExpandLevel` 展开;
 * `checkable` 多选勾父即整组(SHOW_PARENT);加载失败显示错误提示与「重试」,不当成空树。
 * 顶层「全部」这类节点用 `root` 插槽,根 id 只在组件内部使用,宿主数据里不存在、也绝不回传:
 * - 单选:选中根回调 `null` = 全部;`value` 为 null 时显示根。有根时没有「未选」,清除即回到全部;值已是全部时不显示清除。
 * - 根插槽是排在最前的独立节点(不包住数据,勾选不传导):「全部」时只有根显示选中 / 勾选,数据节点都不勾。
 * - 多选:空数组 = 全部,与单选的 null 同义。`value` 为空时显示根;选中 / 勾选根回调 `[]`(绝不展开成全部子节点 id);
 *   已是全部时点某个节点即只选它(根让位);清除 / 取消最后一项回到全部(有根时没有「未选」)。
 * 多选标签按宽度收起(`maxTagCount="responsive"`,放不下的显示「+N」)。
 * 宿主自己取 `data` 期间传 `loading`;用 `load` 时组件自管加载态。`open` / `onOpenChange` 可受控(e2e 确定性地打开、宿主打开时重试取数),
 * 面板展开期间进 Esc 层栈:对话框里第一次 Esc 只收面板。
 * 单选扁平列表用 Select / EntityPicker,不要用它。
 */
import { TreeSelect, type GetRef } from "antd";
import { useMemo, useRef, useState } from "react";

import { useOwnedInputAutoComplete } from "../autocomplete-default";
import type { ControlSize } from "../control-size";
import { Button } from "../primitives/button";
import { HighlightText } from "../primitives/highlight-text";
import { InlineNotice } from "../primitives/inline-notice";
import { partId } from "../primitives/test-id";
import { usePopupEscape } from "../primitives/use-popup-escape";
import type { ChineseQuerySubject } from "../search/chinese-query";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { useAntdFieldProps } from "./field-adapters";
import { withFormFieldDefaultSpan } from "./form-field-traits";
import { renderSelectRest } from "./select-rest";
import { useTreeData } from "./tree-picker-data";
import { TREE_PICKER_LABEL_CATALOG } from "./tree-picker-labels";
import { indexTree, multipleValue, nodeMatches, seedExpanded, type TreeIndex, type TreeOption, type TreePickerLabels, type TreePickerLoad, type TreePickerNode } from "./tree-picker-model";

export type { TreePickerLabels, TreePickerLoad, TreePickerNode } from "./tree-picker-model";

/** 根插槽:`id` 只作组件内部的节点键,须与数据里的 id 不同;不会出现在回调里。 */
export interface TreePickerRoot {
  id: string;
  label: string;
}

export interface TreePickerBaseProps<T extends TreePickerNode> {
  /** 远程加载整树;给了 `data` 则不请求。宿主自行缓存(如会话级)。只在挂载与「重试」时调用,换引用不会重拉。 */
  load?: TreePickerLoad<T>;
  data?: readonly T[];
  getLabel: (node: T) => string;
  /** 给了就按名称 / 别名 / 编码 / 拼音 / 首字母过滤;否则按名称子串。 */
  getSubject?: (node: T) => ChineseQuerySubject;
  /** 默认 `node.children`。 */
  getChildren?: (node: T) => readonly T[] | undefined;
  /** 默认 1:第一层展开。 */
  defaultExpandLevel?: number;
  /** 默认 true。有 `root` 且值为「全部」(单选 null / 多选 [])时总不显示清除(清除即回到全部,点了没有变化)。 */
  allowClear?: boolean;
  disabled?: boolean;
  /** 宿主自己取 `data` 期间传 true:显示加载中,不露出原始 id。用 `load` 时不必传(组件自管)。 */
  loading?: boolean;
  /** 受控展开;不给则组件自管。 */
  open?: boolean;
  /** 面板开合回调(受控与否都调);宿主可在打开时重试取数。 */
  onOpenChange?: (open: boolean) => void;
  id?: string;
  /** 子部件:`${testId}-failed`(错误提示)、`${testId}-retry`(重试按钮)、`${testId}-rest`(多选折叠的「+N」)。 */
  testId?: string;
  size?: ControlSize;
  labels?: Partial<TreePickerLabels>;
  locale?: UiLocale;
  className?: string;
}

export type TreePickerProps<T extends TreePickerNode> =
  | (TreePickerBaseProps<T> & {
      multiple?: false;
      checkable?: never;
      /** 顶层「全部」(如「全公司」);默认无。有根时 `null` = 全部:选中根回调 `(null, [])`,`value` 为 null 时显示根。 */
      root?: TreePickerRoot | false;
      value?: string | null;
      onChange: (value: string | null, nodes: T[]) => void;
    })
  | (TreePickerBaseProps<T> & {
      multiple: true;
      /** 默认 false;true 时勾选多选,勾父节点即整组(值里只留父节点 id)。 */
      checkable?: boolean;
      /** 顶层「全部」(如「全公司」);默认无。有根时 `[]` = 全部:选中 / 勾选根回调 `([], [])`,`value` 为空时显示根。 */
      root?: TreePickerRoot | false;
      value?: readonly string[];
      onChange: (value: string[], nodes: T[]) => void;
    });

function defaultChildren<T extends TreePickerNode>(node: T): readonly T[] | undefined {
  return node.children as readonly T[] | undefined;
}

function useExpanded(index: TreeIndex<unknown>, ready: boolean, level: number, searching: boolean) {
  const [user, setUser] = useState<string[] | null>(null);
  const seeded = useMemo(() => seedExpanded(index.parents, level), [index, level]);
  const all = useMemo(() => index.parents.map((p) => p.id), [index]);
  const keys = searching ? all : (user ?? (ready ? seeded : []));
  // 搜索时的「全部展开」只是临时视图,不写回用户的展开状态
  const set = (next: string[]) => {
    if (!searching) setUser(next);
  };
  return { keys, set };
}

/** 有根且值为空 / null:当前就是「全部」,显示根。 */
function isAll<T extends TreePickerNode>(props: TreePickerProps<T>): boolean {
  if (!props.root) return false;
  return props.multiple ? (props.value ?? []).length === 0 : props.value == null;
}

function emit<T extends TreePickerNode>(props: TreePickerProps<T>, raw: unknown, index: TreeIndex<T>) {
  const rawIds = (Array.isArray(raw) ? raw : raw == null ? [] : [raw]).map(String);
  const rootId = props.root ? props.root.id : undefined;
  if (!props.multiple) {
    // 单选:根 = 全部 = null;与清除同一个值
    const id = rawIds[0] ?? null;
    const value = id === rootId ? null : id;
    const node = value === null ? undefined : index.byId.get(value);
    props.onChange(value, node ? [node] : []);
    return;
  }
  const ids = multipleValue(rawIds, rootId, isAll(props));
  props.onChange(ids, ids.map((id) => index.byId.get(id)).filter((n): n is T => n !== undefined));
}

function selectedOf<T extends TreePickerNode>(props: TreePickerProps<T>, loading: boolean): string | string[] | undefined {
  // 加载中没有名称可显示,不把原始 id 当文字露出来
  if (loading) return undefined;
  const rootIds = props.root && isAll(props) ? [props.root.id] : undefined;
  if (props.multiple) return rootIds ?? [...(props.value ?? [])];
  return rootIds?.[0] ?? props.value ?? undefined;
}

/** 有根且值已是「全部」时,清除按钮是死控件,不显示。 */
function clearable<T extends TreePickerNode>(props: TreePickerProps<T>): boolean {
  if (isAll(props)) return false;
  return props.allowClear ?? true;
}

/** 内联的 getLabel / getChildren / root 不重建索引:函数走 ref,root 按 id + label 比较。 */
function useTreeIndex<T extends TreePickerNode>(props: TreePickerProps<T>, nodes: readonly T[]): TreeIndex<T> {
  const access = useRef({ getLabel: props.getLabel, getChildren: props.getChildren ?? defaultChildren<T> });
  access.current = { getLabel: props.getLabel, getChildren: props.getChildren ?? defaultChildren<T> };
  const rootId = props.root ? props.root.id : undefined;
  const rootLabel = props.root ? props.root.label : undefined;
  return useMemo(() => {
    const root = rootId === undefined ? false : { id: rootId, label: rootLabel ?? "" };
    return indexTree(nodes, { getLabel: (n: T) => access.current.getLabel(n), getChildren: (n: T) => access.current.getChildren(n) }, root);
  }, [nodes, rootId, rootLabel]);
}

function useTreePickerModel<T extends TreePickerNode>(props: TreePickerProps<T>) {
  const tree = useTreeData(props.load, props.data);
  const index = useTreeIndex(props, tree.nodes);
  const [search, setSearch] = useState("");
  const loading = props.loading === true || tree.status === "loading";
  const expanded = useExpanded(index, !loading && tree.status === "ready", props.defaultExpandLevel ?? 1, search.trim() !== "");
  return { tree, loading, index, search, setSearch, expanded };
}

interface NodeTitleProps<T> {
  option: TreeOption;
  query: string;
  index: TreeIndex<T>;
  getSubject?: (node: T) => ChineseQuerySubject;
}

function NodeTitle<T>({ option, query, index, getSubject }: NodeTitleProps<T>) {
  const node = index.byId.get(option.value);
  const subject = node !== undefined && getSubject ? getSubject(node) : undefined;
  return <HighlightText text={option.title} query={query} subject={subject} />;
}

/** 在 `FormField` 里缺省 1 列。 */
export const TreePicker = /* @__PURE__ */ withFormFieldDefaultSpan(function TreePicker<T extends TreePickerNode>(props: TreePickerProps<T>) {
  const { getSubject, testId } = props;
  const checkable = props.checkable === true;
  const labels = useDefaultLabels(TREE_PICKER_LABEL_CATALOG, props.labels, props.locale);
  const wired = useAntdFieldProps({ id: props.id, testId, size: props.size });
  const { tree, loading, index, search, setSearch, expanded } = useTreePickerModel(props);
  const opener = usePopupEscape(props);
  const { ref: setRef, classNames: selectClassNames } = useOwnedInputAutoComplete<GetRef<typeof TreeSelect>>({
    deps: [props.multiple, tree.status],
  });

  if (tree.status === "failed") {
    const retry = (
      <Button type="button" variant="outline" size="sm" onClick={tree.retry} testId={partId(testId, "retry")}>
        {labels.retry}
      </Button>
    );
    return <InlineNotice tone="error" message={labels.failed} action={retry} testId={partId(testId, "failed")} />;
  }
  return (
    <TreeSelect
      {...wired}
      ref={setRef}
      classNames={selectClassNames}
      id={props.id ?? wired.id}
      className={props.className}
      style={{ width: "100%" }}
      treeData={index.options}
      fieldNames={{ label: "title", value: "value", children: "children" }}
      value={selectedOf(props, loading)}
      onChange={(raw: unknown) => {
        setSearch("");
        emit(props, raw, index);
      }}
      {...opener}
      multiple={props.multiple === true}
      maxTagCount={props.multiple ? "responsive" : undefined}
      maxTagPlaceholder={renderSelectRest(testId)}
      treeCheckable={checkable}
      showCheckedStrategy={checkable ? TreeSelect.SHOW_PARENT : undefined}
      allowClear={clearable(props)}
      disabled={props.disabled ? true : undefined}
      placeholder={loading ? labels.loading : labels.placeholder}
      loading={loading}
      notFoundContent={loading ? labels.loading : labels.empty}
      showSearch={{
        searchValue: search,
        onSearch: setSearch,
        filterTreeNode: (input, option) => {
          const opt = option as unknown as TreeOption;
          return nodeMatches(input, index.byId.get(opt.value), opt.title, getSubject);
        },
      }}
      // 搜索时标出命中(名称子串;给了 getSubject 时含拼音 / 首字母)。
      // 选择框里的已选标签也走这个 render,而 rc-select 只给字符串标签挂 `title`:没关键字时交回纯文字,截断的标签悬停仍见全名。
      treeTitleRender={(option) => {
        const opt = option as unknown as TreeOption;
        return search.trim() ? <NodeTitle option={opt} query={search} index={index} getSubject={getSubject} /> : opt.title;
      }}
      treeExpandedKeys={expanded.keys}
      onTreeExpand={(keys) => expanded.set(keys.map(String))}
    />
  );
}, 1);
