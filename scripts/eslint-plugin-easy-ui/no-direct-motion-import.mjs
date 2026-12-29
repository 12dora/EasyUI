// easy-ui/no-direct-motion-import:宿主直接引动画库(motion / framer-motion / react-spring)。
//
// 各页自己 import 动画库,时长、缓动、reduced-motion 处理就各写各的,同一个动作在不同页
// 的手感不一样,首屏也平白多背一份动画运行时。统一用 EasyUI 的动效原语:
// Reveal / DataRegion / TabSwitch / CollapseReveal,列表与卡片网格用 List / CardGrid 的出入场。
// 只引类型(`import type` / 全是 `type` 说明符)不产生运行时依赖,放行。
// 确有历史原因的文件走 options.allow;单点例外写
// `// eslint-disable-next-line easy-ui/no-direct-motion-import -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

const EXACT_PACKAGES = new Set(["motion", "framer-motion", "react-spring"]);
const PACKAGE_PREFIXES = ["motion/", "framer-motion/", "react-spring/", "@react-spring/"];

/** 模块名是否属于被禁的动画库(含子路径,不含 `motion-dom` 这类同前缀的别的包)。 */
export function isMotionLibrary(source) {
  if (typeof source !== "string") return false;
  return EXACT_PACKAGES.has(source) || PACKAGE_PREFIXES.some((prefix) => source.startsWith(prefix));
}

/** `import type {…}` 或 `import { type A, type B }`:编译后整句消失。 */
function isTypeOnlyImport(node) {
  if (node.importKind === "type") return true;
  const specifiers = node.specifiers ?? [];
  return specifiers.length > 0 && specifiers.every((specifier) => specifier.importKind === "type");
}

function isTypeOnlyExport(node) {
  return node.exportKind === "type";
}

export const noDirectMotionImport = {
  meta: {
    type: "suggestion",
    docs: { description: "宿主不要直接引入动画库,用 EasyUI 的动效原语。" },
    schema: [{ type: "object", properties: ALLOW_PROPERTY, additionalProperties: false }],
    messages: {
      directMotion:
        "直接引入动画库 `{{source}}`:改用 EasyUI 动效原语(Reveal / DataRegion / TabSwitch / CollapseReveal,列表用 List / CardGrid 的出入场)。",
    },
  },
  create(context) {
    if (isAllowedFile(context, context.options[0])) return {};
    const check = (node, source) => {
      if (isMotionLibrary(source)) context.report({ node, messageId: "directMotion", data: { source } });
    };
    return {
      ImportDeclaration(node) {
        if (!isTypeOnlyImport(node)) check(node, node.source.value);
      },
      ExportNamedDeclaration(node) {
        if (node.source && !isTypeOnlyExport(node)) check(node, node.source.value);
      },
      ExportAllDeclaration(node) {
        if (!isTypeOnlyExport(node)) check(node, node.source.value);
      },
      ImportExpression(node) {
        if (node.source.type === "Literal") check(node, node.source.value);
      },
      CallExpression(node) {
        const [argument] = node.arguments;
        if (node.callee.type === "Identifier" && node.callee.name === "require" && argument?.type === "Literal") {
          check(node, argument.value);
        }
      },
    };
  },
};
