// easyui-check-test-lint 的扫描范围:应用目录下的 vitest 测试文件与测试辅助文件。
//
// 范围可在应用 package.json 的 `test-lint` 键里改(都可省略):
//   { "test-lint": { "roots": ["app", "components", "lib"], "include": [...], "exclude": [...] } }
//   roots 缺省 ["."];include 给出时替换缺省清单;exclude 追加在缺省排除之后。glob 支持 `**` `*` `?` `{a,b}`,相对应用目录。
// 另外整体跳过依赖 / 构建产物目录(SKIP_DIRS),以及 import 了 `@playwright/test` 的文件(Playwright 不归本工具管)。

import { importsPlaywright } from "./test-lint-rules.mjs";

export const DEFAULT_INCLUDE = Object.freeze([
  "**/*.test.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
  "**/*.test-*.{ts,tsx}",
  "**/*.test.mocks.{ts,tsx}",
  "**/*-test-kit.{ts,tsx}",
  "**/*test-utils*.{ts,tsx}",
  "**/*test-harness*.{ts,tsx}",
  "**/tests/**/*.{ts,tsx}",
  "**/test/**/*.{ts,tsx}",
]);

export const DEFAULT_EXCLUDE = Object.freeze(["**/*.spec.*", "**/e2e/**", "**/__fixtures__/**", "**/*.d.ts"]);

const SKIP_DIRS = new Set(["node_modules", ".next", ".next-demo", ".git", ".turbo", "vendor", "dist", "build", "coverage", "test-results", "playwright-report", "dist-pack"]);
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;

function expandBraces(glob) {
  const match = /\{([^{}]*)\}/.exec(glob);
  if (!match) return [glob];
  return match[1].split(",").flatMap((part) => expandBraces(glob.slice(0, match.index) + part + glob.slice(match.index + match[0].length)));
}

function globSource(glob) {
  let out = "";
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index];
    if (glob.startsWith("**/", index)) {
      out += "(?:.*/)?";
      index += 2;
    } else if (glob.startsWith("**", index)) {
      out += ".*";
      index += 1;
    } else if (char === "*") out += "[^/]*";
    else if (char === "?") out += "[^/]";
    else out += char.replace(/[.+^$()|[\]\\]/g, "\\$&");
  }
  return out;
}

/** glob 清单 → 匹配相对路径的正则。 */
export function globsToRegExp(globs) {
  const sources = globs.flatMap(expandBraces).map((glob) => globSource(glob.replace(/^\.\//, "")));
  return new RegExp(`^(?:${sources.join("|") || "(?!)"})$`);
}

/** package.json 的 `test-lint` 键 → 规范化配置;形状不对抛错(CLI 转成退出码 2)。 */
export function resolveConfig(raw) {
  const config = validateConfig(raw ?? {});
  return {
    roots: (config.roots ?? ["."]).map((root) => root.replace(/^\.\/|\/$/g, "") || "."),
    include: globsToRegExp(config.include ?? DEFAULT_INCLUDE),
    exclude: globsToRegExp([...DEFAULT_EXCLUDE, ...(config.exclude ?? [])]),
  };
}

function validateConfig(config) {
  if (typeof config !== "object" || Array.isArray(config)) throw new Error("package.json 的 test-lint 必须是对象");
  for (const [key, value] of Object.entries(config)) {
    if (!["roots", "include", "exclude"].includes(key)) throw new Error(`package.json 的 test-lint 不认识 ${key}(只有 roots / include / exclude)`);
    if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) throw new Error(`test-lint.${key} 必须是字符串数组`);
  }
  return config;
}

function inSkippedDir(rel) {
  return rel.split("/").slice(0, -1).some((part) => SKIP_DIRS.has(part));
}

function underRoots(rel, roots) {
  return roots.some((root) => root === "." || rel === root || rel.startsWith(`${root}/`));
}

/** 按路径判断是否在范围内(内容级的 Playwright 排除另见 classify)。 */
export function matchesScope(rel, config) {
  return underRoots(rel, config.roots) && !inSkippedDir(rel) && config.include.test(rel) && !config.exclude.test(rel);
}

/** 测试文件(`*.test.*`)判全部规则;其余在范围内的是辅助文件,不判 local-shell。import 了 Playwright 返回 null。 */
export function classify(rel, text) {
  if (importsPlaywright(text)) return null;
  return TEST_FILE.test(rel) ? "test" : "helper";
}

/**
 * 遍历 roots,返回范围内的相对路径(排序)。
 * @param {{ list: (dir: string) => string[] }} fs list 返回目录项,子目录以 `/` 结尾;路径相对应用目录
 */
export function discoverFiles(fs, config) {
  const files = [];
  const walk = (dir) => {
    for (const name of fs.list(dir)) {
      const rel = dir === "." ? name : `${dir}/${name}`;
      if (!name.endsWith("/")) {
        if (matchesScope(rel, config)) files.push(rel);
      } else if (!SKIP_DIRS.has(name.slice(0, -1))) walk(rel.slice(0, -1));
    }
  };
  for (const root of config.roots) walk(root);
  return [...new Set(files)].sort();
}
