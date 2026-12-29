// easy-ui/no-raw-format:宿主手写日期 / 数字 / 金额格式化。
//
// `toLocaleString()`、`Intl.*Format`、`dayjs().format()` 的输出取决于运行环境的时区与语言:
// 服务端渲染与浏览器水合不一致(hydration mismatch)、同一时刻在不同页显示成不同日历日、
// 金额小数位与千分位各写各的。统一用 `@easy-enterprise/ui/format`:
// formatDate / formatDateTime / formatTime / formatDateLabel / formatMoney / formatNumber /
// formatPercent,JSX 里的金额用 <Money>。它们默认按业务时区(Asia/Shanghai)与固定 locale 输出。
//   (a) 成员调用 `.toLocaleString(` / `.toLocaleDateString(` / `.toLocaleTimeString(`;
//   (b) `new Intl.DateTimeFormat(` / `NumberFormat` / `RelativeTimeFormat`,以及不带 new 的同样写法;
//       紧接 `.resolvedOptions()` 的放行(只读环境默认值,如时区,不格式化);`.formatToParts` 要格式化,照报;
//   (c) 成员链根是 `dayjs(...)` 调用的 `.format(`,如 `dayjs(x).format()`、`dayjs(x).tz(z).format()`、
//       `dayjs.tz(x, z).format()`、`dayjs.utc(x).format()`。别的根上的 `.format(` 不管;
//       `dayjs.duration(...)` 是时长不是日期,放行。
// 选项:`allow`(整文件放行 glob,默认无)、`dayjsNames`(视作 dayjs 的标识符,默认 ["dayjs"])。
// 单点例外写 `// eslint-disable-next-line easy-ui/no-raw-format -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

const LOCALE_METHODS = new Set(["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]);
const INTL_CONSTRUCTORS = new Set(["DateTimeFormat", "NumberFormat", "RelativeTimeFormat"]);
const DEFAULT_DAYJS_NAMES = ["dayjs"];

/** 成员表达式的属性名(`.a` 或 `["a"]`),其余计算键返回 undefined。 */
function memberName(member) {
  if (!member.computed) return member.property.type === "Identifier" ? member.property.name : undefined;
  return member.property.type === "Literal" && typeof member.property.value === "string"
    ? member.property.value
    : undefined;
}

/** 剥掉可选链 / 非空断言 / 类型断言等不改变求值的包装。 */
function unwrap(node) {
  let current = node;
  while (
    current &&
    (current.type === "ChainExpression" ||
      current.type === "TSNonNullExpression" ||
      current.type === "TSAsExpression" ||
      current.type === "TSSatisfiesExpression")
  ) {
    current = current.expression;
  }
  return current;
}

/** `Intl.X` / `globalThis.Intl.X` 里的 X;不是 Intl 构造器返回 undefined。 */
/** `Intl` 或 `globalThis.Intl` / `window.Intl` 这类以 Intl 结尾的成员。 */
function isIntlOwner(owner) {
  if (owner?.type === "Identifier") return owner.name === "Intl";
  return owner?.type === "MemberExpression" && memberName(owner) === "Intl";
}

export function intlConstructorName(callee) {
  const node = unwrap(callee);
  if (node?.type !== "MemberExpression") return undefined;
  const name = memberName(node);
  if (name === undefined || !INTL_CONSTRUCTORS.has(name)) return undefined;
  return isIntlOwner(unwrap(node.object)) ? name : undefined;
}

/** `new Intl.X(…).resolvedOptions()`:只读取环境默认值(如时区),不格式化任何值,放行。formatToParts 要格式化,照报。 */
function isResolvedOptionsTarget(node) {
  const { parent } = node;
  return parent?.type === "MemberExpression" && parent.object === node && memberName(parent) === "resolvedOptions";
}

/**
 * 成员链(`a(...).b.c(...)`)的根标识符,同时记下链上是否出现过调用与 `duration`。
 * `dayjs.format()` 这种链上没有调用的不算日期格式化,由调用方按 hasCall 过滤。
 */
function chainRoot(start) {
  let current = unwrap(start);
  let hasCall = false;
  let viaDuration = false;
  for (;;) {
    if (current?.type === "CallExpression") {
      hasCall = true;
      current = unwrap(current.callee);
    } else if (current?.type === "MemberExpression") {
      if (memberName(current) === "duration") viaDuration = true;
      current = unwrap(current.object);
    } else break;
  }
  return { root: current?.type === "Identifier" ? current.name : undefined, hasCall, viaDuration };
}

/** `<根为 dayjs 调用的链>.format(...)`。 */
export function isDayjsFormatCall(node, dayjsNames) {
  const callee = unwrap(node.callee);
  if (callee?.type !== "MemberExpression" || memberName(callee) !== "format") return false;
  const { root, hasCall, viaDuration } = chainRoot(callee.object);
  return root !== undefined && hasCall && !viaDuration && dayjsNames.includes(root);
}

/** 成员调用 `.toLocale*String(`;返回方法名。 */
export function localeMethodName(node) {
  const callee = unwrap(node.callee);
  if (callee?.type !== "MemberExpression") return undefined;
  const name = memberName(callee);
  return name !== undefined && LOCALE_METHODS.has(name) ? name : undefined;
}

export const noRawFormat = {
  meta: {
    type: "suggestion",
    docs: {
      description: "宿主不要手写 toLocaleString / Intl.*Format / dayjs().format,用 @easy-enterprise/ui/format。",
    },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          dayjsNames: {
            type: "array",
            items: { type: "string" },
            description: "视作 dayjs 的标识符(默认 [\"dayjs\"]),如 moment 的别名。",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      rawLocale:
        "`.{{name}}()` 的输出随运行环境的时区 / 语言变化:日期用 formatDate / formatDateTime / formatTime / formatDateLabel,金额用 formatMoney(JSX 里用 <Money>),数字用 formatNumber,百分比用 formatPercent(均来自 @easy-enterprise/ui/format)。",
      rawIntl:
        "`Intl.{{name}}` 手写格式化会各页不一致:改用 @easy-enterprise/ui/format 的 formatDate / formatDateTime / formatTime / formatNumber / formatMoney / formatPercent。",
      rawDayjs:
        "`dayjs(…).format()` 默认按浏览器本地时区输出:改用 @easy-enterprise/ui/format 的 formatDate / formatDateTime / formatTime / formatDateLabel(默认业务时区 Asia/Shanghai)。",
    },
  },
  create(context) {
    const options = context.options[0];
    if (isAllowedFile(context, options)) return {};
    const dayjsNames = options?.dayjsNames ?? DEFAULT_DAYJS_NAMES;
    const checkIntl = (node) => {
      if (isResolvedOptionsTarget(node)) return;
      const name = intlConstructorName(node.callee);
      if (name !== undefined) context.report({ node, messageId: "rawIntl", data: { name } });
    };
    return {
      NewExpression: checkIntl,
      CallExpression(node) {
        const name = localeMethodName(node);
        if (name !== undefined) context.report({ node, messageId: "rawLocale", data: { name } });
        else if (isDayjsFormatCall(node, dayjsNames)) context.report({ node, messageId: "rawDayjs" });
        else checkIntl(node);
      },
    };
  },
};
