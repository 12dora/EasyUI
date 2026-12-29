#!/usr/bin/env node
// CHANGELOG 门禁:公共 API 或默认外观变了,CHANGELOG.md 必须在同一批改动里更新。
//
// 只比较 `<base>...HEAD` 的提交差异(CI 视角),不看工作区未提交改动。
// 判定逻辑抽成纯函数(isPublicChange / needsChangelog),便于单测 ——
// 门禁写错只会变绿,不会报错。
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const CHANGELOG_FILE = "CHANGELOG.md";
const DEFAULT_BASE = "origin/main";
const MAX_LISTED = 10;
const ALL_ZERO_SHA = /^0+$/;

/** 路径本身就代表公共契约(导出面快照与默认外观样式表)。 */
const PUBLIC_FILES = new Set([
  "api-surface.json",
  "package.json",
  "src/theme.css",
  "src/layers.css",
  "src/table/table.css",
  // 宿主通过 `@easy-enterprise/ui/eslint-smells` 与 `easyui-check-smells` 直接消费这批文件。
  "eslint.smells.config.mjs",
  "scripts/check-smells.mjs",
  "scripts/smells-core.mjs",
  "scripts/check-message-keys.mjs",
  "scripts/check-demo-bundle.mjs",
  // 宿主 vitest 配置经 `@easy-enterprise/ui/vitest` 引入。
  "scripts/vitest-preset.mjs",
  "scripts/vitest-preset.d.mts",
]);

/** 以这些前缀开头的文件都是公共契约(eslint 规则插件随 eslint-smells 发布;doctor 系列随 easyui-doctor、codemod 系列随 easyui-codemod、霰弹门禁随 easyui-check-smells 发布)。 */
const PUBLIC_PREFIXES = ["scripts/eslint-plugin-easy-ui/", "scripts/doctor", "scripts/codemod", "scripts/shotgun-"];

const TEST_FILE = /\.test\.[^/]+$/;

function normalize(file) {
  return file.replace(/\\/g, "/");
}

/** 单个路径是否算"公共变更":契约文件 / 目录,或 src 下非测试、非 README 的源码。 */
export function isPublicChange(file) {
  const normalized = normalize(file);
  if (PUBLIC_FILES.has(normalized)) return true;
  const base = normalized.slice(normalized.lastIndexOf("/") + 1);
  if (TEST_FILE.test(base) || base === "README.md") return false;
  return normalized.startsWith("src/") || PUBLIC_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/** 从变更列表里挑出公共变更。 */
export function publicChanges(files) {
  return files.filter(isPublicChange);
}

/** 有公共变更且 CHANGELOG.md 不在变更列表里 → 需要补写。 */
export function needsChangelog(files) {
  const normalized = files.map(normalize);
  return publicChanges(normalized).length > 0 && !normalized.includes(CHANGELOG_FILE);
}

/** 新分支首次推送时 `github.event.before` 是全 0 SHA,此时没有可比对的基线。 */
export function isAllZeroSha(ref) {
  return ALL_ZERO_SHA.test(ref);
}

export function parseArgs(argv) {
  const options = { base: DEFAULT_BASE };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] !== "--base") throw new Error(`未知参数: ${argv[index]}`);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error("--base 后面缺少值。");
    options.base = value;
    index += 1;
  }
  return options;
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function canResolve(ref) {
  try {
    git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
    return true;
  } catch {
    return false;
  }
}

function changedFiles(base) {
  // --no-renames:重命名要同时列出旧路径与新路径,否则把公共文件改名会漏判。
  return git(["diff", "--name-only", "--no-renames", `${base}...HEAD`]).split("\n").filter(Boolean);
}

function run(argv) {
  const { base } = parseArgs(argv);
  if (isAllZeroSha(base)) {
    console.log("基线是全 0 SHA(新分支首次推送),跳过 CHANGELOG 检查。");
    return 0;
  }
  // 其余解析失败(浅克隆、拼错 ref)必须报错:静默放行等于把门禁关掉。
  if (!canResolve(base)) throw new Error(`无法解析基线 ${base},请确认已 fetch 完整历史(fetch-depth: 0)。`);
  const files = changedFiles(base);
  if (!needsChangelog(files)) return 0;
  const offenders = publicChanges(files);
  console.error("公共 API 或默认外观有变更，CHANGELOG.md 未更新");
  for (const file of offenders.slice(0, MAX_LISTED)) console.error(`  ${file}`);
  if (offenders.length > MAX_LISTED) console.error(`  … 另有 ${offenders.length - MAX_LISTED} 个文件`);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = run(process.argv.slice(2));
  } catch (error) {
    console.error(`check-changelog 失败: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  }
}
