// easyui-codemod 的核心:参数解析、转换登记、逐文件执行(默认只预览)、报告格式化。
// 文件系统由调用方注入(同 doctor 的 FsLike,另加 writeFile),所以整套逻辑可以用内存夹具测试。
// frontend 根定位 / 应用发现 / --app 过滤 / 目录遍历一律复用 doctor 的实现。
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { UsageError, discoverApps, selectApps } from "./doctor-core.mjs";
import { walkSourceFiles } from "./doctor-util.mjs";
import { applyEdits, collectBindings, parseSource } from "./codemod-ast.mjs";
import { unifiedDiff } from "./codemod-diff.mjs";
import { tableCatalogLabelsTransform } from "./codemod-table-catalog-labels.mjs";
import { subpathImportsTransform } from "./codemod-subpath-imports.mjs";
import { testIdPropsTransform } from "./codemod-test-id-props.mjs";
import { typeScaleTransform } from "./codemod-type-scale.mjs";
import { formSpanTransform } from "./codemod-form-span.mjs";
import { formGridTransform } from "./codemod-form-grid.mjs";
import { fieldRemovedPropsTransform } from "./codemod-field.mjs";

export { UsageError };

/** 全部转换(命令行里的名字)。 */
export const TRANSFORMS = [tableCatalogLabelsTransform, subpathImportsTransform, testIdPropsTransform, typeScaleTransform, formSpanTransform, formGridTransform, fieldRemovedPropsTransform];

export const HELP = `用法:easyui-codemod <转换名> [--cwd <目录>] [--app <应用>] [--write] [--json]
       easyui-codemod --list
       easyui-codemod form-span --cwd frontend      # 升级到 0.44.0:span 档位 → 列数(xs / sm / md 删除、lg → span={2}),spanPrefer / withFormFieldPreferredSpan 删除,其余标 [待办]
       easyui-codemod form-grid --cwd frontend      # 升级到 0.34.0:FormGrid / FormLayout 删 columns / pack,withFormGridItem 拆壳,其余标 [待办]
       easyui-codemod field-0.34 --cwd frontend     # 升级到 0.34.0:Field / FormField 删 controlHeight / labelBand,标签里的单位等标 [待办]
  按需的机械升级:默认只预览(打印 unified diff,不改文件);确认无误再加 --write 写入。
  拿不准的写法一律原样保留,并在输出里标出「跳过」及原因;不能机械改的迁移标「待办」(文件:行号)。永远不碰 node_modules / vendor / .next。
  --cwd    从哪个目录找 frontend 根(含 pnpm-workspace.yaml),默认当前目录
  --app    只处理这个应用(apps/ 下的目录名、相对 frontend 根的路径,或 . 表示根包);默认处理全部
  --write  写入改动(默认只预览)
  --json   输出 JSON:{ name, write, root, files: [{ file, edits, diff, notes }], summary }
  --list   列出可用的转换
需要宿主已安装 typescript(只做语法解析,不做类型检查)。
退出码:0 完成(含「无改动」);2 参数错误、转换名未知或找不到 frontend 根。
`;

const VALUE_FLAGS = new Set(["--cwd", "--app"]);
const BOOLEAN_FLAGS = { "--write": "write", "--json": "json", "--list": "list", "--help": "help", "-h": "help" };

function takeValue(argv, index) {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) throw new UsageError(`${argv[index]} 缺少参数值。`);
  return value;
}

/** argv → { name, cwd, app, write, json, list, help };未知参数 / 多个转换名 / 缺值抛 UsageError。 */
export function parseArgs(argv, defaultCwd = process.cwd()) {
  const options = { name: null, cwd: defaultCwd, app: null, write: false, json: false, list: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (BOOLEAN_FLAGS[arg]) options[BOOLEAN_FLAGS[arg]] = true;
    else if (VALUE_FLAGS.has(arg)) {
      options[arg === "--cwd" ? "cwd" : "app"] = takeValue(argv, index);
      index += 1;
    } else if (arg.startsWith("-")) throw new UsageError(`未知参数:${arg}(用法见 easyui-codemod --help)。`);
    else if (options.name === null) options.name = arg;
    else throw new UsageError(`一次只能跑一个转换(多给了:${arg})。`);
  }
  return options;
}

/** 按名字取转换;未知抛 UsageError 并列出可选项。 */
export function findTransform(name) {
  const found = TRANSFORMS.find((item) => item.name === name);
  if (found) return found;
  throw new UsageError(`未知转换:${name}(可选:${TRANSFORMS.map((item) => item.name).join("、")};easyui-codemod --list)。`);
}

export function listTransforms() {
  return TRANSFORMS.map(({ name, summary }) => ({ name, summary }));
}

// ---------- 执行 ----------

const SOURCE_FILE = /\.[cm]?[jt]sx?$/;
const DECLARATION_FILE = /\.d\.[cm]?ts$/;
const INSTALLED = "node_modules/@easy-enterprise/ui";

/** 要处理的源文件(去重):应用目录下的 .ts/.tsx/.js/.jsx 等,不含 .d.ts;跳过的目录同 doctor(node_modules / vendor / .next 等),深度 32 层。 */
export function collectSourceFiles(fs, apps) {
  const seen = new Map();
  for (const app of apps) {
    const names = walkSourceFiles(fs, app.dir, app.dir === "." ? ["apps"] : []);
    for (const file of names) {
      if (SOURCE_FILE.test(file) && !DECLARATION_FILE.test(file) && !seen.has(file)) seen.set(file, app.dir);
    }
  }
  return [...seen].map(([file, appDir]) => ({ file, appDir }));
}

/** 读已安装包里的文件:应用自己的 node_modules → frontend 根的 node_modules → 本 CLI 所在的包(兜底)。 */
export function createPackageReader(fs) {
  const cache = new Map();
  const read = (appDir, rel) => {
    for (const base of [`${appDir}/${INSTALLED}`, INSTALLED]) {
      const text = fs.readFile(`${base}/${rel}`.replace(/^\.\//, ""));
      if (text !== null && text !== undefined) return text;
    }
    try {
      return readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");
    } catch {
      return null;
    }
  };
  return (appDir, rel) => {
    const key = `${appDir}\0${rel}`;
    if (!cache.has(key)) cache.set(key, read(appDir, rel));
    return cache.get(key);
  };
}

/** 对一段源码跑转换,返回 { before, after, edits, notes };无关键字直接返回 null。 */
export function transformText({ ts, transform, file, text, packageText = () => null }) {
  if (!transform.triggers.some((trigger) => text.includes(trigger))) return null;
  const sf = parseSource(ts, file, text);
  const ctx = { ts, sf, text, file, bindings: collectBindings(ts, sf), packageText };
  const { edits, notes } = transform.transform(ctx);
  const after = applyEdits(text, edits);
  return { before: text, after, edits: after === text ? 0 : edits.length, notes: [...notes].sort((a, b) => a.line - b.line) };
}

function assertWritable(file) {
  if (file.split("/").includes("node_modules")) throw new Error(`拒绝写入 node_modules:${file}`);
}

/** 单个文件的执行结果 → 汇总计数并(需要时)落盘;无事可报返回 null。 */
function recordOutcome({ file, outcome, summary, write, writeFile }) {
  if (!outcome || (outcome.edits === 0 && outcome.notes.length === 0)) return null;
  if (outcome.edits > 0) {
    summary.changed += 1;
    summary.edits += outcome.edits;
    if (write) {
      assertWritable(file);
      writeFile(file, outcome.after);
    }
  }
  summary.skipped += outcome.notes.filter((note) => note.kind === "skip").length;
  return { file, edits: outcome.edits, diff: unifiedDiff(file, outcome.before, outcome.after), notes: outcome.notes };
}

/** 跑一个转换。fs 是 frontend 根为基准的 FsLike;write 为真且给了 writeFile 才落盘。 */
export function runCodemod({ fs, app = null, transform, ts, write = false, writeFile }) {
  const apps = selectApps(discoverApps(fs), app);
  const packageText = createPackageReader(fs);
  const files = [];
  const summary = { scanned: 0, changed: 0, edits: 0, skipped: 0 };
  for (const { file, appDir } of collectSourceFiles(fs, apps)) {
    const text = fs.readFile(file);
    if (text === null || text === undefined) continue;
    summary.scanned += 1;
    const outcome = transformText({ ts, transform, file, text, packageText: (rel) => packageText(appDir, rel) });
    const entry = recordOutcome({ file, outcome, summary, write, writeFile });
    if (entry) files.push(entry);
  }
  const warnings = transform.finish ? transform.finish(files) : [];
  return { name: transform.name, write, files, summary, warnings };
}

// ---------- 报告 ----------

const NOTE_LABEL = { skip: "跳过", info: "注意", manual: "待办" };

export function formatResult(result, root) {
  const mode = result.write ? "已写入" : "预览(未改文件,确认后加 --write)";
  const lines = [`easyui-codemod ${result.name}  ${root}  ${mode}`];
  for (const entry of result.files) {
    if (entry.diff) lines.push(entry.diff);
    for (const note of entry.notes) lines.push(`[${NOTE_LABEL[note.kind]}] ${entry.file}:${note.line}: ${note.message}`);
  }
  for (const warning of result.warnings ?? []) {
    lines.push("", `!!! [警告] ${warning.message}`, ...warning.files.map((file) => `    - ${file}`));
  }
  const { scanned, changed, edits, skipped } = result.summary;
  const verb = result.write ? "已改" : "将改";
  lines.push(`共扫描 ${scanned} 个文件:${verb} ${changed} 个文件(${edits} 处编辑),跳过 ${skipped} 处拿不准的写法。`);
  const manual = result.files.reduce((sum, entry) => sum + entry.notes.filter((note) => note.kind === "manual").length, 0);
  if (manual > 0) lines.push(`另有 ${manual} 处 [待办] 需要人工迁移(不是机械改动,按提示逐处处理)。`);
  return lines.join("\n");
}

export function toJson(result, root) {
  return { name: result.name, write: result.write, root, files: result.files, summary: result.summary, warnings: result.warnings ?? [] };
}
