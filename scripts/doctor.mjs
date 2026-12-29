#!/usr/bin/env node
// 宿主接入自检 CLI(`easyui-doctor`)。
//
// 静态读宿主 frontend 的文件,核对 docs/DISTRIBUTION.md 的接入项:pnpm 豁免与 packageManager、
// vendor tgz 依赖、Tailwind @source、layers.css 顺序、vitest inline、Dockerfile 的 COPY vendor、
// transpilePackages,以及 submodule 残留;另有不拦门禁的警告(旧补丁、smells 接线等)。
//
// 用法:
//   easyui-doctor                          # 在 frontend/ 或仓库根执行
//   easyui-doctor --cwd frontend --app web
//   easyui-doctor --json
//   easyui-doctor --suggest                # 另外提示可换成库自带能力的宿主代码(只给警告)
//   easyui-doctor --rules                  # 打印随包发布的 UI-RULES.md 的绝对路径(CLAUDE.md / AGENTS.md 引用用)
// 退出码:0 通过(可带警告);1 有失败项;2 参数错误或找不到 frontend 根。
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { HELP, UsageError, formatReport, parseArgs, resolveFrontendRoot, runDoctor, scopedFs, toJson } from "./doctor-core.mjs";

/** 真实磁盘上的 FsLike(路径可以是绝对路径,也可以相对 base)。 */
export function createNodeFs(base = "/") {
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
        return readdirSync(abs(dir)).map((name) => (isDirectory(path.join(abs(dir), name)) ? `${name}/` : name));
      } catch {
        return [];
      }
    },
  };
}

function isDirectory(target) {
  try {
    return statSync(target).isDirectory();
  } catch {
    return false;
  }
}

/** 随包发布的界面编写规则文件(包根的 UI-RULES.md)。 */
export const UI_RULES_PATH = fileURLToPath(new URL("../UI-RULES.md", import.meta.url));

/** --help / --rules 只打印、不做检查,返回退出码;都不是返回 null。 */
function printInformational(options, write) {
  if (options.help) write(HELP.trimEnd());
  else if (options.rules) write(UI_RULES_PATH);
  else return null;
  return 0;
}

/** CLI 主流程,返回退出码;写 stdout 的内容由 `write` 注入以便测试。 */
export function main(argv, { cwd = process.cwd(), write = (text) => console.log(text), fs = createNodeFs() } = {}) {
  const options = parseArgs(argv, cwd);
  const informational = printInformational(options, write);
  if (informational !== null) return informational;
  const root = resolveFrontendRoot(options.cwd, fs);
  if (root === null) {
    throw new UsageError(`${path.resolve(options.cwd)} 附近找不到 EasyUI 宿主前端(需要含 pnpm-workspace.yaml 的目录,可用 --cwd 指定)。`);
  }
  const report = runDoctor({ fs: scopedFs(fs, root), app: options.app, suggest: options.suggest });
  write(options.json ? JSON.stringify(toJson({ report, root }), null, 2) : formatReport({ report, root }));
  return report.ok ? 0 : 1;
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
