// `easyui-doctor --suggest` 的「抄来的库代码」检测器:宿主自己定义了库已经导出的东西,提示直接引用。
// 只认库自己的公共 API 名(取自已安装包的 api-surface.json),不认宿主命名;一律是建议,不是错误。
//   - suggest-copied-hook:宿主定义了与库同名的「纯、无 Provider 依赖」Hook(见 CONTEXT_FREE_HOOKS 白名单);同名 + 本文件定义(不是 import)+ 库有该导出才报。
//     不能按「库里任何同名 Hook」报:`useHasPermission` / `useUiLocale` / `useAppearance` 等读 Provider 上下文,
//     宿主同名 Hook 读的往往是自己的壳身份;换成库版本在没有对应 Provider 时会走默认值(如权限全放行),是行为改变而不是去重。
//   - suggest-copied-component:宿主定义了库里同名的少数「各宿主都爱自己写」的组件(`StatCard`)。
//   - suggest-copied-playwright:宿主 e2e 里抄了 `@easy-enterprise/ui/testing/playwright` 的对齐 / 巡检工具。
//   - suggest-easyframe-mocks:e2e / spec 里 `page.route("**/api/v1/**")` 且未导入 `installEasyFrameMocks`(0.18)。
// 已有专门检测器的名字(useAsyncData、壳会话 Hook、SearchInput)不在这里重复报。
import { IGNORE_MARK, finding, importsFromLibrary, importsModule, isIgnored, stringValue, topLevelNames, unwrap, walk } from "./doctor-suggest-ast.mjs";
import { librarySurface } from "./doctor-suggest-surface.mjs";
import { PACKAGE_NAME } from "./doctor-util.mjs";

const PLAYWRIGHT_ENTRY = "./testing/playwright";
const PLAYWRIGHT_MODULE = `${PACKAGE_NAME}/testing/playwright`;
/** 页内度量工具箱挂在 window 上的全局名,只有抄来的对齐工具会出现。 */
const ALIGN_KIT_GLOBAL = "__easyAlignKit";

/** 已有专门检测器(suggest-async-data-fork / suggest-shell-fork / suggest-search-input)负责的名字。 */
const COVERED_ELSEWHERE = new Set(["useAsyncData", "useShellIdentity", "useIdentityLoader", "useShellNotifications", "useAccountPreference", "SearchInput"]);

/**
 * 只对这些「纯、不依赖任何 Provider / 上下文」的库 Hook 提示(状态只来自浏览器 API:媒体查询、滚动位置、定位、剪贴板)。
 * 新增前先确认源码里没有 useContext / Provider;名字必须同时在已安装包的 api-surface.json 里(没导出的名字不报)。
 */
const CONTEXT_FREE_HOOKS = ["usePrefersReducedMotion", "useMediaQuery", "useIsPhone", "useStickyStuck", "useGeolocation", "useCopyText"];

/** 各宿主常自己再写一份、又有现成库组件的名字(其余同名组件多是包装层,不猜)。 */
const COPIED_COMPONENTS = ["StatCard"];

const TEST_FILE = /\.(?:test|spec|stories)\.[cm]?[jt]sx?$|(?:^|\/)__mocks__\//;

/** 满足「本文件定义了这个名字,且没从库导入同名绑定」的顶层声明。 */
function definedHere(ctx, name) {
  return !importsFromLibrary(ctx, name) && !ctx.imports.has(name);
}

function isHookExport(surface, name) {
  return CONTEXT_FREE_HOOKS.includes(name) && surface.kindOf(name) !== null;
}

function importLine(surface, name) {
  return `import { ${name} } from "${surface.moduleOf(name)}";`;
}

function copiedNames(ctx, accept) {
  const surface = librarySurface(ctx.lib);
  if (!surface || TEST_FILE.test(ctx.file)) return { surface, hits: [] };
  const { declared } = topLevelNames(ctx);
  const hits = [...declared].filter(([name]) => !COVERED_ELSEWHERE.has(name) && accept(surface, name) && definedHere(ctx, name));
  return { surface, hits };
}

/** 宿主自己定义了与库同名的无上下文 Hook(白名单内,同名 + 本地定义 + 库有导出)。 */
export function detectCopiedHook(ctx) {
  const { surface, hits } = copiedNames(ctx, isHookExport);
  return hits.map(([name, node]) =>
    finding(ctx, "suggest-copied-hook", node, {
      detail: `本地定义的 \`${name}\` 与库导出的同名 Hook 重复(纯浏览器状态,无 Provider 依赖)`,
      fix: `确认签名与行为(断点 / 返回值)一致后,删除本地实现,改为 \`${importLine(surface, name)}\`;确有差异时在调用处包一层,不要复制(库版本随升级一起修)。`,
      replacement: importLine(surface, name),
    }),
  );
}

/** 宿主自己定义了库里同名的组件(只查 COPIED_COMPONENTS 里那几个,包装库组件的不报)。 */
export function detectCopiedComponent(ctx) {
  const { surface, hits } = copiedNames(ctx, (known, name) => COPIED_COMPONENTS.includes(name) && known.kindOf(name) === "component");
  return hits.map(([name, node]) =>
    finding(ctx, "suggest-copied-component", node, {
      detail: `本地定义的组件 \`${name}\` 与库导出的同名组件重复`,
      fix: `改用 \`${importLine(surface, name)}\`;库组件没有的差异走 props / 插槽,不要再抄一份。`,
      replacement: importLine(surface, name),
    }),
  );
}

// ---------- suggest-copied-playwright ----------

/** 名字带 Alignment / InPage / Kit 这类库独有记号的更可信:一个就够凑数,普通名字(settle)要凑到三个。 */
const DISTINCTIVE = /InPage$|^alignment|^(?:ALIGNMENT|PHONE|TOPBAR|CARD)_|^install(?:Control)?Kit$|^collectAlignmentViolations$|^expandFirstToggle$/;
const MIN_PLAIN = 3;
const MIN_WITH_DISTINCTIVE = 2;
const MAX_SHOWN = 4;

function playwrightRuntimeNames(surface) {
  const entry = surface?.entry(PLAYWRIGHT_ENTRY);
  return entry ? Object.keys(entry).filter((name) => entry[name] !== "type") : [];
}

function playwrightMatches(ctx, names) {
  const { declared } = topLevelNames(ctx);
  const matches = names.filter((name) => declared.has(name) && definedHere(ctx, name)).map((name) => ({ name, node: declared.get(name) }));
  return matches.sort((a, b) => a.node.getStart(ctx.sf) - b.node.getStart(ctx.sf));
}

function enoughMatches(matches) {
  if (matches.length >= MIN_PLAIN) return true;
  return matches.length >= MIN_WITH_DISTINCTIVE && matches.some((match) => DISTINCTIVE.test(match.name));
}

function playwrightFinding(ctx, anchor, shown, extra) {
  const names = shown.slice(0, MAX_SHOWN).join(", ");
  const replacement = `import { ${names}${shown.length > MAX_SHOWN ? ", …" : ""} } from "${PLAYWRIGHT_MODULE}";`;
  return finding(ctx, "suggest-copied-playwright", anchor, {
    detail: `本文件自带了库 \`${PLAYWRIGHT_MODULE}\` 已提供的对齐 / 巡检工具${extra}`,
    fix: `删除本地副本,改为从 \`${PLAYWRIGHT_MODULE}\` 导入(\`installKit\`、\`collectAlignmentViolations\`、\`audit*InPage\` 等);库的版本随升级一起更新阈值与判定。`,
    replacement,
  });
}

/** 抄来的对齐工具:顶层定义了库 testing/playwright 的多个导出名,或带 window.__easyAlignKit 页内工具箱。 */
export function detectCopiedPlaywright(ctx) {
  const surface = librarySurface(ctx.lib);
  const names = playwrightRuntimeNames(surface);
  if (names.length === 0 || importsModule(ctx, PLAYWRIGHT_MODULE)) return [];
  const matches = playwrightMatches(ctx, names);
  if (enoughMatches(matches)) return [playwrightFinding(ctx, matches[0].node, matches.map((match) => match.name), `(${matches.length} 个同名导出)`)];
  const at = ctx.sf.text.indexOf(ALIGN_KIT_GLOBAL);
  if (at < 0) return [];
  const line = ctx.sf.getLineAndCharacterOfPosition(at).line + 1;
  const shown = names.filter((name) => DISTINCTIVE.test(name));
  return [{ ...playwrightFinding(ctx, ctx.sf, shown, "(含 window.__easyAlignKit 页内工具箱)"), line }];
}

// ---------- suggest-easyframe-mocks ----------

const E2E_FILE = /(?:^|\/)e2e\/|\.spec\.[cm]?[jt]sx?$/;
const API_V1_GLOB = "**/api/v1/**";
export const EASYFRAME_MOCKS_ID = "suggest-easyframe-mocks";
const MOCKS_REPLACEMENT = "installEasyFrameMocks(page, { fallback: … })";

function importsInstallEasyFrameMocks(ctx) {
  return [...ctx.imports.values()].some((info) => info.name === "installEasyFrameMocks");
}

function isPageRouteCall(ctx, node) {
  if (!ctx.ts.isCallExpression(node) || node.arguments.length === 0) return false;
  const expr = node.expression;
  if (!ctx.ts.isPropertyAccessExpression(expr) || expr.name.text !== "route") return false;
  if (!ctx.ts.isIdentifier(expr.expression) || expr.expression.text !== "page") return false;
  return stringValue(ctx, unwrap(ctx, node.arguments[0])) === API_V1_GLOB;
}

function easyFrameMocksFinding(ctx, node) {
  return finding(ctx, EASYFRAME_MOCKS_ID, node, {
    detail: `e2e 里用 \`page.route("${API_V1_GLOB}")\` 自抄平台接口模拟,库已有 \`installEasyFrameMocks\``,
    fix: `改用 \`${MOCKS_REPLACEMENT}\`(从 \`${PLAYWRIGHT_MODULE}\` 导入);宿主业务路由放 \`fallback\`,处理了返回 true。确属有意保留的在上一行写 \`// ${IGNORE_MARK} ${EASYFRAME_MOCKS_ID}\`。`,
    replacement: MOCKS_REPLACEMENT,
  });
}

/** e2e / spec 里 page.route 平台接口 glob 且未导入 installEasyFrameMocks。 */
export function detectEasyFrameMocks(ctx) {
  if (!E2E_FILE.test(ctx.file) || importsInstallEasyFrameMocks(ctx)) return [];
  const hits = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (isPageRouteCall(ctx, node) && !isIgnored(ctx, node, EASYFRAME_MOCKS_ID)) hits.push(easyFrameMocksFinding(ctx, node));
  });
  return hits;
}
