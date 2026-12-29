// 霰弹门禁独立版 CLI:给没升级到 0.100(或根本不用 EasyUI)的 TS 仓库,把同一套三条规则接进自己已有的 lint 脚本。
//
// 打成单文件(`pnpm build:shotgun` → dist-tools/shotgun-check.mjs,见 scripts/build-shotgun-standalone.mjs)后,
// 宿主 vendor 一份,在 package.json 的 lint / smells 脚本末尾再挂一句:
//   node scripts/vendor/shotgun-check.mjs --targets app components lib [--baseline .shotgun-baseline.json]
//
// 用法:
//   node shotgun-check.mjs --targets <目录或文件…> [--baseline .shotgun-baseline.json] [--update] [--no-cache]
//                          [--test-pattern <正则>]… [--exclude <路径片段>]…
//   --exclude:相对路径里含这一段的文件不扫(相当于宿主 lint 的 ignores,可重复)。
//
// 口径与 `easyui-check-smells` 内置的霰弹门禁完全一致(shotgun-core.mjs),区别只有三点:
//   - `typescript` 从运行目录(cwd)解析,宿主没装就直接退出 2,不兜底;
//   - 测试文件按路径正则判定(默认见 DEFAULT_TEST_PATTERNS,`--test-pattern` 追加);
//   - 基线是独立的一份 JSON(`rules` 只含三条霰弹规则),只准变小。
//
// 退出码:0 通过 / 1 有回退或硬失败(登记表、豁免没写理由) / 2 无法判定(缺 typescript、缺基线、参数错、targets 不存在)。
// 判定不了的时候一定要炸,不能当成零违规。
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

import { defaultCachePath } from "./shotgun-cache.mjs";
import { SHOTGUN_RULES, scanShotgun } from "./shotgun-core.mjs";
import {
  changedFiles,
  findRegistryRoot,
  findRepoRoot,
  missingRegistryError,
  reportCandidates,
  reportExemptions,
  reportHardErrors,
  reportShotgunDetails,
} from "./shotgun-smells.mjs";

export const DEFAULT_BASELINE = ".shotgun-baseline.json";

/** 路径(前面补一个 `/`,相对 cwd 的 POSIX 路径)命中任一条就按测试 / 生成文件处理,不扫。 */
export const DEFAULT_TEST_PATTERNS = [
  /\.(?:test|spec)\.[cm]?[jt]sx?$/,
  /\/__tests__\//,
  /\/tests?\//,
  /\/e2e\//,
  /\.d\.ts$/,
  /\/(?:generated|__generated__)\//,
  /\.generated\.[cm]?[jt]sx?$/,
];

const BASELINE_COMMENT =
  "霰弹门禁(shotgun-check.mjs)的存量基线,由 --update 生成。key 是文件路径,每条规则每处记 1。" +
  "`rules` 是本基线管辖的规则,不在名单里的规则只提示、下次 --update 时冻结存量。" +
  "口径见 EasyUI docs/GATES.md「霰弹门禁」。这份文件只应该变小,不要手改。";

class UsageError extends Error {}

// ------------------------------------------------------------ 参数

function toPattern(source) {
  try {
    return new RegExp(source);
  } catch (error) {
    throw new UsageError(`--test-pattern 不是合法的正则:${source}(${error.message})`);
  }
}

const VALUE_FLAGS = new Set(["--baseline", "--test-pattern", "--exclude"]);

function applyValue(flag, value, options) {
  if (flag === "--baseline") options.baseline = value;
  else if (flag === "--exclude") options.excludes.push(value.replace(/\\/g, "/"));
  else options.testPatterns.push(toPattern(value));
}

function applyFlag(arg, options) {
  if (arg === "--update") options.update = true;
  else if (arg === "--no-cache") options.cache = false;
  else if (arg !== "--targets") throw new UsageError(`无法识别的参数 ${arg};用法见 scripts/shotgun-standalone.mjs 顶部注释。`);
}

/** argv → { targets, baseline, update, cache, testPatterns, excludes };开关缺值、targets 为空都直接报错。 */
export function parseArgs(argv) {
  const options = { targets: [], baseline: DEFAULT_BASELINE, update: false, cache: true, testPatterns: [], excludes: [] };
  let pending = null;
  let inTargets = false;
  for (const arg of argv) {
    if (pending) {
      if (arg.startsWith("--")) throw new UsageError(`${pending} 后面缺少值。`);
      applyValue(pending, arg, options);
      pending = null;
    } else if (inTargets && !arg.startsWith("--")) {
      options.targets.push(arg);
    } else {
      inTargets = arg === "--targets";
      if (VALUE_FLAGS.has(arg)) pending = arg;
      else applyFlag(arg, options);
    }
  }
  if (pending) throw new UsageError(`${pending} 后面缺少值。`);
  if (options.targets.length === 0) throw new UsageError("必须用 --targets 指定至少一个扫描目录。");
  return options;
}

function assertTargetsExist(cwd, targets) {
  const missing = targets.filter((target) => !existsSync(path.resolve(cwd, target)));
  if (missing.length === 0) return;
  throw new UsageError(
    `--targets 里这些路径不存在(相对 ${cwd}):${missing.join(", ")}。` +
      "\n路径拼错会扫出 0 个文件,看起来像存量全清了 —— 所以这里直接退出,不给假绿。",
  );
}

// ------------------------------------------------------------ typescript / 缓存

/** 只用运行目录能解析到的 typescript;没有就炸(不兜底,免得用错版本解析出另一套结果)。 */
export async function loadTypescript(cwd) {
  let resolved;
  try {
    resolved = createRequire(path.join(cwd, "package.json")).resolve("typescript");
  } catch {
    throw new UsageError(
      `在 ${cwd} 下找不到 typescript:霰弹门禁要用宿主自己的 typescript 解析源码。` +
        "\n请先在该项目里安装(例如 pnpm add -D typescript / npm i -D typescript),再重跑。",
    );
  }
  const mod = await import(pathToFileURL(resolved).href);
  return mod.default ?? mod;
}

/**
 * 缓存文件:沿用 `quality-gates-shotgun/<sha1(仓库根)>-ts.json` 的位置,文件名加本文件的指纹后缀。
 * 缓存自身的工具戳在打包后用产物自身的哈希;这里再按文件指纹分文件,换一份 vendor 文件就换一个缓存文件,互不覆盖。
 */
export function standaloneCachePath(root, selfFile = fileURLToPath(import.meta.url)) {
  const tag = createHash("sha1").update(readFileSync(selfFile)).digest("hex").slice(0, 8);
  return defaultCachePath(root).replace(/-ts\.json$/, `-ts-${tag}.json`);
}

function isTestPath(rel, patterns) {
  const probe = `/${rel}`;
  return patterns.some((pattern) => pattern.test(probe));
}

// ------------------------------------------------------------ 基线

function readBaseline(baselinePath, displayName) {
  if (!existsSync(baselinePath)) {
    const self = path.relative(process.cwd(), process.argv[1] ?? "shotgun-check.mjs") || "shotgun-check.mjs";
    throw new UsageError(`缺少基线文件 ${displayName};先跑 node ${self} --targets … --update 生成。`);
  }
  let baseline;
  try {
    const json = JSON.parse(readFileSync(baselinePath, "utf8"));
    baseline = { files: json.files ?? {}, rules: Array.isArray(json.rules) ? json.rules : [] };
  } catch (error) {
    throw new UsageError(`基线文件无法解析: ${displayName} — ${error.message}`);
  }
  assertOwnBaseline(baseline, displayName);
  return baseline;
}

/** findings → { 文件: { 规则: [1, 1, …] } },文件与规则名排序。 */
export function foundOf(findings) {
  const found = {};
  for (const finding of [...findings].sort((a, b) => a.file.localeCompare(b.file) || a.rule.localeCompare(b.rule))) {
    ((found[finding.file] ??= {})[finding.rule] ??= []).push(1);
  }
  return found;
}

const descending = (values) => [...(values ?? [])].sort((a, b) => b - a);

/** 同一文件同一规则:条数变多或某条数值变大 = 回退;变少 / 变小 = 改善;没变 = null。 */
function verdictOf(now, was) {
  if (now.length > was.length || now.some((value, index) => value > was[index])) return "regression";
  return now.length < was.length || now.some((value, index) => value !== was[index]) ? "improvement" : null;
}

function regressionLine(file, rule, now, was) {
  return `${file} [${rule}] 违规 ${was.length} -> ${now.length} 条;当前数值 ${JSON.stringify(now)}(基线 ${JSON.stringify(was)})`;
}

function ruleVerdicts(file, current, frozen, out) {
  const rules = [...new Set([...Object.keys(current), ...Object.keys(frozen)])].sort();
  for (const rule of rules) {
    const now = descending(current[rule]);
    const was = descending(frozen[rule]);
    const verdict = verdictOf(now, was);
    if (verdict === "regression") out.regressions.push(regressionLine(file, rule, now, was));
    else if (verdict) out.improvements.push(`${file} [${rule}] ${was.length} -> ${now.length} 条`);
  }
}

/** 按基线是否纳入该规则拆开:-> { mine: 纳入的, pending: { 规则: 条数 } }。 */
function splitAdopted(found, adoptedRules) {
  const adopted = new Set(adoptedRules);
  const mine = {};
  const pending = {};
  for (const [file, rules] of Object.entries(found)) {
    for (const [rule, values] of Object.entries(rules)) {
      if (adopted.has(rule)) (mine[file] ??= {})[rule] = values;
      else pending[rule] = (pending[rule] ?? 0) + values.length;
    }
  }
  return { mine, pending };
}

/**
 * 按基线判定(只准变好)。基线没纳入的规则只计数(pending),不判回退;基线里文件已不存在的 key 只提示收紧。
 * -> { regressions, improvements, pending: { 规则: 条数 } }
 */
export function judge(found, baseline, fileExists) {
  const { mine, pending } = splitAdopted(found, baseline.rules);
  const verdicts = { regressions: [], improvements: [], pending };
  const files = [...new Set([...Object.keys(mine), ...Object.keys(baseline.files)])].sort();
  for (const file of files) {
    if (file in mine || fileExists(file)) {
      ruleVerdicts(file, mine[file] ?? {}, baseline.files[file] ?? {}, verdicts);
    } else {
      verdicts.improvements.push(`${file} 基线里的文件已不存在(死 key),--update 可以清掉`);
    }
  }
  return verdicts;
}

function countViolations(found) {
  return Object.values(found).reduce((total, rules) => total + Object.values(rules).reduce((sum, values) => sum + values.length, 0), 0);
}

function reportRegressions(regressions) {
  console.error(`霰弹门禁失败(${regressions.length} 处回退):`);
  for (const line of regressions) console.error(`  - ${line}`);
  console.error(
    "\n请逐条处理:同一条规则只保留一处、其余改为调用它;确属有意写成不同口径,在该行或上一行写「霰弹豁免：<理由>」。" +
      "\n不要手改基线;基线只在存量被修好之后用 --update 收紧。",
  );
}

function reportImprovements(improvements) {
  if (improvements.length === 0) return;
  console.log(`有 ${improvements.length} 处优于基线,可以跑 --update 收紧:`);
  for (const line of improvements.slice(0, 20)) console.log(`  - ${line}`);
  if (improvements.length > 20) console.log(`  ... 另有 ${improvements.length - 20} 处`);
}

function reportPending(pending, update) {
  const entries = Object.entries(pending);
  if (entries.length === 0) return;
  const summary = entries.map(([rule, count]) => `${rule} ${count} 条`).join("、");
  console.log(
    update ? `新规则的存量已冻结进基线:${summary}。` : `基线尚未纳入的规则(本次不判定):${summary}。跑 --update 冻结存量。`,
  );
}

function assertOwnBaseline(baseline, displayName) {
  const foreign = baseline.rules.filter((rule) => !SHOTGUN_RULES.includes(rule));
  if (foreign.length === 0) return;
  throw new UsageError(
    `${displayName} 还管着别的规则(${foreign.join("、")}),霰弹独立版只能写自己的基线。` + "\n请换一个文件名(默认 .shotgun-baseline.json)。",
  );
}

// ------------------------------------------------------------ 运行

function writeBaseline(baselinePath, found) {
  const payload = { _comment: BASELINE_COMMENT, rules: SHOTGUN_RULES, files: found };
  writeFileSync(baselinePath, `${JSON.stringify(payload, null, 2)}\n`);
}

function updateBaseline(context) {
  const { baselinePath, found, options, fileExists } = context;
  if (existsSync(baselinePath)) {
    const baseline = readBaseline(baselinePath, options.baseline);
    const { regressions, pending } = judge(found, baseline, fileExists);
    if (regressions.length > 0) {
      reportRegressions(regressions);
      console.error("\n--update 拒绝执行:基线只能变小。先把上面的回退修掉。");
      return 1;
    }
    reportPending(pending, true);
  }
  writeBaseline(baselinePath, found);
  console.log(`基线已更新:${Object.keys(found).length} 个文件 / ${countViolations(found)} 条存量违规 -> ${options.baseline}`);
  return 0;
}

function checkBaseline(context) {
  const { baselinePath, found, options, fileExists, shotgun } = context;
  const baseline = readBaseline(baselinePath, options.baseline);
  const { regressions, improvements, pending } = judge(found, baseline, fileExists);
  if (regressions.length > 0) {
    reportRegressions(regressions);
    reportShotgunDetails(regressions, shotgun);
    return 1;
  }
  console.log(
    `霰弹门禁通过:扫描 ${shotgun.stats.files} 个生产文件,${Object.keys(found).length} 个文件 / ${countViolations(found)} 条存量违规,未超基线。`,
  );
  reportExemptions(shotgun);
  reportImprovements(improvements);
  reportPending(pending, false);
  return 0;
}

async function scan(options, cwd) {
  const ts = await loadTypescript(cwd);
  const repoRoot = findRepoRoot(cwd);
  const registryRoot = findRegistryRoot(cwd);
  const patterns = [...DEFAULT_TEST_PATTERNS, ...options.testPatterns];
  return scanShotgun({
    ts,
    cwd,
    registryRoot,
    targets: options.targets,
    isTestFile: (rel) => isTestPath(rel, patterns),
    isIgnored: (abs, rel) => options.excludes.some((part) => rel.includes(part)),
    cachePath: options.cache ? standaloneCachePath(registryRoot ?? repoRoot ?? cwd) : null,
    changedFiles: changedFiles(repoRoot),
  });
}

/** 基线里有 shotgun-owner 存量却找不到登记表 → 补一条硬失败。 */
function addMissingRegistry(baselinePath, shotgun) {
  if (!existsSync(baselinePath)) return;
  try {
    const error = missingRegistryError(JSON.parse(readFileSync(baselinePath, "utf8")).files, shotgun);
    if (error) shotgun.hardErrors.push(error);
  } catch {
    // 基线坏了由 readBaseline 报退出码 2。
  }
}

/** 入口:返回退出码。参数错 / 判定不了抛 UsageError(由调用方打印并退出 2)。 */
export async function main(argv, cwdArg = process.cwd()) {
  const cwd = path.resolve(cwdArg);
  const options = parseArgs(argv);
  assertTargetsExist(cwd, options.targets);
  const shotgun = await scan(options, cwd);
  if (shotgun.stats.files === 0) {
    throw new UsageError(`--targets 下没有可扫描的 .ts / .tsx 生产文件(${options.targets.join(" ")}):看起来是路径或 --test-pattern 配错了,不给假绿。`);
  }
  addMissingRegistry(path.resolve(cwd, options.baseline), shotgun);
  const hardFailure = reportHardErrors(shotgun);
  const context = {
    options,
    shotgun,
    found: foundOf(shotgun.findings),
    baselinePath: path.resolve(cwd, options.baseline),
    fileExists: (rel) => existsSync(path.resolve(cwd, rel)),
  };
  let code;
  if (options.update && hardFailure) {
    console.error("--update 拒绝执行:先修好上面的霰弹门禁硬失败(登记表 / 豁免理由)。");
    code = 1;
  } else {
    code = options.update ? updateBaseline(context) : checkBaseline(context);
  }
  reportCandidates(shotgun);
  return hardFailure ? 1 : code;
}

function isEntryPoint() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof UsageError ? error.message : (error?.stack ?? String(error)));
    process.exitCode = 2;
  }
}
