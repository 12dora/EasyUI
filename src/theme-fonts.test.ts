import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const theme = readFileSync(new URL("./theme.css", import.meta.url), "utf8");

describe("theme font stacks", () => {
  it("gives every optional host font variable a fallback", () => {
    // 未定义且无兜底的 var() 会让整条 font-family 失效,浏览器退回默认衬线字体
    const refs = theme.match(/var\(--font-geist-[a-z]+[^)]*\)/g) ?? [];
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) expect(ref).toMatch(/,/);
  });

  it("lists a Chinese sans-serif before the generic families", () => {
    const sans = theme.match(/--font-sans:([^;]+);/)?.[1] ?? "";
    expect(sans).toContain("PingFang SC");
    expect(sans).toContain("Microsoft YaHei");
    expect(sans.trim().endsWith("sans-serif")).toBe(true);
  });
});
