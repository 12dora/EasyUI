// `easyui-doctor --suggest` 的路由 Link 检测器:宿主自己的 `EasyRouter.Link` 适配是否把指针 / 焦点 / 点击事件转给 `<a>`。
//   suggest-router-link-events: 适配函数丢掉 onPointerEnter / onPointerLeave / onFocus / onBlur / onClick,
//                               `NextNavLink` / `NavIntentLink` 挂上去的 `onPrefetch` 意图预取就收不到。
// 适配函数的识别(三种,命中任一):
//   1. 第一个形参类型是从库导入的 `RouterLinkProps`(含 `RouterLinkProps & {…}`);
//   2. 同一个对象字面量里有 `Link` 属性,且还有 `navigate` / `useLocation`(`Link` 的值是内联函数,或同文件顶层同名函数);
//   3. 文件 import 了 `next/link` 与库的 `RouterLinkProps`,且顶层有名为 `AppLink` 的函数。
// 只识别函数体里有 JSX 的函数(只读 `RouterLinkProps` 字段的辅助函数不是适配)。
// 通过:剩余参数(`...anchor`)或整个 props 以 JSX 展开 `{...anchor}` 交给元素,且显式解构出来的事件名都绑到了元素属性上;
// 没有展开时五个事件都要显式绑到元素属性上。页面返回链接(`PageBackLinkRenderer`)的形参类型不是 `RouterLinkProps`,不在识别范围。
// 测试 / 故事文件不扫;豁免:`easyui-suggest-ignore suggest-router-link-events`(见 doctor-suggest-ast.mjs)。
import {
  finding,
  findNode,
  importsFromLibrary,
  importsModule,
  isIgnored,
  isLibraryModule,
  propertyNameOf,
  topLevelNames,
  unwrap,
  walk,
} from "./doctor-suggest-ast.mjs";

export const LINK_EVENTS_ID = "suggest-router-link-events";

const SKIPPED_FILE = /\.(?:test|spec|stories)\.[^/]+$/;
const EVENT_PROPS = ["onPointerEnter", "onPointerLeave", "onFocus", "onBlur", "onClick"];
const ROUTER_MEMBERS = ["navigate", "useLocation"];

function isFunctionLike({ ts }, node) {
  return ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node);
}

/** 形参类型是库的 `RouterLinkProps`(别名、交叉类型照认)。 */
function isRouterLinkType(ctx, type) {
  if (!type) return false;
  if (ctx.ts.isIntersectionTypeNode(type)) return type.types.some((member) => isRouterLinkType(ctx, member));
  if (!ctx.ts.isTypeReferenceNode(type)) return false;
  const info = ctx.imports.get(type.typeName.getText(ctx.sf));
  return info?.name === "RouterLinkProps" && isLibraryModule(info.module);
}

/** 顶层同名函数(函数声明,或初始化为函数的变量);找不到返回 null。 */
function functionOf(ctx, name) {
  const statement = topLevelNames(ctx).declared.get(name);
  if (!statement) return null;
  if (isFunctionLike(ctx, statement)) return statement;
  if (!ctx.ts.isVariableStatement(statement)) return null;
  const decl = statement.declarationList.declarations.find((candidate) => candidate.name.getText(ctx.sf) === name);
  const init = decl?.initializer ? unwrap(ctx, decl.initializer) : null;
  return init && isFunctionLike(ctx, init) ? init : null;
}

/** `{ Link, navigate, useLocation }` 字面量里 `Link` 的函数;不是路由对象 / 值不是本文件的函数返回 null。 */
function linkMemberOf(ctx, object) {
  const names = object.properties.map((prop) => propertyNameOf(ctx, prop));
  if (!names.includes("Link") || !names.some((name) => ROUTER_MEMBERS.includes(name ?? ""))) return null;
  const prop = object.properties.find((candidate) => propertyNameOf(ctx, candidate) === "Link");
  if (isFunctionLike(ctx, prop)) return prop;
  const value = ctx.ts.isShorthandPropertyAssignment(prop) ? prop.name : ctx.ts.isPropertyAssignment(prop) ? unwrap(ctx, prop.initializer) : null;
  if (!value) return null;
  if (isFunctionLike(ctx, value)) return value;
  return ctx.ts.isIdentifier(value) ? functionOf(ctx, value.text) : null;
}

/** 函数体里是否有 JSX(元素、自闭合元素或片段)。 */
function containsJsx({ ts }, fn) {
  const body = fn.body;
  return body ? findNode(ts, body, (node) => ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) !== null : false;
}

/** 本文件里所有 EasyRouter Link 适配函数(去重;函数体里要有 JSX)。 */
function linkAdapters(ctx) {
  const found = new Set();
  walk(ctx.ts, ctx.sf, (node) => {
    if (isFunctionLike(ctx, node) && isRouterLinkType(ctx, node.parameters[0]?.type)) found.add(node);
    const member = ctx.ts.isObjectLiteralExpression(node) ? linkMemberOf(ctx, node) : null;
    if (member) found.add(member);
  });
  const named = importsModule(ctx, "next/link") && importsFromLibrary(ctx, "RouterLinkProps") ? functionOf(ctx, "AppLink") : null;
  if (named) found.add(named);
  return [...found].filter((fn) => containsJsx(ctx, fn));
}

/** 形参的解构情况:整个 props 的名字 / 剩余参数名 / 事件名 → 本地名;不是标识符或对象解构返回 null。 */
function propsBinding(ctx, param) {
  const { name } = param;
  if (ctx.ts.isIdentifier(name)) return { passed: name.text, locals: new Map() };
  if (!ctx.ts.isObjectBindingPattern(name)) return null;
  const locals = new Map();
  let rest = null;
  for (const element of name.elements) {
    if (!ctx.ts.isIdentifier(element.name)) continue;
    if (element.dotDotDotToken) rest = element.name.text;
    else locals.set((element.propertyName ?? element.name).text, element.name.text);
  }
  return { passed: rest, locals };
}

/** 函数体里是否有 JSX 展开 `{...name}`(整个 props / 剩余参数原样交给元素)。 */
function spreadsInJsx({ ts }, body, name) {
  if (!name) return false;
  return findNode(ts, body, (node) => ts.isJsxSpreadAttribute(node) && ts.isIdentifier(node.expression) && node.expression.text === name) !== null;
}

/** JSX 属性值 / 展开表达式里出现过的标识符名与成员名(`onFocus`、`props.onFocus` 的 `onFocus`)。 */
function attributeNames(ctx, body) {
  const names = new Set();
  const collect = (root) =>
    walk(ctx.ts, root, (child) => {
      if (ctx.ts.isIdentifier(child)) names.add(child.text);
    });
  walk(ctx.ts, body, (node) => {
    if (ctx.ts.isJsxAttribute(node)) {
      if (node.initializer) collect(node.initializer);
      return false;
    }
    if (ctx.ts.isJsxSpreadAttribute(node)) {
      collect(node.expression);
      return false;
    }
    return undefined;
  });
  return names;
}

/**
 * 丢掉的事件名;空数组表示都转了(或形参形态认不出,不猜)。
 * 有 JSX 展开时只查显式解构出来的事件(它们从剩余参数里拿走了,必须再绑回元素),否则五个事件都要绑。
 */
function missingEvents(ctx, fn) {
  const param = fn.parameters[0];
  const binding = param && fn.body ? propsBinding(ctx, param) : null;
  if (!binding) return [];
  const used = attributeNames(ctx, fn.body);
  const spread = spreadsInJsx(ctx, fn.body, binding.passed);
  const wanted = spread ? EVENT_PROPS.filter((event) => binding.locals.has(event)) : EVENT_PROPS;
  return wanted.filter((event) => !used.has(binding.locals.get(event) ?? event));
}

function linkFinding(ctx, fn, missing) {
  return finding(ctx, LINK_EVENTS_ID, fn, {
    detail: `\`EasyRouter.Link\` 适配丢掉了指针 / 焦点 / 点击事件(${missing.join("、")}),\`NextNavLink\` / \`NavIntentLink\` 挂上去的 \`onPrefetch\` 意图预取收不到`,
    fix: "形参只解构 `testId` / `replace` / `scroll` / `prefetch`,其余用 `...anchor` 原样展开到宿主 `<Link>` / `<a>`(见 docs/NEXT.md);更好的是删除本地适配,改用 `useNextEasyRouter`。确属有意的在上一行写 `// easyui-suggest-ignore suggest-router-link-events`。",
    replacement: "function AppLink({ testId, replace, scroll, prefetch, ...anchor }: RouterLinkProps) { return <NextLink {...anchor} data-test-id={testId} />; }",
  });
}

/** 本地 `EasyRouter.Link` 适配没有把指针 / 焦点 / 点击事件转给元素:每个适配函数一条。 */
export function detectRouterLinkEvents(ctx) {
  if (SKIPPED_FILE.test(ctx.file)) return [];
  const out = [];
  for (const fn of linkAdapters(ctx)) {
    const missing = missingEvents(ctx, fn);
    if (missing.length > 0 && !isIgnored(ctx, fn, LINK_EVENTS_ID)) out.push(linkFinding(ctx, fn, missing));
  }
  return out;
}
