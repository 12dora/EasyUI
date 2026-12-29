/**
 * 表头检索生效时,该列的文字单元格标出关键字命中。
 * 是列单元格管线的「内容变换」(见 `cell-decorators.ts`):总在截断外壳之前执行,与装饰器包装顺序无关。
 * 只碰「渲染结果是非空字符串 / 数字」的单元格;富节点、合并单元格配置、空内容原样交回。
 */
import { HighlightText } from "../primitives/highlight-text";
import type { CellTransform } from "./cell-decorators";
import type { PersonQuerySubject } from "../search/chinese-query";

function cellText(content: unknown): string | null {
  if (typeof content === "string") return content.length > 0 ? content : null;
  return typeof content === "number" ? String(content) : null;
}

/**
 * 高亮变换;关键字为空时返回 `undefined`(撤掉这一格,列不变)。
 * 未命中时 `HighlightText` 只输出文字,截断外壳照样按 `text` 走原生 `title`。
 */
export function highlightTransform<T>(keyword: string, subjectOf?: (record: T) => PersonQuerySubject): CellTransform<T> | undefined {
  if (!keyword.trim()) return undefined;
  return (content: unknown, record: T) => {
    const text = cellText(content);
    if (text === null) return content;
    const subject = subjectOf ? { ...subjectOf(record), name: text } : undefined;
    return <HighlightText text={text} query={keyword} subject={subject} />;
  };
}
