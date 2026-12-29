// `easyui-doctor --suggest` 的整份文案目录检测器(suggest-copied-label-catalog):
// 宿主把库的文案目录(本地账号 `src/enterprise-local-accounts/*labels*`、企业壳 `src/enterprise/*label*`)整份贴进了自己的代码。
// 判定:一个对象字面量里 ≥20 条中文字符串属性,且 ≥60% 的值出现在同一份库目录里;库目录取自已安装包的源码(没装就不报)。
import { finding, propertyNameOf, stringValue, topLevelNames, walk } from "./doctor-suggest-ast.mjs";
import { librarySurface } from "./doctor-suggest-surface.mjs";

const CATALOG_DIRS = ["src/enterprise-local-accounts", "src/enterprise-usage", "src/enterprise-calendar", "src/ai-assistant", "src/enterprise"];
const MIN_KEYS = 20;
const MIN_RATIO = 0.6;
/** 库目录里中文串太少的文件(几个按钮文案)不参与比对。 */
const MIN_LIBRARY_VALUES = 12;
const CJK = /[一-鿿]/;
const LABEL_FILE = /label.*\.tsx?$/;
const TEST_FILE = /\.(?:test|spec|stories)\.[cm]?[jt]sx?$|(?:^|\/)__mocks__\//;
const MAX_SHOWN = 3;

/** 子树里所有「键: 中文字符串」属性的值(含嵌套对象)。 */
function zhValues(ctx, root) {
  const values = [];
  walk(ctx.ts, root, (node) => {
    if (!ctx.ts.isPropertyAssignment(node) || propertyNameOf(ctx, node) === null) return;
    const value = stringValue(ctx, node.initializer);
    if (value !== null && CJK.test(value)) values.push(value);
  });
  return values;
}

/** 库目录源码里所有中文字符串字面量。 */
function libraryZhStrings(ctx, text) {
  const sf = ctx.ts.createSourceFile("library-labels.ts", text, ctx.ts.ScriptTarget.Latest, true, ctx.ts.ScriptKind.TS);
  const values = new Set();
  walk(ctx.ts, sf, (node) => {
    const value = stringValue(ctx, node);
    if (value !== null && CJK.test(value)) values.add(value);
  });
  return { sf, values };
}

function exportedNamesOf(ctx, sf, surface) {
  const { exported } = topLevelNames({ ts: ctx.ts, sf });
  return [...exported.keys()].filter((name) => surface.isExported(name) && surface.kindOf(name) !== "type");
}

const cache = new WeakMap();

function loadCatalogs(ctx, surface) {
  const catalogs = [];
  for (const dir of CATALOG_DIRS) {
    for (const name of ctx.lib.listPackageDir(dir).filter((file) => LABEL_FILE.test(file) && !TEST_FILE.test(file))) {
      const text = ctx.lib.readPackageFile(`${dir}/${name}`);
      if (text === null) continue;
      const { sf, values } = libraryZhStrings(ctx, text);
      if (values.size >= MIN_LIBRARY_VALUES) catalogs.push({ file: `${dir}/${name}`, values, names: exportedNamesOf(ctx, sf, surface) });
    }
  }
  return catalogs;
}

/** 库目录列表(同一个 lib 只读一次)。 */
function libraryCatalogs(ctx, surface) {
  if (!cache.has(ctx.lib)) cache.set(ctx.lib, loadCatalogs(ctx, surface));
  return cache.get(ctx.lib);
}

function bestMatch(values, catalogs) {
  let best = null;
  for (const catalog of catalogs) {
    const equal = values.filter((value) => catalog.values.has(value)).length;
    if (!best || equal > best.equal) best = { catalog, equal };
  }
  return best;
}

function suggestion(surface, catalog) {
  const imports = catalog.names.slice(0, MAX_SHOWN).map((name) => `${name}(\`${surface.moduleOf(name)}\`)`);
  const use = imports.length > 0 ? `改用库导出的 ${imports.join("、")}` : "改用库的文案目录";
  const create = surface.kindOf("createEnterpriseLabelCatalog") ? `;企业壳文案用 \`createEnterpriseLabelCatalog\`(\`${surface.moduleOf("createEnterpriseLabelCatalog")}\`)` : "";
  return {
    fix: `${use},省略这份整表复制的 \`labels\`,只保留与默认不同的键(组件的 \`labels\` 可只给部分键${create})。`,
    replacement: catalog.names[0] ? `import { ${catalog.names[0]} } from "${surface.moduleOf(catalog.names[0])}";` : `库文案目录:${catalog.file}`,
  };
}

/** 对象字面量与库某份文案目录有 ≥60%(≥20 条)相同的中文串:宿主整份贴了库已有的目录。 */
export function detectCopiedLabelCatalog(ctx) {
  const surface = librarySurface(ctx.lib);
  if (!surface || TEST_FILE.test(ctx.file)) return [];
  const catalogs = libraryCatalogs(ctx, surface);
  if (catalogs.length === 0) return [];
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (!ctx.ts.isObjectLiteralExpression(node)) return;
    const values = zhValues(ctx, node);
    if (values.length < MIN_KEYS) return;
    const best = bestMatch(values, catalogs);
    if (!best || best.equal / values.length < MIN_RATIO) return;
    const { fix, replacement } = suggestion(surface, best.catalog);
    const detail = `对象里 ${best.equal}/${values.length} 条中文文案与库文案目录 ${best.catalog.file} 相同,是整份复制`;
    out.push(finding(ctx, "suggest-copied-label-catalog", node, { detail, fix, replacement }));
    return false;
  });
  return out;
}
