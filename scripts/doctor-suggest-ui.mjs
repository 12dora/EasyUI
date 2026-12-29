// `easyui-doctor --suggest` 的界面层检测器:链接按钮、手写骨架、本地 SearchInput / 手写防抖搜索框、
// 卡片手写拉伸层、`variant="secondary"` 核对。
// 语法检测;类名只认按钮几何 / 骨架动画 / 拉伸伪元素这类带语义的词,普通下划线文字链接不算。
import {
  IGNORE_MARK,
  attrLiterals,
  attrOf,
  calleeName,
  classTokens,
  finding,
  findNode,
  importsFromLibrary,
  importsModule,
  isIgnored,
  jsxOpening,
  mentions,
  propertyNameOf,
  tagName,
  topLevelNames,
  walk,
} from "./doctor-suggest-ast.mjs";

const SKIPPED_FILE = /\.(?:test|spec|stories)\.[^/]+$/;

// ---------- suggest-link-button ----------

const LINK_TAGS = new Set(["Link", "NextLink"]);
const BUTTON_FILL = new Set(["bg-action", "bg-action!", "!bg-action", "bg-ink", "bg-ink!", "!bg-ink"]);

function isLinkTag(ctx, name) {
  return LINK_TAGS.has(name) || ctx.imports.get(name)?.module === "next/link";
}

/** `<Link className>` 是否套了按钮外观:`buttonClasses()` 调用,或 `inline-flex` 加实心底色 / `CONTROL_CLASS`。 */
function looksLikeButton(ctx, opening) {
  const attr = attrOf(ctx, opening, "className");
  if (!attr?.initializer) return false;
  const usesHelper = findNode(ctx.ts, attr.initializer, (node) => ctx.ts.isCallExpression(node) && calleeName(ctx, node) === "buttonClasses");
  if (usesHelper) return true;
  const tokens = classTokens(ctx, opening);
  const filled = tokens.some((token) => BUTTON_FILL.has(token)) || mentions(ctx, attr.initializer, "CONTROL_CLASS");
  return tokens.includes("inline-flex") && filled;
}

function linkButtonFinding(ctx, opening, name) {
  const viaIdentifier = name === "LinkButton";
  const testId = attrOf(ctx, opening, "data-test-id") ? "(`data-test-id` 改 `testId`)" : "";
  return finding(ctx, "suggest-link-button", opening, {
    detail: viaIdentifier ? "`<LinkButton>` 可换成库的 `<Button href>`" : `\`<${name}>\` 加按钮样式类可换成库的 \`<Button href>\``,
    fix: `改用 \`Button\`(\`@easy-enterprise/ui\`,经 EasyRouter 导航,禁用 / 加载 / 受阻时不导航)${testId};自建链接要同款样式用 \`buttonClasses()\`。`,
    replacement: "<Button href={…} variant size testId>…</Button>",
  });
}

/** `LinkButton` 本地组件,或套了按钮外观的 `Link` / `NextLink`。 */
export function detectLinkButton(ctx) {
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (!ctx.ts.isJsxOpeningElement(node) && !ctx.ts.isJsxSelfClosingElement(node)) return;
    const name = tagName(ctx, node);
    if (name === "LinkButton" || (isLinkTag(ctx, name) && looksLikeButton(ctx, node))) out.push(linkButtonFinding(ctx, node, name));
  });
  return out;
}

// ---------- suggest-shimmer ----------

const SHIMMER_TAGS = new Set(["div", "span", "i"]);
const SKELETON_OWNERS = new Set(["KeepPreviousFrame", "Skeleton"]);
const TEXT_BAR_HEIGHT = /^h-(?:2|2\.5|3|3\.5|4)$/;

function hasEventHandler({ ts }, opening) {
  return opening.attributes.properties.some((attr) => ts.isJsxAttribute(attr) && /^on[A-Z]/.test(attr.name.getText()));
}

function isSpinner(ctx, opening, tokens) {
  const part = attrOf(ctx, opening, "data-part");
  return Boolean(part?.initializer?.getText().includes("spinner")) || tokens.includes("animate-spin");
}

/** 手写的脉冲 / 闪光占位块:纯装饰的 div / span / i,没有事件,子节点为空或全是同类占位块。 */
function isPulseBlock(ctx, node) {
  const opening = ctx.ts.isJsxOpeningElement(node) ? null : jsxOpening(ctx, node);
  if (!opening || !SHIMMER_TAGS.has(tagName(ctx, opening))) return false;
  const tokens = classTokens(ctx, opening);
  const animated = tokens.includes("animate-pulse") || tokens.includes("animate-shimmer");
  if (!animated || isStatusDot(tokens) || isSpinner(ctx, opening, tokens) || hasEventHandler(ctx, opening)) return false;
  return !ctx.ts.isJsxElement(node) || node.children.every((child) => pulseChild(ctx, child));
}

function pulseChild(ctx, child) {
  if (ctx.ts.isJsxText(child)) return child.containsOnlyTriviaWhiteSpaces;
  return isPulseBlock(ctx, child);
}

const DOT_LIMIT = 3;
const DOT_SIZE = /^(?:size|h|w)-(?:(\d+(?:\.\d+)?)|\[(\d+)px\])$/;

/** 小圆点(rounded-full 且宽 / 高 / size 小于 3 档,或小于 12px):状态点,不是占位块。 */
function isStatusDot(tokens) {
  if (!tokens.includes("rounded-full")) return false;
  return tokens.some((token) => {
    const match = DOT_SIZE.exec(token);
    if (!match) return false;
    return match[1] !== undefined ? Number(match[1]) < DOT_LIMIT : Number(match[2]) < DOT_LIMIT * 4;
  });
}

function skeletonShape(tokens) {
  if (tokens.includes("rounded-full")) return "circle";
  return tokens.some((token) => TEXT_BAR_HEIGHT.test(token)) ? "text" : "rect";
}

/** `animate-pulse` / `animate-shimmer` 的手写占位块 → `<Skeleton>`(尺寸用 width / height 表达)。 */
export function detectShimmer(ctx) {
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    const opening = jsxOpening(ctx, node);
    if (opening && SKELETON_OWNERS.has(tagName(ctx, opening))) return false;
    if (!isPulseBlock(ctx, node)) return true;
    const shape = skeletonShape(classTokens(ctx, opening));
    out.push(
      finding(ctx, "suggest-shimmer", node, {
        detail: "手写的脉冲占位块,库有 `Skeleton`(统一闪光、延迟显示、动效级别)",
        fix: "换成 `<Skeleton>`(`@easy-enterprise/ui`);尺寸用 width / height,整块加载面用 DataRegion。若是真实的整屏加载面,由你判断是否保留。",
        replacement: `<Skeleton shape="${shape}" />`,
      }),
    );
    return false;
  });
  return out;
}

// ---------- suggest-search-input ----------

const DEBOUNCE_MIN_MS = 200;
const DEBOUNCE_MAX_MS = 500;

function isFunctionLike({ ts }, node) {
  return ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node);
}

function hasDebounceTimer(ctx, fn) {
  return (
    findNode(ctx.ts, fn, (node) => {
      if (!ctx.ts.isCallExpression(node) || calleeName(ctx, node) !== "setTimeout") return false;
      const delay = node.arguments[1];
      if (!delay || !ctx.ts.isNumericLiteral(delay)) return false;
      return Number(delay.text) >= DEBOUNCE_MIN_MS && Number(delay.text) <= DEBOUNCE_MAX_MS;
    }) !== null
  );
}

function hasInputElement(ctx, fn) {
  return (
    findNode(ctx.ts, fn, (node) => {
      const opening = jsxOpening(ctx, node);
      return opening !== null && ["Input", "input"].includes(tagName(ctx, opening));
    }) !== null
  );
}

function hasEnterKey(ctx, fn) {
  return findNode(ctx.ts, fn, (node) => ctx.ts.isStringLiteral(node) && node.text === "Enter") !== null;
}

/** 同一函数里有 `<Input>`、200~500ms 的 setTimeout 防抖和回车处理:手写的防抖搜索框。 */
function isDebouncedSearch(ctx, fn) {
  return hasInputElement(ctx, fn) && hasDebounceTimer(ctx, fn) && hasEnterKey(ctx, fn);
}

function debounceCandidates(ctx) {
  const candidates = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (isFunctionLike(ctx, node) && isDebouncedSearch(ctx, node)) candidates.push(node);
  });
  // 只留最内层:外层函数因包着内层才满足条件时不重复报。
  return candidates.filter((outer) => !candidates.some((inner) => inner !== outer && inner.pos >= outer.pos && inner.end <= outer.end));
}

/** 本地导出的 `SearchInput`(没从库导入同名),或手写的防抖 + 回车立即生效的搜索框。 */
export function detectSearchInput(ctx) {
  const { exported } = topLevelNames(ctx);
  const replacement = "<SearchInput value onChange debounceMs={300} testId />";
  const fix = "改用 `SearchInput`(`@easy-enterprise/ui`):停下 300ms 才生效,回车 / 搜索按钮立即生效,输入法组字期间不计时。";
  if (exported.has("SearchInput") && !importsFromLibrary(ctx, "SearchInput")) {
    return [finding(ctx, "suggest-search-input", exported.get("SearchInput"), { detail: "本地实现了 SearchInput,库已自带同名组件", fix, replacement })];
  }
  return debounceCandidates(ctx).map((fn) =>
    finding(ctx, "suggest-search-input", fn, { detail: "手写的防抖搜索框(Input + setTimeout + 回车),库有 `SearchInput`", fix, replacement }),
  );
}

// ---------- suggest-next-router ----------

const ROUTER_MEMBERS = ["Link", "navigate", "useLocation"];
const ROUTER_TYPES = ["EasyRouter", "RouterLinkProps"];

function importsRouterTypes(ctx) {
  return [...ctx.imports.values()].some((info) => ROUTER_TYPES.includes(info.name) && info.module.startsWith("@easy-enterprise/ui"));
}

/** 返回 EasyRouter 三件套 `{ Link, navigate, useLocation }` 的对象字面量(至少两个成员对得上)。 */
function routerObject(ctx) {
  return findNode(ctx.ts, ctx.sf, (node) => {
    if (!ctx.ts.isObjectLiteralExpression(node)) return false;
    return node.properties.filter((prop) => ROUTER_MEMBERS.includes(propertyNameOf(ctx, prop) ?? "")).length >= 2;
  });
}

/** 自己用 `next/link` 实现 EasyRouter 适配的文件:库在 0.12 起自带 `@easy-enterprise/ui/next`。 */
export function detectNextRouter(ctx) {
  if (!importsModule(ctx, "next/link") || !importsRouterTypes(ctx)) return [];
  const object = routerObject(ctx);
  if (!object) return [];
  const fullLoad = /location\s*\.\s*(?:assign|replace)\s*\(/.test(ctx.sf.text);
  const note = fullLoad ? "文件里有整页加载分支,迁移用 `useNextEasyRouter({ fullLoad })`(命中时链接落成原生 `<a>`、navigate 改 location.assign)。" : "";
  return [
    finding(ctx, "suggest-next-router", object, {
      detail: "自己实现了 Next 的 EasyRouter 适配(Link / navigate / useLocation),库 0.12 起自带",
      fix: `删除本地适配,改用 \`useNextEasyRouter\` 或 \`NextEasyUIProvider\`(\`@easy-enterprise/ui/next\`,见 docs/NEXT.md)。${note}`,
      replacement: 'import { useNextEasyRouter } from "@easy-enterprise/ui/next";',
    }),
  ];
}

// ---------- suggest-stretched-layer ----------

export const STRETCH_ID = "suggest-stretched-layer";
const STRETCH_LINKS = new Set(["a", "Link", "NextLink", "RouterLink"]);
const STRETCH_FROM = "@easy-enterprise/ui/primitives";

function hasPair(tokens, prefix) {
  return tokens.includes(`${prefix}:absolute`) && tokens.some((token) => token === `${prefix}:inset-0` || token.startsWith(`${prefix}:inset-0`));
}

function isStretchLink(ctx, opening) {
  const name = tagName(ctx, opening);
  if (name === "CardTitleLink" || name.endsWith(".CardTitleLink")) return false;
  const short = name.split(".").pop() ?? name;
  const local = name.split(".")[0] ?? name;
  const link = STRETCH_LINKS.has(short) || ctx.imports.get(local)?.module === "next/link";
  return link && (hasPair(classTokens(ctx, opening), "after") || hasPair(classTokens(ctx, opening), "before"));
}

/** 链接上的手写拉伸层(`after:absolute after:inset-0` / `before:…`)→ `Card href` / `CardTitleLink`。 */
export function detectStretchedLayer(ctx) {
  if (SKIPPED_FILE.test(ctx.file)) return [];
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (!ctx.ts.isJsxOpeningElement(node) && !ctx.ts.isJsxSelfClosingElement(node)) return;
    if (!isStretchLink(ctx, node) || isIgnored(ctx, node, STRETCH_ID)) return;
    out.push(
      finding(ctx, STRETCH_ID, node, {
        detail: "手写拉伸层(`after:absolute after:inset-0` / `before:absolute before:inset-0`)铺满可点卡片,库的 `Card href` / `CardTitleLink` 已自带",
        fix: `改用 \`<Card href>\` + \`CardTitleLink\`(\`${STRETCH_FROM}\`);内部操作放 \`CardHeader action\` / \`CardFooter\` / \`CardAction\`。确属有意保留的在上一行写 \`// ${IGNORE_MARK} ${STRETCH_ID}\`。`,
        replacement: `import { Card, CardTitleLink } from "${STRETCH_FROM}";`,
      }),
    );
  });
  return out;
}

// ---------- suggest-secondary-variant ----------

export const SECONDARY_ID = "suggest-secondary-variant";

/** `variant="secondary"`:0.17 起是主色浅底次级按钮,同一区域最多一个。只提示核对,不改件。 */
export function detectSecondaryVariant(ctx) {
  if (SKIPPED_FILE.test(ctx.file)) return [];
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (!ctx.ts.isJsxOpeningElement(node) && !ctx.ts.isJsxSelfClosingElement(node)) return;
    if (!attrLiterals(ctx, node, "variant")?.includes("secondary") || isIgnored(ctx, node, SECONDARY_ID)) return;
    out.push(
      finding(ctx, SECONDARY_ID, node, {
        detail: "review: secondary is now the accent wash (one per region)",
        fix: `核对每个 \`variant="secondary"\`:同一区域最多一个链接色浅底次级按钮(页头 / 表单底栏 / 对话框),其余改为 \`outline\` 或 \`ghost\`(见 UI-RULES)。确属有意保留的在上一行写 \`// ${IGNORE_MARK} ${SECONDARY_ID}\`。`,
        replacement: 'variant="secondary"',
      }),
    );
  });
  return out;
}
