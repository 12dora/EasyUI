// 霰弹门禁:规则属主登记表(shotgun-owners.json)的解析与结构校验。
//
// 只依赖 node 内置模块。格式(一条规则一行,路径相对登记表所在目录):
//   {"rules": [{"name": "…", "owner": "路径::符号", "desc": "…", "mirror": [...], "fixture": "…", "forbid": {...}}]}
// 落地校验(文件 / 符号 / 夹具)与属主特征见 shotgun-owners.mjs。自检失败是硬失败(`shotgun-registry`),不进基线。
// 可选的顶层 "noise"(检测器噪声登记)见 parseNoise 与 shotgun-noise.mjs。
import { valueSetKey } from "./shotgun-extract.mjs";

export const REGISTRY_FILE = "shotgun-owners.json";
export const REGISTRY_RULE = "shotgun-registry";

/** 报错里直接附上的格式说明(文档不随包发布,所以不让人去翻文档)。 */
export const FORMAT_HINT =
  '格式:{"rules": [{"name": "规则名", "owner": "相对路径::符号", "desc": "一句话说明", ' +
  '"mirror": ["另一种语言的同一实现"], "fixture": "两边测试共读的夹具", ' +
  '"forbid": {"values": ["字符串或数字"], "calls": ["函数名"], "regex": ["正则源码"], ' +
  '"columns": ["Model.column"], "attrs": [{"name": "属性名", "ops": ["<", "-"]}], "ignore": ["不当特征的值"]}}], ' +
  '"noise": [{"values": ["取值", "取值"], "reason": "为什么不是业务规则"}, {"clone": "相对路径::函数或 Class.method", "reason": "…"}]}';

const TOP_KEYS = ["rules", "exclude", "noise"];
const NOISE_KEYS = ["values", "clone", "reason"];
const RULE_KEYS = ["name", "owner", "desc", "mirror", "fixture", "forbid"];
const FORBID_KEYS = ["values", "calls", "columns", "regex", "attrs", "ignore"];
const ATTR_KEYS = ["name", "ops"];
const ATTR_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ATTR_OPS = new Set(["<", "<=", ">", ">=", "==", "!=", "-", "+", "*", "/", "//", "%"]);
/** 属主 / 镜像允许的扩展名;.py 归 Python,其余归 TS(两套实现同一张表)。 */
const SUPPORTED_EXTENSION = /\.(?:py|ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;

/** 路径的语言:.py → "py",其余支持的扩展名 → "ts"。 */
export function languageOf(file) {
  return file.endsWith(".py") ? "py" : "ts";
}

function lineAt(text, offset) {
  return text.slice(0, Math.max(0, offset)).split("\n").length;
}

/**
 * 规则在登记表里的行号:按 `"name": "<名>"` 找第 nth 次出现(同名重复登记时各指各的行),
 * 找不到退回第 index 个 `"owner"`。
 */
function ruleLine(text, { name, index, nth }) {
  if (typeof name === "string") {
    const escaped = JSON.stringify(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = [...text.matchAll(new RegExp(`"name"\\s*:\\s*${escaped}`, "g"))][nth];
    if (match) return lineAt(text, match.index);
  }
  const owners = [...text.matchAll(/"owner"\s*:/g)];
  return owners[index] ? lineAt(text, owners[index].index) : 1;
}

function jsonErrorLine(text, error) {
  const lineMatch = /line (\d+)/.exec(error.message);
  if (lineMatch) return Number(lineMatch[1]);
  const position = /position (\d+)/.exec(error.message);
  return position ? lineAt(text, Number(position[1])) : 1;
}

export function registryError(line, message) {
  return { file: REGISTRY_FILE, line, rule: REGISTRY_RULE, message: `${REGISTRY_FILE}:${line} ${message}` };
}

// ------------------------------------------------------------ 路径

/**
 * `路径::符号` -> { path, symbol, raw, key } 或 { problem }。
 * 去掉开头的 `./`;拒绝绝对路径、`..`、空路径、`::` 后空符号、不支持的扩展名。
 */
/** [不合格吗, 说明];按顺序取第一个。 */
const PATH_CHECKS = [
  [({ normalized }) => normalized === "", (raw) => `路径为空(${raw})`],
  [({ normalized }) => normalized.startsWith("/") || /^[A-Za-z]:/.test(normalized), (raw) => `不能写绝对路径(${raw}),请写相对登记表所在目录的路径`],
  [({ normalized }) => normalized.split("/").includes(".."), (raw) => `路径里不能有 ..(${raw})`],
  [({ symbol }) => symbol === "", (raw) => `:: 后面缺少符号名(${raw})`],
  [
    ({ normalized, strict }) => strict && !SUPPORTED_EXTENSION.test(normalized),
    (raw) => `不支持的文件类型(${raw}):属主 / 镜像只能是 .py 或 .ts .tsx .mts .cts .js .jsx .mjs .cjs`,
  ],
];

export function parseTarget(raw, { needsSupportedExtension = true } = {}) {
  const index = raw.indexOf("::");
  const rawPath = (index === -1 ? raw : raw.slice(0, index)).trim().replace(/\\/g, "/");
  const parts = {
    normalized: rawPath.replace(/^(?:\.\/)+/, ""),
    symbol: index === -1 ? null : raw.slice(index + 2).trim(),
    strict: needsSupportedExtension,
  };
  const failed = PATH_CHECKS.find(([bad]) => bad(parts));
  if (failed) return { problem: failed[1](raw) };
  return { path: parts.normalized, symbol: parts.symbol, raw, key: `${parts.normalized}::${parts.symbol ?? ""}` };
}

// ------------------------------------------------------------ 结构校验

function checkStringList(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string" && item.length > 0);
}

const isScalar = (value) => typeof value === "string" || (typeof value === "number" && Number.isFinite(value));

const isFilledString = (value) => typeof value === "string" && value.trim() !== "";

const isAttrOps = (ops) => Array.isArray(ops) && ops.length > 0 && ops.every((op) => typeof op === "string" && ATTR_OPS.has(op));

/** forbid.attrs 的一项:{"name": "属性名", "ops": ["<", "-"]}(与 Python 侧同一结构,TS 侧不匹配)。 */
const isAttrEntry = (entry) => {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
  const keys = Object.keys(entry);
  if (keys.length !== ATTR_KEYS.length || !ATTR_KEYS.every((key) => keys.includes(key))) return false;
  return typeof entry.name === "string" && ATTR_NAME.test(entry.name) && isAttrOps(entry.ops);
};

/** forbid.ignore 的一项:字符串(字符串常量 / 正则源码)或取值集合(字符串 / 数字数组)。 */
const isIgnoreEntry = (entry) => typeof entry === "string" || (Array.isArray(entry) && entry.length > 0 && entry.every(isScalar));

const listOf = (check) => (value) => Array.isArray(value) && value.every(check);

/** forbid 各字段:[字段, 合法吗, 不合法时的说明]。 */
const FORBID_CHECKS = [
  ["calls", checkStringList, "forbid.calls 必须是字符串数组"],
  ["columns", checkStringList, "forbid.columns 必须是字符串数组"],
  ["regex", checkStringList, "forbid.regex 必须是字符串数组"],
  ["attrs", listOf(isAttrEntry), 'forbid.attrs 必须是 {"name": "属性名", "ops": ["<", "-"]} 对象数组'],
  ["values", listOf(isScalar), "forbid.values 只能是字符串或数字的数组(不支持 null / 布尔 / 对象)"],
  ["ignore", listOf(isIgnoreEntry), "forbid.ignore 只能是字符串或「字符串 / 数字数组」的数组"],
];

function forbidProblems(forbid) {
  if (forbid === undefined) return [];
  if (!forbid || typeof forbid !== "object" || Array.isArray(forbid)) return ["forbid 必须是对象"];
  const problems = Object.keys(forbid)
    .filter((key) => !FORBID_KEYS.includes(key))
    .map((key) => `forbid 里有不认识的字段 ${key}(只能写 ${FORBID_KEYS.join(" / ")})`);
  for (const [key, valid, problem] of FORBID_CHECKS) if (forbid[key] !== undefined && !valid(forbid[key])) problems.push(problem);
  return problems;
}

/** [字段, 合法吗, 不合法时的说明, 必填]。 */
const FIELD_CHECKS = [
  ["name", isFilledString, "缺少 name(规则名)", true],
  ["owner", isFilledString, "缺少 owner(属主路径)", true],
  ["desc", isFilledString, "缺少 desc(一句话说明这条规则)", true],
  ["mirror", checkStringList, "mirror 必须是路径字符串数组", false],
  ["fixture", isFilledString, "fixture 必须是路径字符串", false],
];

function fieldProblems(rule) {
  const problems = Object.keys(rule)
    .filter((key) => !RULE_KEYS.includes(key))
    .map((key) => `有不认识的字段 ${key}(只能写 ${RULE_KEYS.join(" / ")})`);
  for (const [field, valid, problem, required] of FIELD_CHECKS) {
    if ((required || rule[field] !== undefined) && !valid(rule[field])) problems.push(problem);
  }
  return [...problems, ...forbidProblems(rule.forbid)];
}

/** 结构合法的规则再解析路径;路径问题也算结构问题。-> { rule } | { problems } */
function buildRule(raw, index, line) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { problems: ["每条规则必须是一个对象"] };
  const problems = fieldProblems(raw);
  if (problems.length > 0) return { problems };
  const owner = parseTarget(raw.owner);
  const mirrors = (raw.mirror ?? []).map((mirror) => parseTarget(mirror));
  const fixture = raw.fixture === undefined ? null : parseTarget(raw.fixture, { needsSupportedExtension: false });
  const pathProblems = [owner, ...mirrors, fixture].filter((target) => target?.problem).map((target) => target.problem);
  if (pathProblems.length > 0) return { problems: pathProblems };
  return { rule: { index, line, name: raw.name, owner, mirrors, fixture: fixture?.path ?? null, forbid: normalizeForbid(raw.forbid) } };
}

function normalizeForbid(forbid = {}) {
  const ignore = forbid.ignore ?? [];
  return {
    values: forbid.values ?? [],
    calls: forbid.calls ?? [],
    regex: forbid.regex ?? [],
    columns: forbid.columns ?? [],
    attrs: forbid.attrs ?? [],
    ignoreStrings: new Set(ignore.filter((entry) => typeof entry === "string")),
    ignoreSets: new Set(ignore.filter(Array.isArray).map((entry) => valueSetKey(entry.map(taggedValue))?.key).filter(Boolean)),
  };
}

/** 登记表里的字符串 / 数字 -> 与 features 一致的带类型前缀的值。 */
export function taggedValue(value) {
  return typeof value === "string" ? `s:${value}` : `n:${value}`;
}

/**
 * 顶层 `exclude`:路径里含这些片段(相对扫描目录的 POSIX 路径,前面补 `/` 再匹配,如 `"/gallery/"`)的文件不参与霰弹三条规则;
 * 与 EasyFrame 运行器 `gates.json` 的 `shotgun.exclude` 同一口径。写法不对记一条硬失败,当作没写。
 */
function excludeOf(value, errors) {
  if (value === undefined) return [];
  if (checkStringList(value)) return value;
  errors.push(registryError(1, '顶层 exclude 必须是路径片段字符串数组,例如 {"exclude": ["/gallery/"], "rules": [...]}。'));
  return [];
}

/** 解析登记表文本。-> { rules, exclude, noise, errors };errors 非空时 rules 只含结构合法的那些。 */
export function parseRegistry(text) {
  let json;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return { rules: [], exclude: [], noise: [], errors: [registryError(jsonErrorLine(text, error), `不是合法的 JSON(${error.message})——请修正这一行附近的格式。${FORMAT_HINT}`)] };
  }
  if (!json || typeof json !== "object" || Array.isArray(json) || !Array.isArray(json.rules)) {
    return { rules: [], exclude: [], noise: [], errors: [registryError(1, `顶层必须是 {"rules": [...]}——${FORMAT_HINT}`)] };
  }
  const errors = Object.keys(json)
    .filter((key) => !TOP_KEYS.includes(key))
    .map((key) => registryError(1, `顶层有不认识的字段 ${key}——顶层只能有 ${TOP_KEYS.join(" / ")}。`));
  const exclude = excludeOf(json.exclude, errors);
  const rules = [];
  const seenNames = new Map();
  json.rules.forEach((raw, index) => {
    const name = raw?.name;
    const nth = seenNames.get(name) ?? 0;
    seenNames.set(name, nth + 1);
    const line = ruleLine(text, { name, index, nth });
    const built = buildRule(raw, index, line);
    const label = typeof name === "string" ? `规则「${name}」` : `第 ${index + 1} 条规则`;
    for (const problem of built.problems ?? []) errors.push(registryError(line, `${label}${problem}——${FORMAT_HINT}`));
    if (built.rule) rules.push(built.rule);
  });
  const noise = parseNoise(json.noise, text);
  return { rules, exclude, noise: noise.entries, errors: [...errors, ...uniquenessErrors(rules), ...noise.errors] };
}

// ------------------------------------------------------------ 检测器噪声

/** noise 条目在登记表里的行号:clone 按目标串找,values 按 reason 找;找不到退回 "noise" 键所在行。 */
function noiseLine(text, raw) {
  const fallback = /"noise"\s*:/.exec(text);
  const base = fallback ? fallback.index : 0;
  const probe = typeof raw?.clone === "string" ? raw.clone : typeof raw?.reason === "string" ? raw.reason : null;
  if (probe !== null) {
    const at = text.indexOf(JSON.stringify(probe).slice(1, -1), base);
    if (at !== -1) return lineAt(text, at);
  }
  return fallback ? lineAt(text, fallback.index) : 1;
}

function noiseShapeProblems(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return ["必须是一个对象"];
  const problems = Object.keys(raw)
    .filter((key) => !NOISE_KEYS.includes(key))
    .map((key) => `有不认识的字段 ${key}(只能写 ${NOISE_KEYS.join(" / ")})`);
  if (!isFilledString(raw.reason)) problems.push("缺少 reason(写明为什么这不是业务规则)");
  const kinds = ["values", "clone"].filter((key) => raw[key] !== undefined);
  if (kinds.length !== 1) problems.push("values 与 clone 必须且只能写一个");
  return problems;
}

/** 结构合法的 noise 条目 -> { entry } | { problems }。 */
function buildNoise(raw, line) {
  const problems = noiseShapeProblems(raw);
  if (problems.length > 0) return { problems };
  if (raw.values !== undefined) {
    if (!Array.isArray(raw.values) || !raw.values.every(isScalar)) return { problems: ["values 必须是字符串 / 数字数组"] };
    const unique = [...new Set(raw.values.map(taggedValue))].sort();
    if (unique.length < 2) return { problems: ["values 至少要有 2 个不同的值(与检测器的取值集合口径一致)"] };
    // 全是数字的集合检测器不认(见 valueSetKey),登记了也只会作为「没有出处」提示。
    const set = valueSetKey(unique) ?? { key: JSON.stringify(unique), display: `{${unique.map((value) => value.slice(2)).join(", ")}}` };
    return { entry: { kind: "values", key: set.key, display: set.display, reason: raw.reason, line } };
  }
  if (!isFilledString(raw.clone)) return { problems: ["clone 必须是「相对路径::函数或 Class.method」字符串"] };
  const target = parseTarget(raw.clone);
  if (target.problem) return { problems: [target.problem] };
  if (target.symbol === null) return { problems: [`clone 缺少 ::函数名(${raw.clone})`] };
  return { entry: { kind: "clone", target, reason: raw.reason, line } };
}

/** 顶层 noise -> { entries, errors };不写 = 没有登记的噪声。 */
export function parseNoise(noise, text = "") {
  if (noise === undefined) return { entries: [], errors: [] };
  if (!Array.isArray(noise)) return { entries: [], errors: [registryError(noiseLine(text, null), `噪声登记 noise 必须是数组——${FORMAT_HINT}`)] };
  const entries = [];
  const errors = [];
  noise.forEach((raw, index) => {
    const line = noiseLine(text, raw);
    const built = buildNoise(raw, line);
    for (const problem of built.problems ?? []) errors.push(registryError(line, `噪声登记第 ${index + 1} 条${problem}——${FORMAT_HINT}`));
    if (built.entry) entries.push(built.entry);
  });
  return { entries, errors };
}

function uniquenessErrors(rules) {
  const errors = [];
  const byName = new Map();
  const byOwner = new Map();
  for (const rule of rules) {
    const sameName = byName.get(rule.name);
    if (sameName) errors.push(registryError(rule.line, `规则名「${rule.name}」重复登记(另见第 ${sameName.line} 行)——每条规则只登记一次,请合并或改名。`));
    const sameOwner = byOwner.get(rule.owner.key);
    if (sameOwner) {
      errors.push(registryError(rule.line, `规则「${rule.name}」与「${sameOwner.name}」的属主都是 ${rule.owner.raw}——一个属主只登记一条规则,请合并。`));
    }
    byName.set(rule.name, sameName ?? rule);
    byOwner.set(rule.owner.key, sameOwner ?? rule);
  }
  return errors;
}
