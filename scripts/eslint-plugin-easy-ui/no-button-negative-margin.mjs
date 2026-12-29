// easy-ui/no-button-negative-margin:Button 的 className 里不写负外边距(`-m-*` / `-ml-*` / `-mr-*` / `-mx-*` / `-my-*` / `-ms-*` / `-me-*`)。
// 负外边距把按钮推出容器:放在单行省略(overflow hidden)的表格格子里时,内边距区的悬停底色与焦点环被裁(巡检 table-cell-clipped-control)。
// 想让链接文字与列头 / 次行对齐,用 `<Button variant="link" inline>`(无内边距);不要拿负外边距抵消内边距。
// 只看静态写死的完整类名(字面量、模板串、三元 / 逻辑式、cn() / clsx() 实参),外加这些位置里同文件 `const X = "…"` 的标识符(`cn(ALIGN)` / `${ALIGN} w-full` 都解析)。
// 零值(`-m-0` / `-ml-[0px]`)不报;任意值 `ml-[-8px]` 报。`<Radio.Button>` 等成员表达式不算按钮,只有 `import * as UI from "@easy-enterprise/ui"` 的 `<UI.Button>` 算。
// 选项 components:另外按 Button 处理的组件名(宿主的按钮包装);allow:整文件 glob。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";
import { baseUtility, collectCompleteClassText, createCompleteClassCollector, isClassAttribute, splitClassTokens } from "./class-tokens.mjs";

const DEFAULT_COMPONENTS = ["Button", "GuardedButton"];
const LIBRARY_MODULE = /^@easy-enterprise\/ui(?:\/|$)/;

/** 负外边距工具类本体(变体前缀与 `!` 已剥):四周 / 左右 / 上下 / 左 / 右 / 逻辑起止。上 / 下单边(`-mt` / `-mb`)不管。 */
const NEGATIVE_UTILITY = /^-m[lrxyse]?-(.+)$/;
/** 任意值写法:`ml-[-8px]` / `m-[-4px]`(没有前导 `-` 也是负外边距)。 */
const ARBITRARY_UTILITY = /^m[lrxyse]?-\[(.+)\]$/;
/** 零值(`0` / `0px` / `-0.0rem`):`-ml-0` 与 `ml-[-0px]` 都是 0,推不出容器。 */
const ZERO_VALUE = /^-?0(?:\.0+)?(?:px|rem|em|%)?$/;

const isNegativeValue = (value) => value.startsWith("-") && !ZERO_VALUE.test(value);

function isNegativeMargin(utility) {
  const arbitrary = ARBITRARY_UTILITY.exec(utility);
  if (arbitrary) return isNegativeValue(arbitrary[1]);
  const negative = NEGATIVE_UTILITY.exec(utility);
  if (!negative) return false;
  const value = negative[1];
  const bracket = /^\[(.+)\]$/.exec(value);
  if (bracket) return !bracket[1].startsWith("-") && !ZERO_VALUE.test(bracket[1]);
  return value !== "0";
}

/** `import * as Ns from "@easy-enterprise/ui…"` 的本地名:只有它们的 `<Ns.Button>` 才是 EasyUI 的按钮。 */
function libraryNamespaces(program) {
  const names = new Set();
  for (const statement of program.body) {
    if (statement.type !== "ImportDeclaration" || !LIBRARY_MODULE.test(String(statement.source.value))) continue;
    for (const specifier of statement.specifiers) if (specifier.type === "ImportNamespaceSpecifier") names.add(specifier.local.name);
  }
  return names;
}

/** 元素名;`<Ns.Button>` 只在 Ns 是 EasyUI 的命名空间导入时才算(`<Radio.Button>` 等别家组件不算)。 */
function elementName(name, namespaces) {
  if (name.type === "JSXIdentifier") return name.name;
  if (name.type === "JSXMemberExpression" && name.object.type === "JSXIdentifier" && namespaces.has(name.object.name)) return name.property.name;
  return null;
}

/** 同文件里 `const X = <静态类名>` 的初始值节点;解析不到返回 null。 */
function constInit(context, identifier) {
  let scope = context.sourceCode.getScope(identifier);
  while (scope) {
    const variable = scope.set.get(identifier.name);
    if (variable) {
      const def = variable.defs[0];
      const declaration = def?.parent;
      return def?.type === "Variable" && declaration?.kind === "const" && def.node.id.type === "Identifier" ? def.node.init : null;
    }
    scope = scope.upper;
  }
  return null;
}

/** className 里的完整类名片段;`cn(ALIGN)` / `\`${ALIGN} x\`` / 三元里的同文件 const 标识符一并解析(visiting 防 const 互相引用成环)。 */
function classPieces(context, expression) {
  const visiting = new Set();
  const collect = createCompleteClassCollector((recurse) => ({
    Identifier(node) {
      if (visiting.has(node.name)) return [];
      visiting.add(node.name);
      try {
        const init = constInit(context, node);
        return init ? recurse(init) : [];
      } finally {
        visiting.delete(node.name);
      }
    },
  }));
  return collect(expression);
}

function attributePieces(context, attr) {
  if (attr.value?.type === "Literal") return collectCompleteClassText(attr.value);
  if (attr.value?.type === "JSXExpressionContainer") return classPieces(context, attr.value.expression);
  return [];
}

export const noButtonNegativeMargin = {
  meta: {
    type: "problem",
    docs: { description: "Button 的 className 不写负外边距;行内对齐用 `variant=\"link\" inline`。" },
    schema: [
      {
        type: "object",
        properties: { ...ALLOW_PROPERTY, components: { type: "array", items: { type: "string" }, uniqueItems: true } },
        additionalProperties: false,
      },
    ],
    messages: {
      negativeMargin:
        "{{name}} 的 className 有负外边距 `{{token}}`:按钮会伸出容器,在省略格子里悬停底色 / 焦点环被裁。链接文字要与列头对齐用 `<Button variant=\"link\" inline>`;其它位置调整容器布局。",
    },
  },
  create(context) {
    const options = context.options[0] ?? {};
    if (isAllowedFile(context, options)) return {};
    const components = new Set([...DEFAULT_COMPONENTS, ...(options.components ?? [])]);
    const namespaces = libraryNamespaces(context.sourceCode.ast);
    return {
      JSXOpeningElement(node) {
        const name = elementName(node.name, namespaces);
        if (!name || !components.has(name)) return;
        for (const attr of node.attributes) {
          if (attr.type !== "JSXAttribute" || !isClassAttribute(attr) || attr.name.name !== "className") continue;
          const token = splitClassTokens(attributePieces(context, attr)).find((item) => isNegativeMargin(baseUtility(item)));
          if (token) context.report({ node: attr, messageId: "negativeMargin", data: { name, token } });
        }
      },
    };
  },
};
