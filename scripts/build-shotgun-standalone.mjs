#!/usr/bin/env node
// 把霰弹门禁独立版(scripts/shotgun-standalone.mjs 及其依赖)打成一个自包含文件 dist-tools/shotgun-check.mjs。
//
//   node scripts/build-shotgun-standalone.mjs            写 dist-tools/shotgun-check.mjs
//   node scripts/build-shotgun-standalone.mjs --check    只比对:已提交的产物与现编的不一致就退出 1
//   node scripts/build-shotgun-standalone.mjs --out <文件>
//
// 产物只 import node 内置模块(typescript 由运行时从宿主 cwd 解析),头部写明 EasyUI 版本与正文 sha256:
//   // shotgun-check.mjs (EasyUI 霰弹门禁独立版)
//   // easyui-version: 0.101.0
//   // body-sha256: <正文的 sha256>
//   // …
//   // ==== body ====
//   <正文>
// 宿主测试验证「文件没被手改」只要三行,见 docs/GATES.md。打包确定:同一份源码 + 同一版 esbuild 产出逐字节相同。
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_OUT = "dist-tools/shotgun-check.mjs";
export const HEADER_FIRST_LINE = "// shotgun-check.mjs (EasyUI 霰弹门禁独立版)";
export const BODY_MARKER = "// ==== body ====";

/** 独立版不需要 smells-core(它在顶层 import typescript);shotgun-smells.mjs 只在没用到的函数里引用它,这里换成空桩。 */
const stubSmellsCore = {
  name: "stub-smells-core",
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /(?:^|\/)smells-core\.mjs$/ }, () => ({ path: "smells-core-stub", namespace: "stub" }));
    pluginBuild.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
      contents: 'export const fileThreshold = () => { throw new Error("独立版不使用 fileThreshold"); };',
      loader: "js",
    }));
  },
};

const IMPORT_SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g;

/** 正文里所有 import / 动态 import 的模块名;出现非 node: 内置模块、或 require(,就是打包出了问题。 */
export function foreignImports(body) {
  const foreign = [...body.matchAll(IMPORT_SPECIFIER)].map((match) => match[1]).filter((spec) => !spec.startsWith("node:"));
  if (/\brequire\s*\(/.test(body)) foreign.push("require(...)");
  return [...new Set(foreign)];
}

export function bodySha256(body) {
  return createHash("sha256").update(body).digest("hex");
}

export function buildHeader({ version, sha256 }) {
  return [
    HEADER_FIRST_LINE,
    `// easyui-version: ${version}`,
    `// body-sha256: ${sha256}`,
    "// 本文件由 EasyUI 的 scripts/build-shotgun-standalone.mjs 生成,请勿手改;升级时用 EasyUI 的 scripts/vendor-shotgun.sh 覆盖。",
    "// 只依赖 node 内置模块;typescript 取运行目录(cwd)里宿主自己的。口径见 EasyUI docs/GATES.md「霰弹门禁」。",
    BODY_MARKER,
    "",
  ].join("\n");
}

/** 读头部:-> { version, sha256, body } 或 null(不是本工具产出的文件)。 */
export function parseBundle(text) {
  if (!text.startsWith(`${HEADER_FIRST_LINE}\n`)) return null;
  const cut = text.indexOf(`\n${BODY_MARKER}\n`);
  if (cut === -1) return null;
  const head = text.slice(0, cut);
  const body = text.slice(cut + BODY_MARKER.length + 2);
  return {
    version: /^\/\/ easyui-version: (.+)$/m.exec(head)?.[1] ?? null,
    sha256: /^\/\/ body-sha256: ([0-9a-f]{64})$/m.exec(head)?.[1] ?? null,
    body,
  };
}

/** 头部 sha 与正文是否一致。 */
export function bundleIsIntact(text) {
  const parsed = parseBundle(text);
  return Boolean(parsed && parsed.sha256 === bodySha256(parsed.body));
}

/** 现编一份。-> { text, version, sha256, bytes } */
export async function buildShotgunBundle({ root = ROOT } = {}) {
  const result = await build({
    entryPoints: [path.join(root, "scripts/shotgun-standalone.mjs")],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    target: "node20",
    charset: "utf8",
    legalComments: "none",
    logLevel: "silent",
    plugins: [stubSmellsCore],
  });
  const body = result.outputFiles[0].text.replace(/^#!.*\n/, "");
  const foreign = foreignImports(body);
  if (foreign.length > 0) throw new Error(`打包产物里有非 node 内置模块的依赖:${foreign.join("、")}`);
  const version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
  const sha256 = bodySha256(body);
  const text = buildHeader({ version, sha256 }) + body;
  return { text, version, sha256, bytes: Buffer.byteLength(text) };
}

function parseCli(argv) {
  const options = { out: DEFAULT_OUT, check: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--check") options.check = true;
    else if (argv[i] === "--out" && argv[i + 1]) options.out = argv[(i += 1)];
    else throw new Error(`无法识别的参数 ${argv[i]};用法见 scripts/build-shotgun-standalone.mjs 顶部注释。`);
  }
  return options;
}

async function main(argv) {
  const options = parseCli(argv);
  const target = path.resolve(ROOT, options.out);
  const built = await buildShotgunBundle();
  if (options.check) {
    const current = existsSync(target) ? readFileSync(target, "utf8") : null;
    if (current === built.text) {
      console.log(`${options.out} 与源码一致(EasyUI ${built.version},sha256 ${built.sha256.slice(0, 12)})。`);
      return 0;
    }
    console.error(`${options.out} 已过期或缺失:霰弹门禁源码变了,请跑 pnpm build:shotgun 重新生成并一起提交。`);
    return 1;
  }
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, built.text);
  console.log(`${options.out}:EasyUI ${built.version},${built.bytes} 字节,body sha256 ${built.sha256}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error?.message ?? String(error));
    process.exitCode = 2;
  }
}
