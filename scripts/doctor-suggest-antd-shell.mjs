// `easyui-doctor --suggest` 的 antd 外壳件检测器:宿主直接用 antd 的外壳件 / 输入件,而库已有对应件。
//   suggest-antd-shell: Drawer→SlideOver、Descriptions→DescriptionList、Segmented→SegmentedToggle、Switch→Switch、
//                       Tabs→TabList、Popconfirm→ConfirmAction、Collapse→CollapseReveal、Modal→Dialog、
//                       Table→ClientTable / DataTable、Popover→AnchoredPopover、Tooltip→InfoTooltip(标题即唯一文本时 TruncatedText;
//                       悬停且非图标触发 → HoverCard)、TreeSelect→TreePicker、Radio / Radio.Group→ChoiceList、
//                       Image / Image.PreviewGroup→ImagePreview、QRCode→QrCode、Breadcrumb→Breadcrumb、Tour→GuideTour、
//                       Carousel→Carousel、FloatButton / BackTop→FloatAction / BackToTop、Watermark→EasyWatermark、
//                       List loadMore→LoadMore
//   suggest-antd-field: Input / Input.TextArea / InputNumber / Select / DatePicker / DatePicker.RangePicker→`Field*` 适配件;
//                       Select mode="tags"→FieldTagInput;TimePicker→FieldTimePicker;AutoComplete→FieldAutoComplete;
//                       Slider→FieldSlider;ColorPicker→FieldColorPicker;Transfer→FieldTransfer;
//                       antd `Form.Item` 里的 Segmented / Switch→`FieldSegmented` / `FieldSwitch`;
//                       Form.Item / FormField 里 valuePropName="checked" 的 Checkbox→FieldCheckbox,
//                       Checkbox.Group→FieldCheckboxGroup(库 ≥ 0.18);
//                       antd `Form.Item` 的 `tooltip` / 与库 `Field` 手写叠用→`FormField`(`help` 属性)
// 只认从 `antd`(含 `antd/es/…`、`antd/lib/…`)导入的 JSX 用法,按导入名解析(别名照认);子成员(`Tabs.TabPane`、
// `Select.Option`、`Descriptions.Item`)是父件的一部分,不单独报;测试 / 故事文件不扫;antd `Form.Item` 内的输入件由 antd Form 接线,不报。
// `Form.Item` 里的 Segmented / Switch 要接 Form 的取值与禁用:不按外壳件报 SegmentedToggle / Switch(它们是受控件),
// 库有 `FieldSegmented` / `FieldSwitch`(0.15 起)时按适配件报,更早的版本不报。
// 豁免:在元素所在行或上一行写 `easyui-suggest-ignore`(JSX 里写 `{/* easyui-suggest-ignore */}`);
// 后面可跟检测项 id(空格分隔,如 `suggest-antd-field`),不写 id 豁免本处全部。
import { IGNORE_MARK, attrLiterals, attrOf, finding, isIgnored, isLibraryModule, jsxOpening, tagName, walk, findNode } from "./doctor-suggest-ast.mjs";
import { versionAtLeast } from "./doctor-suggest-lib.mjs";
import {
  ANTD_ENTRY,
  FIELD_IN_FORM,
  FIELD_MEMBERS,
  FIELD_PARTS,
  FIELD_ROOTS,
  FIELD_VARIANTS,
  FORMFIELD_SINCE,
  FORM_CHOICE,
  FORM_CHOICE_ADAPTERS,
  FORM_CHOICE_SINCE,
  SHELL,
  VARIANTS,
  adapterAllowed,
} from "./doctor-suggest-antd-map.mjs";

export const SHELL_ID = "suggest-antd-shell";
export const FIELD_ID = "suggest-antd-field";

const SKIPPED_FILE = /\.(?:test|spec|stories)\.[^/]+$/;
const ANTD_MODULE = /^antd(?:\/(?:es|lib)\/[\w./-]+)?$/;
const FIELD_SINCE = [0, 8, 0];

/** 标签名拆成「本地根名」与成员(`Input.TextArea` → ["Input", "TextArea"])。 */
function splitTag(text) {
  const [root, ...rest] = text.split(".");
  return { root, member: rest.join(".") };
}

/** 本地名对应的 antd 原名;不是从 antd 导入的返回 null。 */
function antdName(ctx, local) {
  const info = ctx.imports.get(local);
  return info && ANTD_MODULE.test(info.module) ? info.name : null;
}

/** 祖先是否是指定 antd 件(`Form.Item` → root Form + member Item)。 */
function insideAntd(ctx, node, antd, member) {
  for (let current = node.parent; current; current = current.parent) {
    const opening = ctx.ts.isJsxElement(current) ? current.openingElement : null;
    if (!opening) continue;
    const split = splitTag(tagName(ctx, opening));
    if (antdName(ctx, split.root) === antd && split.member === member) return true;
  }
  return false;
}

/** 是否在 antd `Form.Item` 里(由 antd Form 给输入件接线)。 */
function insideFormItem(ctx, node) {
  return insideAntd(ctx, node, "Form", "Item");
}

function insideKey(ctx, node, key) {
  const split = splitTag(key);
  return insideAntd(ctx, node, split.root, split.member);
}

/** 每个 JSX 元素(开 / 闭合标签对或自闭合)与它的开标签。 */
function jsxElements(ctx) {
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    const opening = ctx.ts.isJsxOpeningElement(node) ? null : jsxOpening(ctx, node);
    if (opening) out.push({ node, opening });
  });
  return out;
}

/** 本处该换的库件:默认是表里的 `to`,个别 antd 件按用法落到不同件。 */
function targetOf(ctx, node, key) {
  const entry = SHELL[key];
  const base = { names: [entry.to], from: entry.from, note: entry.note, hint: "" };
  const variant = VARIANTS[key] ?? VARIANTS[key.split(".")[0]];
  return { ...base, ...variant?.(ctx, node) };
}

function shellFinding(ctx, node, key) {
  const { names, from, note, hint } = targetOf(ctx, node, key);
  const code = names.map((name) => `\`${name}\``).join(" / ");
  return finding(ctx, SHELL_ID, node, {
    detail: `antd \`<${key}>\` 是外壳件,库已有对应的 ${code}${hint ? `(${hint})` : ""}`,
    fix: `改用 ${code}(\`${from}\`),${note ?? `属性按 ${names[0]} 的 API 迁移`};确属有意保留的在上一行写 \`// ${IGNORE_MARK} ${SHELL_ID}\`。`,
    replacement: `import { ${names.join(", ")} } from "${from}";`,
  });
}

/** 外壳件的对照键;不是外壳件 / 版本不够 / 未满足 requireAttr / 落在 skipInside 内返回 null。 */
function shellOf(ctx, node, opening) {
  const { root, member } = splitTag(tagName(ctx, opening));
  const antd = antdName(ctx, root);
  if (!antd) return null;
  const key = member ? `${antd}.${member}` : antd;
  const entry = SHELL[key];
  if (!entry || !versionAtLeast(ctx.lib.version, entry.since)) return null;
  if (entry.requireAttr && attrOf(ctx, opening, entry.requireAttr) === null) return null;
  if (entry.skipInside && insideKey(ctx, node, entry.skipInside)) return null;
  return key;
}

/** antd 外壳件(SHELL 表里的各件):每处一条;`Form.Item` 里的选择件归 suggest-antd-field。 */
export function detectAntdShell(ctx) {
  if (SKIPPED_FILE.test(ctx.file)) return [];
  const out = [];
  for (const { node, opening } of jsxElements(ctx)) {
    const key = shellOf(ctx, node, opening);
    if (!key || isIgnored(ctx, node, SHELL_ID)) continue;
    if (FORM_CHOICE[key] && insideFormItem(ctx, node)) continue;
    out.push(shellFinding(ctx, node, key));
  }
  return out;
}

/** `Form.Item` 里选择件的适配件名(Segmented / Switch);不是 / 是子成员 / 版本不够返回 null。 */
function formChoiceOf(ctx, opening) {
  const { root, member } = splitTag(tagName(ctx, opening));
  const antd = member ? null : antdName(ctx, root);
  const adapter = antd ? FORM_CHOICE[antd] : undefined;
  return adapter && versionAtLeast(ctx.lib.version, FORM_CHOICE_SINCE) ? adapter : null;
}

function pickAdapter(ctx, opening, adapter) {
  const { root } = splitTag(tagName(ctx, opening));
  const variant = FIELD_VARIANTS[antdName(ctx, root) ?? ""]?.(ctx, opening);
  if (variant && adapterAllowed(ctx.lib.version, variant)) return variant;
  return adapterAllowed(ctx.lib.version, adapter) ? adapter : null;
}

/** 输入件的适配件名;不是输入件 / 是选项分组 / 不是 antd 的 / 版本不够返回 null。 */
function fieldAdapterOf(ctx, opening) {
  const { root, member } = splitTag(tagName(ctx, opening));
  const antd = antdName(ctx, root);
  const base = antd ? FIELD_ROOTS[antd] : undefined;
  if (!base) return null;
  const key = member ? `${antd}.${member}` : antd;
  if (FIELD_PARTS.has(key)) return null;
  return pickAdapter(ctx, opening, FIELD_MEMBERS[key] ?? (member ? `${base}.${member}` : base));
}

/** 本处该报的适配件:输入件只报 `Form.Item` 外的,选择件只报 `Form.Item` 里的;表内仍报的见 FIELD_IN_FORM。 */
function adapterFinding(ctx, node, opening) {
  const choice = formChoiceOf(ctx, opening);
  if (choice) return insideFormItem(ctx, node) ? choice : null;
  const adapter = fieldAdapterOf(ctx, opening);
  if (!adapter) return null;
  if (FIELD_IN_FORM.has(adapter)) return adapter;
  return insideFormItem(ctx, node) ? null : adapter;
}

function fieldFinding(ctx, node, opening, adapter) {
  const written = tagName(ctx, opening);
  const base = adapter.split(".")[0];
  const choice = FORM_CHOICE_ADAPTERS.has(adapter);
  const detail = choice
    ? `antd \`Form.Item\` 里用 antd \`<${written}>\`,库有接 Form 取值 / 禁用、保持库外观的 \`${adapter}\``
    : `页面里直接用 antd \`<${written}>\`,库有带 Field 接线(id / aria / 错误态 / testId)的 \`${adapter}\``;
  const props = choice ? `value / onChange 由 Form.Item 注入,其余属性按 ${adapter} 的 API 迁移` : "属性与 antd 原控件一致";
  return finding(ctx, FIELD_ID, node, {
    detail,
    fix: `改用 \`${adapter}\`(\`${ANTD_ENTRY}\`),${props};确属有意保留的在上一行写 \`// ${IGNORE_MARK} ${FIELD_ID}\`。`,
    replacement: `import { ${base} } from "${ANTD_ENTRY}";`,
  });
}

function isLibraryExport(ctx, opening, exported) {
  const { root, member } = splitTag(tagName(ctx, opening));
  if (member) return false;
  const info = ctx.imports.get(root);
  return Boolean(info && isLibraryModule(info.module) && info.name === exported);
}

function isLibraryField(ctx, opening) {
  return isLibraryExport(ctx, opening, "Field");
}

function childMatches(ctx, node, matchOpening) {
  if (!ctx.ts.isJsxElement(node)) return false;
  return node.children.some((child) => {
    return (
      findNode(ctx.ts, child, (inner) => {
        const opening = jsxOpening(ctx, inner);
        return Boolean(opening && matchOpening(opening));
      }) !== null
    );
  });
}

function containsLibraryField(ctx, node) {
  return childMatches(ctx, node, (opening) => isLibraryField(ctx, opening));
}

function containsAntdFormItem(ctx, node) {
  return childMatches(ctx, node, (opening) => isAntdFormItem(ctx, opening));
}

function formFieldFinding(ctx, node, kind) {
  const tooltip = kind === "tooltip";
  const detail = tooltip
    ? "antd `Form.Item` 的 `tooltip` 是字段帮助入口,库的 `FormField` 有 `help`(ⓘ 帮助正文)"
    : "antd `Form.Item` 与库 `Field` 手写叠用,库的 `FormField` 已绑定 Form.Item(取值 / 校验 / 帮助 / 报错)";
  return finding(ctx, FIELD_ID, node, {
    detail,
    fix: `改用 \`<FormField name label help>\` 包 \`Field*\` 适配件(\`${ANTD_ENTRY}\`);\`help\` 是帮助正文,行内格式说明用 \`hint\`,不要互换。表单引擎用 antd \`Form\`,不要拆掉 Form 另造校验。确属有意保留的在上一行写 \`// ${IGNORE_MARK} ${FIELD_ID}\`。`,
    replacement: `import { FormField } from "${ANTD_ENTRY}";`,
  });
}

function isAntdFormItem(ctx, opening) {
  const { root, member } = splitTag(tagName(ctx, opening));
  return member === "Item" && antdName(ctx, root) === "Form";
}

function isFormWrap(ctx, opening) {
  return isAntdFormItem(ctx, opening) || isLibraryExport(ctx, opening, "FormField");
}

function ancestorOpening(ctx, node, match) {
  for (let current = node.parent; current; current = current.parent) {
    const opening = ctx.ts.isJsxElement(current) ? current.openingElement : null;
    if (opening && match(opening)) return opening;
  }
  return null;
}

/** Form.Item / FormField 里的 antd Checkbox(+ valuePropName=checked) / Checkbox.Group。 */
function checkboxAdapterOf(ctx, node, opening) {
  const { root, member } = splitTag(tagName(ctx, opening));
  if (antdName(ctx, root) !== "Checkbox") return null;
  const wrap = ancestorOpening(ctx, node, (item) => isFormWrap(ctx, item));
  if (!wrap) return null;
  if (member === "Group") return pickAdapter(ctx, opening, "FieldCheckboxGroup");
  if (member) return null;
  const checked = attrLiterals(ctx, wrap, "valuePropName")?.includes("checked");
  return checked ? pickAdapter(ctx, opening, "FieldCheckbox") : null;
}

function formItemHit(ctx, node, opening) {
  const tooltip = attrOf(ctx, opening, "tooltip") !== null;
  const wired = containsLibraryField(ctx, node);
  if (!tooltip && !wired) return null;
  return formFieldFinding(ctx, node, wired ? "wired" : "tooltip");
}

/** `Form.Item tooltip` 或手写 `Field`+`Form.Item`;库低于 0.17 不报(不再建议离开 antd Form 改用 `Field`)。 */
function formFieldHit(ctx, node, opening) {
  if (!versionAtLeast(ctx.lib.version, FORMFIELD_SINCE)) return null;
  if (isAntdFormItem(ctx, opening)) return formItemHit(ctx, node, opening);
  if (isLibraryField(ctx, opening) && containsAntdFormItem(ctx, node)) return formFieldFinding(ctx, node, "wired");
  return null;
}

/** 本处该报的字段建议(适配件或 FormField);没有返回 null。 */
function fieldFindingOf(ctx, node, opening) {
  const formField = formFieldHit(ctx, node, opening);
  if (formField) return formField;
  const adapter = checkboxAdapterOf(ctx, node, opening) ?? adapterFinding(ctx, node, opening);
  return adapter ? fieldFinding(ctx, node, opening, adapter) : null;
}

/**
 * 页面里直接用的 antd 输入件(Input / TextArea / InputNumber / Select / DatePicker / RangePicker 等),
 * `Form.Item` 里的 antd Segmented / Switch,`Form.Item` / `FormField` 里的 Checkbox / Checkbox.Group,
 * 以及 `Form.Item` 的 `tooltip` / 与 `Field` 叠用:每处一条。
 */
export function detectAntdField(ctx) {
  if (SKIPPED_FILE.test(ctx.file) || !versionAtLeast(ctx.lib.version, FIELD_SINCE)) return [];
  const out = [];
  for (const { node, opening } of jsxElements(ctx)) {
    const hit = fieldFindingOf(ctx, node, opening);
    if (hit && !isIgnored(ctx, node, FIELD_ID)) out.push(hit);
  }
  return out;
}
