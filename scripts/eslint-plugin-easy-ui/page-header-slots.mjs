// easy-ui/page-header-slots:页头只放四样 —— 标题、状态、数据截至、动作(外加返回导航、标题行标签、视图切换、关键事实行与页签行,eyebrow / subtitle 不管)。
//
// 页头不是单据信息栏:申请人、客户、单号、钉钉单号这类单据要素堆进页头,手机上会挤成多行。
// 详情页识别记录的几条关键事实走 `facts`(一个 `<dl>` / DescriptionList),其余单据要素放正文。
// 规则看 `<PageHeader …>` 的六个属性:
//   1. `meta={…}`    —— 已弃用的杂物槽,出现即报:状态改用 status、数据截至改用 dataAsOf,关键事实改用 facts;
//   2. `status={…}`  —— 值是 JSX 元素时必须在 statusComponents 里(默认 StatusBadge / ActiveBadge / EnabledBadge /
//                       EnterpriseDeliveryStatusBadge),或名字以 statusSuffixes 结尾(默认 StatusBadge / StateBadge,
//                       宿主包一层的领域徽标如 ApprovalStateBadge、RuleStatusBadge 直接放行);Fragment / 数组 / 字符串直接报;
//   3. `dataAsOf={…}` —— 值是 JSX 元素时必须在 dataAsOfComponents 里(默认 DataAsOf);Fragment 报,字符串放行(宿主已格式化的时间文案);
//   4. `views={…}`   —— 页面级视图切换,值是 JSX 元素时必须在 viewsComponents 里(默认 SegmentedToggle / TabList);
//                       Fragment / 数组 / 字符串直接报(切换只放一个控件);
//   5. `facts={…}`   —— 标题之下的关键事实行,值是 JSX 元素时必须在 factsComponents 里(默认原生 dl / DescriptionList),
//                       或名字以 factsSuffixes 结尾(默认 Facts,宿主包一层的 OrderFacts 之类直接放行);
//                       Fragment / 数组 / 字符串直接报(只放一个事实容器,不把徽标、按钮、零散文字塞进来);
//                       其中的 `<DescriptionList>` 显式写了静态的非 inline `layout` 也报(页头内缺省就是 inline,去掉属性);
//                       `layout={expr}` 等动态值看不见,放行;`*Facts` 包装里的 DescriptionList 不在本规则视野内,由对齐审计 `page-header-facts` 兜底;
//   6. `tabs={…}`    —— 页头最后一行的页签条,值是 JSX 元素时必须在 tabsComponents 里(默认 TabList);
//                       Fragment / 数组 / 字符串直接报(只放一条页签条)。
// 三元 / `&&` / `||` / `??` 会穿透到各分支;值是标识符、调用等表达式时看不见内容,放行。
// 另外三条:
//   7. `actions={…}` —— 只放主按钮 / 溢出菜单:子树里(穿透 Fragment、子元素、条件分支、数组)出现 filterComponents
//                       (默认 TabList / SegmentedToggle / FilterBar,宿主切换控件如 OpenToggle / LineFilter 用 extraFilterComponents 追加)
//                       即报 —— 视图切换进列表表面的 views,筛选 / 显示方式进 FilterBar;不往 overlayComponents(默认 SlideOver /
//                       Dialog / Drawer / Modal / Popover)里走:按钮打开的「高级筛选」浮层里的 FilterBar 不在页头上。
//                       `filterComponents: []` 关闭这项检查;
//   8. `titleExtra={…}` —— 标题行末尾的标签 / 短元信息:子树里(穿透方式同 actions)出现 titleExtraForbiddenComponents
//                       (默认 TabList / SegmentedToggle / FilterBar / Button / IconButton / 原生 button)即报 ——
//                       页签进 tabs,视图切换进 views,按钮进 actions;状态徽标仍走 status。
//   9. `views: "forbid"` 选项(宿主选用,缺省 "allow")—— `views` 出现即报:列表页的视图切换放 ListPageTemplate `views`
//                       (卡顶页签行),页头只留标题、分区页签与主按钮。`views={null}` / `views={undefined}` 不算。
//
// 选项:
//   allow                  —— 整文件放行的 glob,默认无;
//   components             —— 视为页头的组件名(`Ui.PageHeader` 取最后一段匹配),替换默认 ["PageHeader"];
//   statusComponents       —— status 允许的元素名,替换默认名单;
//   dataAsOfComponents     —— dataAsOf 允许的元素名,替换默认 ["DataAsOf"];
//   extraStatusComponents  —— 在 status 名单(默认或替换后)之外追加宿主自己的状态徽标(名字不按后缀约定时用);
//   statusSuffixes         —— status 按名字后缀放行,替换默认 ["StatusBadge", "StateBadge"];传 [] 关闭后缀放行;
//   extraDataAsOfComponents —— 同上,追加数据截至组件;
//   viewsComponents        —— views 允许的元素名,替换默认 ["SegmentedToggle", "TabList"];
//   extraViewsComponents   —— 在 views 名单之外追加宿主自己的切换控件,例如 ScopeSwitch;
//   factsComponents        —— facts 允许的元素名,替换默认 ["dl", "DescriptionList"];
//   extraFactsComponents   —— 在 facts 名单之外追加宿主自己的事实组件(名字不按后缀约定时用);
//   factsSuffixes          —— facts 按名字后缀放行,替换默认 ["Facts"];传 [] 关闭后缀放行;
//   tabsComponents         —— tabs 允许的元素名,替换默认 ["TabList"];
//   extraTabsComponents    —— 在 tabs 名单之外追加宿主包过一层的页签条,例如 CustomTabList;
//   views                  —— "allow"(缺省)/ "forbid"(views 出现即报);
//   filterComponents       —— actions 里禁止的切换 / 筛选控件,替换默认 ["TabList", "SegmentedToggle", "FilterBar"];
//   extraFilterComponents  —— 在 filterComponents 之外追加宿主自己的切换控件,例如 OpenToggle、LineFilter;
//   overlayComponents      —— actions 检查不往里走的浮层组件,替换默认 ["SlideOver", "Dialog", "Drawer", "Modal", "Popover"];
//   extraOverlayComponents —— 在 overlayComponents 之外追加宿主自己的浮层,例如 FilterSheet;
//   titleExtraForbiddenComponents —— titleExtra 里禁止的元素,替换默认名单;`[]` 关闭这项检查;
//   extraTitleExtraForbiddenComponents —— 在上面名单之外追加宿主自己的按钮 / 切换控件。
// 单点例外写 `// eslint-disable-next-line easy-ui/page-header-slots -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

export const DEFAULT_HEADER_COMPONENTS = ["PageHeader"];
export const DEFAULT_STATUS_COMPONENTS = ["StatusBadge", "ActiveBadge", "EnabledBadge", "EnterpriseDeliveryStatusBadge"];
export const DEFAULT_STATUS_SUFFIXES = ["StatusBadge", "StateBadge"];
export const DEFAULT_DATA_AS_OF_COMPONENTS = ["DataAsOf"];
export const DEFAULT_VIEWS_COMPONENTS = ["SegmentedToggle", "TabList"];
export const DEFAULT_TABS_COMPONENTS = ["TabList"];
export const DEFAULT_FACTS_COMPONENTS = ["dl", "DescriptionList"];
export const DEFAULT_FACTS_SUFFIXES = ["Facts"];
export const DEFAULT_FILTER_COMPONENTS = ["TabList", "SegmentedToggle", "FilterBar"];
export const DEFAULT_OVERLAY_COMPONENTS = ["SlideOver", "Dialog", "Drawer", "Modal", "Popover"];
export const DEFAULT_TITLE_EXTRA_FORBIDDEN_COMPONENTS = ["TabList", "SegmentedToggle", "FilterBar", "Button", "IconButton", "button"];

/** 只影响类型的包裹,取值时穿透。 */
const TYPE_WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression"]);

/** JSX 元素名;`Ns.StatusBadge` 取最后一段,命名空间写法返回 undefined。 */
function elementName(nameNode) {
  if (nameNode.type === "JSXIdentifier") return nameNode.name;
  return nameNode.type === "JSXMemberExpression" ? nameNode.property.name : undefined;
}

function isString(node) {
  return (node.type === "Literal" && typeof node.value === "string") || node.type === "TemplateLiteral";
}

/** 名单里有,或名字以某个允许的后缀结尾(status / facts 槽带后缀)。 */
function isAllowedName(name, options) {
  return options.allowed.has(name) || options.suffixes.some((suffix) => name.endsWith(suffix));
}

/** 单个叶子节点的违规描述;合规或看不见返回 undefined。 */
function leafProblem(node, options) {
  if (node.type === "JSXFragment") return "Fragment";
  if (node.type === "ArrayExpression") return "数组";
  if (node.type === "JSXElement") {
    const name = elementName(node.openingElement.name);
    return name && !isAllowedName(name, options) ? `<${name}>` : undefined;
  }
  return !options.stringsOk && isString(node) ? "字符串" : undefined;
}

/** 值表达式里所有取值叶子;三元 / 逻辑运算穿透到取值分支(`&&` 的左侧是条件,不取)。 */
function valueLeaves(node) {
  if (TYPE_WRAPPERS.has(node.type)) return valueLeaves(node.expression);
  if (node.type === "ConditionalExpression") return [...valueLeaves(node.consequent), ...valueLeaves(node.alternate)];
  if (node.type === "LogicalExpression") {
    const left = node.operator === "&&" ? [] : valueLeaves(node.left);
    return [...left, ...valueLeaves(node.right)];
  }
  return [node];
}

/** 值表达式里所有违规叶子。 */
function problemsOf(node, options) {
  return valueLeaves(node).flatMap((leaf) => {
    const found = leafProblem(leaf, options);
    return found ? [{ node: leaf, found }] : [];
  });
}

/** 属性值里的表达式节点:`{…}` 取内部,字符串字面量 / 直接 JSX 取自身,布尔属性与空表达式返回 undefined。 */
function valueExpression(attribute) {
  const value = attribute.value;
  if (!value) return undefined;
  if (value.type !== "JSXExpressionContainer") return value;
  return value.expression.type === "JSXEmptyExpression" ? undefined : value.expression;
}

function attributeName(attribute) {
  return attribute.type === "JSXAttribute" && attribute.name.type === "JSXIdentifier" ? attribute.name.name : undefined;
}

/** 名单 = 基础名单(选项替换或默认)+ extra 追加。 */
function namesOf(base, extra) {
  return [...(base ?? []), ...(extra ?? [])];
}

/** 各槽的检查规格:允许的元素名单(默认或替换 + extra 追加)、违规提示、是否放行字符串。 */
function slotSpecs(options) {
  const {
    statusComponents = DEFAULT_STATUS_COMPONENTS,
    dataAsOfComponents = DEFAULT_DATA_AS_OF_COMPONENTS,
    viewsComponents = DEFAULT_VIEWS_COMPONENTS,
    tabsComponents = DEFAULT_TABS_COMPONENTS,
    factsComponents = DEFAULT_FACTS_COMPONENTS,
    statusSuffixes = DEFAULT_STATUS_SUFFIXES,
    factsSuffixes = DEFAULT_FACTS_SUFFIXES,
  } = options;
  return {
    status: { messageId: "statusInvalid", names: namesOf(statusComponents, options.extraStatusComponents), suffixes: statusSuffixes, stringsOk: false },
    dataAsOf: { messageId: "dataAsOfInvalid", names: namesOf(dataAsOfComponents, options.extraDataAsOfComponents), stringsOk: true },
    views: { messageId: "viewsInvalid", names: namesOf(viewsComponents, options.extraViewsComponents), stringsOk: false },
    facts: { messageId: "factsInvalid", names: namesOf(factsComponents, options.extraFactsComponents), suffixes: factsSuffixes, stringsOk: false },
    tabs: { messageId: "tabsInvalid", names: namesOf(tabsComponents, options.extraTabsComponents), stringsOk: false },
  };
}

/** 页头组件名集合 + 各槽规格:禁用 meta,查 status / dataAsOf / views / facts / tabs;actions 里的切换控件;可选禁用 views。 */
function buildRule(options = {}) {
  const { components = DEFAULT_HEADER_COMPONENTS, filterComponents = DEFAULT_FILTER_COMPONENTS, overlayComponents = DEFAULT_OVERLAY_COMPONENTS } = options;
  const titleExtraForbidden = options.titleExtraForbiddenComponents ?? DEFAULT_TITLE_EXTRA_FORBIDDEN_COMPONENTS;
  return {
    components: new Set(components),
    slots: slotSpecs(options),
    filters: new Set(namesOf(filterComponents, options.extraFilterComponents)),
    titleExtraForbidden: new Set(namesOf(titleExtraForbidden, options.extraTitleExtraForbiddenComponents)),
    overlays: new Set(namesOf(overlayComponents, options.extraOverlayComponents)),
    viewsForbidden: options.views === "forbid",
  };
}

/** actions 子树往下走的子节点:元素 / Fragment 的子节点、`{…}`、条件分支、数组元素、类型包裹。 */
const JSX_DESCENT = {
  JSXElement: (node) => node.children,
  JSXFragment: (node) => node.children,
  JSXExpressionContainer: (node) => [node.expression],
  ConditionalExpression: (node) => [node.consequent, node.alternate],
  LogicalExpression: (node) => [node.left, node.right],
  ArrayExpression: (node) => node.elements,
  TSAsExpression: (node) => [node.expression],
  TSSatisfiesExpression: (node) => [node.expression],
  TSNonNullExpression: (node) => [node.expression],
};

/** 子树里名字在 `names` 中的 JSX 元素(标识符、调用等看不见内容的表达式不进;`stops` 里的浮层整棵跳过)。 */
function elementsNamed(node, walk, out = []) {
  if (!node) return out;
  if (node.type === "JSXElement") {
    const name = elementName(node.openingElement.name);
    if (name && walk.stops.has(name)) return out;
    if (name && walk.names.has(name)) out.push({ node, name });
  }
  const descend = JSX_DESCENT[node.type];
  if (descend) descend(node).forEach((child) => elementsNamed(child, walk, out));
  return out;
}

function checkActions(context, attribute, rule) {
  for (const { node, name } of elementsNamed(valueExpression(attribute), { names: rule.filters, stops: rule.overlays })) {
    context.report({ node, messageId: "actionsFilter", data: { found: `<${name}>` } });
  }
}

/** titleExtra 只放标签 / 短元信息:子树里的页签、切换、筛选与按钮各报一次。 */
function checkTitleExtra(context, attribute, rule) {
  for (const { node, name } of elementsNamed(valueExpression(attribute), { names: rule.titleExtraForbidden, stops: rule.overlays })) {
    context.report({ node, messageId: "titleExtraInvalid", data: { found: `<${name}>` } });
  }
}

/** `views={null}` / `views={undefined}`:什么都不渲染,不算用了 views。 */
function isEmptyValue(attribute) {
  const expression = valueExpression(attribute);
  return Boolean(expression && ((expression.type === "Literal" && expression.value === null) || (expression.type === "Identifier" && expression.name === "undefined")));
}

/** 属性值是静态字符串(`"x"` / `{"x"}` / 无插值模板,可带 `as const` 等类型包装)时返回它,动态值返回 undefined(看不见,放行)。 */
function staticString(attribute) {
  let node = valueExpression(attribute);
  // `"x" as const` / `"x" satisfies T` / `"x"!` 同样是静态值
  while (node && TYPE_WRAPPERS.has(node.type)) node = node.expression;
  if (!node) return undefined;
  if (node.type === "Literal") return typeof node.value === "string" ? node.value : undefined;
  return node.type === "TemplateLiteral" && node.expressions.length === 0 ? node.quasis[0].value.cooked : undefined;
}

/** facts 里的 DescriptionList 显式写了非 `inline` 的静态 `layout` 即报:页头事实行只用 inline,缺省值已经是 inline,去掉属性即可。 */
function checkFactsLayout(context, attribute) {
  const expression = valueExpression(attribute);
  if (!expression) return;
  for (const leaf of valueLeaves(expression)) {
    if (leaf.type !== "JSXElement" || elementName(leaf.openingElement.name) !== "DescriptionList") continue;
    const layoutAttribute = leaf.openingElement.attributes.find((item) => attributeName(item) === "layout");
    const layout = layoutAttribute ? staticString(layoutAttribute) : undefined;
    if (layout !== undefined && layout !== "inline") context.report({ node: layoutAttribute, messageId: "factsLayout", data: { layout } });
  }
}

function checkSlot(context, attribute, slot) {
  const expression = valueExpression(attribute);
  if (!expression) return;
  const suffixes = slot.suffixes ?? [];
  const check = { allowed: new Set(slot.names), suffixes, stringsOk: slot.stringsOk };
  const allowed = slot.names.map((name) => `<${name}>`).join(" / ") || "(无)";
  const suffixText = suffixes.map((suffix) => `*${suffix}`).join(" / ") || "(无)";
  for (const { node, found } of problemsOf(expression, check)) {
    context.report({ node, messageId: slot.messageId, data: { allowed, found, suffixes: suffixText } });
  }
}

function checkAttribute(context, rule, attribute) {
  const attr = attributeName(attribute);
  if (attr === "meta") context.report({ node: attribute, messageId: "metaDeprecated" });
  else if (attr === "actions") checkActions(context, attribute, rule);
  else if (attr === "titleExtra") checkTitleExtra(context, attribute, rule);
  else if (attr === "views" && rule.viewsForbidden) {
    if (!isEmptyValue(attribute)) context.report({ node: attribute, messageId: "viewsForbidden" });
  }
  else if (attr && Object.hasOwn(rule.slots, attr)) {
    checkSlot(context, attribute, rule.slots[attr]);
    if (attr === "facts") checkFactsLayout(context, attribute);
  }
}

const stringList = { type: "array", items: { type: "string" }, uniqueItems: true };

export const pageHeaderSlots = {
  meta: {
    type: "problem",
    docs: { description: "页头只放标题 / 状态 / 标题行标签 / 数据截至 / 视图切换 / 动作 / 关键事实行 / 页签行:禁用 meta,status、dataAsOf、views、facts、tabs 只放对应组件,titleExtra 不放按钮与切换控件。" },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          components: { ...stringList, description: "视为页头的组件名,替换默认 PageHeader。" },
          statusComponents: { ...stringList, description: "status 允许的元素名,替换默认名单。" },
          dataAsOfComponents: { ...stringList, description: "dataAsOf 允许的元素名,替换默认 DataAsOf。" },
          extraStatusComponents: { ...stringList, description: "在 status 名单之外追加允许的元素名。" },
          statusSuffixes: { ...stringList, description: "status 按名字后缀放行,替换默认 StatusBadge / StateBadge;[] 关闭。" },
          extraDataAsOfComponents: { ...stringList, description: "在 dataAsOf 名单之外追加允许的元素名。" },
          viewsComponents: { ...stringList, description: "views 允许的元素名,替换默认 SegmentedToggle / TabList。" },
          extraViewsComponents: { ...stringList, description: "在 views 名单之外追加允许的元素名。" },
          factsComponents: { ...stringList, description: "facts 允许的元素名,替换默认 dl / DescriptionList。" },
          extraFactsComponents: { ...stringList, description: "在 facts 名单之外追加允许的元素名。" },
          factsSuffixes: { ...stringList, description: "facts 按名字后缀放行,替换默认 Facts;[] 关闭。" },
          tabsComponents: { ...stringList, description: "tabs 允许的元素名,替换默认 TabList。" },
          extraTabsComponents: { ...stringList, description: "在 tabs 名单之外追加允许的元素名。" },
          views: { enum: ["allow", "forbid"], description: "forbid:页头 views 出现即报(列表页视图切换放 ListPageTemplate views)。缺省 allow。" },
          filterComponents: { ...stringList, description: "actions 里禁止的切换 / 筛选控件,替换默认 TabList / SegmentedToggle / FilterBar。" },
          extraFilterComponents: { ...stringList, description: "在 filterComponents 之外追加禁止的元素名(宿主切换控件)。" },
          overlayComponents: { ...stringList, description: "actions 检查不往里走的浮层组件,替换默认 SlideOver / Dialog / Drawer / Modal / Popover。" },
          extraOverlayComponents: { ...stringList, description: "在 overlayComponents 之外追加浮层组件名。" },
          titleExtraForbiddenComponents: { ...stringList, description: "titleExtra 里禁止的元素,替换默认 TabList / SegmentedToggle / FilterBar / Button / IconButton / button;[] 关闭。" },
          extraTitleExtraForbiddenComponents: { ...stringList, description: "在 titleExtraForbiddenComponents 之外追加禁止的元素名。" },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      metaDeprecated:
        "PageHeader 的 meta 已弃用:状态用 status、数据截至用 dataAsOf、识别记录的关键事实用 facts(一个 <dl>);其余单据要素放正文。",
      statusInvalid: "status 只放状态徽标 {{allowed}} 或名字以 {{suffixes}} 结尾的组件,当前是 {{found}};其它信息放正文摘要卡。",
      dataAsOfInvalid: "dataAsOf 只放数据截至 {{allowed}},当前是 {{found}};其它信息放正文摘要卡。",
      viewsInvalid: "views 只放一个视图切换控件 {{allowed}},当前是 {{found}};按钮放 actions,其它信息放正文。",
      factsInvalid: "facts 只放一个事实容器 {{allowed}} 或名字以 {{suffixes}} 结尾的组件,当前是 {{found}};状态放 status,按钮放 actions。",
      factsLayout: "页头 facts 只用 inline 排版,当前 layout=\"{{layout}}\";去掉 layout(页头内缺省 inline、名值同为 13px)。",
      tabsInvalid: "tabs 只放一条页签条 {{allowed}},当前是 {{found}};范围切换放 views,按钮放 actions。",
      actionsFilter:
        "actions 只放主按钮 / 溢出菜单,当前有 {{found}};换哪张表的视图切换放 ListPageTemplate views(卡顶页签行),筛选与显示方式放 FilterBar。",
      titleExtraInvalid: "titleExtra 只放标签 / 短元信息,当前有 {{found}};页签放 tabs,视图切换放 views,按钮放 actions,状态放 status。",
      viewsForbidden: "页头不放视图切换:列表页的视图切换放 ListPageTemplate views(卡顶页签行,TabList inset),页头只留标题、分区页签与主按钮。",
    },
  },
  create(context) {
    const options = context.options[0];
    if (isAllowedFile(context, options)) return {};
    const rule = buildRule(options);
    return {
      JSXOpeningElement(node) {
        const name = elementName(node.name);
        if (name && rule.components.has(name)) node.attributes.forEach((attribute) => checkAttribute(context, rule, attribute));
      },
    };
  },
};
