// 霰弹门禁:登记表的落地校验(文件 / 符号 / 夹具)与属主特征提取。
//
// 只依赖 node 内置模块。路径一律相对登记表所在目录(registryRoot)。
//   - 每条规则的属主 / 镜像 / 夹具文件都必须存在(不分语言);
//   - TS 语言的 `::符号` 必须在文件里找得到(值声明优先,原型名不算);
//   - 有 TS 语言的属主或镜像且登记了夹具:夹具必须被某个 `*.test.ts(x)` 读到;
//   - 带符号的 TS 属主取不出任何特征、又没写 forbid → 硬失败(否则这条登记什么也管不住)。
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { hasSymbol } from "./shotgun-extract.mjs";
import { languageOf, registryError, taggedValue } from "./shotgun-registry.mjs";

const TS_TEST = /\.test\.tsx?$/;
const WALK_SKIP = new Set(["node_modules", ".git", ".next", "dist", "build", "coverage", ".turbo", ".venv", "__pycache__"]);
const CJK = /[㐀-鿿]/g;
const IDENTIFIER_LIKE = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** 这条规则有没有 TS 语言的属主或镜像。 */
export function hasTsSide(rule) {
  return languageOf(rule.owner.path) === "ts" || rule.mirrors.some((mirror) => languageOf(mirror.path) === "ts");
}

function isFile(abs) {
  return existsSync(abs) && statSync(abs).isFile();
}

function targetErrors(rule, target, role, env) {
  const abs = path.resolve(env.registryRoot, target.path);
  if (!isFile(abs)) {
    return [registryError(rule.line, `规则「${rule.name}」的${role}文件 ${target.path} 不存在——${role}已改名或删除，请更新登记。`)];
  }
  if (!target.symbol || languageOf(target.path) !== "ts") return [];
  if (hasSymbol(env.featuresOf(abs)?.syms, target.symbol)) return [];
  return [registryError(rule.line, `规则「${rule.name}」的${role} ${target.raw} 在文件里找不到 ${target.symbol}——${role}已改名或删除，请更新登记。`)];
}

function fixtureErrors(rule, env) {
  if (rule.mirrors.length > 0 && !rule.fixture) {
    return [registryError(rule.line, `规则「${rule.name}」登记了 mirror 但没有 fixture——两份实现必须读同一份夹具文件:请补 fixture,并让两边的测试都读它。`)];
  }
  if (!rule.fixture) return [];
  if (!existsSync(path.resolve(env.registryRoot, rule.fixture))) {
    return [registryError(rule.line, `规则「${rule.name}」的 fixture ${rule.fixture} 不存在——请创建这份夹具或更正路径。`)];
  }
  if (!hasTsSide(rule)) return [];
  const basename = path.posix.basename(rule.fixture);
  if (env.tsTestTexts().some((text) => text.includes(basename))) return [];
  return [registryError(rule.line, `规则「${rule.name}」的夹具 ${basename} 没有被任何 TS 测试(*.test.ts / *.test.tsx)读到——请在 TS 一侧的测试里读这份夹具。`)];
}

function hasForbid(forbid) {
  return [forbid.values, forbid.calls, forbid.regex, forbid.columns, forbid.attrs].some((list) => list.length > 0);
}

function emptyOwnerErrors(rule, env) {
  if (!rule.owner.symbol || languageOf(rule.owner.path) !== "ts" || hasForbid(rule.forbid)) return [];
  const features = env.featuresOf(path.resolve(env.registryRoot, rule.owner.path));
  if (!features || !hasSymbol(features.syms, rule.owner.symbol)) return [];
  const ing = ownerIngredients(rule, features);
  if (ing.colls.size + ing.res.size + ing.lits.size + ing.fps.size > 0) return [];
  return [registryError(rule.line, `规则「${rule.name}」的属主 ${rule.owner.raw}——属主里没有可提取的特征，请在 forbid 里写明(values / calls / regex)。`)];
}

/** 逐条落地校验。env = { registryRoot, featuresOf(abs), tsTestTexts() }。 */
export function validateRules(rules, env) {
  const errors = [];
  for (const rule of rules) {
    const missing = targetErrors(rule, rule.owner, "属主", env);
    errors.push(...missing);
    for (const mirror of rule.mirrors) errors.push(...targetErrors(rule, mirror, "镜像", env));
    errors.push(...fixtureErrors(rule, env));
    if (missing.length === 0) errors.push(...emptyOwnerErrors(rule, env));
  }
  return errors;
}

/** registryRoot 下全部 `*.test.ts(x)` 的文本(懒加载一次)。 */
export function tsTestTextLoader(registryRoot) {
  let cache = null;
  return () => {
    cache ??= walkTests(registryRoot, []).map((file) => readFileSync(file, "utf8"));
    return cache;
  };
}

function walkTests(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!WALK_SKIP.has(entry.name)) walkTests(path.join(dir, entry.name), out);
    } else if (TS_TEST.test(entry.name)) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

// ------------------------------------------------------------ 属主特征

/**
 * F4:属主里「有辨识度」的字符串 —— ≥ 2 个汉字,或 ≥ 6 字符且不是纯标识符(带点的权限码、路径、格式串)。
 * 纯标识符(`pending_approval` 这类状态码,不论多长)从不自动取;要约束状态码请写 forbid.values。
 */
export function isDistinctiveString(text) {
  if ((text.match(CJK) ?? []).length >= 2) return true;
  return text.length >= 6 && !IDENTIFIER_LIKE.test(text);
}

/** 属主的源码范围:`::符号` 的声明范围,没写符号 = 整个文件;符号找不到 = 空范围(自检会另报)。 */
function ownerRange(rule, features) {
  if (!rule.owner.symbol) return [0, Number.POSITIVE_INFINITY];
  return hasSymbol(features.syms, rule.owner.symbol) ? features.syms[rule.owner.symbol] : [0, 0];
}

/** 在属主范围内、且没被 forbid.ignore 去掉的特征。 */
function owned(items, range, keep) {
  return items.filter((item) => item.pos >= range[0] && item.pos < range[1] && keep(item.key));
}

function extractOwned(out, features, range, ignore) {
  const colls = features.colls.map(([key, display, , pos]) => ({ key, display, pos }));
  for (const item of owned(colls, range, (key) => !ignore.ignoreSets.has(key))) out.colls.set(item.key, item.display);
  const res = features.res.map(([key, , pos]) => ({ key, pos }));
  for (const item of owned(res, range, (key) => !ignore.ignoreStrings.has(key))) out.res.add(item.key);
  const lits = features.lits.map(([key, , pos]) => ({ key, pos }));
  for (const item of owned(lits, range, (key) => isAutoString(key, ignore))) out.lits.add(item.key);
  const fns = features.fns.map(([key, , , pos]) => ({ key, pos }));
  for (const item of owned(fns, range, () => true)) out.fps.add(item.key);
}

function isAutoString(tagged, ignore) {
  return tagged.startsWith("s:") && isDistinctiveString(tagged.slice(2)) && !ignore.ignoreStrings.has(tagged.slice(2));
}

/**
 * 从属主文件的 features 里取出这条规则的特征(去掉 forbid.ignore),再加上 forbid 的显式项。
 * -> { colls: Map<键, 展示>, res: Set, lits: Set, fps: Set, calls: Set }
 */
export function ownerIngredients(rule, features) {
  const out = { colls: new Map(), res: new Set(), lits: new Set(), fps: new Set(), calls: new Set(rule.forbid.calls) };
  if (features) extractOwned(out, features, ownerRange(rule, features), rule.forbid);
  for (const source of rule.forbid.regex) out.res.add(source);
  for (const value of rule.forbid.values) out.lits.add(taggedValue(value));
  return out;
}
