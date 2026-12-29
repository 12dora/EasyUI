// 转换 `type-scale`:宿主里成百上千的任意像素字号 / 间距类名,在像素值与 token / 阶梯**完全相等**时批量改写。
//   text-[14px]            → text-body(14/22)      text-[14px] leading-[22px] → text-body(行高相等的配对类一并去掉)
//   text-[16px]            → text-section-title     mt-[16px] / px-[8px] / gap-[12px] / top-[4px] → mt-4 / px-2 / gap-3 / top-1
// 字号对照取自 src/theme.css(0.34):22/28 page-title、26/32 stat、16/24 section-title、15/28 prose、14/22 body、
// 12/18 caption。13px 不在档内(字段标签 text-label 带字重,只给 Field 用),标 [跳过]。
//
// 改写位置(与 easy-ui/no-arbitrary-type-spacing 看的是同一批静态类名):
//   1. `className` / `xxxClassName` 属性值:字符串字面量、模板字符串的静态段(紧贴 `${}` 的半截 token 不碰)、
//      三元 / `&&` / `||` / `??` 分支、数组元素、对象键;
//   2. 任意位置的 cn() / clsx() / cx() / classNames() / twMerge() / twJoin() 调用的字面量实参。
// 标出来、不改:像素值不在字号档 / 4px 阶梯上(给出最接近的 token / 阶梯);14px 没有可区分的行高;
// `text-[Npx]/行高` 的行高与 token 不一致。
// 提示:原写法没有配对行高的字号,换成 token 后行高改由 token 给出(原先继承父级),每个文件提示一次。
// 配对的 leading-* 只在同一个元素(同一属性 / 同一 cn() 调用,跨片段)里没有别的字号类时才去掉:
// base 的 leading-5 同时管着 md:text-* 等其它字号,去掉会让它们的行高变化;有多个字号类时保留 leading-*。
// 保留:变量里的类名、模板字符串里拼出来的类名、`text-[1rem]` 等非 px 写法。
import { lineOf, unwrap, visit } from "./codemod-ast.mjs";
import { countFontSizes, rewriteClassText } from "./codemod-type-scale-rules.mjs";

/** 这些调用的实参才是类名(与 class-tokens.mjs 的 CLASS_HELPERS 同一张名单)。 */
const CLASS_HELPERS = new Set(["cn", "clsx", "cx", "classNames", "classnames", "twMerge", "twJoin"]);

const LOGICAL = (ts) => new Set([ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken]);

function isClassAttribute(ts, node) {
  if (!ts.isJsxAttribute(node) || !ts.isIdentifier(node.name)) return false;
  return node.name.text === "className" || node.name.text.endsWith("ClassName");
}

const isClassHelperCall = (ts, node) => ts.isCallExpression(node) && ts.isIdentifier(node.expression) && CLASS_HELPERS.has(node.expression.text);

/** 字面量节点 -> 引号内的源码范围。 */
function literalPiece(node, sf, edges) {
  return { start: node.getStart(sf) + 1, end: node.getEnd() - 1, ...edges };
}

/** 模板字符串片段(head / middle / tail)-> 去掉 "`" / "}" / "${" 之后的源码范围。 */
function templatePiece(ts, node, sf) {
  const isHead = node.kind === ts.SyntaxKind.TemplateHead;
  const isTail = node.kind === ts.SyntaxKind.TemplateTail;
  return { start: node.getStart(sf) + 1, end: node.getEnd() - (isTail ? 1 : 2), openStart: !isHead, openEnd: !isTail };
}

/** 表达式里的类名文本片段(只认静态写死的部分)。 */
function collectPieces(ts, sf, expression, out) {
  const node = unwrap(ts, expression);
  if (!node) return;
  const next = (child) => collectPieces(ts, sf, child, out);
  if (collectLiteral(ts, sf, node, out, next)) return;
  collectBranching(ts, sf, node, out, next);
}

/** 字符串 / 模板字符串 / JSX 表达式容器;处理了返回 true。 */
function collectLiteral(ts, sf, node, out, next) {
  const closed = { openStart: false, openEnd: false };
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) out.push(literalPiece(node, sf, closed));
  else if (ts.isTemplateExpression(node)) {
    out.push(templatePiece(ts, node.head, sf));
    for (const span of node.templateSpans) {
      next(span.expression);
      out.push(templatePiece(ts, span.literal, sf));
    }
  } else if (ts.isJsxExpression(node)) next(node.expression);
  else return false;
  return true;
}

/** 三元 / 逻辑表达式 / 数组 / 对象键 / 类名工具调用。 */
function collectBranching(ts, sf, node, out, next) {
  if (ts.isConditionalExpression(node)) [node.whenTrue, node.whenFalse].forEach(next);
  else if (ts.isBinaryExpression(node)) collectLogical(ts, node, next);
  else if (ts.isArrayLiteralExpression(node)) node.elements.forEach(next);
  else if (ts.isObjectLiteralExpression(node)) collectKeys(ts, sf, node, out);
  else if (isClassHelperCall(ts, node)) node.arguments.forEach(next);
}

function collectLogical(ts, node, next) {
  const kind = node.operatorToken.kind;
  if (kind === ts.SyntaxKind.AmpersandAmpersandToken) next(node.right);
  else if (LOGICAL(ts).has(kind)) [node.left, node.right].forEach(next);
}

/** `{ "text-[13px]": cond }`:只认字符串字面量键。 */
function collectKeys(ts, sf, object, out) {
  for (const property of object.properties) {
    const name = property.name;
    if (name && (ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name))) out.push(literalPiece(name, sf, { openStart: false, openEnd: false }));
  }
}

/**
 * 文件里所有要看的类名片段,按「元素」分组:一个 className 属性(或一个最外层的类名工具调用)里的片段是一组,
 * 同组共享字号类的计数。按起点去重:className 里的 cn() 会被两条路径各遇到一次,归属先遇到的外层。
 */
function classGroups(ts, sf) {
  const groups = [];
  const seen = new Set();
  const add = (collect) => {
    const pieces = [];
    collect(pieces);
    const fresh = pieces.filter((piece) => !seen.has(piece.start) && !sf.text.slice(piece.start, piece.end).includes("\\"));
    for (const piece of pieces) seen.add(piece.start);
    if (fresh.length > 0) groups.push(fresh);
  };
  visit(ts, sf, (node) => {
    if (isClassAttribute(ts, node) && node.initializer) add((out) => collectPieces(ts, sf, node.initializer, out));
    else if (isClassHelperCall(ts, node)) add((out) => node.arguments.forEach((argument) => collectPieces(ts, sf, argument, out)));
  });
  return groups;
}

const BARE_NOTE = (count) => `${count} 处字号换成 token 后行高改由 token 给出(原写法没有配对行高,原先继承父级行高),请目视确认版面`;

/** 扫一个文件:返回 { edits: [{ start, end, text }], skips: [{ line, message }], infos: [{ line, message }] }。 */
export function planTypeScale({ ts, sf }) {
  const edits = [];
  const skips = [];
  const bare = [];
  for (const group of classGroups(ts, sf)) {
    const texts = group.map((piece) => sf.text.slice(piece.start, piece.end));
    const fonts = texts.map(countFontSizes);
    const total = fonts.reduce((sum, count) => sum + count, 0);
    group.forEach((piece, index) => {
      const result = rewriteClassText(texts[index], { ...piece, extraFonts: total - fonts[index] });
      if (result.text !== texts[index]) edits.push({ start: piece.start, end: piece.end, text: result.text });
      for (const skip of result.skips) skips.push({ line: lineOf(sf, piece.start + skip.offset), message: skip.message });
      for (const offset of result.bare) bare.push(lineOf(sf, piece.start + offset));
    });
  }
  const infos = bare.length > 0 ? [{ line: Math.min(...bare), message: BARE_NOTE(bare.length) }] : [];
  return { edits, skips, infos };
}

export const typeScaleTransform = {
  name: "type-scale",
  summary: "任意像素字号 / 间距类名在像素值与 token 完全相等时改写:text-[13px] → text-body(连同行高相等的 leading-5)、mt-[16px] → mt-4;不相等的标 [跳过] 并给出最接近的 token / 阶梯",
  triggers: ["px]"],
  transform(ctx) {
    const { edits, skips, infos } = planTypeScale(ctx);
    return { edits, notes: [...skips.map((note) => ({ ...note, kind: "skip" })), ...infos.map((note) => ({ ...note, kind: "info" }))] };
  },
};
