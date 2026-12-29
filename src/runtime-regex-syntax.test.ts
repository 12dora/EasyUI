/**
 * 用户风险:运行时代码里的正则后行断言(`(?<=` / `(?<!`)在 iOS 16.4 以下的 WebView(钉钉 H5 等)里
 * 解析即报 SyntaxError,整个包加载失败;SWC / Babel 无法降级,只能在源码里禁用。
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));
const LOOKBEHIND = ["(?<=", "(?<!"];

function runtimeSources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return runtimeSources(path);
    const runtime = /\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name);
    return runtime ? [path] : [];
  });
}

describe("运行时代码不用正则后行断言", () => {
  it("src 下非测试文件不含 (?<= / (?<!", () => {
    const offenders = runtimeSources(SRC).filter((file) => {
      const text = readFileSync(file, "utf8");
      return LOOKBEHIND.some((token) => text.includes(token));
    });
    expect(offenders).toEqual([]);
  });
});
