// 徽标(Badge / StatusBadge)用法的共享判定:eslint 规则 `easy-ui/badge-usage` 与 `easyui-doctor --suggest`
// 的 `suggest-badge-usage` 共用这一份。两边各自从自己的语法树(ESTree / TypeScript)抽出同一种「徽标描述」,
// 交给这里判定,所以规则报什么,doctor 就提示什么。本模块不碰任何语法树,只看纯数据。
//
// 规矩(设计规范「什么时候用标签」):徽标只表达状态、计数、异常;跟在它说明的文字旁边;
// 一行 / 一张卡片里最多 3 枚;长说明用普通文字。
//
// 徽标描述(descriptor)的形状:
//   name            —— 组件名(`Badge` / `StatusBadge` / 自定义);
//   texts           —— 静态文字:子节点里的字面文字(拼成一段)、StatusBadge 内联 `labels` / defineStatusMap 的每个文案;
//   parentTag       —— 所在 JSX 父元素的标签名(没有 JSX 父元素为 null);
//   onlyChild       —— 是否是父元素唯一有内容的子节点;
//   prevSiblingTag  —— 紧邻的前一个兄弟元素的标签名(前一个是文字 / 表达式时为 null);
//   column          —— 所在表格列(render 里)的 { key, title, align, factory },不在列里为 null;
//   rowKey / cardKey —— 分组用的任意对象(父元素节点 / 最近的 *Card 祖先节点),没有为 null;
//   tones           —— tone 属性 / 条目里的静态色调字面量(字符串数组,可缺省);dot 为真表示 ListRow 圆点(`leading={{ kind: "dot", tone }}`);
//   category        —— 是否 `variant="category"`(分类用法,可缺省);
//   label           —— 字段标签文字(`label=` 属性、前面的「来源:」文字、dt / th / label 兄弟),没有为 null(可缺省)。
//
// 标记描述(marker)是另一种形状,给不是徽标、但同样会画出「孤零零的小标签」的组件用(见 classifyMarker):
//   name            —— 组件名(`Delta` / `Tag`);
//   attrs           —— JSX 上写了的属性名(Set);
//   spread          —— 有没有 `{...props}` 展开(有就不判:caption / color / closable 可能都在展开里);
//   fromLibrary     —— Delta 是不是从 `@easy-enterprise/ui`(含子路径)导入的;宿主同名组件不查;
//   fromAntd        —— Tag 是不是从 antd 导入的(`import { Tag } from "antd"`)。
// 只认具名导入(含 `as` 别名);命名空间写法(`<antd.Tag>`、`<Ui.Delta>`)两边都不查,见 GATES.md。
import { DEFAULT_NUMERIC_KEYS, NUMERIC_COLUMN_FACTORIES } from "./no-badge-in-numeric-column.mjs";

export const DEFAULT_BADGE_COMPONENTS = ["Badge", "StatusBadge"];

/** 0.14.0 删除的徽标旧色调名 → 语义名(与本规则 / doctor `suggest-badge-usage` 共用)。 */
export const REMOVED_BADGE_TONES = Object.freeze({
  evergreen: "success",
  pending: "warning",
  signal: "danger",
  amber: "info",
  bond: "progress",
  faint: "muted",
  ink: "action",
});

/** ListRow 圆点的旧色调名 → 语义名(圆点不收旧名 amber / bond / faint / ink;accent 是圆点独有的旧名)。 */
export const REMOVED_DOT_TONES = Object.freeze({ pending: "warning", signal: "danger", evergreen: "success", accent: "action" });

/** 带圆点前导的库组件:`leading` 属性里 `{ kind: "dot", tone }` 的 tone。 */
export const DOT_COMPONENTS = Object.freeze({ ListRow: "leading" });

/** 判定「这是一张状态色调表」的旧名;bond 单独出现可能是分类色表,不据此判定。 */
export const MARKER_REMOVED = new Set(["amber", "faint", "ink", "pending", "signal", "evergreen"]);

/** 同文件常量跟随的最大层数(`const a = b; const b = cond ? "x" : "y"`);lint / doctor / codemod 共用。 */
export const TONE_MAX_DEPTH = 4;
/** 分类色表的标志:色调表里有它,就不当成状态色调表查。 */
export const CATEGORY_ONLY_TONE = "plum";
/** 变量类型注解里表示「色调」的库类型名。 */
export const TONE_TYPE_NAMES = Object.freeze(["BadgeTone", "ListDotTone"]);
/** 字段标签:徽标前面的这些兄弟元素的文字就是标签;独占 dd / td 单元格时看单元格前面的兄弟。 */
export const LABEL_SIBLING_TAGS = new Set(["dt", "th", "label"]);
export const CELL_TAGS = new Set(["dd", "td"]);

/** 以冒号结尾的文字(「来源：」)里的标签词;不是这种文字返回 null。 */
export function trailingColonLabel(text) {
  return /[:：]\s*$/.test(text) ? (text.trim().split(/\s+/).at(-1) ?? null) : null;
}

/**
 * 像色调表的变量名:末尾是 Tone(s) / TONE(S) / ToneMap / TONE_MAP,且落在驼峰 / 下划线边界上
 * (`statusTone`、`STATUS_TONE`、`toneMap`),所以 `milestones`、`keystone` 不算。区分大小写。
 */
export const TONE_MAP_NAME = /(?:^|[a-z0-9_])(?:Tones?|TONES?|ToneMap|TONE_MAP)$|^(?:tones?|toneMap)$/;

/** 带色调属性的库组件 → 属性名(其余盯的徽标组件都是 `tone`)。 */
export const TONE_PROP_BY_COMPONENT = Object.freeze({ EnterpriseDependencyCard: "statusTone" });

/** 徽标文字上限:约 6 个汉字;拉丁字母 / 数字按 6/14 个汉字折算(≈14 个字母)。标点与空白不计。 */
export const MAX_BADGE_CJK = 6;
export const MAX_BADGE_LATIN = 14;
/** 一行 / 一张卡片里的徽标上限。 */
export const MAX_BADGES_PER_GROUP = 3;

/**
 * 状态类列的键名 / 标题。键名取 dataIndex / key 的最后一段,末尾匹配(大小写不敏感):
 * orderStatus、approvalState、riskLevel、isActive 都算;标题按中文关键词匹配。
 */
export const DEFAULT_STATUS_KEYS =
  "(status|state|phase|stage|result|level|severity|priority|health|risk|alert|exception|error|overdue|enabled|active|approval)$";
const STATUS_TITLE = /状态|阶段|结果|级别|等级|风险|异常|预警|告警|审批|进度|启用|在职/;
/** 列预设:第一个实参就是状态列。 */
export const STATUS_COLUMN_FACTORIES = new Set(["statusColumn"]);

/**
 * 块级标签:徽标独占其中一行就是「单独成行」。表格单元格(td / th)不算行;
 * 描述列表的值 dd 也不算(「状态 → 徽标」本就是 dt 说明、dd 放值的写法)。
 */
export const BLOCK_TAGS = new Set([
  "div",
  "p",
  "li",
  "dt",
  "section",
  "article",
  "header",
  "footer",
  "aside",
  "nav",
  "main",
  "figcaption",
  "blockquote",
]);
const HEADING_TAG = /^h[1-6]$/;
const CARD_TAG = /(?:^|\.)[A-Z]\w*Card$|(?:^|\.)Card$/;

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const ALNUM = /[\p{L}\p{N}]/u;

/** 文字的「汉字当量」:汉字 / 假名 / 谚文记 1,其他字母数字记 6/14,标点空白不计。 */
export function badgeTextWeight(text) {
  let weight = 0;
  for (const char of text) {
    if (CJK.test(char)) weight += 1;
    else if (ALNUM.test(char)) weight += MAX_BADGE_CJK / MAX_BADGE_LATIN;
  }
  return weight;
}

/** 超过约 6 个汉字 / 14 个字母。留一点浮点余量,正好 14 个字母不报。 */
export function isBadgeTextTooLong(text) {
  return badgeTextWeight(text) > MAX_BADGE_CJK + 1e-9;
}

export function isBlockTag(tag) {
  return typeof tag === "string" && BLOCK_TAGS.has(tag);
}

export function isHeadingTag(tag) {
  return typeof tag === "string" && HEADING_TAG.test(tag);
}

export function isCardTag(tag) {
  return typeof tag === "string" && CARD_TAG.test(tag);
}

/** 正则源码 → 大小写不敏感的正则;非法源码抛出带规则名的错误。 */
export function compileKeyPattern(source, label) {
  try {
    return new RegExp(source, "i");
  } catch (error) {
    throw new Error(`easy-ui/badge-usage: ${label} 不是合法正则:${source}(${error.message})`);
  }
}

const DEFAULT_STATUS_PATTERN = compileKeyPattern(DEFAULT_STATUS_KEYS, "statusKeys");
const NUMERIC_PATTERN = compileKeyPattern(DEFAULT_NUMERIC_KEYS, "numericKeys");

/** 数值列交给 `easy-ui/no-badge-in-numeric-column`,这里不重复报。 */
export function isNumericColumn(column) {
  if (column.align === "right" || NUMERIC_COLUMN_FACTORIES.has(column.factory)) return true;
  return typeof column.key === "string" && NUMERIC_PATTERN.test(column.key);
}

/** 状态类列:statusColumn 预设、键名末尾像状态、或标题含状态类关键词。键名与标题都拿不到时返回 null(不判)。 */
export function isStatusLikeColumn(column, statusPattern = DEFAULT_STATUS_PATTERN) {
  if (STATUS_COLUMN_FACTORIES.has(column.factory)) return true;
  if (typeof column.key === "string" && statusPattern.test(column.key)) return true;
  if (typeof column.title === "string" && STATUS_TITLE.test(column.title)) return true;
  return typeof column.key === "string" || typeof column.title === "string" ? false : null;
}

/**
 * 属性:列键名末尾 / 列标题 / 字段标签是来源、类型、种类、类别、分类、渠道、角色、范围、标签、题型这类。属性用文字显示,
 * 徽标(含分类徽标 `variant="category"`)不该用来显示属性值 —— 没有「题型」例外:题型也是属性,按文字写
 * (需要强调用 `text-ink-soft font-medium`)。
 */
export const DEFAULT_ATTRIBUTE_KEYS = "(source|type|kind|category|channel|origin|scope|role|tag)$";
const ATTRIBUTE_TEXT = /(?:来源|类型|种类|类别|分类|渠道|角色|范围|标签|题型)$|(?:^|[\s_-])(?:source|type|kind|category|channel|origin|scope|role|tag)$/i;
const ATTRIBUTE_KEY_PATTERN = compileKeyPattern(DEFAULT_ATTRIBUTE_KEYS, "attributeKeys");

/** 标题 / 字段标签文字是不是属性名(去掉首尾空白与结尾冒号)。 */
export function isAttributeLabel(text) {
  return typeof text === "string" && ATTRIBUTE_TEXT.test(text.trim().replace(/[:：]$/, "").trim());
}

/** 列：用户看到的标题优先(标题是「负责人」的列,键名叫 ownerKind 也不算属性列);没有标题再看键名。 */
export function isAttributeColumn(column) {
  if (typeof column.title === "string") return isAttributeLabel(column.title);
  return typeof column.key === "string" && ATTRIBUTE_KEY_PATTERN.test(column.key);
}

/** 规则消息(eslint `meta.messages` 与 doctor 详情共用),`{{占位}}` 由 formatBadgeMessage 填。 */
export const BADGE_MESSAGES = {
  longText: "徽标文字「{{text}}」太长（超过约 6 个汉字 / 14 个字母）：徽标只放状态词、计数或异常，长说明改用普通文字。",
  lonely: "<{{name}}> 单独占一行：徽标要跟在它说明的文字旁边（同一行），不要单独成行当装饰。",
  afterHeading: "<{{name}}> 紧跟在标题 <{{heading}}> 后面当装饰：页头状态放 PageHeader 的 status 槽（StatusBadge），分类信息用普通文字。",
  nonStatusColumn: "列「{{column}}」不是状态列：徽标只放在状态 / 阶段 / 结果 / 级别这类列里，其他列用普通文字（状态列用 statusColumn）。",
  removedTone: "色调「{{tone}}」已删除：改用 {{to}}。",
  attributeBadge: "徽标用来显示属性「{{column}}」：来源 / 类型 / 种类这类属性用普通文字，徽标只放状态、计数、异常。",
  tooMany: "同一{{scope}}里有 {{count}} 枚徽标（上限 3）：只留状态和异常，其余信息改用普通文字。",
  deltaBare: "<Delta> 没有 caption：涨跌幅必须带对比基准（caption=\"较上月\"），孤零零的 +5.2% 不说明比的是什么。",
  antdTag: "antd <Tag color> 当徽标用：状态用 StatusBadge / EnabledBadge，属性用普通文字；只有输入框里可删除的标签（closable 或 FieldTagInput）才是 Tag。",
};

/** doctor 建议项的「怎么改」,按消息 id。 */
export const BADGE_FIXES = {
  longText: "把长说明改成普通文字（text-caption text-ink-soft），徽标只留状态词；状态文案收进 defineStatusMap。",
  lonely: "把徽标移到它说明的那行文字后面（同一个 flex 行），或改用 PageHeader 的 status 槽。",
  afterHeading: "页头状态改用 PageHeader 的 status 槽（StatusBadge）；纯装饰的徽标删掉或改为普通文字。",
  nonStatusColumn: "这一列改为普通文字；确有状态请拆出独立的状态列（statusColumn + defineStatusMap）。",
  removedTone: "旧名按颜色对应：evergreen→success、pending→warning、signal→danger、amber→info、bond→progress、faint→muted、ink→action（ListRow 圆点：accent→action）。",
  attributeBadge: "把值改成普通文字（text-ink-soft），需要突出时用 font-medium；确有状态含义的才拆成状态列（statusColumn + defineStatusMap）。",
  tooMany: "只保留最重要的状态 / 异常徽标，其余改为普通文字或收进详情。",
  deltaBare: "给 Delta 补上 caption（对比基准，如「较上月」「较上季同期」）；没有可比基准就不要显示涨跌幅。",
  antdTag: "状态：换成 StatusBadge / EnabledBadge（statusColumn + defineStatusMap）；属性（角色、范围、标签、类型）：改成普通文字（text-ink-soft），管理员 / 已开启这类事实放进专门的列或描述列表。",
};

export function formatBadgeMessage(id, data) {
  return BADGE_MESSAGES[id].replace(/\{\{(\w+)\}\}/g, (_, key) => String(data?.[key] ?? ""));
}

/** 截短用于消息展示的文字。 */
function clip(text) {
  return text.length > 20 ? `${text.slice(0, 20)}…` : text;
}

/** 已删除的色调名(分类色 bond 不算)。 */
function toneFindings(descriptor) {
  const table = descriptor.dot ? REMOVED_DOT_TONES : REMOVED_BADGE_TONES;
  const out = [];
  for (const tone of descriptor.tones ?? []) {
    if (!Object.hasOwn(table, tone) || (tone === "bond" && descriptor.category)) continue;
    out.push({ messageId: "removedTone", data: { tone, to: table[tone] } });
  }
  return out;
}

/**
 * 徽标显示属性:所在列(标题优先,再看键名)或字段标签(`label=`、「来源：」文字、dt / th)是来源 / 类型 / 种类 …。
 * 不要求 `variant="category"`:`tone={row.source === "x" ? … : …}` 这种状态色调写法同样是拿徽标显示属性。
 * StatusBadge 本身就是状态,不查;状态列预设(statusColumn)也不查。
 */
function attributeFindings(descriptor) {
  if (descriptor.name === "StatusBadge" || descriptor.name === "defineStatusMap") return [];
  if (descriptor.column && !STATUS_COLUMN_FACTORIES.has(descriptor.column.factory) && isAttributeColumn(descriptor.column)) {
    return [{ messageId: "attributeBadge", data: { column: descriptor.column.title ?? descriptor.column.key } }];
  }
  return isAttributeLabel(descriptor.label) ? [{ messageId: "attributeBadge", data: { column: descriptor.label.trim().replace(/[:：]$/, "") } }] : [];
}

function textFindings(descriptor) {
  const long = descriptor.texts.find((text) => isBadgeTextTooLong(text));
  return long === undefined ? [] : [{ messageId: "longText", data: { text: clip(long) } }];
}

/**
 * 单独成行:块级父元素里只有这一枚徽标。不算的情况 —— 紧跟在 dt 后面(dt 就是它说明的文字);
 * 在表格列的 render 里(单元格本身就是那一行的上下文,包一层 div 也不是「单独成行」)。
 */
function isLonely(descriptor) {
  if (!descriptor.onlyChild || !isBlockTag(descriptor.parentTag)) return false;
  return descriptor.prevSiblingTag !== "dt" && !descriptor.column;
}

function placementFindings(descriptor) {
  if (isLonely(descriptor)) return [{ messageId: "lonely", data: { name: descriptor.name } }];
  // StatusBadge 本身就是状态:标题旁的状态不算装饰(规范里页头状态推荐走 status 槽,另由 page-header-slots 管)。
  if (descriptor.name !== "StatusBadge" && isHeadingTag(descriptor.prevSiblingTag)) {
    return [{ messageId: "afterHeading", data: { name: descriptor.name, heading: descriptor.prevSiblingTag } }];
  }
  return [];
}

function columnFindings(descriptor, statusPattern) {
  const column = descriptor.column;
  if (!column || isNumericColumn(column) || attributeFindings(descriptor).length > 0) return [];
  if (isStatusLikeColumn(column, statusPattern) !== false) return [];
  return [{ messageId: "nonStatusColumn", data: { column: column.title ?? column.key } }];
}

/** 单枚徽标的问题(a / b / c);数量上限(d)见 overflowFindings。 */
export function classifyBadge(descriptor, { statusPattern = DEFAULT_STATUS_PATTERN } = {}) {
  return [
    ...toneFindings(descriptor),
    ...textFindings(descriptor),
    ...placementFindings(descriptor),
    ...attributeFindings(descriptor),
    ...columnFindings(descriptor, statusPattern),
  ];
}

/**
 * 标记描述(见文件头)→ 问题。Delta:从本库导入、没有 caption。
 * antd Tag:写了 `color` 且不是 `closable`(可删除的输入框标签,如 FieldTagInput 里的,是控件不是徽标)。
 * 两者有 `{...props}` 展开都不判(拿不准不报);不是从本库 / antd 导入的同名组件(宿主自己的)不查。
 */
export function classifyMarker(marker) {
  if (marker.spread) return [];
  if (marker.name === "Delta") return marker.fromLibrary && !marker.attrs.has("caption") ? [{ messageId: "deltaBare", data: {} }] : [];
  if (marker.name !== "Tag" || !marker.fromAntd) return [];
  return marker.attrs.has("color") && !marker.attrs.has("closable") ? [{ messageId: "antdTag", data: {} }] : [];
}

function countBy(entries, keyOf) {
  const groups = new Map();
  for (const entry of entries) {
    const key = keyOf(entry);
    if (key === null || key === undefined) continue;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return groups;
}

/** 组内按「位置」去重:同一个三元表达式的两个分支只会显示一枚(slotKey 相同),算一枚。 */
function distinctSlots(group) {
  const seen = new Map();
  for (const entry of group) {
    const slot = entry.slotKey ?? entry;
    if (!seen.has(slot)) seen.set(slot, entry);
  }
  return [...seen.values()];
}

/**
 * 数量上限(d):同一行(父元素)或同一张卡片里超过 3 枚。每组只报一次,报在第 4 枚上;
 * 表格列 render 里的徽标只按行数(每行一个单元格),不把整张表各列的徽标累加到外层卡片上;
 * 同一组里已有徽标因「行」报过,就不再因「卡片」重复报。entries 按源码顺序传入,返回 [{ entry, messageId, data }]。
 */
export function overflowFindings(entries) {
  const out = [];
  const reported = new Set();
  for (const [scope, keyOf] of [
    ["行", (entry) => entry.rowKey],
    ["卡片", (entry) => (entry.column ? null : entry.cardKey)],
  ]) {
    for (const group of countBy(entries, keyOf).values()) {
      const slots = distinctSlots(group);
      const target = slots[MAX_BADGES_PER_GROUP];
      if (!target || group.some((entry) => reported.has(entry))) continue;
      reported.add(target);
      out.push({ entry: target, messageId: "tooMany", data: { scope, count: slots.length } });
    }
  }
  return out;
}
