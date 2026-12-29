// 霰弹门禁:检测器噪声(不是业务规则的重复)。只依赖 node 内置模块。
//
// 两层(Python 与 TS 两套实现同一口径,见 docs/GATES.md「霰弹门禁 · 检测器噪声」):
//   内置(所有宿主,不用配置)
//     - 取值集合的成员全是运算符 / 标点(没有字母、数字;"-0" / "+0" 也算),如 {<, <=, >, >=}、{"", -0};
//     - 成员全是中文数字(一二三四五六七八九十百千零〇两),如 {一, 二, 三, 四};
//     - 成员全是语言类型名(int / number / string …,含 JS `typeof` 的全部返回值),如 {number, string}——
//       `typeof x === "string" || typeof x === "number"` 这类判定也由这条忽略(唯一实现);
//     - 测试辅助文件(*.test-mocks.* / *.test-support.* / *.test-kit.* / *-test-kit.* / *.mocks.* / *.fixture.* / *.fixtures.*)
//       与测试文件一样不扫(见 shotgun-core.mjs collectProductionFiles)。
//   登记(shotgun-owners.json 顶层 "noise",解析见 shotgun-registry.mjs parseNoise)
//     - {"values": [...], "reason": "…"}:这组取值在哪里出现都不报 shotgun-valueset;
//     - {"clone": "路径::函数或 Class.method", "reason": "…"}:该函数(连同嵌套在里面的函数)不当 shotgun-clone 的成员。
// 计数(「检测器噪声忽略 N 处(内置 a / 登记 b)」):噪声取值集合按所在文件数计(只看跨 ≥ 2 个文件的组),
// 克隆按剔除的成员数计;内置与登记都命中时算内置。
// 噪声只作用于 shotgun-valueset / shotgun-clone;登记过属主的规则(shotgun-owner)照常报。

/** 测试辅助文件:与测试文件一样不扫。 */
export const TEST_SUPPORT_FILE = /(?:\.(?:test-mocks|test-support|test-kit|mocks|fixtures?)|-test-kit)\.(?:ts|tsx|mts)$/;

export function isTestSupportFile(rel) {
  return TEST_SUPPORT_FILE.test(rel);
}

const PUNCTUATION_ONLY = /^[^\p{L}\p{N}]*$/u;
const SIGNED_ZERO = new Set(["-0", "+0"]);
const CHINESE_NUMERAL = /^[一二三四五六七八九十百千零〇两]+$/u;
const TYPE_NAMES = new Set([
  "int", "float", "str", "bool", "bytes", "number", "string", "boolean", "bigint", "symbol", "object", "undefined",
  "function", "null", "list", "dict", "tuple", "set",
]);

/** 内置噪声:[名称, 成员(去掉类型前缀的文本)全部满足吗]。按顺序取第一个命中的。 */
export const BUILTIN_NOISE = [
  ["punctuation", (member) => PUNCTUATION_ONLY.test(member) || SIGNED_ZERO.has(member)],
  ["chinese-numeral", (member) => CHINESE_NUMERAL.test(member)],
  ["type-name", (member) => TYPE_NAMES.has(member)],
];

/** 取值集合的键(shotgun-extract.mjs valueSetKey 的 key)-> 命中的内置噪声名,或 null。 */
export function builtinNoiseOf(key) {
  let tagged;
  try {
    tagged = JSON.parse(key);
  } catch {
    return null;
  }
  if (!Array.isArray(tagged) || tagged.length === 0) return null;
  const members = tagged.map((value) => (value === "null" ? "null" : String(value).slice(2)));
  const hit = BUILTIN_NOISE.find(([, matches]) => members.every(matches));
  return hit ? hit[0] : null;
}

/**
 * 一次扫描的噪声上下文。entries = 登记表 noise 的解析结果(结构合法、落地通过的)。
 * cloneKeyOf(file, name) 由调用方给:把成员换算成 `相对登记表目录的路径::函数名`。
 */
export function noiseContext(entries = [], { cloneKeyOf = () => null } = {}) {
  const values = new Map(entries.filter((entry) => entry.kind === "values").map((entry) => [entry.key, entry]));
  const clones = new Map(entries.filter((entry) => entry.kind === "clone").map((entry) => [entry.target.key, entry]));
  const counts = { builtin: 0, registered: 0 };
  const matchedValues = new Set();
  return {
    counts,
    /** 这组取值是不是噪声:-> "builtin" | "registered" | null(内置优先)。 */
    valuesetKind(key) {
      if (builtinNoiseOf(key)) return "builtin";
      if (values.has(key)) {
        matchedValues.add(key);
        return "registered";
      }
      return null;
    },
    /** 登记过的取值集合在本侧代码里出现过(哪怕只在一个文件里),不算陈旧。 */
    seeValues(key) {
      if (values.has(key)) matchedValues.add(key);
    },
    hasClones: () => clones.size > 0,
    isCloneNoise(file, name) {
      return clones.size > 0 && clones.has(cloneKeyOf(file, name));
    },
    add(kind, count) {
      counts[kind] += count;
    },
    /** 登记了却在本侧代码里一处也没出现的取值集合(只提示)。 */
    staleValues: () => [...values.values()].filter((entry) => !matchedValues.has(entry.key)),
  };
}
