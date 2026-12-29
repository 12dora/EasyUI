#!/usr/bin/env node
// 测试写法门禁 CLI(`easyui-check-test-lint`)。
//
// 静态扫描应用的 vitest 测试与测试辅助文件(范围见 test-lint-files.mjs),规则见 test-lint-rules.mjs:
// real-wait / deep-import / local-shell / allow-without-reason。存量登记在应用目录的 .test-lint-baseline.json
// (`{ 文件: { 规则: 条数 } }`),只准变少:超出基线或基线里没有的文件 / 规则即失败,只列这些新增。
//
// 用法:
//   easyui-check-test-lint [--cwd <应用目录>]          全量扫描并比对基线
//   easyui-check-test-lint --changed <文件…>           只查这些文件(不存在 / 不在范围内的忽略),开发内循环用
//   easyui-check-test-lint --files-from <清单文件>     同上,清单每行一个路径
//   easyui-check-test-lint --update                    收紧基线:逐项取 min(基线, 当前),从不调高、不新增
//   easyui-check-test-lint --init                      还没有基线时,把当前问题登记为基线
//   --json                                             机器可读输出
// 路径(--changed 的文件、--files-from 的清单文件与清单里的每一行)先按当前目录解析,找不到再按应用目录解析。
// 退出码:0 通过(可带「可收紧」提示)/ 1 有新增问题(--update 时有被拒绝的项)/ 2 参数或文件错误。
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

import { parseBaseline } from "./test-lint-baseline.mjs";
import { classify, discoverFiles, matchesScope, resolveConfig } from "./test-lint-files.mjs";
import { BASELINE_FILE, COMMAND, UsageError, runModes } from "./test-lint-report.mjs";
import { lintSource } from "./test-lint-rules.mjs";

export { BASELINE_FILE, UsageError };

export const HELP = `用法:${COMMAND} [--cwd <应用目录>] [--changed <文件…> | --files-from <清单>] [--update | --init] [--json]
  规则:real-wait / deep-import / local-shell / allow-without-reason;豁免写 // test-lint-allow <规则>: <原因>
  基线:<应用目录>/${BASELINE_FILE},只准变少;范围可在 package.json 的 "test-lint" 键里改(roots / include / exclude)
  退出码:0 通过 / 1 有新增问题 / 2 参数或文件错误`;

const FLAGS = { "--json": "json", "--update": "update", "--init": "init", "--help": "help", "-h": "help" };

function takeValue(argv, index, flag) {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) throw new UsageError(`${flag} 后面缺少值。`);
  return value;
}

function readArg(argv, index, options) {
  const arg = argv[index];
  if (FLAGS[arg]) options[FLAGS[arg]] = true;
  else if (arg === "--cwd") options.cwd = takeValue(argv, index++, arg);
  else if (arg === "--files-from") options.filesFrom = takeValue(argv, index++, arg);
  else if (arg === "--changed") {
    options.changed ??= [];
    while (argv[index + 1] !== undefined && !argv[index + 1].startsWith("--")) options.changed.push(argv[++index]);
  } else throw new UsageError(`无法识别的参数 ${arg}。\n${HELP}`);
  return index + 1;
}

export function parseArgs(argv) {
  const options = { cwd: ".", json: false, update: false, init: false, help: false, changed: null, filesFrom: null };
  for (let index = 0; index < argv.length; ) index = readArg(argv, index, options);
  if (options.update && options.init) throw new UsageError("--update 与 --init 不能同时用。");
  const partial = options.changed !== null || options.filesFrom !== null;
  if (partial && (options.update || options.init)) throw new UsageError("--update / --init 要全量扫描,不能与 --changed / --files-from 同用。");
  return options;
}

/** 真实磁盘上的 FsLike;路径相对 base。 */
export function createNodeFs(base) {
  const abs = (target) => path.resolve(base, target);
  return {
    readFile(target) {
      try {
        return readFileSync(abs(target), "utf8");
      } catch {
        return null;
      }
    },
    exists: (target) => existsSync(abs(target)),
    list(dir) {
      try {
        return readdirSync(abs(dir), { withFileTypes: true }).map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name));
      } catch {
        return [];
      }
    },
    writeFile: (target, text) => writeFileSync(abs(target), text),
  };
}

const OWN_PACKAGE = fileURLToPath(new URL("../package.json", import.meta.url));

/** 本包 package.json#exports 的 key;读不到时返回空集合(deep-import 会把所有子路径当成未导出)。 */
export function ownExports() {
  try {
    return new Set(Object.keys(JSON.parse(readFileSync(OWN_PACKAGE, "utf8")).exports ?? {}));
  } catch {
    return new Set();
  }
}

function readJsonFile(fs, rel, what) {
  const text = fs.readFile(rel);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new UsageError(`${what} ${rel} 无法解析:${error.message}`);
  }
}

function loadConfig(fs) {
  try {
    return resolveConfig(readJsonFile(fs, "package.json", "应用清单")?.["test-lint"]);
  } catch (error) {
    throw error instanceof UsageError ? error : new UsageError(error.message);
  }
}

function loadBaseline(fs) {
  const text = fs.readFile(BASELINE_FILE);
  if (text === null) return null;
  try {
    return parseBaseline(text);
  } catch (error) {
    throw new UsageError(`基线 ${BASELINE_FILE} 无法解析:${error.message}`);
  }
}

/** 存在的路径取真实路径(经符号链接的 --cwd 与真实路径的 --changed 对得上),不存在的原样返回。 */
function realPath(target) {
  try {
    return realpathSync(target);
  } catch {
    return target;
  }
}

/** 先按调用目录解析,不存在再按应用目录解析。 */
function resolveFrom(target, { appDir, invokeDir }) {
  const fromInvoke = path.resolve(invokeDir, target);
  return existsSync(fromInvoke) ? fromInvoke : path.resolve(appDir, target);
}

/** --changed / --files-from 里的路径 → 应用目录相对路径;目录外的丢掉。 */
function normalizeTargets(targets, context) {
  const appReal = realPath(context.appDir);
  const rels = [];
  for (const target of targets) {
    const rel = path.relative(appReal, realPath(resolveFrom(target, context))).split(path.sep).join("/");
    if (rel && rel !== ".." && !rel.startsWith("../") && !path.isAbsolute(rel)) rels.push(rel);
  }
  return [...new Set(rels)].sort();
}

function requestedTargets(options, context) {
  if (options.filesFrom === null) return options.changed;
  const list = context.readList(options.filesFrom);
  if (list === null) throw new UsageError(`--files-from 指定的清单不存在:${options.filesFrom}`);
  return [...(options.changed ?? []), ...list.split("\n").map((line) => line.trim()).filter(Boolean)];
}

/** 扫描一批文件,返回 { files: 实际判定的文件, findings }。 */
export function scanFiles(fs, rels, exports) {
  const files = [];
  const findings = [];
  for (const rel of rels) {
    const text = fs.readFile(rel);
    const kind = text === null ? null : classify(rel, text);
    if (kind === null) continue;
    files.push(rel);
    for (const finding of lintSource(text, { kind, exports })) findings.push({ file: rel, ...finding });
  }
  return { files, findings };
}

function collect(fs, options, context) {
  const config = loadConfig(fs);
  const targets = requestedTargets(options, context);
  const candidates = targets === null ? discoverFiles(fs, config) : normalizeTargets(targets, context).filter((rel) => matchesScope(rel, config));
  return { partial: targets !== null, requested: targets === null ? [] : normalizeTargets(targets, context), ...scanFiles(fs, candidates, context.exports) };
}

/**
 * CLI 主流程,返回退出码。
 * @param {string[]} argv
 * @param {{ cwd?: string, write?: (text: string) => void, fs?: object, exports?: Set<string>, now?: () => number }} [io]
 *   fs 缺省是 --cwd 指向目录的真实文件系统;测试注入内存 FsLike 时 cwd 只用于解析 --changed 路径
 */
export function main(argv, io = {}) {
  const options = parseArgs(argv);
  const write = io.write ?? ((text) => console.log(text));
  if (options.help) {
    write(HELP);
    return 0;
  }
  const invokeDir = io.cwd ?? process.cwd();
  const appDir = path.resolve(invokeDir, options.cwd);
  const fs = io.fs ?? createNodeFs(appDir);
  if (!fs.exists("package.json")) throw new UsageError(`${appDir} 不是应用目录(没有 package.json),用 --cwd 指定。`);
  const now = io.now ?? (() => performance.now());
  const context = { appDir, invokeDir, exports: io.exports ?? ownExports() };
  context.readList = (file) => {
    const resolved = resolveFrom(file, context);
    return existsSync(resolved) ? readFileSync(resolved, "utf8") : null;
  };
  const started = now();
  const scan = collect(fs, options, context);
  const baseline = loadBaseline(fs);
  return runModes({ options, fs, scan, baseline, write, elapsed: Math.round(now() - started) });
}

function isEntrypoint() {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (isEntrypoint()) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof UsageError ? error.message : (error?.stack ?? String(error)));
    process.exitCode = 2;
  }
}
