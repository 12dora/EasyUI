// className 静态文本的收集与 Tailwind 工具类的拆解 —— 两条 easy-ui 规则共用。
//
// 只看**静态**写死的类名:字符串字面量、模板字符串的 quasis,以及它们出现在
// 三元 / 逻辑表达式 / cn()·clsx() 实参 / 数组 / 对象键里的情形。变量里的类名追不过去,
// 也不该追 —— 门禁只为挡住"在 JSX 上手写一个表面配方"这种最常见的写法。

/** 规则只看这些 JSX 属性:`className` 以及 antd 风格的 `xxxClassName`。 */
export function isClassAttribute(node) {
  if (node.name?.type !== "JSXIdentifier") return false;
  const name = node.name.name;
  return name === "className" || name.endsWith("ClassName");
}

const quasiText = (quasi) => quasi.value.cooked ?? quasi.value.raw;

/** 工具函数名:这些调用的实参才是类名(其它调用的实参可能是任何东西)。 */
const CLASS_HELPERS = new Set(["cn", "clsx", "cx", "classNames", "classnames", "twMerge", "twJoin"]);

/** 模板字符串里紧贴 `${}` 的半截 token(`bg-${tone}`)不是完整类名:去掉,免得被当成拼错。 */
function completeQuasis(node) {
  const last = node.quasis.length - 1;
  return node.quasis.map((quasi, index) => {
    let text = quasiText(quasi);
    if (index > 0) text = text.replace(/^\S+/, "");
    if (index < last) text = text.replace(/\S+$/, "");
    return text;
  });
}

const STRICT_OVERRIDES = (collect) => ({
  TemplateLiteral: (node) => [...completeQuasis(node), ...node.expressions.flatMap(collect)],
  CallExpression: (node) => (node.callee.type === "Identifier" && CLASS_HELPERS.has(node.callee.name) ? node.arguments.flatMap(collect) : []),
});

function createCollector(overrides) {
  const collect = (node) => {
    const collector = node ? table[node.type] : undefined;
    return collector ? collector(node) : [];
  };
  const table = {
    Literal: (node) => (typeof node.value === "string" ? [node.value] : []),
    TemplateLiteral: (node) => [...node.quasis.map(quasiText), ...node.expressions.flatMap(collect)],
    JSXExpressionContainer: (node) => collect(node.expression),
    ConditionalExpression: (node) => [...collect(node.consequent), ...collect(node.alternate)],
    LogicalExpression: (node) => [...collect(node.left), ...collect(node.right)],
    CallExpression: (node) => node.arguments.flatMap(collect),
    ArrayExpression: (node) => node.elements.flatMap((element) => (element ? collect(element) : [])),
    ObjectExpression: (node) => node.properties.flatMap((property) => collect(property.key)),
    TSAsExpression: (node) => collect(node.expression),
    TSSatisfiesExpression: (node) => collect(node.expression),
    ...overrides?.(collect),
  };
  return collect;
}

/** className 属性值(或其中任一子表达式)里的静态文本片段。 */
export const collectClassText = createCollector();

/**
 * 只含「完整」类名的静态文本片段:模板字符串紧贴 `${}` 的半截 token 被丢掉,
 * 调用只认 cn / clsx / cx / classNames / twMerge 等类名工具。用于「类名是否存在」这类不容许误报的判定。
 */
export const collectCompleteClassText = createCollector(STRICT_OVERRIDES);

/**
 * 同 collectCompleteClassText,另加调用方的节点处理(如把同文件 `const X = "…"` 的标识符解析成它的初始值)。
 * @param {(collect: (node: object) => string[]) => Record<string, (node: object) => string[]>} extra
 */
export const createCompleteClassCollector = (extra) => createCollector((collect) => ({ ...STRICT_OVERRIDES(collect), ...extra(collect) }));

/** 文本片段 -> 以空白切开的类名 token。 */
export function splitClassTokens(pieces) {
  return pieces.flatMap((piece) => piece.split(/\s+/)).filter(Boolean);
}

/**
 * 去掉变体前缀与 important 标记后的工具类本体:`md:hover:!mt-[3px]` -> `mt-[3px]`。
 * 方括号里的冒号(`bg-[url(a:b)]`)不算变体分隔符。
 */
export function baseUtility(token) {
  let depth = 0;
  let start = 0;
  for (let index = 0; index < token.length; index += 1) {
    const char = token[index];
    if (char === "[") depth += 1;
    else if (char === "]") depth = Math.max(0, depth - 1);
    else if (char === ":" && depth === 0) start = index + 1;
  }
  return token.slice(start).replace(/^!/, "").replace(/!$/, "");
}
