// `@easy-enterprise/ui/vitest`:宿主 vitest 配置片段——inline 本包,并把 antd 技术栈按 ESM 构建一次性预打包。
//
// 为什么:宿主每个测试文件都要重新加载 antd(antd 解析到 CJS 的 lib/,单文件收集约 1.1 s,预打包后约 0.3 s)。
// 直接预打包会坏:vitest 把 SSR 解析的 mainFields 置空,antd / @rc-component/form / @ant-design/cssinjs 落到 CJS lib/,
// 预打包产物只有 default 导出,vite 把 `import { FieldContext }` 改写成 default["FieldContext"],vite-node 又解一层 default,
// 拿到 undefined。这里把它们别名到 es/ 入口(经 antd 自己的依赖图解析,与 antd 的 es/ 引用同一批文件),整组一起预打包,
// 产物带具名导出、不再互操作,antd 与 EasyUI 共用同一份 rc-form / cssinjs / dayjs / react-dom。
//
// 用法(vitest.config.ts,或 dev / build / vitest 共用的 vite.config.ts):
//   import { defineConfig, mergeConfig } from "vitest/config";
//   import { easyUiVitestPreset } from "@easy-enterprise/ui/vitest";
//   export default mergeConfig(easyUiVitestPreset({ root: import.meta.dirname }), defineConfig({ … }));
// 片段只写 test.*(别名放 test.alias,由 vitest 自己并进 resolve.alias),不在 vitest 下(process.env.VITEST 未设)时返回 {}:
// vite dev / vite build 不受影响,构建环境不装 vitest 也能加载配置。
//
// 规则:
// - 不要把 EasyUI 本身放进预打包:子路径 vi.mock 要能拦到 EasyUI 包内的引用,本包只能 inline。
// - 宿主测试 vi.mock 的包(next/*、@gorules/* 等)不要放进 extraPrebundle:预打包产物绕过 mock 工厂。
// - antd 与 EasyUI 都引入的运行时包必须都在预打包集合里,否则同一个包出现两份实例(主题、语言包、表单上下文失效)。
//   宿主自己引入的 dayjs 语言包 / 插件、antd 其它语言包可以经 extraPrebundle 追加(别名已覆盖 antd/locale/*、dayjs/locale/*、dayjs/plugin/*)。
// - vitest 3 用 deps.optimizer.web,vitest 4 用 deps.optimizer.client;vitest 4 需要 ≥ 4.1.12(4.1.8 起 vi.mock + importOriginal
//   EasyUI 子路径在客户端预打包下报 "Cannot find module …index.ts&v=…",4.1.12 修复)。
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_NAME = "@easy-enterprise/ui";
/** vitest 4 的最低版本(更早的 4.x 有 mocker 与客户端预打包的冲突)。 */
export const MIN_VITEST_4 = "4.1.12";

/** 整组预打包的说明符:antd 与 EasyUI 运行时共同引入的包,外加 react-dom。react 由 vitest 自己排除在预打包外。 */
export const PREBUNDLE = Object.freeze([
  "antd",
  "antd/locale/zh_CN",
  "antd/locale/en_US",
  "@ant-design/cssinjs",
  "@rc-component/form",
  "dayjs",
  "dayjs/locale/zh-cn",
  "dayjs/locale/zh",
  "react-dom",
  "react-dom/client",
]);

const ESBUILD_OPTIONS = { mainFields: ["module", "main"], conditions: ["module", "import", "default"] };

function fail(message) {
  return new Error(`${PACKAGE_NAME}/vitest:${message}`);
}

function toDir(root) {
  if (root instanceof URL) return fileURLToPath(root);
  return typeof root === "string" && root.startsWith("file:") ? fileURLToPath(root) : path.resolve(root);
}

/** 从 dir 向上按 Node 的目录规则找 node_modules/<name>/package.json(取真实路径;不经 exports,vitest 3 等包没有导出它);找不到返回 null。 */
function findPackageJson(dir, name) {
  for (let current = dir; ; current = path.dirname(current)) {
    const candidate = path.join(current, "node_modules", name, "package.json");
    if (existsSync(candidate)) return realpathSync(candidate);
    if (path.dirname(current) === current) return null;
  }
}

/** 宿主装的 vitest 版本号;没装返回 null。 */
function vitestVersionOf(root) {
  const file = findPackageJson(toDir(root), "vitest");
  return file === null ? null : String(JSON.parse(readFileSync(file, "utf8")).version);
}

function parseVersion(version) {
  return version.split(/[.+-]/).slice(0, 3).map((part) => Number.parseInt(part, 10) || 0);
}

function lessThan(version, floor) {
  const [a, b] = [parseVersion(version), parseVersion(floor)];
  for (let index = 0; index < 3; index += 1) if (a[index] !== b[index]) return a[index] < b[index];
  return false;
}

/** vitest 版本 → 预打包配置的键:3.x 为 web,4.x 为 client;不支持的版本抛错。 */
export function optimizerKeyFor(version) {
  const major = parseVersion(version)[0];
  if (major < 3) throw fail(`需要 vitest ≥ 3,当前 ${version}。`);
  if (major === 3) return "web";
  if (lessThan(version, MIN_VITEST_4)) throw fail(`vitest 4 需要 ≥ ${MIN_VITEST_4},当前 ${version}(更早的 4.x 里 vi.mock 子路径会报找不到模块)。`);
  return "client";
}

function packageDir(fromDir, name) {
  const file = findPackageJson(fromDir, name);
  if (file === null) throw fail(`从 ${fromDir} 解析不到 ${name},先安装依赖(pnpm install)。`);
  return path.dirname(file);
}

function existing(file, name, antdDir) {
  if (!existsSync(file)) throw fail(`${name} 缺少 ${file}(按 antd 的依赖图解析:${antdDir})。`);
  return file;
}

/** 别名目标:antd 的 es/ 入口,以及从 antd 包目录解析出的 cssinjs / rc-form 的 es/ 入口与 dayjs。 */
function resolveAliases(root) {
  const dir = toDir(root);
  const antdDir = packageDir(dir, "antd");
  const esEntry = (name) => existing(path.join(packageDir(antdDir, name), "es/index.js"), name, antdDir);
  const dayjsDir = packageDir(antdDir, "dayjs");
  const dayjsMain = JSON.parse(readFileSync(path.join(dayjsDir, "package.json"), "utf8")).main ?? "index.js";
  const localeDir = path.join(antdDir, "es/locale");
  for (const name of ["zh_CN", "en_US"]) existing(path.join(localeDir, `${name}.js`), `antd/locale/${name}`, antdDir);
  for (const name of ["zh-cn", "zh"]) existing(path.join(dayjsDir, "locale", `${name}.js`), `dayjs/locale/${name}`, antdDir);
  return [
    { find: /^antd$/, replacement: existing(path.join(antdDir, "es/index.js"), "antd", antdDir) },
    { find: /^antd\/locale\/([A-Za-z_]+)(?:\.js)?$/, replacement: path.join(localeDir, "$1.js") },
    { find: /^@ant-design\/cssinjs$/, replacement: esEntry("@ant-design/cssinjs") },
    { find: /^@rc-component\/form$/, replacement: esEntry("@rc-component/form") },
    { find: /^dayjs$/, replacement: existing(path.join(dayjsDir, dayjsMain), "dayjs", antdDir) },
    { find: /^dayjs\/((?:locale|plugin)\/[\w-]+)(?:\.js)?$/, replacement: path.join(dayjsDir, "$1.js") },
  ];
}

function prebundleList(extra) {
  if (!Array.isArray(extra) || extra.some((name) => typeof name !== "string" || name === "")) throw fail("extraPrebundle 必须是包说明符字符串数组。");
  const own = extra.find((name) => name === PACKAGE_NAME || name.startsWith(`${PACKAGE_NAME}/`));
  if (own !== undefined) throw fail(`不能预打包 ${own}:本包必须 inline,子路径 vi.mock 才能拦到包内引用。`);
  return [...new Set([...PREBUNDLE, ...extra])];
}

/**
 * vitest 配置片段,交给 mergeConfig 与宿主配置合并;不在 vitest 下运行时返回 {}。
 * @param {{ root?: string | URL, extraPrebundle?: string[] }} [options] root 为应用目录(含 package.json),缺省 process.cwd()
 */
export function easyUiVitestPreset({ root = process.cwd(), extraPrebundle = [] } = {}) {
  if (!process.env.VITEST) return {};
  const version = vitestVersionOf(root);
  if (version === null) throw fail(`在 ${toDir(root)} 找不到 vitest。`);
  const key = optimizerKeyFor(version);
  const include = prebundleList(extraPrebundle);
  const alias = resolveAliases(root);
  const optimizer = () => ({ enabled: true, include: [...include], esbuildOptions: structuredClone(ESBUILD_OPTIONS) });
  return {
    test: {
      alias,
      server: { deps: { inline: [PACKAGE_NAME] } },
      deps: { optimizer: { [key]: optimizer(), ssr: optimizer() } },
    },
  };
}
