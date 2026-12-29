// easyui-doctor 的补充检查:submodule 残留(失败级),以及不拦门禁的建议项(警告级)——
// happy-dom 旧补丁、vitest esbuild.jsx、测试里指向旧路径的 vi.mock。
import { dockerDirs, findDockerfiles } from "./doctor-docker.mjs";
import {
  arrayValue,
  failed,
  joinPath,
  lineOf,
  listFileNames,
  passed,
  readText,
  skipped,
  stripHashComments,
  stripJsComments,
  walkFiles,
  warned,
} from "./doctor-util.mjs";
import { findVitestConfig } from "./doctor-vitest.mjs";
import { describeShellMockSeams } from "./shell-mock-seams.mjs";

const MAX_LISTED = 8;
const NEXT_CONFIG = /^next\.config\.[cm]?[jt]s$/;
const TSCONFIG = /^tsconfig[\w.-]*\.json$/;

/** 残留扫描的规则;kinds 限定在哪类文件里找。 */
const LEGACY_RULES = [
  { label: "packages/easy-enterprise", re: /packages\/easy-enterprise/g, kinds: ["package", "workspace", "lock", "docker", "code", "tsconfig"] },
  { label: "link: 指向 easy-enterprise", re: /link:[^\s'"]*easy-enterprise/g, kinds: ["lock"] },
  { label: "ui:test 脚本", re: /"ui:test"/g, kinds: ["package"] },
  { label: ".pnpm 嵌套 store 路径", re: /\.pnpm[^\n]*easy-enterprise|easy-enterprise[^\n]*\.pnpm/g, kinds: ["docker", "code"] },
  { label: "@easy-ui 路径别名", re: /@easy-ui\b/g, kinds: ["tsconfig"] },
];

function cleaned(kind, text) {
  if (kind === "lock" || kind === "package") return text;
  if (kind === "docker" || kind === "workspace") return stripHashComments(text, { trailing: kind === "workspace" });
  return stripJsComments(text);
}

/** 锁文件只保留所选应用的 importer 块(其余行清空,行号不变);没有 importers 段则原样返回。 */
function importerBlocks(text, dirs) {
  const lines = text.split("\n");
  if (!lines.includes("importers:")) return text;
  let inImporters = false;
  let keep = false;
  return lines
    .map((line) => {
      if (/^\S/.test(line)) inImporters = line === "importers:";
      else if (inImporters) {
        const header = /^ {2}(?! )(['"]?)(.+?)\1:\s*$/.exec(line);
        if (header) keep = dirs.includes(header[2] ?? "");
        return keep ? line : "";
      }
      return "";
    })
    .join("\n");
}

/** 要扫描的 [文件, 类别]:frontend 根的锁文件 / workspace / 根包 + 每个应用的配置 + Dockerfile。 */
function legacyTargets({ fs, apps, skipRootPackage }) {
  const targets = [
    ["pnpm-workspace.yaml", "workspace"],
    ["pnpm-lock.yaml", "lock"],
  ];
  if (!skipRootPackage) targets.unshift(["package.json", "package"]);
  for (const app of apps) {
    targets.push([joinPath(app.dir, "package.json"), "package"]);
    for (const name of listFileNames(fs, app.dir)) {
      if (TSCONFIG.test(name)) targets.push([joinPath(app.dir, name), "tsconfig"]);
      if (NEXT_CONFIG.test(name) || /^vitest\.config\./.test(name)) targets.push([joinPath(app.dir, name), "code"]);
    }
  }
  for (const file of dockerDirs(apps).flatMap((dir) => findDockerfiles(fs, dir))) targets.push([file, "docker"]);
  const seen = new Set();
  return targets.filter(([file]) => !seen.has(file) && seen.add(file));
}

function scanFile({ fs, file, kind, lockDirs }) {
  const raw = readText(fs, file);
  if (raw === null) return [];
  const text = kind === "lock" && lockDirs ? importerBlocks(raw, lockDirs) : cleaned(kind, raw);
  const hits = [];
  for (const rule of LEGACY_RULES.filter((entry) => entry.kinds.includes(kind))) {
    for (const match of text.matchAll(rule.re)) hits.push(`${file}:${lineOf(text, match.index)} ${rule.label}`);
  }
  return hits;
}

/**
 * 迁移完成后,submodule 时代的路径与脚本应当全部清掉(docs/DISTRIBUTION.md「搜索清单」)。
 * 指定了 --app(scoped)时,锁文件只看所选应用的 importer 块;根包是另一个应用时不扫根 package.json。
 */
export function checkLegacyRefs({ fs, apps, scoped = false, skipRootPackage = false }) {
  const id = "legacy-submodule-refs";
  const lockDirs = scoped ? apps.map((app) => app.dir) : null;
  const hits = [...new Set(legacyTargets({ fs, apps, skipRootPackage }).flatMap(([file, kind]) => scanFile({ fs, file, kind, lockDirs })))];
  if (hits.length === 0) return passed(id, "", "没有 submodule 残留");
  const shown = hits.slice(0, MAX_LISTED).join(";");
  const detail = hits.length > MAX_LISTED ? `${shown};等 ${hits.length} 处` : shown;
  return failed(id, "", detail, "按 docs/DISTRIBUTION.md「搜索清单」清理:删除指向 packages/easy-enterprise 的路径 / alias / COPY,以及根脚本 ui:test;CI 里整库 submodules: recursive 也要去掉。");
}

// ---------- 警告级 ----------

const PATCH_MARK = /patchedCancel|prototype\.cancel\s*=/;

function setupFilesOf(code) {
  const inner = arrayValue(code, "setupFiles") ?? "";
  return [...inner.matchAll(/["'`]([^"'`]+)["'`]/g)].map((match) => match[1] ?? "");
}

/** 旧版要求宿主给 happy-dom 打 Animation.cancel 补丁;0.7.0 起库内处理,宿主的补丁可以删。 */
export function checkAnimationPatch({ fs, app }) {
  const id = "happy-dom-cancel-patch";
  const config = findVitestConfig(fs, app);
  if (config === null) return skipped(id, app.dir, "没有 vitest 配置");
  const files = setupFilesOf(stripJsComments(config.text)).map((name) => joinPath(app.dir, name));
  const patched = files.find((file) => PATCH_MARK.test(stripJsComments(readText(fs, file) ?? "")));
  if (patched === undefined) return passed(id, config.file, "没有 Animation.cancel 补丁");
  return warned(id, patched, "还留着 happy-dom Animation.cancel 补丁,库已内置,可删除", `删除 ${patched} 里的补丁(整个文件只有它时一并删掉),并去掉 vitest.config 的 setupFiles 对应项。`);
}

/** vitest 保留 esbuild.jsx: "automatic"(EasyUI 组件是 TSX)。 */
export function checkVitestJsx({ fs, app }) {
  const id = "vitest-esbuild-jsx";
  const config = findVitestConfig(fs, app);
  if (config === null) return skipped(id, app.dir, "没有 vitest 配置");
  if (/\bjsx\s*:\s*["']automatic["']/.test(stripJsComments(config.text))) return passed(id, config.file, 'esbuild.jsx 是 "automatic"');
  return warned(id, config.file, '缺少 esbuild.jsx: "automatic"', 'vitest.config 保留 esbuild: { jsx: "automatic" }。');
}

const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
// 名单与 easyui-check-test-lint 的 deep-import 同源(shell-mock-seams.mjs),两边不会给出相反的建议。
const LEGACY_MOCK_FIX =
  `改用公共入口(@easy-enterprise/ui/shell 等)。只有 shell 接缝 ${describeShellMockSeams()} 可以按安装后的源文件 mock,` +
  '如 vi.mock("../node_modules/@easy-enterprise/ui/src/shell/Sidebar", …);其余深引会被 easyui-check-test-lint 判为 deep-import。';

/** 测试里的 vi.mock / 路径还指着旧的 packages/easy-enterprise。 */
export function checkLegacyMocks({ fs, app }) {
  const id = "legacy-test-mocks";
  const exclude = app.dir === "." ? ["apps"] : [];
  const hits = walkFiles(fs, app.dir, exclude)
    .filter((file) => TEST_FILE.test(file))
    .filter((file) => (readText(fs, file) ?? "").includes("packages/easy-enterprise"));
  if (hits.length === 0) return passed(id, app.dir, "测试里没有指向旧路径的 mock");
  const shown = hits.slice(0, MAX_LISTED).join("、");
  const detail = hits.length > MAX_LISTED ? `${shown} 等 ${hits.length} 个` : shown;
  return warned(id, app.dir, `${detail} 仍引用 packages/easy-enterprise`, LEGACY_MOCK_FIX);
}
