"use client";

/**
 * 表头关键词漏斗(`searchColumn` / `clientSearchColumn`)与表头图标的读屏名。
 *
 * 不带分面:关键词走 antd 的筛选通道(`setSelectedKeys` + `confirm`)。
 * 带分面(`searchColumn({ facet })`):输入框下面一排分段切换,「搜索」把关键词与分面一次写入
 * `TableQuery`(两个参数,antd 的一列一 key 通道装不下,见 `search-facet.tsx`),「重置」两者一起清。
 * 带建议(`searchColumn({ suggest })`):输入框换成建议框(见 `search-suggest-box.tsx`,按需分包加载),选中 / 勾选即写入、漏斗不关;
 * 「搜索」只写关键词(与不带建议时同一个参数),「重置」关键词与建议参数一起清。
 * 只带建议、不带关键词参数(`searchColumn({ suggest })` 省略 `param`):输入只收窄候选,没有「搜索」按钮、回车没有高亮项不做事,
 * 「重置」只清建议参数。
 * 受控(`controlledSearchColumn`):不走 antd 的筛选通道,「搜索」/ 回车 / 「重置」经 `target.write` 交给宿主的 `onSearch`
 * (服务端分页的表自己发请求),漏斗随即收起;列上的 `filteredValue` 由宿主给的当前值决定。
 */

import { useState, type KeyboardEvent } from "react";
import type { FilterDropdownProps } from "antd/es/table/interface";

import type { UiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { Input } from "../primitives/field";
import { FieldControlProvider } from "../primitives/field-context";
import { isImeKeyEvent } from "../primitives/ime";
import { useDefaultLabels } from "../use-default-labels";
import { SearchFacetToggle, type SearchFacetState } from "./search-facet";
import type { SearchSuggestMark } from "./search-suggest";
import type { TableHeaderLabels } from "./table-columns";
import { TABLE_LABEL_CATALOG } from "./table-labels";
import { HeaderTriggerIcon } from "./table-measure";

export interface KeywordLabels {
  search?: string;
  reset?: string;
  placeholder?: string;
}

/** 表头文案缺省:`TABLE_LABEL_CATALOG` 按 列选项 `locale` → `UiLocaleProvider` → 中文,宿主逐键覆盖。 */
function useHeaderLabels(labels: Partial<TableHeaderLabels> | undefined, locale: string | undefined) {
  return useDefaultLabels(TABLE_LABEL_CATALOG, labels, locale);
}

/** 关键词列的参数名与(可选)分面 / 建议:带它们时提交 / 重置经 `apply` 一次写多个参数;`param` 缺省 = 只带建议、没有关键词。 */
export interface KeywordTarget {
  param?: string;
  facet?: SearchFacetState;
  suggest?: SearchSuggestMark;
  /** 受控检索列的写入口(`controlledSearchColumn` 的 `onSearch` 包成参数补丁);分面 / 建议的写入口优先。 */
  write?: (patch: Record<string, string[]>) => void;
}

type KeywordDropdownProps = FilterDropdownProps & { labels: KeywordLabels; locale?: string; testId: string; target: KeywordTarget };

/** 分面草稿:跟随已应用值(外部改了 URL 时重置草稿),同关键词输入框的规矩。 */
function useFacetDraft(facet: SearchFacetState | undefined): [string, (value: string) => void] {
  const applied = facet?.value ?? "";
  const [seen, setSeen] = useState(applied);
  const [draft, setDraft] = useState(applied);
  if (seen !== applied) {
    setSeen(applied);
    setDraft(applied);
  }
  return [draft, setDraft];
}

/**
 * 关键词草稿:跟随已应用值(外部清掉 / 浏览器回退时重置草稿),卡片检索框同一条规矩;
 * 漏斗收起时也回到已应用值(antd 不卸载漏斗内容:没提交的半截输入不留到下次打开,建议也从顶层列表开始)。
 */
function useKeywordDraft(applied: string, visible: boolean | undefined): [string, (value: string) => void] {
  const [seen, setSeen] = useState({ applied, visible });
  const [draft, setDraft] = useState(applied);
  if (seen.applied !== applied || seen.visible !== visible) {
    if (seen.applied !== applied || visible === false) setDraft(applied);
    setSeen({ applied, visible });
  }
  return [draft, setDraft];
}

/** 初始草稿:关键词列取 antd 的选中值;只带建议的列选中值是建议 id(不是关键词),草稿从空开始。 */
function appliedKeyword(param: string | undefined, selectedKeys: readonly unknown[]): string {
  return param === undefined ? "" : String(selectedKeys[0] ?? "");
}

interface FunnelButtonsProps {
  testId: string;
  resetLabel: string;
  searchLabel: string;
  onReset: () => void;
  /** 没有关键词的列不给:没有「搜索」按钮(选中即写入,没有可提交的草稿)。 */
  onSearch?: () => void;
}

function FunnelButtons({ testId, resetLabel, searchLabel, onReset, onSearch }: FunnelButtonsProps) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" size="sm" variant="outline" onClick={onReset} testId={`${testId}-reset`}>
        {resetLabel}
      </Button>
      {onSearch && (
        <Button type="button" size="sm" variant="primary" onClick={onSearch} testId={`${testId}-submit`}>
          {searchLabel}
        </Button>
      )}
    </div>
  );
}

/** 「重置」一次清掉的参数:关键词(若有)、分面回基线、建议参数。 */
function resetPatchOf({ param, facet, suggest }: KeywordTarget): Record<string, string[]> {
  return {
    ...(param === undefined ? {} : { [param]: [] }),
    ...(facet ? { [facet.param]: facet.valuesOf(facet.baseline) } : {}),
    ...(suggest ? { [suggest.param]: [] } : {}),
  };
}

/**
 * 提交检索的回车:输入法组字中的回车(判定见 `isImeKeyEvent`)只是上屏,不提交 ——
 * 否则半截拼音会被当关键词检索(受控列还会多发一次服务端请求、跳回第一页)。表头漏斗与卡片检索框共用。
 */
export function isSubmitEnter(event: KeyboardEvent<HTMLElement>): boolean {
  return event.key === "Enter" && !isImeKeyEvent(event);
}

/** 一次写多个参数的入口:分面 → 建议 → 受控列的 `write`;都没有 = 走 antd 筛选通道。 */
function writerOf({ facet, suggest, write }: KeywordTarget): KeywordTarget["write"] {
  return facet?.apply ?? suggest?.apply ?? write;
}

export function KeywordFilterDropdown({ labels: labelsProp, locale, testId, target, selectedKeys, setSelectedKeys, confirm, clearFilters, close, visible }: KeywordDropdownProps) {
  const labels = { ...useHeaderLabels({ search: labelsProp.search, reset: labelsProp.reset }, locale), placeholder: labelsProp.placeholder };
  const { facet, suggest, param } = target;
  const [draft, setDraft] = useKeywordDraft(appliedKeyword(param, selectedKeys), visible);
  const [facetDraft, setFacetDraft] = useFacetDraft(facet);
  const write = writerOf(target);
  const keywordless = param === undefined;
  const apply = () => {
    if (param === undefined) return;
    const keyword = draft.trim();
    if (write) {
      write({ [param]: keyword ? [keyword] : [], ...(facet ? { [facet.param]: facet.valuesOf(facetDraft) } : {}) });
      close();
      return;
    }
    setSelectedKeys(keyword ? [keyword] : []);
    confirm();
  };
  const reset = () => {
    setDraft("");
    if (write) {
      if (facet) setFacetDraft(facet.baseline);
      write(resetPatchOf(target));
      close();
      return;
    }
    clearFilters?.();
    confirm();
  };
  return (
    // 带建议时放得下芯片与较长的名称。
    <div className={`${suggest ? "w-72" : "w-64"} space-y-2 p-2`} data-test-id={testId}>
      {/* 表头检索框不接管外层 Field 的连线(antd 下拉不经 Portal 边界)。 */}
      <FieldControlProvider value={null}>
        {suggest ? (
          suggest.render({ draft, onDraft: setDraft, onSubmit: keywordless ? undefined : apply, onWrite: suggest.apply, placeholder: labels.placeholder, testId, variant: "header", visible })
        ) : (
          <Input
            autoFocus
            value={draft}
            placeholder={labels.placeholder}
            // 占位文字不算可访问名称:有占位就用它(说明搜的是哪一列),否则用通用的「搜索」。
            aria-label={labels.placeholder || labels.search}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // 表格常落在宿主的 <form> 里:回车只提交表头检索,不能顺带把外层表单交出去。
              if (!isSubmitEnter(event)) return;
              event.preventDefault();
              apply();
            }}
            data-test-id={`${testId}-input`}
          />
        )}
      </FieldControlProvider>
      {facet && <SearchFacetToggle state={facet} value={facetDraft} testId={`${testId}-facet`} onChange={setFacetDraft} block />}
      <FunnelButtons testId={testId} resetLabel={labels.reset} searchLabel={labels.search} onReset={reset} onSearch={keywordless ? undefined : apply} />
    </div>
  );
}

/**
 * 表头漏斗 / 放大镜:antd 自带图标没有读屏名字,这里有;名字缺省取 `TABLE_LABEL_CATALOG`。
 * 测宽行里的那份副本不带 testId 与读屏名字,见 `HeaderTriggerIcon`。
 */
export function HeaderLabelledIcon({
  testId,
  active,
  glyph,
  label,
  locale,
}: {
  testId: string;
  active: boolean;
  glyph: "search" | "filter";
  label?: string;
  locale?: UiLocale;
}) {
  const fallback = useHeaderLabels(undefined, locale)[glyph];
  return <HeaderTriggerIcon testId={testId} active={active} glyph={glyph} label={label ?? fallback} />;
}
