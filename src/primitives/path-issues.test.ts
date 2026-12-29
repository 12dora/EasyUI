import { describe, expect, it } from "vitest";

import { firstIssue, issueAt, issuesUnder, type PathIssue } from "./path-issues";

const ISSUES: PathIssue[] = [
  { path: "title", message: "请填写标题" },
  { path: "fields.1.label", message: "请填写名称" },
  { path: "fields.10.key", message: "编码重复" },
  { path: "fields.1", message: "字段无效" },
  { path: "fields.1.columns.0.key", message: "列编码为空" },
];

describe("path-issues", () => {
  it("issuesUnder 按点分前缀匹配,不把 fields.10 当成 fields.1 之下", () => {
    expect(issuesUnder(ISSUES, "fields.1").map((issue) => issue.message)).toEqual(["请填写名称", "字段无效", "列编码为空"]);
    expect(issuesUnder(ISSUES, "fields.1.columns.0")).toHaveLength(1);
    expect(issuesUnder(ISSUES, "fields.2")).toEqual([]);
  });

  it("issueAt 取该路径下第一条文案", () => {
    expect(issueAt(ISSUES, "fields.1.label")).toBe("请填写名称");
    expect(issueAt(ISSUES, "fields.10")).toBe("编码重复");
    expect(issueAt(ISSUES, "description")).toBeUndefined();
  });

  it("firstIssue 取第一条,空列表为 undefined", () => {
    expect(firstIssue(ISSUES)?.path).toBe("title");
    expect(firstIssue([])).toBeUndefined();
  });
});
