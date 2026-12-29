// easyui-doctor 的核心:参数解析、frontend 根定位、应用发现、检查编排、报告格式化。
// 文件系统由调用方注入(FsLike),所以整个核心可以用内存夹具测试:
//   readFile(path) → string | null     缺文件 / 目录返回 null
//   exists(path)   → boolean
//   list(dir)      → string[]          单层名字,目录以 `/` 结尾;缺目录返回 []
// resolveFrontendRoot 用绝对路径;其余检查拿到的是 scopedFs(以 frontend 根为基准的相对 POSIX 路径)。
import path from "node:path";
import {
  checkPackageManager,
  checkReleaseAgeExclude,
  checkTranspilePackages,
  checkVendor,
  vendorDirsOf,
} from "./doctor-checks.mjs";
import { checkLayersOrder, checkTailwindSource } from "./doctor-checks-build.mjs";
import { checkDockerfiles, checkDockerignore } from "./doctor-docker.mjs";
import {
  checkAnimationPatch,
  checkLegacyMocks,
  checkLegacyRefs,
  checkVitestJsx,
} from "./doctor-checks-extra.mjs";
import { checkSmellsWiring } from "./doctor-smells.mjs";
import { runSuggest } from "./doctor-suggest.mjs";
import { expandWorkspaceGlobs } from "./doctor-glob.mjs";
import { checkVitestInline, checkVitestPreset } from "./doctor-vitest.mjs";
import { PACKAGE_NAME, dependencyOf, failed, joinPath, readJson, readText, stripHashComments, yamlList } from "./doctor-util.mjs";

export const WORKSPACE_FILE = "pnpm-workspace.yaml";
const MAX_LEVELS_UP = 4;

/** 参数 / 环境问题:CLI 退出码 2。 */
export class UsageError extends Error {}

export const STATUS_LABEL = { pass: "通过", warn: "警告", fail: "失败", skip: "跳过" };

export const HELP = `用法:easyui-doctor [--cwd <目录>] [--app <应用>] [--json] [--suggest] [--rules]
  检查宿主前端是否按 docs/DISTRIBUTION.md 正确接入 EasyUI(静态读文件,不安装、不联网)。
  --cwd   从哪个目录找 frontend 根(含 pnpm-workspace.yaml 的工作区根),默认当前目录;也可指向仓库根或应用目录
  --app   只检查这个应用(apps/ 下的目录名、相对工作区根的路径,或 . 表示根包);默认检查 packages 里全部声明了本包的包
  --json  输出 JSON:{ ok, root, summary, checks: [{ id, status, file, detail, fix }] };建议项另带 line、replacement
  --suggest  另外扫描应用源码,提示可以换成库自带能力的宿主代码(suggest-* 项,只给警告、不影响退出码;需要 typescript)
  --rules    只打印随包发布的 UI-RULES.md(EasyUI 界面编写规则)的绝对路径,供 CLAUDE.md / AGENTS.md 引用;不做检查
退出码:0 通过(可带警告);1 有失败项;2 参数错误或找不到 frontend 根。
`;

const VALUE_FLAGS = new Set(["--cwd", "--app"]);

function takeValue(argv, index) {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) throw new UsageError(`${argv[index]} 缺少参数值。`);
  return value;
}

function applyValue(options, flag, value) {
  if (flag === "--cwd") options.cwd = value;
  else if (options.app === null) options.app = value;
  else throw new UsageError("--app 只能给一次。");
}

/** argv → { cwd, app, json, suggest, rules, help };未知参数 / 缺值抛 UsageError。 */
export function parseArgs(argv, defaultCwd = process.cwd()) {
  const options = { cwd: defaultCwd, app: null, json: false, suggest: false, rules: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "--suggest") options.suggest = true;
    else if (arg === "--rules") options.rules = true;
    else if (VALUE_FLAGS.has(arg)) {
      applyValue(options, arg, takeValue(argv, index));
      index += 1;
    } else throw new UsageError(`未知参数:${arg}(用法见 easyui-doctor --help)。`);
  }
  return options;
}

/** 从 cwd 起找 frontend 根:本目录 → 本目录/frontend → 向上最多 4 层;找不到返回 null。 */
export function resolveFrontendRoot(cwd, fs) {
  let dir = path.resolve(cwd);
  for (let level = 0; level <= MAX_LEVELS_UP; level += 1) {
    if (fs.exists(path.join(dir, WORKSPACE_FILE))) return dir;
    const nested = path.join(dir, "frontend");
    if (fs.exists(path.join(nested, WORKSPACE_FILE))) return nested;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** 以 root 为基准的 FsLike:检查函数一律传相对 POSIX 路径。 */
export function scopedFs(fs, root) {
  const abs = (rel) => path.join(root, rel);
  return {
    readFile: (rel) => fs.readFile(abs(rel)),
    exists: (rel) => fs.exists(abs(rel)),
    list: (rel) => fs.list(abs(rel)),
  };
}

/** 工作区包目录:根 `.` 加 pnpm-workspace.yaml 的 packages;没写 packages 时按 `apps/*`。 */
export function workspaceDirs(fs) {
  const text = readText(fs, WORKSPACE_FILE);
  const patterns = (text === null ? null : yamlList(stripHashComments(text, { trailing: true }), "packages")) ?? ["apps/*"];
  return [...new Set([".", ...expandWorkspaceGlobs(fs, patterns)])];
}

/** 声明了 @easy-enterprise/ui 的工作区包;应用目录可以是 `apps/*`,也可以是 `frontend` 这类单包。 */
export function discoverApps(fs) {
  return workspaceDirs(fs).filter((dir) => dependencyOf(readJson(fs, joinPath(dir, "package.json"))) !== null).map((dir) => ({ dir }));
}

/** `--app` 过滤:接受 `apps/web` / `web` / `.`;匹配不到抛 UsageError 并列出可选项。 */
export function selectApps(apps, filter) {
  if (filter === null) return apps;
  const wanted = filter.replace(/^\.\//, "").replace(/\/+$/, "") || ".";
  const picked = apps.filter((app) => app.dir === wanted || app.dir === `apps/${wanted}`);
  if (picked.length > 0) return picked;
  const choices = apps.map((app) => app.dir).join("、") || "无";
  throw new UsageError(`--app ${filter} 不是声明了 ${PACKAGE_NAME} 的应用包(可选:${choices})。`);
}

const NO_APPS_FIX = `在应用的 package.json 里声明 "${PACKAGE_NAME}": "file:<相对本 package.json 的 vendor 路径>/easy-enterprise-ui-X.Y.Z.tgz"(apps/* 布局是 file:../../vendor/…,应用自带 vendor/ 是 file:vendor/…),并确认该目录列在 pnpm-workspace.yaml 的 packages 里(见 docs/DISTRIBUTION.md)。`;

function checksForApp(fs, app) {
  const ctx = { fs, app };
  return [
    checkTranspilePackages(ctx),
    checkTailwindSource(ctx),
    checkLayersOrder(ctx),
    checkVitestInline(ctx),
    checkAnimationPatch(ctx),
    checkVitestJsx(ctx),
    checkVitestPreset(ctx),
    checkSmellsWiring(ctx),
    checkLegacyMocks(ctx),
  ];
}

export function summarize(checks) {
  const summary = { pass: 0, warn: 0, fail: 0, skip: 0 };
  for (const check of checks) summary[check.status] += 1;
  return summary;
}

/**
 * 跑全部检查。fs 以 frontend 根(pnpm 工作区根)为基准;app 是 `--app` 的值(或 null)。
 * `suggest` 为真时追加源码建议项(全是 warn / pass / skip,不改变 ok);`ts` 可注入 TypeScript 模块(测试用)。
 */
export function runDoctor({ fs, app = null, suggest = false, ts }) {
  const all = discoverApps(fs);
  const apps = selectApps(all, app);
  const checks = [checkReleaseAgeExclude(fs), ...checkPackageManager({ fs, apps })];
  if (apps.length === 0) {
    checks.push(failed("apps-found", "", `根 package.json 与 pnpm-workspace.yaml 的 packages 里没有声明 ${PACKAGE_NAME} 的应用包`, NO_APPS_FIX));
  }
  const vendorDirs = vendorDirsOf(fs, apps);
  checks.push(...checkVendor({ fs, apps, vendorDirs }));
  for (const target of apps) checks.push(...checksForApp(fs, target));
  // 指定 --app 时,锁文件只看所选应用;根包是另一个应用(多应用工作区主应用)时,不扫根 package.json。
  const isRoot = (entry) => entry.dir === ".";
  const legacy = { fs, apps, scoped: app !== null, skipRootPackage: all.some(isRoot) && !apps.some(isRoot) };
  checks.push(...checkDockerfiles({ fs, apps, vendorDirs }), checkDockerignore({ fs, apps, vendorDirs }), checkLegacyRefs(legacy));
  if (suggest) checks.push(...runSuggest({ fs, apps, ts }));
  const summary = summarize(checks);
  return { ok: summary.fail === 0, summary, checks };
}

/** 人读报告:每项一行,失败 / 警告后缩进一行「修复」,末尾汇总。 */
export function formatReport({ report, root }) {
  const lines = [`easyui-doctor  ${root}`];
  for (const check of report.checks) {
    const where = check.file ? ` ${check.file}${check.line ? `:${check.line}` : ""}` : "";
    lines.push(`[${STATUS_LABEL[check.status]}] ${check.id}${where}: ${check.detail}`);
    if (check.replacement) lines.push(`    替换:${check.replacement.replace(/\s*\n\s*/g, " ")}`);
    if (check.fix && (check.status === "fail" || check.status === "warn" || check.status === "skip")) lines.push(`    修复:${check.fix}`);
  }
  const { pass, warn, fail, skip } = report.summary;
  lines.push(`共 ${report.checks.length} 项:通过 ${pass},警告 ${warn},失败 ${fail},跳过 ${skip}。${report.ok ? "接入正常。" : "存在失败项。"}`);
  return lines.join("\n");
}

/** `--json` 输出的对象。 */
export function toJson({ report, root }) {
  return { ok: report.ok, root, summary: report.summary, checks: report.checks };
}
