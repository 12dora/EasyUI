#!/usr/bin/env node
// 演示夹具不进正式包的门禁 CLI(`easyui-check-demo-bundle`)。
//
// 演示数据(`lib/demo/**`)一旦被无守护的 import() 或静态 import 拉进客户端,就随正式包下发给所有用户。
// lint 规则 easy-ui/demo-import-guard 管源码写法;本脚本管最终产物:库的演示服务(`createDemoServer`)在每个响应头里
// 写入 `DEMO_FIXTURE_MARKER`(`@easy-enterprise/ui/demo` 导出,值见下),所以任何带演示服务的 chunk 里都有它;
// `next build` 后扫描产物目录,找得到标记就说明演示代码没被摇掉。必须扫"演示模式关闭"的正式构建,不要扫 e2e 用的演示构建。
// 正对照:`--expect-in <演示构建目录>` 要求标记必须出现在演示构建产物里,否则门禁本身是空转的(标记被摇掉 / 改名 / 目录错),退出码 2。
//
// 用法:
//   easyui-check-demo-bundle                              # 默认扫 .next/static,标记 eui-demo-fixture-v1
//   easyui-check-demo-bundle --dir .next/static --dir .next/server/app --marker my-extra-marker
//   easyui-check-demo-bundle --expect-in .next-demo/static   # 先确认演示构建里搜得到标记,再扫正式构建
//   easyui-check-demo-bundle --maps                       # 连 .map 一起扫(源码映射里会带原文)
//
// 只扫文本产物:.js .mjs .css .html .json .txt(--maps 再加 .map);二进制资源不看。
// 退出码:0 干净;1 找到标记(列出文件);2 目录不存在 / 空目录 / 参数错误 / 正对照失败(门禁无效)。
// 目录不存在或里面没有可扫文件按错误处理:没有产物不等于干净,不能悄悄放行。
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

// 与 src/demo/data-kit.ts 的 DEMO_FIXTURE_MARKER 保持一致(脚本是 .mjs,不能 import TS;data-kit.test.ts 断言两处相等)。
export const DEFAULT_MARKER = "eui-demo-fixture-v1";
export const DEFAULT_DIR = ".next/static";
export const TEXT_EXTENSIONS = [".js", ".mjs", ".css", ".html", ".json", ".txt"];
export const MAP_EXTENSION = ".map";
/** 命中文件最多列出的行数,其余只给条数。 */
export const MAX_LISTED = 50;

/** 用法 / 环境错误,CLI 退出码 2;消息就是给用户看的。 */
export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = "UsageError";
  }
}

const HELP = `用法:easyui-check-demo-bundle [--dir <产物目录>]… [--marker <标记>]… [--expect-in <演示构建目录>]… [--maps]
  --dir     要扫描的目录,可重复,默认 ${DEFAULT_DIR}
  --marker  演示夹具标记,可重复,默认 ${DEFAULT_MARKER}(DEMO_FIXTURE_MARKER)
  --expect-in  正对照目录(演示构建产物),可重复;标记必须出现在其中,否则判门禁无效
  --maps    同时扫描 .map 源码映射
退出码:0 干净;1 产物里有演示标记;2 目录不存在 / 空目录 / 参数错误 / 门禁无效
`;

/** 取 `--flag <值>` 的值;缺值 / 值是另一个 flag / 空串抛 UsageError。 */
function takeValue(argv, index) {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--") || value.trim() === "") throw new UsageError(`${argv[index]} 缺少参数值`);
  return value;
}

/** 带值的 flag -> 写入的 options 字段。 */
const VALUE_FLAGS = { "--dir": "dirs", "--marker": "markers", "--expect-in": "expectIn" };
/** 开关 flag -> [字段, 值]。 */
const SWITCH_FLAGS = { "--help": ["help", true], "-h": ["help", true], "--maps": ["maps", true] };

/** argv -> { dirs, markers, expectIn, maps, help };未知参数 / 缺值抛 UsageError。 */
export function parseArgs(argv) {
  const options = { dirs: [], markers: [], expectIn: [], maps: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const switchFlag = SWITCH_FLAGS[arg];
    if (switchFlag) options[switchFlag[0]] = switchFlag[1];
    else if (VALUE_FLAGS[arg]) {
      options[VALUE_FLAGS[arg]].push(takeValue(argv, index));
      index += 1;
    } else throw new UsageError(`未知参数:${arg}`);
  }
  return options;
}

function isScannable(file, maps) {
  const extension = path.extname(file).toLowerCase();
  return TEXT_EXTENSIONS.includes(extension) || (maps && extension === MAP_EXTENSION);
}

/** 递归列出目录下要扫描的文本文件(排序,不跟符号链接)。 */
export function listFiles(dir, maps = false) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(full, maps));
    else if (entry.isFile() && isScannable(entry.name, maps)) files.push(full);
  }
  return files.sort();
}

function assertDirectory(dir, root) {
  let stat;
  try {
    stat = statSync(root);
  } catch {
    throw new UsageError(`目录不存在:${dir}(先用演示模式关闭的配置跑 next build)`);
  }
  if (!stat.isDirectory()) throw new UsageError(`不是目录:${dir}`);
}

/** 扫描目录:返回 { scanned, hits: [{ file, markers }] }。 */
export function scanDirs({ dirs, markers, maps }, cwd = process.cwd()) {
  let scanned = 0;
  const hits = [];
  for (const dir of dirs) {
    const root = path.resolve(cwd, dir);
    assertDirectory(dir, root);
    for (const file of listFiles(root, maps)) {
      scanned += 1;
      const text = readFileSync(file, "utf8");
      const found = markers.filter((marker) => text.includes(marker));
      if (found.length > 0) hits.push({ file: path.relative(cwd, file).split(path.sep).join("/"), markers: found });
    }
  }
  return { scanned, hits };
}

/** 正对照:每个 expectIn 目录里都必须搜得到全部标记;返回 [{ dir, missing }](空数组 = 门禁有效)。 */
export function checkControls({ expectIn, markers, maps }, cwd = process.cwd()) {
  const failures = [];
  for (const dir of expectIn) {
    const { hits } = scanDirs({ dirs: [dir], markers, maps }, cwd);
    const found = new Set(hits.flatMap((hit) => hit.markers));
    const missing = markers.filter((marker) => !found.has(marker));
    if (missing.length > 0) failures.push({ dir, missing });
  }
  return failures;
}

/** 命中报告(中文,最多列 MAX_LISTED 行)。 */
export function formatHits(hits) {
  const lines = [`正式包里发现演示夹具标记(${hits.length} 个文件),演示代码没有被摇掉:`];
  for (const { file, markers } of hits.slice(0, MAX_LISTED)) lines.push(`  ${file}  [${markers.join(", ")}]`);
  if (hits.length > MAX_LISTED) lines.push(`  … 另有 ${hits.length - MAX_LISTED} 个文件未列出`);
  lines.push('排查:对着这些 chunk 找演示目录的动态导入;动态导入必须就地写 `process.env.NEXT_PUBLIC_DEMO_MODE === "true" ? () => import(…) : null`(lint 规则 easy-ui/demo-import-guard)。');
  return lines;
}

/** CLI 主流程,返回退出码。 */
export function main(argv, cwd = process.cwd()) {
  const options = parseArgs(argv);
  if (options.help) {
    console.log(HELP);
    return 0;
  }
  const dirs = options.dirs.length > 0 ? options.dirs : [DEFAULT_DIR];
  const markers = options.markers.length > 0 ? options.markers : [DEFAULT_MARKER];
  const [failure] = checkControls({ expectIn: options.expectIn, markers, maps: options.maps }, cwd);
  if (failure) {
    throw new UsageError(
      `门禁无效:演示构建里也找不到标记 ${failure.missing.join(", ")}(${failure.dir});确认 --expect-in 指向 NEXT_PUBLIC_DEMO_MODE=true 的构建产物,且演示服务已进入客户端包`,
    );
  }
  const { scanned, hits } = scanDirs({ dirs, markers, maps: options.maps }, cwd);
  if (scanned === 0) throw new UsageError(`${dirs.join(", ")} 里没有可扫描的文本文件;确认已经 next build,且目录是客户端产物`);
  if (hits.length > 0) {
    console.error(formatHits(hits).join("\n"));
    return 1;
  }
  console.log(`正式包干净:扫描 ${scanned} 个文件,未发现演示夹具标记。`);
  return 0;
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
    console.error(error.message);
    process.exitCode = 2;
  }
}
