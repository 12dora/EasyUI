import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * 宿主用 `@source "…/@easy-enterprise/ui/src"` 让 Tailwind 扫库源码:注释、文档字符串里像类名的片段也会生成 CSS。
 * 生成出非法 CSS(如任意值里写了省略号的 top 类名)时,Next(Turbopack)开发服务器整页编译失败,而本库的 Vite 陈列站不报错。
 * 这里按宿主同样的方式扫 src、生成 CSS,再用 lightningcss 严格解析(不做容错恢复)。
 */
const galleryDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = resolve(galleryDir, "../src");
const tailwindRequire = createRequire(createRequire(resolve(galleryDir, "package.json")).resolve("@tailwindcss/vite"));

interface ParseError extends Error {
  loc?: { line: number; column: number };
}

/** 只用到的三个运行时接口(这些包是 @tailwindcss/vite 的传递依赖，根包不直接依赖、也不装它们的类型)。 */
interface TailwindNode {
  compile: (css: string, options: { base: string; onDependency: (path: string) => void }) => Promise<{ build: (candidates: string[]) => string }>;
}
interface TailwindOxide {
  Scanner: new (options: { sources: { base: string; pattern: string; negated: boolean }[] }) => { scan: () => string[] };
}
interface LightningCss {
  transform: (options: { filename: string; code: Uint8Array; errorRecovery: boolean }) => unknown;
}

describe("库源码里的 Tailwind 候选类", () => {
  it("扫 src 生成的 CSS 能被严格解析", async () => {
    const { compile } = tailwindRequire("@tailwindcss/node") as TailwindNode;
    const { Scanner } = tailwindRequire("@tailwindcss/oxide") as TailwindOxide;
    const { transform } = tailwindRequire("lightningcss") as LightningCss;
    const candidates = new Scanner({ sources: [{ base: srcDir, pattern: "**/*", negated: false }] }).scan();
    const compiler = await compile('@import "tailwindcss";', { base: galleryDir, onDependency: () => undefined });
    const css = compiler.build(candidates);
    let failure = "";
    try {
      transform({ filename: "easyui-source.css", code: Buffer.from(css), errorRecovery: false });
    } catch (error) {
      const line = (error as ParseError).loc?.line ?? 1;
      failure = `${(error as Error).message}\n${css.split("\n").slice(Math.max(0, line - 3), line + 1).join("\n")}`;
    }
    expect(failure, "改写源码 / 注释里生成非法 CSS 的类名片段").toBe("");
  }, 60_000);
});
