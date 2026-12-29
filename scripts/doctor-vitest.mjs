// easyui-doctor 的 vitest 检查:test.server.deps.inline 必须把 @easy-enterprise/ui 交给 vite 转译(失败级);
// 建议用 `@easy-enterprise/ui/vitest` 预设(警告级),预设自带 inline。
// 配置是 TS 源码,只做静态读取:字符串字面量与正则字面量都认,读不出来(变量、展开、简写)时给「无法静态判断」警告而不是失败。
import {
  PACKAGE_NAME,
  arrayValue,
  failed,
  firstExisting,
  hasStringLiteral,
  joinPath,
  passed,
  readJson,
  skipped,
  stripJsComments,
  warned,
} from "./doctor-util.mjs";

const VITEST_CONFIGS = ["vitest.config.ts", "vitest.config.mts", "vitest.config.js", "vitest.config.mjs", "vitest.config.cts"];
const VITE_CONFIGS = VITEST_CONFIGS.map((name) => name.replace(/^vitest/, "vite"));
const STRING_LITERAL = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g;
const REGEX_LITERAL = /\/((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+)\/([a-z]*)/g;
/** vite 匹配 inline 的是解析后的模块 id,这里用安装后的包路径来试正则。 */
const MODULE_ID = `/node_modules/${PACKAGE_NAME}/src/index.ts`;

const INLINE_FIX = `vitest.config 的 test.server.deps.inline 必须包含 "${PACKAGE_NAME}"(或匹配它的正则;tgz 是 TS 源码,不 inline 则 Node 加载 .tsx 失败);保留 esbuild: { jsx: "automatic" },删掉指向 packages/easy-enterprise 的 alias。`;

const PRESET_ENTRY = `${PACKAGE_NAME}/vitest`;
const PRESET_NAME = "easyUiVitestPreset";
const PRESET_FIX = `vitest.config 改成 mergeConfig(${PRESET_NAME}({ root: import.meta.dirname }), defineConfig({ … }))(从 "${PRESET_ENTRY}" 引入,vitest 4 需 ≥ 4.1.12),并删掉自己写的 server.deps.inline。`;

/** vite.config 里带 vitest 配置的标志:`test: {` 块,或从 vitest 引入(`vitest/config` 的 defineConfig)。 */
const VITEST_IN_VITE_CONFIG = /\btest\s*:\s*\{|from\s*["']vitest(?:\/config)?["']/;

/** vitest 配置文件:先找 vitest.config.*,没有时退到带 vitest 配置的 vite.config.*(dev / build / 测试共用一份);找不到返回 null。 */
export function findVitestConfig(fs, app) {
  const own = firstExisting(
    fs,
    VITEST_CONFIGS.map((name) => joinPath(app.dir, name)),
  );
  if (own !== null) return own;
  const shared = firstExisting(
    fs,
    VITE_CONFIGS.map((name) => joinPath(app.dir, name)),
  );
  return shared !== null && VITEST_IN_VITE_CONFIG.test(stripJsComments(shared.text)) ? shared : null;
}

function usesVitest(fs, app) {
  const json = readJson(fs, joinPath(app.dir, "package.json"));
  const scripts = Object.values(json?.scripts ?? {}).join(" ");
  return Boolean(json?.devDependencies?.vitest ?? json?.dependencies?.vitest) || /\bvitest\b/.test(scripts);
}

function regexMatchesPackage(source, flags) {
  try {
    const pattern = new RegExp(source, flags);
    return pattern.test(PACKAGE_NAME) || pattern.test(MODULE_ID);
  } catch {
    return false;
  }
}

/** 数组内部文本:yes 有匹配的字符串 / 正则;unknown 里面有读不出的项(标识符、展开);no 都读得出但没有。 */
function arrayVerdict(inner) {
  if (hasStringLiteral(inner, PACKAGE_NAME)) return "yes";
  const noStrings = inner.replace(STRING_LITERAL, '""');
  const regexes = [...noStrings.matchAll(REGEX_LITERAL)];
  if (regexes.some((match) => regexMatchesPackage(match[1] ?? "", match[2] ?? ""))) return "yes";
  const rest = noStrings.replace(REGEX_LITERAL, "");
  return /\.\.\.|[A-Za-z_$]/.test(rest) ? "unknown" : "no";
}

/** 整份配置:yes / no / unknown / missing(根本没有 inline)。 */
function inlineVerdict(code) {
  if (/\binline\s*:\s*true\b/.test(code)) return "yes";
  const inner = arrayValue(code, "inline");
  if (inner !== null) return arrayVerdict(inner);
  const dynamic = /\binline\s*:\s*(?!true\b|false\b)[\w$.(]/.test(code) || /[{,]\s*inline\s*[,}]/.test(code);
  return dynamic ? "unknown" : "missing";
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const IMPORT_STATEMENT = /import\s*[^;]*?from\s*["'][^"']+["']/g;

/** 预设在配置里的调用写法(正则源码):具名导入(逐条看,可拆成多条;含 as 改名)取本地名,命名空间导入取 `ns.easyUiVitestPreset`;没引入返回 null。 */
function presetCallee(code) {
  const from = String.raw`\s*from\s*["']${escapeRegExp(PRESET_ENTRY)}["']`;
  const binding = new RegExp(String.raw`\b${PRESET_NAME}\b(?:\s+as\s+([\w$]+))?`);
  for (const named of code.matchAll(new RegExp(String.raw`import\s*\{([^}]*)\}${from}`, "g"))) {
    const local = binding.exec(named[1] ?? "");
    if (local) return escapeRegExp(local[1] ?? PRESET_NAME);
  }
  const namespace = new RegExp(String.raw`import\s*\*\s*as\s+([\w$]+)${from}`).exec(code);
  return namespace ? String.raw`${escapeRegExp(namespace[1] ?? "")}\s*\.\s*${PRESET_NAME}` : null;
}

/** 配置(已去注释)是否从 `@easy-enterprise/ui/vitest` 引入预设并调用。 */
export function usesVitestPreset(code) {
  const callee = presetCallee(code);
  return callee !== null && new RegExp(String.raw`(?<![\w$.])${callee}\s*\(`).test(code.replace(IMPORT_STATEMENT, ""));
}

/** vitest 必须把 @easy-enterprise/ui inline 给 vite 转译。 */
export function checkVitestInline({ fs, app }) {
  const id = "vitest-inline";
  const config = findVitestConfig(fs, app);
  if (config === null) {
    if (!usesVitest(fs, app)) return skipped(id, app.dir, "应用没有 vitest");
    return failed(id, app.dir, "用到了 vitest 但没有 vitest.config(vite.config 里也没有 test 配置)", INLINE_FIX);
  }
  const code = stripJsComments(config.text);
  if (usesVitestPreset(code)) return passed(id, config.file, `${PRESET_ENTRY} 预设提供 server.deps.inline`);
  const verdict = inlineVerdict(code);
  if (verdict === "yes") return passed(id, config.file, `server.deps.inline 覆盖 ${PACKAGE_NAME}`);
  if (verdict === "unknown") return warned(id, config.file, "无法静态判断 server.deps.inline 是否覆盖本包", INLINE_FIX);
  const detail = verdict === "missing" ? "缺少 test.server.deps.inline" : `server.deps.inline 里没有 ${PACKAGE_NAME}`;
  return failed(id, config.file, detail, INLINE_FIX);
}

/** 建议用 `@easy-enterprise/ui/vitest` 预设:inline 本包并整组预打包 antd 技术栈(测试收集更快)。 */
export function checkVitestPreset({ fs, app }) {
  const id = "vitest-preset";
  const config = findVitestConfig(fs, app);
  if (config === null) return skipped(id, app.dir, "没有 vitest 配置");
  if (usesVitestPreset(stripJsComments(config.text))) return passed(id, config.file, `使用 ${PRESET_ENTRY} 预设`);
  return warned(id, config.file, `没有使用 ${PRESET_ENTRY} 预设(antd 每个测试文件重新加载)`, PRESET_FIX);
}
