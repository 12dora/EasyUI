// 霰弹门禁(防「同一条业务规则在多处各写一份」)的 TS 实现内核。
//
// 三条进基线的规则(只准变少,存量冻结):
//   shotgun-clone     跨文件函数体相同(局部名归一化后,≥ minNodes 个节点)
//   shotgun-valueset  同一判定取值集合在多个文件里各写一份
//   shotgun-owner     登记过属主的规则,其特征(取值集合 / 正则 / 有辨识度的常量 / 函数体 / forbid)出现在属主之外
// 一条硬失败(不进基线):shotgun-registry —— 登记表自检失败、豁免注释格式不对或没写理由。
// 另有仅供评审的候选(不判定),只列本次改动涉及的文件。
//
// 只依赖 node 内置模块;`typescript` 由调用方注入,可以打成一个独立文件给不用 EasyUI 的仓库用。
// 共享口径(Python 与 TS 两套实现一致)见 docs/GATES.md「霰弹门禁」。
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { openFeatureStore } from "./shotgun-cache.mjs";
import { exemptionUsage, prepareExemptions } from "./shotgun-exempt.mjs";
import { displayValue } from "./shotgun-extract.mjs";
import { SHOTGUN_CLONE, SHOTGUN_VALUESET, cloneFindings, valuesetFindings } from "./shotgun-groups.mjs";
import { ownerIngredients, tsTestTextLoader, validateRules } from "./shotgun-owners.mjs";
import { isTestSupportFile, noiseContext } from "./shotgun-noise.mjs";
import { REGISTRY_FILE, REGISTRY_RULE, languageOf, parseRegistry, registryError } from "./shotgun-registry.mjs";
import { buildReport } from "./shotgun-report.mjs";

export const SHOTGUN_OWNER = "shotgun-owner";
/** 进基线的三条规则。 */
export const SHOTGUN_RULES = [SHOTGUN_CLONE, SHOTGUN_VALUESET, SHOTGUN_OWNER];
export { REGISTRY_FILE, REGISTRY_RULE, SHOTGUN_CLONE, SHOTGUN_VALUESET };

export const DEFAULT_MIN_NODES = 40;
const SCANNED = /\.(?:ts|tsx|mts|cts)$/;
const DECLARATION = /\.d\.[cm]?ts$/;
const SKIPPED_DIRS = new Set([
  "node_modules", ".git", ".next", "dist", "build", "coverage", ".turbo", "test-results", "playwright-report",
  "storybook-static", "generated",
]);

function toPosix(file) {
  return file.split(path.sep).join("/");
}

// ------------------------------------------------------------ 收集文件

function walk(abs, out) {
  const stat = statSync(abs, { throwIfNoEntry: false });
  if (!stat) return out;
  if (!stat.isDirectory()) {
    if (SCANNED.test(abs) && !DECLARATION.test(abs)) out.push(abs);
    return out;
  }
  for (const entry of readdirSync(abs)) {
    if (!SKIPPED_DIRS.has(entry)) walk(path.join(abs, entry), out);
  }
  return out;
}

/**
 * targets 下受扫描的生产代码(绝对路径,去重排序):跳过测试、测试辅助文件(内置,见 shotgun-noise.mjs)、
 * 声明文件、生成代码、构建产物,以及宿主忽略的文件(isIgnored,例如 eslint 的 ignores)。
 */
export function collectProductionFiles({ cwd, targets, isTestFile, isIgnored = () => false }) {
  const all = new Set(targets.flatMap((target) => walk(path.resolve(cwd, target), [])));
  return [...all]
    .filter((abs) => {
      const rel = toPosix(path.relative(cwd, abs));
      return !rel.split("/").some((segment) => SKIPPED_DIRS.has(segment)) && !isTestFile(rel) && !isTestSupportFile(rel) && !isIgnored(abs, rel);
    })
    .sort();
}

// ------------------------------------------------------------ 登记表

/** 读登记表(没有 = found false):规则、排除片段、结构错误。 */
function readRegistry(registryRoot) {
  const registryPath = registryRoot ? path.join(registryRoot, REGISTRY_FILE) : null;
  if (!registryPath || !existsSync(registryPath)) return { found: false, rules: [], exclude: [], noise: [], errors: [] };
  return { found: true, ...parseRegistry(readFileSync(registryPath, "utf8")) };
}

/** 登记表 `exclude` 里的片段命中相对路径(前面补 `/`,与 EasyFrame 的 `shotgun.exclude` 同口径)就不扫。 */
function excludedBy(exclude, rel) {
  const padded = `/${rel}`;
  return exclude.some((fragment) => padded.includes(fragment));
}

function loadRules({ rules, noise, errors }, registryRoot, store) {
  const env = { registryRoot, featuresOf: (abs) => store.get(abs), tsTestTexts: tsTestTextLoader(registryRoot) };
  const landing = validateRules(rules, env);
  const owners = rules
    .filter((rule) => languageOf(rule.owner.path) === "ts")
    .map((rule) => {
      const ownerAbs = path.resolve(registryRoot, rule.owner.path);
      const mirrors = new Set(rule.mirrors.map((mirror) => path.resolve(registryRoot, mirror.path)));
      const features = existsSync(ownerAbs) ? store.get(ownerAbs) : null;
      return { rule, ownerAbs, mirrors, ingredients: ownerIngredients(rule, features) };
    });
  const noiseErrors = noiseLandingErrors(noise, owners, { registryRoot });
  return { owners, noise: noise.filter((entry) => !noiseErrors.has(entry)), errors: [...errors, ...landing, ...noiseErrors.values()] };
}

// ------------------------------------------------------------ 检测器噪声(登记)

/** 符号的最后一段在文件里作为整词出现(与 EasyFrame 对非本语言文件的检查相同)。 */
function textHasSymbol(abs, symbol) {
  const name = symbol.slice(symbol.lastIndexOf(".") + 1).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\w$])${name}(?![\\w$])`, "u").test(readFileSync(abs, "utf8"));
}

/**
 * clone 目标:文件必须存在;函数名(最后一段)必须在文件里作为整词出现。两种语言同一检查,
 * 与 EasyFrame 对 TS 目标的检查一致(Python 目标在 EasyFrame 侧再按语法树严格查)。
 */
function cloneTargetProblem(entry, { registryRoot }) {
  const { target } = entry;
  const abs = path.resolve(registryRoot, target.path);
  if (!existsSync(abs) || !statSync(abs).isFile()) return `噪声登记的 clone 文件 ${target.path} 不存在——已移动或删除，请更新或删掉这条登记。`;
  if (textHasSymbol(abs, target.symbol)) return null;
  return `噪声登记的 clone ${target.raw} 在文件里找不到 ${target.symbol}——已改名或删除，请更新或删掉这条登记。`;
}

/** 登记噪声的落地校验:-> Map<条目, 硬失败>(clone 目标陈旧、values 与属主规则的取值集合相同)。 */
function noiseLandingErrors(noise, owners, env) {
  const errors = new Map();
  for (const entry of noise) {
    if (entry.kind === "clone") {
      const problem = cloneTargetProblem(entry, env);
      if (problem) errors.set(entry, registryError(entry.line, problem));
      continue;
    }
    const owner = owners.find((candidate) => candidate.ingredients.colls.has(entry.key));
    if (owner) {
      errors.set(
        entry,
        registryError(entry.line, `噪声登记的取值集合 ${entry.display} 是规则「${owner.rule.name}」的属主取值——属主规则不能同时登记为噪声，请删掉这条噪声登记。`),
      );
    }
  }
  return errors;
}

// ------------------------------------------------------------ shotgun-owner

const OWNER_KINDS = [
  ["colls", "colls", (item, ing) => `取值集合 ${ing.colls.get(item[0])}`],
  ["res", "res", (item) => `正则 /${item[0]}/`],
  ["lits", "lits", (item) => `常量 ${item[0].startsWith("s:") ? JSON.stringify(displayValue(item[0])) : displayValue(item[0])}`],
  ["fns", "fps", () => "函数体(与属主里的函数相同)"],
  ["calls", "calls", (item) => `调用 ${item[0]}()`],
];

/** colls 的行号在第 3 位,其余特征在第 2 位(见 shotgun-extract.mjs 顶部)。 */
function lineOf(kind, item) {
  return kind === "colls" ? item[2] : item[1];
}

function ownerFinding(file, line, owner, feature) {
  return {
    file: file.rel,
    rule: SHOTGUN_OWNER,
    line,
    message:
      `${file.rel}:${line} 用到了规则「${owner.rule.name}」的${feature},该规则的属主是 ${owner.rule.owner.raw}` +
      "——请改为调用属主;确属不同口径写「霰弹豁免：<理由>」",
  };
}

/** 每个 (文件, 规则, 特征) 只报一条,报在第一处没被豁免的行。 */
function ownerFindingsFor(file, owners, usage) {
  const findings = new Map();
  const active = owners.filter((owner) => owner.ownerAbs !== file.abs && !owner.mirrors.has(file.abs));
  if (active.length === 0) return [];
  for (const [kind, set, describe] of OWNER_KINDS) {
    for (const item of file.features[kind]) {
      const matched = active.filter((owner) => owner.ingredients[set].has(item[0]));
      if (matched.length === 0) continue;
      const line = lineOf(kind, item);
      const exemptBy = file.cover(line);
      usage.mark(exemptBy);
      if (exemptBy !== undefined) continue;
      for (const owner of matched) {
        const id = `${owner.rule.name}|${kind}|${item[0]}`;
        if (!findings.has(id)) findings.set(id, ownerFinding(file, line, owner, describe(item, owner.ingredients)));
      }
    }
  }
  return [...findings.values()];
}

// ------------------------------------------------------------ 入口

function ownerUnion(owners, set) {
  const out = new Set();
  for (const owner of owners) for (const key of owner.ingredients[set].keys()) out.add(key);
  return out;
}

function sortFindings(findings) {
  return findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.rule.localeCompare(b.rule));
}

/** 属主的克隆 / 取值集合只报 shotgun-owner(优先级高于 clone / valueset)。 */
function findAll(files, owners, usage, noise) {
  return [
    ...files.flatMap((file) => ownerFindingsFor(file, owners, usage)),
    ...cloneFindings(files, ownerUnion(owners, "fps"), usage, noise),
    ...valuesetFindings(files, ownerUnion(owners, "colls"), usage, noise),
  ];
}

/** 噪声摘要:{ builtin, registered, warnings }(warnings = 登记了却没出现的取值集合,只提示)。 */
function noiseSummary(noise) {
  const warnings = noise.staleValues().map(
    (entry) =>
      `${REGISTRY_FILE}:${entry.line} 噪声登记的取值集合 ${entry.display} 当前在 TS 代码里没有任何出处` +
      "——只用于 Python 侧可忽略，否则已无用，可删掉这条登记",
  );
  return { ...noise.counts, warnings };
}

/**
 * 扫描一批 TS 文件。
 *
 * @param {object} options
 * @param {typeof import("typescript")} options.ts 注入的 typescript 模块
 * @param {string} options.cwd 基线 key 的相对基准(结果里的 file 都相对它)
 * @param {string | null} [options.registryRoot] 登记表 shotgun-owners.json 所在目录;null = 只跑 clone / valueset
 * @param {string | null} [options.repoRoot] 旧名,等同 registryRoot
 * @param {string[]} options.targets 扫描目录或文件(相对 cwd)
 * @param {(rel: string) => boolean} options.isTestFile 测试文件判定(相对 cwd 的 POSIX 路径)
 * @param {(abs: string, rel: string) => boolean} [options.isIgnored] 宿主忽略的文件
 * @param {number} [options.minNodes] 函数体节点数下限,缺省 40
 * @param {string | null} [options.cachePath] 特征缓存文件;null = 不用缓存
 * @param {string[] | null} [options.changedFiles] 本次改动的文件(绝对路径);null = 不出评审候选
 * @returns {{ findings, hardErrors, report, exemptions, noise: { builtin, registered, warnings }, registryFound, stats }}
 */
export function scanShotgun(options) {
  const { ts, cwd, targets, isTestFile, isIgnored, minNodes = DEFAULT_MIN_NODES, cachePath = null, changedFiles = null } = options;
  const registryRoot = options.registryRoot ?? options.repoRoot ?? null;
  const store = openFeatureStore({ ts, cachePath, minNodes });
  const registry = readRegistry(registryRoot);
  const skipped = (abs, rel) => excludedBy(registry.exclude, rel) || (isIgnored?.(abs, rel) ?? false);
  const files = collectProductionFiles({ cwd, targets, isTestFile, isIgnored: skipped })
    .map((abs) => ({ abs, rel: toPosix(path.relative(cwd, abs)), features: store.get(abs) }))
    .filter((file) => file.features);
  const { owners, noise: noiseEntries, errors } = loadRules(registry, registryRoot, store);
  const exemptErrors = prepareExemptions(files);
  const usage = exemptionUsage();
  const noise = noiseContext(noiseEntries, {
    cloneKeyOf: (file, name) => (registryRoot ? `${toPosix(path.relative(registryRoot, file.abs))}::${name}` : null),
  });
  const findings = sortFindings(findAll(files, owners, usage, noise));
  const report = changedFiles ? buildReport(files, new Set(changedFiles)) : [];
  store.save();
  return {
    findings,
    hardErrors: [...errors, ...exemptErrors],
    report,
    exemptions: usage.count(),
    noise: noiseSummary(noise),
    registryFound: registry.found,
    stats: { files: files.length, ...store.stats },
  };
}
