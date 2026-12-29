/**
 * `@page export-doc` 页边框(页眉标题、页脚页码)的内容读 :root 上的自定义属性
 * `--print-doc-title` / `--print-doc-pages`(见 print.css),这里负责拼出合法的 CSS 值。
 * 纯函数,服务端也可 import。
 */

/** 任意文本 → CSS 字符串字面量(转义反斜杠、引号,换行写成 `\A `)。 */
export function cssString(text: string): string {
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\A ")}"`;
}

function counterPart(part: string): string {
  if (part === "{page}") return "counter(page)";
  if (part === "{pages}") return "counter(pages)";
  return cssString(part);
}

/** 「第 {page} 页，共 {pages} 页」→ `"第 " counter(page) " 页，共 " counter(pages) " 页"`。 */
export function pageCounterCss(template: string): string {
  return template
    .split(/(\{pages?\})/)
    .filter((part) => part !== "")
    .map(counterPart)
    .join(" ");
}
