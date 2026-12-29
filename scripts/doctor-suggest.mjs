// `easyui-doctor --suggest`:扫描应用源码,提示「库已经自带」的宿主代码。只读、静态、不联网。
// 建议项一律是 warn(带 line / replacement),不影响退出码;缺 typescript 时整体降级为一条 skip。
// 检测用 TypeScript 语法解析(不建 program),各检测器按库版本启用(SearchInput 0.11+、next 适配 0.12+)。
import { createContext, loadTypescript } from "./doctor-suggest-ast.mjs";
import { FIELD_ID, SHELL_ID, detectAntdField, detectAntdShell } from "./doctor-suggest-antd-shell.mjs";
import { detectBadgeUsage } from "./doctor-suggest-badge.mjs";
import { detectCopiedComponent, detectCopiedHook, detectCopiedPlaywright, detectEasyFrameMocks } from "./doctor-suggest-copies.mjs";
import { detectCopiedLabelCatalog } from "./doctor-suggest-copies-catalog.mjs";
import { detectAsyncDataFork, detectCacheKey, detectLoaderSignal, detectShellFork } from "./doctor-suggest-data.mjs";
import { FORM_ENGINE_ID, detectHandForm } from "./doctor-suggest-form.mjs";
import { loadLibrary, versionAtLeast } from "./doctor-suggest-lib.mjs";
import { detectRootImport } from "./doctor-suggest-imports.mjs";
import { READABLE_SCALE_ID, detectReadableScale } from "./doctor-suggest-readable.mjs";
import { suggestUiRules } from "./doctor-suggest-rules.mjs";
import { LINK_EVENTS_ID, detectRouterLinkEvents } from "./doctor-suggest-router-link.mjs";
import { detectAdhocSpacing } from "./doctor-suggest-spacing.mjs";
import { detectTableCatalog } from "./doctor-suggest-table.mjs";
import { detectTestIdProps } from "./doctor-suggest-test-id.mjs";
import { SECONDARY_ID, STRETCH_ID, detectLinkButton, detectNextRouter, detectSearchInput, detectSecondaryVariant, detectShimmer, detectStretchedLayer } from "./doctor-suggest-ui.mjs";
import { item, joinPath, passed, readText, walkSourceFiles, warned } from "./doctor-util.mjs";

const SOURCE_FILE = /\.(?:ts|tsx|js|jsx|mts|cts|mjs|cjs)$/;

/** 检测器表;since 是库里存在对应能力的最低版本(未知版本视为够)。 */
const DETECTORS = [
  { id: "suggest-cache-key", run: detectCacheKey },
  { id: "suggest-loader-signal", run: detectLoaderSignal },
  { id: "suggest-link-button", run: detectLinkButton },
  { id: "suggest-shimmer", run: detectShimmer },
  { id: "suggest-async-data-fork", run: detectAsyncDataFork },
  { id: "suggest-shell-fork", run: detectShellFork },
  { id: "suggest-table-catalog", run: detectTableCatalog },
  { id: "suggest-search-input", run: detectSearchInput, since: [0, 11, 0] },
  { id: "suggest-next-router", run: detectNextRouter, since: [0, 12, 0] },
  { id: LINK_EVENTS_ID, run: detectRouterLinkEvents, since: [0, 15, 0] },
  { id: "suggest-root-import", run: detectRootImport, since: [0, 12, 0] },
  { id: "suggest-test-id-props", run: detectTestIdProps, since: [0, 12, 0] },
  { id: "suggest-badge-usage", run: detectBadgeUsage, since: [0, 13, 0] },
  { id: "suggest-adhoc-spacing", run: detectAdhocSpacing, since: [0, 13, 0] },
  { id: SHELL_ID, run: detectAntdShell, since: [0, 2, 0] },
  { id: FIELD_ID, run: detectAntdField, since: [0, 8, 0] },
  { id: FORM_ENGINE_ID, run: detectHandForm, since: [0, 17, 0] },
  { id: STRETCH_ID, run: detectStretchedLayer, since: [0, 16, 0] },
  { id: SECONDARY_ID, run: detectSecondaryVariant, since: [0, 17, 0] },
  // 抄来的库代码:是否有对应导出由已安装包的 api-surface.json / 源码决定,不按版本号关。
  { id: "suggest-copied-hook", run: detectCopiedHook },
  { id: "suggest-copied-component", run: detectCopiedComponent },
  { id: "suggest-copied-playwright", run: detectCopiedPlaywright },
  { id: "suggest-copied-label-catalog", run: detectCopiedLabelCatalog },
  { id: "suggest-easyframe-mocks", run: detectEasyFrameMocks, since: [0, 18, 0] },
  { id: READABLE_SCALE_ID, run: detectReadableScale, since: [0, 118, 0] },
];

const NO_TYPESCRIPT = item({
  id: "suggest-scan",
  status: "skip",
  detail: "找不到 typescript,无法解析源码,跳过 --suggest",
  fix: "在宿主安装 typescript(>=5)后重跑;默认的 easyui-doctor 不需要它。",
});

/** 应用目录下要扫的源码文件;根包("." )不进 apps/ 子目录(各应用自己扫)。 */
function sourceFiles(fs, app) {
  const skip = app.dir === "." ? ["apps"] : [];
  return walkSourceFiles(fs, app.dir, skip).filter((file) => SOURCE_FILE.test(file) && !file.endsWith(".d.ts"));
}

function scanFile({ ts, fs, file, lib, detectors }) {
  const text = readText(fs, file);
  if (text === null) return [];
  const ctx = createContext({ ts, file, text, lib });
  return detectors.flatMap((detector) => detector.run(ctx));
}

function gateDetectors(lib, app) {
  const enabled = DETECTORS.filter((detector) => !detector.since || versionAtLeast(lib.version, detector.since));
  const skipped = DETECTORS.filter((detector) => !enabled.includes(detector)).map((detector) => {
    const wanted = detector.since.join(".");
    return item({
      id: detector.id,
      status: "skip",
      file: joinPath(app.dir, "package.json"),
      detail: `已装 @easy-enterprise/ui ${lib.version.join(".")} 低于 ${wanted},库里还没有对应能力`,
      fix: `升级到 ${wanted} 或更高后再看这条建议。`,
    });
  });
  return { enabled, skipped };
}

function byLocation(a, b) {
  return a.file.localeCompare(b.file) || a.line - b.line;
}

function toItem(entry) {
  return warned(entry.id, entry.file, entry.detail, entry.fix, { line: entry.line, replacement: entry.replacement });
}

/**
 * 对 apps 逐个扫描源码,返回要追加到报告里的检查项:
 * 一条 `suggest-scan` 汇总(pass),被版本关掉的检测器各一条 skip,每处建议一条 warn(按文件、行号排序)。
 * `ts` 可注入 TypeScript 模块(测试用);缺省按脚本位置 / 当前目录加载,加载不到返回一条 skip。
 */
export function runSuggest({ fs, apps, ts = loadTypescript() }) {
  if (!ts) return [NO_TYPESCRIPT];
  const seen = new Set();
  const found = [];
  const skips = [];
  const versions = [];
  for (const app of apps) {
    const lib = loadLibrary({ ts, fs, app });
    versions.push(lib.version);
    const { enabled, skipped } = gateDetectors(lib, app);
    skips.push(...skipped);
    for (const file of sourceFiles(fs, app).filter((candidate) => !seen.has(candidate))) {
      seen.add(file);
      found.push(...scanFile({ ts, fs, file, lib, detectors: enabled }));
    }
  }
  const verdict = found.length === 0 ? "没有发现库已自带的宿主代码" : `发现 ${found.length} 处可换用库自带能力的宿主代码`;
  const rules = suggestUiRules({ fs, versions });
  const scan = passed("suggest-scan", "", `已扫描 ${seen.size} 个源文件,${verdict}`);
  return [scan, ...skips, ...found.sort(byLocation).map(toItem), ...(rules ? [rules] : [])];
}
