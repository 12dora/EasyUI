"use client";

import { RouterLink } from "../router/router";
import type { AiIssue } from "./types";

/** 只认本应用内的路径:以一个 `/` 开头,不含反斜杠与空白(浏览器会把 `//`、`/\` 当成别的网站)。 */
const OWN_PATH = /^\/(?![/\\])[^\\\s]*$/;

/** 问题的说明;带 `href` 时整段是链接,在当前页打开;字号与颜色随所在的提示,长文字照常换行。`text` 缺省为 `issue.message`。 */
export function IssueText({ issue, text = issue.message }: { issue: Pick<AiIssue, "message" | "href">; text?: string }) {
  if (!issue.href || !OWN_PATH.test(issue.href)) return text;
  return (
    <RouterLink href={issue.href} className="text-inherit underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2">
      {text}
    </RouterLink>
  );
}
