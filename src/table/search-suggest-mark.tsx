"use client";

/**
 * `searchColumn({ suggest })` 在列上留下的标记(定义期就要用):只带配置到标记的转换与分包占位,
 * 建议框本体(列表 / 芯片 / 层级)在 `search-suggest-box.tsx`,第一次渲染建议框(漏斗打开 / 手机检索框出现)时才加载,
 * 不进首屏包。占位是同样大小、只读的输入框,揭示时版面不跳;分包加载失败时停在占位上。
 */

import type { EntityPickerItem } from "../antd/entity-picker";
import type { UiLocale } from "../label-locale";
import { Input } from "../primitives/field";
import { lazyPart } from "../primitives/lazy-part";
import type { SearchSuggest, SearchSuggestBinding, SearchSuggestMark } from "./search-suggest";
import type { SearchSuggestBoxProps } from "./search-suggest-box";

type BoxProps = SearchSuggestBoxProps<EntityPickerItem>;

const LazySuggestBox = /* @__PURE__ */ lazyPart<BoxProps>(() => import("./search-suggest-box").then((module) => module.SearchSuggestBox), {
  fallback: ({ binding }) => <SuggestBoxPlaceholder binding={binding} />,
});

/** 与建议框的输入框同样的外观(类型 / 占位 / 当前草稿),只读;真正的框揭示后接管焦点。 */
function SuggestBoxPlaceholder({ binding }: { binding: SearchSuggestBinding }) {
  const cards = binding.variant === "cards";
  return (
    <div className="space-y-2" data-part="search-suggest" data-state="loading" aria-busy="true">
      <Input readOnly type={cards ? "search" : undefined} value={binding.draft} placeholder={binding.placeholder} aria-label={cards ? binding.placeholder : undefined} />
    </div>
  );
}

/** 配置 → 列上的标记:当前 id 取自 `config.table.query`,写入走 `config.table.apply`(一次历史记录,回第 1 页)。 */
export function searchSuggestMarkOf<S extends EntityPickerItem>(config: SearchSuggest<S>, keywordParam: string | undefined, locale?: UiLocale): SearchSuggestMark {
  const ids = config.table.query.filters[config.param] ?? [];
  return {
    param: config.param,
    keyword: keywordParam !== undefined,
    active: ids.length > 0,
    apply: (filters) => config.table.apply({ filters }),
    // 记录类型只活在这个闭包里:分包组件按擦除后的类型接收,与建议框内部的泛型一致
    render: (binding) => <LazySuggestBox config={config as unknown as SearchSuggest<EntityPickerItem>} keywordParam={keywordParam} ids={ids} locale={locale} binding={binding} />,
  };
}
