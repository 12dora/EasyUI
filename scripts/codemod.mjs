#!/usr/bin/env node
// 宿主升级用的机械改写 CLI(`easyui-codemod`)。默认只预览(unified diff),`--write` 才写文件。
//
// 用法:
//   easyui-codemod --list
//   easyui-codemod test-id-props --cwd frontend --app web               # 预览
//   easyui-codemod test-id-props --cwd frontend --app web --write       # 写入
//   easyui-codemod form-span --json
//   easyui-codemod form-span --cwd frontend                         # 0.44.0 升级(span 档位 → 列数,xs / sm / md 删除、lg → span={2},其余标 [待办])
//   easyui-codemod form-grid --cwd frontend                         # 0.34.0 升级(FormGrid / FormLayout 删 columns / pack,其余标 [待办])
// 退出码:0 完成(含无改动);2 参数错误、转换名未知或找不到 frontend 根。
// 与 easyui-doctor 分开:doctor 永远只读,这里是唯一会改宿主源码的入口,且必须显式 --write。
import { realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { resolveFrontendRoot, scopedFs } from "./doctor-core.mjs";
import { createNodeFs } from "./doctor.mjs";
import { HELP, UsageError, findTransform, formatResult, listTransforms, parseArgs, runCodemod, toJson } from "./codemod-core.mjs";

async function loadTypeScript() {
  try {
    const mod = await import("typescript");
    return mod.default ?? mod;
  } catch {
    throw new UsageError("找不到 typescript(codemod 只用它做语法解析):在宿主 frontend 里安装 typescript 后重试。");
  }
}

function listOutput(options, write) {
  const items = listTransforms();
  write(options.json ? JSON.stringify(items, null, 2) : items.map((item) => `${item.name}  ${item.summary}`).join("\n"));
  return 0;
}

/** 解析参数后要执行的转换与 frontend 根;缺转换名 / 未知转换 / 找不到根抛 UsageError。 */
function resolveTarget(options, fs) {
  if (options.name === null) throw new UsageError("缺少转换名(easyui-codemod --list 查看可用的转换)。");
  const transform = findTransform(options.name);
  const root = resolveFrontendRoot(options.cwd, fs);
  if (root === null) {
    throw new UsageError(`${path.resolve(options.cwd)} 附近找不到 EasyUI 宿主前端(需要含 pnpm-workspace.yaml 的目录,可用 --cwd 指定)。`);
  }
  return { transform, root };
}

/** CLI 主流程,返回退出码;输出与文件写入由参数注入以便测试。 */
export async function main(argv, { cwd = process.cwd(), write = (text) => console.log(text), fs = createNodeFs(), writeFile, loadTs = loadTypeScript } = {}) {
  const options = parseArgs(argv, cwd);
  if (options.help) {
    write(HELP.trimEnd());
    return 0;
  }
  if (options.list) return listOutput(options, write);
  const { transform, root } = resolveTarget(options, fs);
  const ts = await loadTs();
  const writer = writeFile ?? ((rel, content) => writeFileSync(path.join(root, rel), content));
  const result = runCodemod({ fs: scopedFs(fs, root), app: options.app, transform, ts, write: options.write, writeFile: writer });
  write(options.json ? JSON.stringify(toJson(result, root), null, 2) : formatResult(result, root));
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
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof UsageError ? error.message : (error?.stack ?? String(error)));
    process.exitCode = 2;
  }
}
