import { describe, expect, it } from "vitest";

import { normalizeUsagePath, USAGE_PATH_MAX } from "./normalize-path";

describe("normalizeUsagePath", () => {
  it.each([
    ["/zh-CN/app/contracts/123", "/app/contracts/[id]"],
    ["/en/app/customers?tab=log#top", "/app/customers"],
    ["/app/customers/", "/app/customers"],
    ["//app//orders///", "/app/orders"],
    ["/", "/"],
    ["/zh-CN", "/"],
    ["/zh-CN/", "/"],
    ["/app/contracts/3f2b8c1e-9a4d-4e6f-8b1a-0c2d3e4f5a6b/lines", "/app/contracts/[id]/lines"],
    ["/app/files/0123456789abcdef0123", "/app/files/[id]"],
    ["/app/files/abcdef", "/app/files/abcdef"],
    ["/app/ar/bad-debts", "/app/ar/bad-debts"],
    ["/fr-FR/app/a1", "/app/a1"],
    ["/app/2026/report", "/app/[id]/report"],
    ["https://app.example.com/zh-CN/app/x?y=1", "/app/x"],
    ["https://app.example.com", "/"],
    ["https://app.example.com?tab=1", "/"],
    ["https://app.example.com#top", "/"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeUsagePath(input)).toBe(expected);
  });

  it.each([[""], ["   "], ["app/customers"], ["?q=1"], ["#hash"]])("非应用路径 %j → null", (input) => {
    expect(normalizeUsagePath(input)).toBeNull();
  });

  it("只剥第一段语言前缀,后面的两字母段保留", () => {
    expect(normalizeUsagePath("/en/zh/app")).toBe("/zh/app");
  });

  it("超长路径在段边界截断", () => {
    const long = `/app/${"segment-x/".repeat(40)}`;
    const result = normalizeUsagePath(long);
    expect(result).not.toBeNull();
    expect(result!.length).toBeLessThanOrEqual(USAGE_PATH_MAX);
    expect(result!.endsWith("segment-x")).toBe(true);
  });
});
