"use client";

import type { UiLocale } from "../label-locale";
import type { MouseEvent } from "react";

import { Icon } from "../icons/icon";
import { useDefaultLabels } from "../use-default-labels";
import { DESIGNER_ISSUE_LABEL_CATALOG, type DesignerIssueLabels } from "./designer-labels";
import { firstIssue, type PathIssue } from "./path-issues";

export type { DesignerIssueLabels } from "./designer-labels";
export { firstIssue, issueAt, issuesUnder, type PathIssue } from "./path-issues";

export interface IssueListProps<T extends PathIssue = PathIssue> {
  issues: readonly T[];
  /** 点按钮时以第一条问题回调;宿主把 `path` 映射到画布选区 / 属性页签。 */
  onJump: (issue: T) => void;
  labels?: Partial<DesignerIssueLabels>;
  locale?: UiLocale;
  testId?: string;
  className?: string;
}

const BUTTON_CLASS =
  "easy-hit inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-2 py-1 text-body text-[rgb(var(--signal-ink))] " +
  "hover:bg-[rgb(var(--signal))]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]";

/**
 * 设计器画布顶部的问题汇总:「N 个问题」按钮,点一下跳到第一个问题(`onJump(issues[0])`)。
 *
 * 读屏只在这一处播报总数(`aria-live="polite"`,逐卡片的 live region 会反复打断读屏);
 * 播报区一直挂着,0 → N 的变化才播得出来。没有问题时按钮不渲染。
 * 点击不冒泡(画布空白处点击通常是「取消选中」)。testId:`-jump` / `-live`。
 */
export function IssueList<T extends PathIssue = PathIssue>({ issues, onJump, labels, locale, testId, className }: IssueListProps<T>) {
  const text = useDefaultLabels(DESIGNER_ISSUE_LABEL_CATALOG, labels, locale);
  const first = firstIssue(issues);
  const summary = issues.length > 0 ? text.summary(issues.length) : "";
  const jump = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (first) onJump(first);
  };
  return (
    <div className={`flex justify-center ${className ?? ""}`.trim()} data-part="issue-list" data-test-id={testId}>
      {first ? (
        <button type="button" className={BUTTON_CLASS} title={text.locate} onClick={jump} data-part="issue-list-jump" data-test-id={testId ? `${testId}-jump` : undefined}>
          <Icon glyph="alertCircle" size={14} />
          {summary}
        </button>
      ) : null}
      <p className="sr-only" aria-live="polite" data-test-id={testId ? `${testId}-live` : undefined}>
        {summary}
      </p>
    </div>
  );
}
