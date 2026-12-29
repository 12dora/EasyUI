// easy-ui/badge-usage:徽标(Badge / StatusBadge)只表达状态、计数、异常,且跟在文字旁边。
//
// 四类问题(判定逻辑在 badge-usage-matcher.mjs,与 `easyui-doctor --suggest` 的 suggest-badge-usage 共用):
//   a. longText        —— 徽标里的字面文字超过约 6 个汉字 / 14 个字母(StatusBadge 内联 labels、defineStatusMap 的 label 一并查);
//   b. lonely / afterHeading —— 徽标是块级元素(div / p / li …)里唯一的内容(单独成行),或紧跟在 h1–h6 后面当装饰;
//   c. nonStatusColumn —— 表格列的 render 里放徽标,而列的 dataIndex / key / 标题不像状态(status / state / phase /
//                        result / level …,或 statusColumn 预设);数值列另由 no-badge-in-numeric-column 管,这里不重复报;
//   d. tooMany         —— 同一行(父元素)或同一张 *Card 里超过 3 枚;
//   e. removedTone     —— 0.14.0 删除的旧色调名(amber / pending / signal / evergreen / bond / faint / ink):
//                        `<Badge tone>`、`EnterpriseDependencyCard statusTone`、`ListRow leading={{ kind: "dot", tone }}` 的字面量(含三元 / `&&` / `||`)、
//                        同文件常量(`tone={x}`、`TONE[key]`)里的字面量、注解为 BadgeTone / ListDotTone 的变量,
//                        以及名字像色调表(`STATUS_TONE`、`DOT_TONE`)且含旧名的对象。
//                        TypeScript 只拦得住字面量属性,类型写松的对象表拦不住;`variant="category"` 的 bond 是分类色,放行;
//   f. attributeBadge  —— 徽标(Badge,含分类徽标与 `components` 里的自封装组件)用来显示属性:列标题 / 键名、字段标签
//                        (`label=`、「来源：」文字、dt / th)是来源、类型、种类、类别、分类、渠道、角色、范围、标签、题型。属性用文字,
//                        没有「题型」例外;StatusBadge 与状态列预设不查;
//   g. deltaBare       —— 从 `@easy-enterprise/ui` 导入的 `<Delta>` 没有 `caption`(涨跌幅必须带对比基准;`{...props}` 展开时不判);
//   h. antdTag         —— 从 antd 导入的 `<Tag color=…>` 当徽标用(带 `closable` 的输入框标签、FieldTagInput、有 `{...props}` 展开的不在此列)。
//                        g / h 只认具名导入,命名空间写法(`<antd.Tag>`、`<Ui.Delta>`)不查。
// a / b 是「用错了」,c / d 是「多半用错了」;门禁按条数棘轮,不区分级别。
//
// 选项:
//   allow      —— 整文件放行的 glob;测试 / 故事文件(`**/*.test.*` `**/*.spec.*` `**/*.stories.*`)始终放行;
//   components —— 在 Badge / StatusBadge 之外追加要盯的组件名;
//   statusKeys —— 判定状态列键名的正则**源码**(大小写不敏感),整体替换默认名单(见 DEFAULT_STATUS_KEYS)。
// 单点例外写 `// eslint-disable-next-line easy-ui/badge-usage -- <理由>`,理由必填。
import { ALLOW_PROPERTY, globToRegExp, isAllowedFile, relativeFilename } from "./allow-globs.mjs";
import {
  BADGE_MESSAGES,
  DEFAULT_BADGE_COMPONENTS,
  DEFAULT_STATUS_KEYS,
  DOT_COMPONENTS,
  TONE_PROP_BY_COMPONENT,
  classifyBadge,
  classifyMarker,
  compileKeyPattern,
  isCardTag,
  overflowFindings,
} from "./badge-usage-matcher.mjs";
import { collectConsts, dotToneLiterals, fieldLabelOf, isCategoryVariant, toneLiterals, toneMapDescriptor } from "./badge-usage-tones.mjs";

const DEFAULT_ALLOW_PATTERNS = ["**/*.test.*", "**/*.spec.*", "**/*.stories.*"].map(globToRegExp);
const COLUMN_IDENTITY_KEYS = new Set(["title", "dataIndex", "key"]);
const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression"]);
const SLOT_WRAPPERS = new Set(["LogicalExpression", "ConditionalExpression", "JSXExpressionContainer"]);
const TYPE_WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression"]);

function propertyName(property) {
  if (property.type !== "Property" || property.computed) return undefined;
  if (property.key.type === "Identifier") return property.key.name;
  return property.key.type === "Literal" ? String(property.key.value) : undefined;
}

function findProperty(object, name) {
  return object.properties.find((property) => propertyName(property) === name);
}

/** 无插值字符串 / 模板串的值(穿透类型包裹),其余 undefined。 */
function staticString(node) {
  if (!node) return undefined;
  if (TYPE_WRAPPERS.has(node.type)) return staticString(node.expression);
  if (node.type === "Literal") return typeof node.value === "string" ? node.value : undefined;
  if (node.type !== "TemplateLiteral" || node.expressions.length > 0) return undefined;
  return node.quasis[0]?.value.cooked ?? undefined;
}

function keyText(node) {
  if (node?.type !== "ArrayExpression") return staticString(node);
  return staticString(node.elements.at(-1) ?? undefined);
}

/** JSX 标签全名:`Badge`、`Ui.Card`。 */
function tagOf(nameNode) {
  if (nameNode.type === "JSXIdentifier") return nameNode.name;
  if (nameNode.type === "JSXMemberExpression") return `${tagOf(nameNode.object)}.${nameNode.property.name}`;
  return undefined;
}

function shortName(nameNode) {
  return tagOf(nameNode)?.split(".").pop();
}

function calleeName(callee) {
  if (callee.type === "Identifier") return callee.name;
  return callee.type === "MemberExpression" && !callee.computed ? callee.property.name : undefined;
}

function collapse(text) {
  return text.replace(/\s+/g, " ").trim();
}

/** 子节点里的字面文字拼成一段;没有字面文字返回 []。 */
function childTexts(element) {
  const parts = element.children.map((child) => {
    if (child.type === "JSXText") return child.value;
    return child.type === "JSXExpressionContainer" ? (staticString(child.expression) ?? "") : "";
  });
  const text = collapse(parts.join(""));
  return text ? [text] : [];
}

/** StatusBadge 内联 `labels={{ … }}` 的每个文案。 */
function labelTexts(opening) {
  const attr = opening.attributes.find((a) => a.type === "JSXAttribute" && a.name.name === "labels");
  const object = attr?.value?.type === "JSXExpressionContainer" ? attr.value.expression : undefined;
  if (object?.type !== "ObjectExpression") return [];
  return object.properties.map((property) => staticString(property.value)).filter((text) => text !== undefined).map(collapse);
}

function isMeaningful(child) {
  if (child.type === "JSXText") return child.value.trim() !== "";
  return !(child.type === "JSXExpressionContainer" && child.expression.type === "JSXEmptyExpression");
}

/** 徽标在父元素里占的位置:穿过 `cond && …` / 三元 / `{…}` 找到父元素的直接子节点。 */
function slotOf(element) {
  let slot = element;
  let conditional = null;
  while (slot.parent && SLOT_WRAPPERS.has(slot.parent.type)) {
    if (slot.parent.type === "ConditionalExpression") conditional = slot.parent;
    slot = slot.parent;
  }
  const parent = slot.parent?.type === "JSXElement" ? slot.parent : null;
  return { slot, parent, slotKey: conditional ?? slot };
}

function placement(element) {
  const { slot, parent, slotKey } = slotOf(element);
  if (!parent) return { parentTag: null, onlyChild: false, prevSiblingTag: null, rowKey: null, slotKey };
  const siblings = parent.children.filter(isMeaningful);
  const prev = siblings[siblings.indexOf(slot) - 1];
  return {
    parentTag: tagOf(parent.openingElement.name) ?? null,
    onlyChild: siblings.length === 1,
    prevSiblingTag: prev?.type === "JSXElement" ? (tagOf(prev.openingElement.name) ?? null) : null,
    rowKey: parent,
    slotKey,
  };
}

/** 列对象(有 title / dataIndex / key)上 `render` 的函数值,f 是它时返回该对象。 */
function columnOwning(fn) {
  const property = fn.parent;
  if (property?.type !== "Property" || property.value !== fn || propertyName(property) !== "render") return null;
  const object = property.parent;
  return object.properties.some((p) => COLUMN_IDENTITY_KEYS.has(propertyName(p))) ? object : null;
}

function factoryOf(object) {
  const parent = object.parent;
  return parent?.type === "CallExpression" && parent.arguments[0] === object ? calleeName(parent.callee) : undefined;
}

function columnInfo(object) {
  const key = keyText(findProperty(object, "dataIndex")?.value) ?? keyText(findProperty(object, "key")?.value);
  return {
    key,
    title: staticString(findProperty(object, "title")?.value),
    align: staticString(findProperty(object, "align")?.value),
    factory: factoryOf(object),
  };
}

function enclosing(ancestors) {
  let column = null;
  let cardKey = null;
  for (let i = ancestors.length - 1; i >= 0; i -= 1) {
    const node = ancestors[i];
    if (!cardKey && node.type === "JSXElement" && isCardTag(tagOf(node.openingElement.name))) cardKey = node;
    if (!column && FUNCTIONS.has(node.type)) column = columnOwning(node);
  }
  return { column: column ? columnInfo(column) : null, cardKey };
}

/** JSX 上写了的属性名,以及有没有 `{...props}` 展开。 */
function attributesOf(opening) {
  const attrs = new Set();
  let spread = false;
  for (const attr of opening.attributes) {
    if (attr.type === "JSXSpreadAttribute") spread = true;
    else if (attr.name.type === "JSXIdentifier") attrs.add(attr.name.name);
  }
  return { attrs, spread };
}

const LIBRARY_MODULE = /^@easy-enterprise\/ui(?:\/|$)/;

/** 具名导入 `name` 的本地名(含 `as` 别名);`accept` 判断来源模块。 */
function importedNames(program, name, accept) {
  const names = new Set();
  for (const statement of program.body) {
    if (statement.type !== "ImportDeclaration" || !accept(statement.source.value)) continue;
    for (const specifier of statement.specifiers) {
      if (specifier.type === "ImportSpecifier" && specifier.imported.name === name) names.add(specifier.local.name);
    }
  }
  return names;
}

function describeElement(element, name, sourceCode, consts) {
  const texts = [...childTexts(element), ...(name === "StatusBadge" ? labelTexts(element.openingElement) : [])];
  return {
    name,
    texts,
    tones: toneLiterals(element.openingElement, name, consts),
    category: isCategoryVariant(element.openingElement),
    label: fieldLabelOf(element),
    ...placement(element),
    ...enclosing(sourceCode.getAncestors(element)),
  };
}

/** defineStatusMap({ key: { label } }) 的 label 文案,每个一条只查文字长度的描述。 */
function statusMapDescriptors(call) {
  const object = call.arguments[0];
  if (calleeName(call.callee) !== "defineStatusMap" || object?.type !== "ObjectExpression") return [];
  return object.properties.flatMap((property) => {
    const entry = property.value;
    const label = entry?.type === "ObjectExpression" ? findProperty(entry, "label") : undefined;
    const text = staticString(label?.value);
    return text === undefined ? [] : [{ node: label, descriptor: { name: "defineStatusMap", texts: [collapse(text)], column: null } }];
  });
}

export const badgeUsage = {
  meta: {
    type: "suggestion",
    docs: { description: "徽标只表达状态、计数、异常:文字短、跟在文字旁、只进状态列、一行最多 3 枚。" },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          components: { type: "array", items: { type: "string" }, uniqueItems: true, description: "除 Badge / StatusBadge 外要盯的组件名。" },
          statusKeys: { type: "string", description: "判定状态列的 dataIndex / key 正则源码(大小写不敏感),替换默认名单。" },
        },
        additionalProperties: false,
      },
    ],
    messages: BADGE_MESSAGES,
  },
  create(context) {
    const options = context.options[0];
    const file = relativeFilename(context);
    if (isAllowedFile(context, options) || DEFAULT_ALLOW_PATTERNS.some((pattern) => pattern.test(file))) return {};
    const watched = new Set([...DEFAULT_BADGE_COMPONENTS, ...(options?.components ?? [])]);
    const toneOnly = new Set(Object.keys(TONE_PROP_BY_COMPONENT));
    const dotOnly = new Set(Object.keys(DOT_COMPONENTS));
    const statusPattern = compileKeyPattern(options?.statusKeys ?? DEFAULT_STATUS_KEYS, "statusKeys");
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    // 同文件常量;自己已经按色调表报过的(类型注解 / 名字像色调表)不再从使用处重复报。
    const allConsts = collectConsts(sourceCode.ast);
    const consts = new Map([...allConsts].filter(([, init]) => !toneMapDescriptor(init.parent, allConsts)));
    const antdTags = importedNames(sourceCode.ast, "Tag", (module) => module === "antd");
    const libraryDeltas = importedNames(sourceCode.ast, "Delta", (module) => LIBRARY_MODULE.test(module));
    const entries = [];
    const report = (node, finding) => context.report({ node, messageId: finding.messageId, data: finding.data });
    /** 只查色调的组件(EnterpriseDependencyCard 的 statusTone、ListRow 圆点):描述只带 tones;不是这类组件返回 null。 */
    const toneOnlyDescriptor = (opening, name) => {
      if (dotOnly.has(name)) return { name, texts: [], column: null, dot: true, tones: dotToneLiterals(opening, name, consts) };
      if (!toneOnly.has(name) || watched.has(name)) return null;
      return { name, texts: [], column: null, tones: toneLiterals(opening, name, consts) };
    };
    /** Delta 缺 caption、antd Tag 当徽标:不是徽标,只查这两种问题;其余元素返回 null。 */
    const markerFindings = (opening) => {
      const tag = tagOf(opening.name);
      const fromAntd = antdTags.has(tag);
      const fromLibrary = libraryDeltas.has(tag);
      if (!fromAntd && !fromLibrary) return null;
      return classifyMarker({ name: fromAntd ? "Tag" : "Delta", ...attributesOf(opening), fromAntd, fromLibrary });
    };
    return {
      JSXElement(node) {
        const name = shortName(node.openingElement.name);
        if (!name) return;
        const markers = markerFindings(node.openingElement);
        if (markers) {
          for (const finding of markers) report(node.openingElement, finding);
          return;
        }
        const toneDescriptor = toneOnlyDescriptor(node.openingElement, name);
        if (toneDescriptor) {
          for (const finding of classifyBadge(toneDescriptor)) report(node.openingElement, finding);
          return;
        }
        if (!watched.has(name)) return;
        const descriptor = describeElement(node, name, sourceCode, consts);
        entries.push({ ...descriptor, node });
        for (const finding of classifyBadge(descriptor, { statusPattern })) report(node.openingElement, finding);
      },
      CallExpression(node) {
        for (const { node: target, descriptor } of statusMapDescriptors(node)) {
          for (const finding of classifyBadge(descriptor, { statusPattern })) report(target, finding);
        }
      },
      VariableDeclarator(node) {
        const map = toneMapDescriptor(node, allConsts);
        if (!map) return;
        for (const finding of classifyBadge({ name: "toneMap", texts: [], column: null, dot: map.dot, tones: map.tones })) report(node, finding);
      },
      "Program:exit"() {
        for (const finding of overflowFindings(entries)) report(finding.entry.node.openingElement, finding);
      },
    };
  },
};
