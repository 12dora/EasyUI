// `easyui-doctor --suggest` 要对照的「已安装库」信息:版本与表格文案目录(TABLE_LABEL_CATALOG)。
// 优先读宿主 node_modules 里安装的包(检测器随库升级自动跟上),读不到再用内置的 0.11 文案兜底。
import { PACKAGE_NAME, dependencyOf, joinPath, listFileNames, readJson, readText } from "./doctor-util.mjs";
import { propertyNameOf, stringValue, walk } from "./doctor-suggest-ast.mjs";

/** 表格文案目录里参与比对的顶层字符串键(嵌套的 dateRange / cards 不比)。 */
export const CATALOG_KEYS = ["search", "reset", "filter", "sortAsc", "sortDesc", "empty", "pageSize", "expandRow", "collapseRow"];

/** 内置兜底(与 0.11 的 `TABLE_LABEL_CATALOG` 顶层字符串一致)。 */
const FALLBACK_CATALOG = {
  "zh-CN": { search: "搜索", reset: "重置", filter: "筛选", sortAsc: "升序", sortDesc: "降序", empty: "暂无数据", pageSize: "条/页", expandRow: "展开", collapseRow: "收起" },
  en: {
    search: "Search",
    reset: "Reset",
    filter: "Filter",
    sortAsc: "Sort ascending",
    sortDesc: "Sort descending",
    empty: "No data",
    pageSize: "/ page",
    expandRow: "Expand row",
    collapseRow: "Collapse row",
  },
};

const CATALOG_FILE = "src/table/table-labels.ts";

function installedDirs(app) {
  return [joinPath(app.dir, "node_modules", PACKAGE_NAME), joinPath("node_modules", PACKAGE_NAME)];
}

function stringProps(ctx, object) {
  const out = {};
  for (const prop of object.properties) {
    const name = ctx.ts.isPropertyAssignment(prop) ? propertyNameOf(ctx, prop) : null;
    const value = name && stringValue(ctx, prop.initializer);
    if (typeof value === "string") out[name] = value;
  }
  return out;
}

function catalogObject(ctx) {
  let found = null;
  walk(ctx.ts, ctx.sf, (node) => {
    const named = ctx.ts.isVariableDeclaration(node) && ctx.ts.isIdentifier(node.name) && node.name.text === "TABLE_LABEL_CATALOG";
    if (named && node.initializer && ctx.ts.isObjectLiteralExpression(node.initializer)) found = node.initializer;
    return found === null;
  });
  return found;
}

/** 从已安装库的 table-labels.ts 里解析出两种语言的顶层字符串;解析不全返回 null。 */
export function parseCatalog({ ts, text }) {
  const sf = ts.createSourceFile(CATALOG_FILE, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const ctx = { ts, sf };
  const root = catalogObject(ctx);
  if (!root) return null;
  const catalog = {};
  for (const prop of root.properties) {
    const name = ts.isPropertyAssignment(prop) ? propertyNameOf(ctx, prop) : null;
    if (name && ts.isObjectLiteralExpression(prop.initializer)) catalog[name] = stringProps(ctx, prop.initializer);
  }
  const complete = ["zh-CN", "en"].every((locale) => CATALOG_KEYS.every((key) => typeof catalog[locale]?.[key] === "string"));
  return complete ? { "zh-CN": catalog["zh-CN"], en: catalog.en } : null;
}

function parseVersion(text) {
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(text ?? "");
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** 版本号(元组)是否不低于 minimum;版本未知按「够」处理(宁可多提示)。 */
export function versionAtLeast(version, minimum) {
  if (!version) return true;
  for (let index = 0; index < minimum.length; index += 1) {
    if (version[index] !== minimum[index]) return (version[index] ?? 0) > (minimum[index] ?? 0);
  }
  return true;
}

function declaredVersion(fs, app) {
  const spec = dependencyOf(readJson(fs, joinPath(app.dir, "package.json")));
  return spec ? parseVersion(spec.split("/").pop()) : null;
}

/** 已安装包所在目录(含 package.json 的第一个);都没有返回 null。 */
function installedDir(fs, app) {
  return installedDirs(app).find((dir) => readJson(fs, joinPath(dir, "package.json")) !== null) ?? null;
}

/**
 * 某个应用对照的库信息:{ version, catalog, readPackageFile(rel), listPackageDir(rel) }
 * (后两者读已安装包里的文件 / 列目录里的文件名,没装返回 null / [])。
 * version 优先取已安装包,其次取 package.json 里 tgz 文件名的版本,都没有为 null(检测器全部启用)。
 */
export function loadLibrary({ ts, fs, app }) {
  const dir = installedDir(fs, app);
  const pkg = dir ? readJson(fs, joinPath(dir, "package.json")) : null;
  const version = parseVersion(pkg?.version) ?? declaredVersion(fs, app);
  const source = dir ? readText(fs, joinPath(dir, CATALOG_FILE)) : null;
  const parsed = source ? parseCatalog({ ts, text: source }) : null;
  return {
    version,
    catalog: parsed ?? FALLBACK_CATALOG,
    readPackageFile: (rel) => (dir ? readText(fs, joinPath(dir, rel)) : null),
    listPackageDir: (rel) => (dir ? listFileNames(fs, joinPath(dir, rel)) : []),
  };
}
