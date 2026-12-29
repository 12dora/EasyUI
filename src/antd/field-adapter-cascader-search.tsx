"use client";

/**
 * `FieldCascader` 的搜索配置:`showSearch` 为 true 时按路径标签(用「 / 」连起来)走库内中文匹配并高亮命中,
 * 与 `FieldSelect` / `RegionCascader` 同一套折叠规则(全角、大小写);任一级节点带 `subject`(同 `FieldSelectOption`:`namePinyin` / `namePinyinInitials` / 别名 / 编码)
 * 时该节点按自己的主体匹配,命中即整条路径入选;拼音 / 首字母不跨级拼接。宿主可给 `{ filter, limit, render, sort }` 逐项覆盖(签名同 antd)。
 */

import type { CascaderProps } from "antd";
import type { DefaultOptionType } from "antd/es/cascader";
import { Fragment, useMemo } from "react";

import { HighlightText } from "../primitives/highlight-text";
import { fold, matchesChineseQuery, type ChineseQuerySubject } from "../search/chinese-query";

type Path = DefaultOptionType[];
type AntdSearch = Exclude<CascaderProps["showSearch"], boolean | undefined>;
type LabelKey = string | number | symbol | undefined;

/** 宿主覆盖项:antd `showSearch` 对象形式里允许的四个键,回调参数与 antd 一致;其余键不下发。 */
export type FieldCascaderSearch = Pick<AntdSearch, "filter" | "limit" | "render" | "sort">;

/** 节点自带的检索主体(同 `FieldSelectOption.subject`);选项文字里没有拼音,只能由宿主给。 */
export interface FieldCascaderSubject {
  subject?: ChineseQuerySubject;
}

const SEPARATOR = " / ";

function labelOf(option: DefaultOptionType, key: LabelKey): string {
  const record = option as Record<PropertyKey, unknown>;
  const label = record[key ?? "label"];
  if (typeof label === "string" || typeof label === "number") return String(label);
  return String(record.value ?? "");
}

function pathText(path: Path, key: LabelKey): string {
  return path.map((option) => labelOf(option, key)).join(SEPARATOR);
}

function subjectOf(option: DefaultOptionType): ChineseQuerySubject | undefined {
  return (option as FieldCascaderSubject).subject;
}

/** 单个节点的检索主体:名称是它自己的标签,拼音 / 首字母 / 别名 / 编码只取它自己的 `subject`。 */
function nodeSubject(option: DefaultOptionType, key: LabelKey): ChineseQuerySubject {
  return { ...subjectOf(option), name: labelOf(option, key) };
}

/** 连起来的路径标签是否命中(跨级的文字子串,如「江 / 杭」):折叠后子串比较,与中文匹配的名称通道同一口径。 */
function pathTextMatches(input: string, path: Path, key: LabelKey): boolean {
  return fold(pathText(path, key)).includes(fold(input));
}

/** 某一级节点是否按它自己的主体命中(带缓存,见 `createNodeMatcher`)。 */
type NodeMatcher = (input: string, option: DefaultOptionType, key: LabelKey) => boolean;

/**
 * 节点命中缓存,每个 Cascader 的每份 `options` 一个:同一节点出现在它所有后代的路径里,每个查询只算一次。
 * 只留当前「查询 + 标签字段」的一组;宿主换了 `options`(哪怕复用节点对象、改了拼音)就换新的匹配器。
 * 拼音 / 首字母从不跨级拼接;不带 `subject` 的节点只能按标签命中,而标签命中必然被路径文字命中覆盖,直接跳过。
 */
function createNodeMatcher(): NodeMatcher {
  let current = { id: "", hits: new WeakMap<DefaultOptionType, boolean>() };
  return (input, option, key) => {
    if (!subjectOf(option)) return false;
    const id = `${String(key)}\u0000${input}`;
    if (current.id !== id) current = { id, hits: new WeakMap() };
    const known = current.hits.get(option);
    if (known !== undefined) return known;
    const hit = matchesChineseQuery(input, nodeSubject(option, key));
    current.hits.set(option, hit);
    return hit;
  };
}

function defaultFilterOf(nodeMatches: NodeMatcher): NonNullable<AntdSearch["filter"]> {
  return (input, path, names) => pathTextMatches(input, path, names.label) || path.some((option) => nodeMatches(input, option, names.label));
}

interface SegmentsProps {
  input: string;
  path: Path;
  labelKey: LabelKey;
  nodeMatches: NodeMatcher;
}

/** 逐级高亮:只给命中的节点带上关键字与它自己的拼音列。 */
function NodeSegments({ input, path, labelKey, nodeMatches }: SegmentsProps) {
  return path.map((option, index) => {
    const hit = nodeMatches(input, option, labelKey);
    return (
      <Fragment key={index}>
        {index > 0 ? SEPARATOR : null}
        <HighlightText text={labelOf(option, labelKey)} query={hit ? input : null} subject={hit ? nodeSubject(option, labelKey) : null} />
      </Fragment>
    );
  });
}

function defaultRenderOf(nodeMatches: NodeMatcher): NonNullable<AntdSearch["render"]> {
  return (input, path, _prefix, names) =>
    pathTextMatches(input, path, names.label) ? (
      <HighlightText text={pathText(path, names.label)} query={input} />
    ) : (
      <span data-part="highlight-text">
        <NodeSegments input={input} path={path} labelKey={names.label} nodeMatches={nodeMatches} />
      </span>
    );
}

function searchConfig({ filter, render, limit, sort }: FieldCascaderSearch): AntdSearch {
  const nodeMatches = createNodeMatcher();
  return {
    filter: filter ?? defaultFilterOf(nodeMatches),
    render: render ?? defaultRenderOf(nodeMatches),
    ...(limit === undefined ? null : { limit }),
    ...(sort ? { sort } : null),
  };
}

/**
 * `showSearch` → antd 的搜索配置:关 / 缺省原样交回,开则换上中文匹配与高亮。
 * `options` 只用作缓存失效:每份选项一个节点命中缓存。
 */
export function useCascaderSearch(showSearch: boolean | FieldCascaderSearch | undefined, options: unknown): CascaderProps["showSearch"] {
  return useMemo(() => {
    if (!showSearch) return showSearch;
    return searchConfig(showSearch === true ? {} : showSearch);
  }, [showSearch, options]);
}
