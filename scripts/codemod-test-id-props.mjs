// 转换 `test-id-props`:库组件上已移除的 `data-test-id` / `dataTestId` 属性改名为 `testId`。
//   <Form data-test-id="login" />          → <Form testId="login" />
//   <SegmentedToggle dataTestId="range" /> → <SegmentedToggle testId="range" />
// TypeScript 不检查带连字符的 JSX 属性,漏改的 `data-test-id` 会静默丢掉测试 id,所以要机械扫一遍。
// 只改 REMOVED_ALIAS 里的组件(0.12.0 删掉别名的那批 + 0.14.0 起只认 testId 的 Button / GuardedButton),
// 且标签确认来自 @easy-enterprise/ui(任意子路径、别名、命名空间)。
// 其余库组件(Switch / Checkbox / PopoverSurface / Link …)把 `data-test-id` 直接透传到 DOM,改名反而会丢 id;
// 小写 DOM 元素与宿主自己的组件同样原样保留。同一元素已有 `testId`、或新旧两种写法并存时不动,留给人处理。
// 规划函数同时给 `easyui-doctor --suggest` 的 suggest-test-id-props 用。
import { collectBindings, isLibrarySpecifier, lineOf, visit } from "./codemod-ast.mjs";

const NEW_NAME = "testId";

/** 只认 `testId` 的库组件 → 要改名的旧属性名(其余组件不改)。 */
export const REMOVED_ALIAS = {
  Form: "data-test-id",
  FormGrid: "data-test-id",
  PanelSurface: "data-test-id",
  InlineNotice: "data-test-id",
  InlineErrorBanner: "data-test-id",
  EmptyState: "data-test-id",
  CollapsibleRail: "data-test-id",
  AsyncStateTransition: "data-test-id",
  CollapseReveal: "data-test-id",
  TabSwitchPanel: "data-test-id",
  AppErrorState: "data-test-id",
  UserAvatar: "data-test-id",
  SlideOver: "data-test-id",
  DataTableShell: "data-test-id",
  RichMarkdownEditor: "data-test-id",
  SegmentedToggle: "dataTestId",
  TabList: "dataTestId",
  // 0.14.0:链接模式不透传原生 data-test-id,测试锚点只认 testId。
  Button: "data-test-id",
  GuardedButton: "data-test-id",
};

function libraryImport(bindings, name) {
  const binding = bindings.get(name);
  return binding?.kind === "import" && isLibrarySpecifier(binding.module) ? binding : null;
}

/** 标签对应的库导出名:`Button`、`Button as B`、`Ui.Button`(命名空间导入);不是库导入返回 null。 */
export function libraryExportName(ts, bindings, tagName) {
  if (ts.isIdentifier(tagName)) {
    const binding = libraryImport(bindings, tagName.text);
    return binding !== null && binding.imported !== "*" ? binding.imported : null;
  }
  if (!ts.isPropertyAccessExpression(tagName) || !ts.isIdentifier(tagName.expression)) return null;
  return libraryImport(bindings, tagName.expression.text)?.imported === "*" ? tagName.name.text : null;
}

export function attributeName(ts, attribute) {
  return ts.isJsxAttribute(attribute) && ts.isIdentifier(attribute.name) ? attribute.name.text : null;
}

function elementPlan(ts, sf, opening, oldName) {
  const attributes = opening.attributes.properties;
  const olds = attributes.filter((attribute) => attributeName(ts, attribute) === oldName);
  if (olds.length === 0) return null;
  const line = lineOf(sf, olds[0].getStart(sf));
  const tag = opening.tagName.getText(sf);
  if (attributes.some((attribute) => attributeName(ts, attribute) === NEW_NAME)) {
    return { skip: { line, message: `未改 <${tag}>：已经有 ${NEW_NAME}，请人工合并 ${olds[0].name.text}` } };
  }
  if (olds.length > 1) return { skip: { line, message: `未改 <${tag}>：${oldName} 重复出现，请人工合并` } };
  const [attribute] = olds;
  const value = attribute.initializer ? `=${attribute.initializer.getText(sf)}` : "";
  return { fix: { line, tag, from: attribute.name.text, replacement: `${NEW_NAME}${value}`, start: attribute.name.getStart(sf), end: attribute.name.getEnd() } };
}

/** 元素(开标签 / 自闭合标签)按 REMOVED_ALIAS 查它被移除的属性名;不在名单里返回 null。 */
function removedNameOf(ts, bindings, opening) {
  const exported = libraryExportName(ts, bindings, opening.tagName);
  return exported !== null && Object.hasOwn(REMOVED_ALIAS, exported) ? REMOVED_ALIAS[exported] : null;
}

/**
 * 扫一个文件:返回 { fixes: [{ line, tag, from, replacement, start, end }], skips: [{ line, message }] }。
 * fixes 的 start/end 是属性名的区间(只替换名字)。
 */
export function planTestIdProps({ ts, sf, bindings = collectBindings(ts, sf) }) {
  const fixes = [];
  const skips = [];
  visit(ts, sf, (node) => {
    if (!ts.isJsxSelfClosingElement(node) && !ts.isJsxOpeningElement(node)) return;
    const oldName = removedNameOf(ts, bindings, node);
    const plan = oldName === null ? null : elementPlan(ts, sf, node, oldName);
    if (plan?.fix) fixes.push(plan.fix);
    if (plan?.skip) skips.push(plan.skip);
  });
  return { fixes, skips };
}

export const testIdPropsTransform = {
  name: "test-id-props",
  summary: "只认 testId 的库组件(Form / PanelSurface / SegmentedToggle / Button / GuardedButton …)上的 data-test-id / dataTestId 改名为 testId",
  triggers: ["data-test-id", "dataTestId"],
  transform(ctx) {
    const { fixes, skips } = planTestIdProps(ctx);
    return {
      edits: fixes.map(({ start, end }) => ({ start, end, text: NEW_NAME })),
      notes: skips.map((skip) => ({ ...skip, kind: "skip" })),
    };
  },
};
