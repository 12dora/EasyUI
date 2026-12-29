// `easyui-doctor --suggest` 的表格文案检测器:宿主手抄的表格文案对象与库的 TABLE_LABEL_CATALOG 比对。
// 目录取自宿主已安装的库(见 doctor-suggest-lib.mjs),库改了文案检测自动跟上;嵌套的 dateRange / cards 不比。
import { CATALOG_KEYS } from "./doctor-suggest-lib.mjs";
import { finding, propertyNameOf, stringValue, walk } from "./doctor-suggest-ast.mjs";

const MIN_KEYS = 6;
const MIN_EQUAL = 5;
const MIN_RATIO = 0.7;

/** 对象字面量里目录键的字符串值:{ 键名: 值 } 与目录键出现个数。 */
function catalogEntries(ctx, object) {
  const strings = {};
  let present = 0;
  for (const prop of object.properties) {
    const name = propertyNameOf(ctx, prop);
    if (!name || !CATALOG_KEYS.includes(name)) continue;
    present += 1;
    const value = ctx.ts.isPropertyAssignment(prop) ? stringValue(ctx, prop.initializer) : null;
    if (value !== null) strings[name] = value;
  }
  return { strings, present };
}

function matchLocale(strings, catalog) {
  const keys = Object.keys(strings);
  const differing = keys.filter((key) => strings[key] !== catalog[key]);
  return { equal: keys.length - differing.length, total: keys.length, differing };
}

/** 与哪种语言的目录最接近;够像(≥6 个目录键、≥5 个相同、≥70% 相同)才返回比对结果。 */
function closestLocale(strings, catalogs) {
  const scored = Object.values(catalogs).map((catalog) => matchLocale(strings, catalog));
  const best = scored.reduce((a, b) => (b.equal > a.equal ? b : a));
  return best.equal >= MIN_EQUAL && best.equal / best.total >= MIN_RATIO ? best : null;
}

function suggestion(differing, strings) {
  if (differing.length === 0) return { replacement: "省略 labels(按语言取库默认文案)", fix: "删除这份文案对象与 DataTable / ClientTable 的 `labels`,缺省按当前语言补齐。" };
  const only = differing.map((key) => `${key}: ${JSON.stringify(strings[key])}`).join(", ");
  return {
    replacement: `labels={{ ${only} }}`,
    fix: `删除其余键,只保留与默认不同的 ${differing.join("、")}(\`labels\` 可只给部分键,其余按语言补齐)。`,
  };
}

/** 对象字面量的目录键与库 TABLE_LABEL_CATALOG 基本一致:宿主手抄了一份库已有的表格文案。 */
export function detectTableCatalog(ctx) {
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (!ctx.ts.isObjectLiteralExpression(node)) return;
    const { strings, present } = catalogEntries(ctx, node);
    if (present < MIN_KEYS) return;
    const match = closestLocale(strings, ctx.lib.catalog);
    if (!match) return;
    const { replacement, fix } = suggestion(match.differing, strings);
    const detail = `表格文案对象有 ${match.equal}/${match.total} 项与库默认文案相同(TABLE_LABEL_CATALOG)`;
    out.push(finding(ctx, "suggest-table-catalog", node, { detail, fix, replacement }));
  });
  return out;
}
