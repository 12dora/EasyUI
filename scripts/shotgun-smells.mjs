// `easyui-check-smells` 里的霰弹门禁接线:找 typescript / 登记表 / 改动文件,跑 shotgun-core,打印。
// 独立版(shotgun-standalone.mjs)复用这里除 runShotgun 以外的函数。
//
// 没有新开关:同一批 `--targets`、同一份基线;测试文件沿用 smells-core 的分类(fileThreshold),
// 宿主 eslint config 忽略的文件(ignores)同样不扫。登记表 shotgun-owners.json 从 cwd 往上找,
// 到 git 仓库根(含 `.git` 的目录)或文件系统根为止;没有就只跑 shotgun-clone / shotgun-valueset。
// `--no-cache` 同样关掉霰弹特征缓存。
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { defaultCachePath } from "./shotgun-cache.mjs";
import { REGISTRY_FILE, REGISTRY_RULE, SHOTGUN_OWNER, SHOTGUN_RULES, collectProductionFiles, scanShotgun } from "./shotgun-core.mjs";
import { fileThreshold } from "./smells-core.mjs";

export { SHOTGUN_RULES };

/** 优先用宿主自己的 typescript,兜底用本包的副本(同 eslint 的取法)。 */
export async function loadTypescript(cwd) {
  try {
    const resolved = createRequire(path.join(path.resolve(cwd), "package.json")).resolve("typescript");
    const mod = await import(pathToFileURL(resolved).href);
    return mod.default ?? mod;
  } catch {
    const mod = await import("typescript");
    return mod.default ?? mod;
  }
}

/** 从 cwd 往上找第一个含 `.git`(目录或 worktree 的文件)的目录;找不到返回 null。 */
export function findRepoRoot(cwd) {
  let dir = path.resolve(cwd);
  for (;;) {
    if (existsSync(path.join(dir, ".git"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * 登记表所在目录:从 cwd 往上找 shotgun-owners.json,查到含 `.git` 的目录(仓库根)为止,
 * 没有 git 就一直到文件系统根(导出的源码树也能找到)。找不到返回 null。
 */
export function findRegistryRoot(cwd) {
  let dir = path.resolve(cwd);
  for (;;) {
    if (existsSync(path.join(dir, REGISTRY_FILE))) return dir;
    const parent = path.dirname(dir);
    if (existsSync(path.join(dir, ".git")) || parent === dir) return null;
    dir = parent;
  }
}

function git(repoRoot, args) {
  const result = spawnSync("git", ["-c", "core.quotePath=false", ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  return result.status === 0 ? result.stdout : null;
}

/** merge-base:origin/main → main → HEAD(都没有就只看未提交的改动)。 */
function changeBase(repoRoot) {
  for (const ref of ["origin/main", "main"]) {
    const base = git(repoRoot, ["merge-base", "HEAD", ref]);
    if (base) return base.trim();
  }
  return git(repoRoot, ["rev-parse", "--verify", "HEAD"])?.trim() || null;
}

/**
 * 本次改动的文件(绝对路径):相对默认分支 merge-base 的差异 + 未提交 / 未跟踪的文件。
 * 用 `-z` 与 core.quotePath=false,中文 / 空格文件名原样拿到。git 不可用、不是仓库 → null(评审候选不打印)。
 */
export function changedFiles(repoRoot) {
  if (!repoRoot) return null;
  const base = changeBase(repoRoot);
  if (!base) return null;
  const diff = git(repoRoot, ["diff", "--name-only", "-z", base]);
  const untracked = git(repoRoot, ["ls-files", "--others", "--exclude-standard", "-z"]);
  if (diff === null || untracked === null) return null;
  return `${diff}\0${untracked}`
    .split("\0")
    .filter(Boolean)
    .map((rel) => path.resolve(repoRoot, rel));
}

const isTestFile = (rel) => fileThreshold(rel).category === "test";

/** 霰弹扫描的文件类型;探测实例给它们补一个匹配用的 config,于是「没有 config 匹配」不会再被当成忽略。 */
const PROBE_FILES = ["**/*.ts", "**/*.tsx", "**/*.mts", "**/*.cts"];

/**
 * 宿主 eslint config 的 ignores 命中的文件(绝对路径集合)。
 *
 * ESLint 9 对「被 ignores 命中」与「没有任何 config 匹配」(例如只配了 .js 的宿主遇到 .ts)都回答
 * isPathIgnored = true / calculateConfigForFile = undefined。这里不看提示文案,而是建一个探测实例:
 * 同一份宿主 config,再用 overrideConfig 给 TS 文件补一个只有 files 的匹配项 —— 探测实例上仍然
 * calculateConfigForFile = undefined 的,才是真的被 ignores 命中。API 不可用或出错 → 照扫(绝不静默丢文件)。
 */
export async function eslintIgnoredFiles(ESLint, eslintOptions, files) {
  if (!ESLint || files.length === 0) return new Set();
  try {
    const probe = new ESLint({ ...eslintOptions, cache: false, overrideConfig: [{ files: PROBE_FILES }] });
    if (typeof probe.calculateConfigForFile !== "function") return new Set();
    const configs = await Promise.all(files.map((abs) => probe.calculateConfigForFile(abs)));
    return new Set(files.filter((_, index) => configs[index] === undefined));
  } catch {
    return new Set();
  }
}

/**
 * 跑一遍霰弹扫描。options = check-smells 的解析结果({ cwd, targets, cache });
 * eslint = { ESLint, eslintOptions }(宿主的 ESLint 类与建实例用的参数,用来认 ignores),可省。
 */
export async function runShotgun(options, eslint = null) {
  const ts = await loadTypescript(options.cwd);
  const repoRoot = findRepoRoot(options.cwd);
  const registryRoot = findRegistryRoot(options.cwd);
  const candidates = collectProductionFiles({ cwd: options.cwd, targets: options.targets, isTestFile });
  const ignored = await eslintIgnoredFiles(eslint?.ESLint, eslint?.eslintOptions, candidates);
  return scanShotgun({
    ts,
    cwd: options.cwd,
    registryRoot,
    targets: options.targets,
    isTestFile,
    isIgnored: (abs) => ignored.has(abs),
    cachePath: options.cache ? defaultCachePath(registryRoot ?? repoRoot ?? path.resolve(options.cwd)) : null,
    changedFiles: changedFiles(repoRoot),
  });
}

/**
 * 基线里有 shotgun-owner 的存量、却找不到登记表 → 硬失败(登记表被删 / 挪走时,属主规则会静默失效)。
 * baselineFiles = 基线的 files;-> 硬失败对象或 null。
 */
export function missingRegistryError(baselineFiles, result) {
  if (result.registryFound) return null;
  const owned = Object.values(baselineFiles ?? {}).some((rules) => (rules?.[SHOTGUN_OWNER] ?? []).length > 0);
  if (!owned) return null;
  return {
    file: REGISTRY_FILE,
    line: 0,
    rule: REGISTRY_RULE,
    message:
      `基线里有 ${SHOTGUN_OWNER} 的存量,但从运行目录往上(到 git 仓库根为止)找不到 ${REGISTRY_FILE}` +
      `——登记表被删或挪走了:请恢复它;确实要撤销全部属主规则,就留一份 {"rules": []} 再用 --update 收紧基线。`,
  };
}

/** 硬失败(登记表自检、豁免格式 / 理由):最先打印,有就整体失败,--update 也不写基线。 */
export function reportHardErrors(result) {
  if (result.hardErrors.length === 0) return false;
  console.error(`霰弹门禁硬失败(${result.hardErrors.length} 处,不进基线,必须修好):`);
  for (const error of result.hardErrors) console.error(`  - ${error.message}`);
  console.error("");
  return true;
}

const COUNT_CHANGE = /违规 (\d+) -> (\d+) 条/;

/** 回退里涉及霰弹规则的 文件 + 规则:列出该文件该规则的全部位置,并说明其中几条是新增。 */
export function reportShotgunDetails(regressions, result) {
  for (const rule of SHOTGUN_RULES) {
    const byFile = new Map();
    for (const finding of result.findings.filter((item) => item.rule === rule)) {
      const regression = regressions.find((line) => line.startsWith(`${finding.file} [${rule}]`));
      if (!regression) continue;
      const entry = byFile.get(finding.file) ?? { regression, messages: [] };
      entry.messages.push(finding.message);
      byFile.set(finding.file, entry);
    }
    for (const [file, { regression, messages }] of byFile) {
      const counts = COUNT_CHANGE.exec(regression);
      const added = counts ? Number(counts[2]) - Number(counts[1]) : messages.length;
      console.error(`\n${file} [${rule}] 该文件全部霰弹位置(其中 ${added} 条为新增):`);
      for (const message of messages) console.error(`  - ${message}`);
    }
  }
}

/** 摘要里的豁免数(只在有豁免时打印)与检测器噪声数(总打印);登记了却没出现的噪声取值集合只提示。 */
export function reportExemptions(result) {
  if (result.exemptions > 0) console.log(`霰弹豁免在用 ${result.exemptions} 处。`);
  const noise = result.noise ?? { builtin: 0, registered: 0, warnings: [] };
  console.log(`检测器噪声忽略 ${noise.builtin + noise.registered} 处(内置 ${noise.builtin} / 登记 ${noise.registered})。`);
  for (const warning of noise.warnings) console.log(`  提示:${warning}`);
}

/** 仅供评审的候选:放在最后,只列本次改动涉及的文件,不判定。 */
export function reportCandidates(result) {
  if (result.report.length === 0) return;
  console.log("\n霰弹候选(仅供评审):");
  for (const line of result.report) console.log(`  - ${line}`);
}
