// easy-ui/no-hand-rolled-stale-overlay:手写的「刷新中旧内容变淡并禁点」遮罩。
//
// 数据重取时保留上一帧、让它变淡并拦截点击是 `KeepPreviousFrame` 的职责(`stale` 时淡出,默认拦截点击与键盘激活,
// 不让 `inert` 把焦点抢走)。宿主在同一个元素上手写这套 ——
//   <div inert={stale} aria-busy={stale} className={stale ? "pointer-events-none opacity-60" : ""} />
// —— 每处的淡出、拦截、焦点、a11y 口径各不相同,升级原语时也改不到。
//
// 判定(同一个 JSX 元素上三件事凑齐才报,宁漏勿错):
//   A. 刷新信号:`aria-busy`(静态 "true" 或动态表达式;`aria-busy="false"` / `{false}` 不算),或值随状态变化的 `inert={stale}`
//      (静态的裸 `inert` 是常驻占位,不算);带 `aria-disabled` / `disabled` 的禁用占位整体豁免;
//   B. 拦截:className 里有 `pointer-events-none`,或元素带 `inert`(inert 本身就是拦截);
//   C. 变淡:className 里有 `opacity-<数字>`(`opacity-60`、`opacity-[.6]` 同理)。
// 第二种形态「旋转器 + 半透明遮罩」(没有 aria-busy / inert,靠视觉盖住旧内容)同样报:一个绝对定位铺满的元素(`absolute` + `inset-*` /
// 四边 `*-0` / `size-full`),背景是半透明色(`bg-white/60`、`bg-paper/70`、`bg-black/[.4]`,或 `bg-<色> bg-opacity-N`),
// 且子孙里有旋转器(`Spin` / `Spinner` / `Loader*` / `*Spinner` 组件,或带 `animate-spin` 的元素)。遮罩下面的旧内容仍可点击,
// 还要自己配淡出与焦点,口径各异;改用 `KeepPreviousFrame`(变淡 + 拦截)。不报:不透明背景(`bg-white`)、没有旋转器的半透明装饰层、
// 不是铺满的定位元素(角标、徽标)、`fixed` 整屏弹层的 scrim、`<Spin spinning>` 包裹内容的写法。
// className 取 `className` / `xxxClassName` 里静态写死的类名(字符串、模板串、三元、`&&`、`cn()` / `clsx()` 实参),变体前缀先剥掉。
// 不报:骨架屏(`aria-busy` + 动画,没有 opacity + 拦截)、只变淡不禁点的 `RefreshFrame` 类写法、单独的 `inert`、
// 静态 `inert` + 变淡的占位 / 骨架外壳、单独的 `pointer-events-none opacity-50`(禁用态装饰)、`KeepPreviousFrame` 本身与带 `data-part="keep-previous-frame"` 的元素。
//
// 选项:allow —— 整文件放行的 glob。单点例外写
// `// eslint-disable-next-line easy-ui/no-hand-rolled-stale-overlay -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";
import { childNodes } from "./ast-children.mjs";
import { baseUtility, collectClassText, isClassAttribute, splitClassTokens } from "./class-tokens.mjs";
import { jsxElementName } from "./no-container-key-remount.mjs";

/** 半透明背景色:`bg-white/60`、`bg-paper/70`、`bg-black/[.4]`、`bg-(--scrim)/60`,或写成 rgba / hsla / oklch 带透明度的任意值。 */
const TRANSLUCENT_BACKGROUND = [
  // 颜色名 / 变量 / 任意值 + `/N` 透明度:bg-white/60、bg-(--scrim)/50、bg-[rgb(var(--paper))]/55
  /^bg-(?:[a-z][\w-]*|\([^)]+\)|\[[^\]]+\])\/(?:[1-9]\d?|\[[^\]]+\]|\([^)]+\))$/,
  // 透明度写在括号里:bg-[rgba(0,0,0,.4)]、bg-[rgb(0_0_0_/_50%)]、bg-[hsl(0_0%_100%_/_0.6)]
  /^bg-\[(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color-mix)\(.*(?:,|\/)[\s_]*(?:0?\.\d+|[1-9]?\d%)[\s_]*\)\]$/,
];
/** 只在交互态(悬停 / 聚焦 / 按下)才出现的背景不是常驻遮罩:`hover:bg-black/40`、`group-hover:bg-white/60`。 */
const INTERACTION_VARIANT = /^(?:group-|peer-)?(?:hover|focus|focus-within|focus-visible|active)(?:\/.+)?$/;
const BACKDROP_OPACITY = /^bg-opacity-(?:[1-9]\d?|\[[^\]]+\])$/;
/** `bg-` 开头但不是颜色的工具类(大小、位置、渐变、混合……)。 */
const NON_COLOR_BACKGROUND = /^bg-(?:none|transparent|opacity-.*|cover|contain|center|fixed|local|scroll|repeat.*|no-repeat|clip-.*|origin-.*|blend-.*|linear.*|radial.*|conic.*|gradient.*|top|bottom|left|right|auto)$/;
const FILL_PARTS = ["top-0", "bottom-0", "left-0", "right-0"];
const SPINNER_NAME = /^(?:Spin|Spinner|Loader\w*|LoadingSpinner|LoadingIndicator|CircularProgress|\w*Spinner)$/;
/** 四边全满:`inset-0` / `inset-4`(不含 `inset-x-*` / `inset-y-*` 单轴、`inset-shadow` / `inset-ring`)。 */
const INSET_ALL = /^-?inset-(?!x-|y-|s-|e-|shadow|ring)/;
const OPACITY_TOKEN = /^opacity-(?:\d+|\[[^\]]+\])$/;
const EXEMPT_COMPONENT = "KeepPreviousFrame";
const EXEMPT_PART = "keep-previous-frame";

function findAttribute(node, name) {
  return node.attributes.find((attribute) => attribute.type === "JSXAttribute" && attribute.name.type === "JSXIdentifier" && attribute.name.name === name);
}

const NOT_STATIC = Symbol("not-static");

/** 属性值的静态内容:裸属性为 true,`"x"` 与 `{…}` 里的字面量 / `undefined` 标识符取其值;动态表达式返回 NOT_STATIC。 */
function staticAttributeValue(attribute) {
  const { value } = attribute;
  if (!value) return true;
  const node = value.type === "JSXExpressionContainer" ? value.expression : value;
  if (node.type === "Literal") return node.value;
  return node.type === "Identifier" && node.name === "undefined" ? undefined : NOT_STATIC;
}

/** 属性值是不是明确的「关」:`"false"` / `{false}` / `{undefined}` / `{null}`。 */
function isSwitchedOff(attribute) {
  const value = staticAttributeValue(attribute);
  return value === "false" || value === false || value === null || value === undefined;
}

/** 属性是否在场且没被明确关掉(动态表达式视为可能开着)。 */
function isActive(attribute) {
  return attribute !== undefined && !isSwitchedOff(attribute);
}

/** 元素上全部 className 类属性里的原始类名(带变体前缀)。 */
function classTokens(node) {
  const pieces = node.attributes.filter((attribute) => attribute.type === "JSXAttribute" && isClassAttribute(attribute)).flatMap((attribute) => collectClassText(attribute.value));
  return splitClassTokens(pieces);
}

/** 元素上全部 className 类属性里的工具类本体。 */
function classUtilities(node) {
  return classTokens(node).map(baseUtility);
}

/** 变体前缀(最后一个顶层冒号之前的各段);方括号里的冒号不算。 */
function variantsOf(token) {
  const variants = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < token.length; index += 1) {
    const char = token[index];
    if (char === "[") depth += 1;
    else if (char === "]") depth = Math.max(0, depth - 1);
    else if (char === ":" && depth === 0) {
      variants.push(token.slice(start, index));
      start = index + 1;
    }
  }
  return variants;
}

/** 常驻生效的类名本体:去掉只在交互态才生效的。 */
function standingUtilities(node) {
  return classTokens(node)
    .filter((token) => !variantsOf(token).some((variant) => INTERACTION_VARIANT.test(variant)))
    .map(baseUtility);
}

function isKeepPreviousFramePart(node) {
  const part = findAttribute(node, "data-part");
  return part?.value?.type === "Literal" && part.value.value === EXEMPT_PART;
}

/** `inert={stale}` 这类动态值:随数据状态切换的 inert 才是刷新信号;静态 `inert` 是常驻的占位 / 禁用。 */
function isDynamicInert(attribute) {
  return isActive(attribute) && staticAttributeValue(attribute) === NOT_STATIC;
}

/** 元素是不是手写的刷新遮罩:真实的忙碌信号 + 拦截 + 变淡;禁用占位(aria-disabled / disabled)不算。 */
function isHandRolledOverlay(node) {
  if (isActive(findAttribute(node, "aria-disabled")) || isActive(findAttribute(node, "disabled"))) return false;
  if (!isActive(findAttribute(node, "aria-busy")) && !isDynamicInert(findAttribute(node, "inert"))) return false;
  const utilities = classUtilities(node);
  const blocks = isActive(findAttribute(node, "inert")) || utilities.includes("pointer-events-none");
  return blocks && utilities.some((utility) => OPACITY_TOKEN.test(utility));
}

/** 铺满父级的绝对定位:`absolute` + `inset-0` / `inset-x-* inset-y-*` 两轴齐 / 四边 0 / `size-full` / `w-full h-full`;只占一条边的条带不算。 */
function isAbsoluteFill(utilities) {
  if (!utilities.includes("absolute")) return false;
  if (utilities.some((utility) => INSET_ALL.test(utility))) return true;
  if (utilities.some((utility) => /^-?inset-x-/.test(utility)) && utilities.some((utility) => /^-?inset-y-/.test(utility))) return true;
  if (utilities.includes("size-full") || (utilities.includes("w-full") && utilities.includes("h-full"))) return true;
  return FILL_PARTS.every((part) => utilities.includes(part));
}

/** 半透明背景色:`bg-white/60`、`bg-paper/70`、`bg-black/[.4]`,或实色 + `bg-opacity-N`。 */
function hasTranslucentBackground(utilities) {
  if (utilities.some((utility) => TRANSLUCENT_BACKGROUND.some((pattern) => pattern.test(utility)))) return true;
  const solid = utilities.some((utility) => utility.startsWith("bg-") && !NON_COLOR_BACKGROUND.test(utility));
  return solid && utilities.some((utility) => BACKDROP_OPACITY.test(utility));
}

function isSpinnerElement(opening) {
  const name = jsxElementName(opening.name);
  if (name !== undefined && SPINNER_NAME.test(name)) return true;
  return classUtilities(opening).includes("animate-spin");
}

const MAX_SCAN_NODES = 400;

/** 子孙里是否有旋转器(穿过 `{cond && <Spin />}`、三元、map 回调);节点数封顶,不扫整棵大树。 */
function containsSpinner(element) {
  const queue = [...element.children];
  for (let scanned = 0; queue.length > 0 && scanned < MAX_SCAN_NODES; scanned += 1) {
    const node = queue.pop();
    if (node.type === "JSXElement" && isSpinnerElement(node.openingElement)) return true;
    queue.push(...childNodes(node));
  }
  return false;
}

/** 「旋转器 + 半透明遮罩」:铺满的绝对定位元素 + 半透明背景 + 里面有旋转器。 */
function isSpinMask(opening) {
  const element = opening.parent;
  if (element?.type !== "JSXElement") return false;
  return isAbsoluteFill(classUtilities(opening)) && hasTranslucentBackground(standingUtilities(opening)) && containsSpinner(element);
}

export const noHandRolledStaleOverlay = {
  meta: {
    type: "suggestion",
    docs: { description: "不要手写「刷新中变淡并禁点」遮罩,统一用 KeepPreviousFrame。" },
    schema: [{ type: "object", properties: { ...ALLOW_PROPERTY }, additionalProperties: false }],
    messages: {
      spinMask:
        "手写的「旋转器 + 半透明遮罩」刷新层(`absolute inset-0 bg-*/N` 里放 Spin / spinner):遮罩下的旧内容仍可点击,淡出与焦点各写各的。改用 `KeepPreviousFrame`(`stale` 时旧内容变淡并拦截点击与键盘激活);首载占位用 `DataRegion` 的骨架,不再叠转圈。",
      handRolled:
        "手写的刷新遮罩(`inert` / `aria-busy` + `pointer-events-none` + `opacity-*`):改用 `KeepPreviousFrame`(`stale` 时旧内容变淡并拦截点击与键盘激活,不丢焦点;深浅用 `dim`)。在骨架屏与内容之间手动切换的数据区直接用 `DataRegion`(首载骨架延迟出现、内容淡入一次、刷新原地变淡);整页首载用 `PageLoadingSkeleton`。",
    },
  },
  create(context) {
    if (isAllowedFile(context, context.options[0])) return {};
    return {
      JSXOpeningElement(node) {
        if (jsxElementName(node.name) === EXEMPT_COMPONENT || isKeepPreviousFramePart(node)) return;
        if (isHandRolledOverlay(node)) context.report({ node, messageId: "handRolled" });
        else if (isSpinMask(node)) context.report({ node, messageId: "spinMask" });
      },
    };
  },
};
