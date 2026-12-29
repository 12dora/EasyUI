/**
 * 按路径定位的问题(设计器、规则编辑器一类):`{ path, message }`,`path` 是点分字符串。
 *
 * 路径语法(如 `fields.3.columns.1`)是宿主约定,库只当字符串前缀比对:
 * 「位于 `prefix` 之下」= 等于它,或以 `prefix.` 开头(`fields.1` 不匹配 `fields.10`)。
 * 路径 → 画布选区的映射由宿主在 `IssueList` 的 `onJump` 里做。纯函数,不依赖 React。
 */

export interface PathIssue {
  path: string;
  message: string;
}

/** 路径等于 `prefix` 或位于其下的问题(保持原顺序)。 */
export function issuesUnder<T extends PathIssue>(issues: readonly T[], prefix: string): T[] {
  return issues.filter((issue) => issue.path === prefix || issue.path.startsWith(`${prefix}.`));
}

/** 某个属性的第一条问题文案(属性面板字段的 `error` 用);没有为 `undefined`。 */
export function issueAt(issues: readonly PathIssue[], path: string): string | undefined {
  return issuesUnder(issues, path)[0]?.message;
}

/** 第一条问题(「跳到第一个问题」的目标);没有为 `undefined`。 */
export function firstIssue<T extends PathIssue>(issues: readonly T[]): T | undefined {
  return issues[0];
}
