/**
 * HighlightText:把搜索关键词在文字里标出来,含拼音 / 首字母命中(区间算法见 `search/highlight-ranges.ts`)。
 * 命中段渲染为 `<mark data-part="hit">`,强调在文字上(`HIGHLIGHT_HIT_CLASS`:链接色 + 中粗,不铺底色),无动效。
 * 没有关键字或未命中时只输出外层 span 与文字。纯渲染,无状态,服务端可渲染。
 */
import { highlightPartsOf, type HighlightRangesOptions } from "../search/highlight-ranges";
import type { ChineseQuerySubject } from "../search/chinese-query";
import { partId } from "./test-id";

/** 带拼音列的记录(名称以外的字段);`name` 由 `text` 提供。 */
export type HighlightTextSubject = Omit<ChineseQuerySubject, "name"> & { name?: string };

export interface HighlightTextProps {
  /** 显示的文字。 */
  text: string;
  /** 关键字;数组 = 多个关键字(对应 Semi 的 `searchWords`)。 */
  query: string | readonly string[] | null | undefined;
  /** 拼音列(`namePinyin` / `namePinyinInitials`):给了才能标出拼音 / 首字母命中。 */
  subject?: HighlightTextSubject | null;
  /** 区分大小写,默认 false。 */
  caseSensitive?: HighlightRangesOptions["caseSensitive"];
  className?: string;
  /** → 根 `data-test-id`;命中段 `${testId}-hit`。 */
  testId?: string;
}

/**
 * 命中样式唯一出处:强调落在文字上(链接色 `text-amber` + `font-medium`,各配色在纸面 / 选中浅底上都 ≥ 4.5:1)。
 * 不铺底色:`--amber-soft` 与选中项浅底 `--action-soft` 在浅色配色里几乎同色(灰色配色完全相同),
 * 选中项上的命中会看不见;`bg-transparent` 去掉 `<mark>` 的浏览器默认黄底。
 */
export const HIGHLIGHT_HIT_CLASS = "bg-transparent font-medium text-amber";

function hasQuery(query: HighlightTextProps["query"]): query is string | readonly string[] {
  if (!query) return false;
  return typeof query === "string" ? query.trim() !== "" : query.some((word) => word.trim() !== "");
}

/** 无命中返回 null(只输出文字)。结果按 (文字, 关键字, 拼音列, 大小写) 缓存在模块里,组件仍不含 hook、可在服务端组件里用。 */
function partsOf({ text, query, subject, caseSensitive }: HighlightTextProps) {
  if (!hasQuery(query) || !text) return null;
  return highlightPartsOf({ text, query, namePinyin: subject?.namePinyin, namePinyinInitials: subject?.namePinyinInitials, caseSensitive });
}

export function HighlightText({ text, query, subject, caseSensitive, className, testId }: HighlightTextProps) {
  const parts = partsOf({ text, query, subject, caseSensitive });
  return (
    <span data-part="highlight-text" data-test-id={testId} className={className}>
      {parts
        ? parts.map((part, index) =>
            part.hit ? (
              <mark key={index} data-part="hit" data-test-id={partId(testId, "hit")} className={HIGHLIGHT_HIT_CLASS}>
                {part.text}
              </mark>
            ) : (
              part.text
            ),
          )
        : text}
    </span>
  );
}
