/**
 * easy-ui 页头类规则单测(eslint RuleTester,跑在 vitest 里)。
 *
 * page-header-slots(extra* 选项追加、其余名单选项替换;DetailPageTemplate 不再有 meta / dataAsOf,规则只看页头):`<PageHeader meta>` 出现即报;status 的 JSX 值必须是 statusComponents(默认 StatusBadge),
 * Fragment / 数组 / 字符串直接报;dataAsOf 的 JSX 值必须是 dataAsOfComponents(默认 DataAsOf),Fragment 报、字符串放行;
 * 三元 / 逻辑运算穿透分支,标识符 / 调用看不见放行;components / statusComponents / dataAsOfComponents / allow 选项生效。
 * status 另按名字后缀放行(默认 *StatusBadge / *StateBadge,statusSuffixes 替换,[] 关闭)。
 * views(视图切换)的 JSX 值必须是 viewsComponents(默认 SegmentedToggle / TabList),Fragment / 数组 / 字符串报;
 * viewsComponents 替换、extraViewsComponents 追加。
 * tabs(页签行)的 JSX 值必须是 tabsComponents(默认 TabList),Fragment / 数组 / 字符串报;
 * tabsComponents 替换、extraTabsComponents 追加。
 * facts(关键事实行)的 JSX 值必须是 factsComponents(默认原生 dl / DescriptionList)或名字以 factsSuffixes 结尾(默认 *Facts),
 * Fragment / 数组 / 字符串报;factsComponents 替换、extraFactsComponents 追加、factsSuffixes 替换([] 关闭)。
 * facts 里的 DescriptionList 显式写了静态的非 inline `layout`(含 `Ui.` 命名空间、条件分支)报 factsLayout;`layout="inline"` / 没写 / 动态值放行;
 * DescriptionList 在 facts 之外随便写 layout。
 * actions 子树里的切换 / 筛选控件(filterComponents,默认 TabList / SegmentedToggle / FilterBar;extraFilterComponents 追加)一律报,
 * 穿透 Fragment / 子元素 / 条件分支,不进浮层(overlayComponents,默认 SlideOver / Dialog / Drawer / Modal / Popover;
 * extraOverlayComponents 追加);`filterComponents: []` 关闭;`views: "forbid"` 时 views 出现即报(null / undefined 除外)。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, it } from "vitest";

import { pageHeaderSlots } from "./page-header-slots.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const languageOptions = {
  ecmaVersion: "latest",
  sourceType: "module",
  parserOptions: { ecmaFeatures: { jsx: true } },
};
const tester = new RuleTester({ languageOptions });
const tsTester = new RuleTester({ languageOptions: { ...languageOptions, parser: tsParser } });

const meta = { messageId: "metaDeprecated" };
const DEFAULT_STATUS_LIST = "<StatusBadge> / <ActiveBadge> / <EnabledBadge> / <EnterpriseDeliveryStatusBadge>";
const DEFAULT_SUFFIXES = "*StatusBadge / *StateBadge";
const status = (found, allowed = DEFAULT_STATUS_LIST, suffixes = DEFAULT_SUFFIXES) => ({
  messageId: "statusInvalid",
  data: { allowed, found, suffixes },
});
const dataAsOf = (found, allowed = "<DataAsOf>") => ({ messageId: "dataAsOfInvalid", data: { allowed, found } });
const DEFAULT_VIEWS_LIST = "<SegmentedToggle> / <TabList>";
const views = (found, allowed = DEFAULT_VIEWS_LIST) => ({ messageId: "viewsInvalid", data: { allowed, found } });
const tabs = (found, allowed = "<TabList>") => ({ messageId: "tabsInvalid", data: { allowed, found } });
const DEFAULT_FACTS_LIST = "<dl> / <DescriptionList>";
const facts = (found, allowed = DEFAULT_FACTS_LIST, suffixes = "*Facts") => ({ messageId: "factsInvalid", data: { allowed, found, suffixes } });
const factsLayout = (layout) => ({ messageId: "factsLayout", data: { layout } });
const actionsFilter = (found) => ({ messageId: "actionsFilter", data: { found } });
const viewsForbidden = { messageId: "viewsForbidden" };
const titleExtra = (found) => ({ messageId: "titleExtraInvalid", data: { found } });

tester.run("easy-ui/page-header-slots", pageHeaderSlots, {
  valid: [
    // 标准四样:标题 + 状态 + 数据截至 + 动作
    `const h = <PageHeader title="客户" status={<StatusBadge tone="green">生效</StatusBadge>} dataAsOf={<DataAsOf />} actions={<Button>新建</Button>} />;`,
    // eyebrow / subtitle / back 不管
    `const h = <PageHeader eyebrow="审批" title="请假" subtitle="一句话说明" back={{ href: "/x" }} />;`,
    // titleExtra:标签 / 短元信息(Fragment、多个 Tag、条件分支都放行),状态仍走 status
    `const h = <PageHeader title="x" status={<StatusBadge />} titleExtra={<><Tag>发明</Tag><Tag>授权</Tag></>} />;`,
    `const h = <PageHeader title="x" titleExtra={<TagRow tags={tags} />} />;`,
    `const h = <PageHeader title="x" titleExtra={tags.length ? tags.map((t) => <Tag key={t}>{t}</Tag>) : null} />;`,
    `const h = <PageHeader title="x" titleExtra={renderTags(detail)} />;`,
    // titleExtra 的禁用名单可关闭
    { code: `const h = <PageHeader title="x" titleExtra={<Button>编辑</Button>} />;`, options: [{ titleExtraForbiddenComponents: [] }] },
    // 命名空间写法取最后一段
    `const h = <PageHeader title="x" status={<Ui.StatusBadge />} dataAsOf={<Ui.DataAsOf />} />;`,
    // 值是标识符 / 调用 / 成员:看不见,放行
    `const h = <PageHeader title="x" status={badge} dataAsOf={renderAsOf(now)} />;`,
    `const h = <PageHeader title="x" status={props.status} />;`,
    // 条件渲染:各分支都合规
    `const h = <PageHeader title="x" status={done ? <StatusBadge /> : null} dataAsOf={ready && <DataAsOf />} />;`,
    `const h = <PageHeader title="x" status={state ?? <StatusBadge />} />;`,
    // && 的左侧是条件,不是取值
    `const h = <PageHeader title="x" status={"ok" && <StatusBadge />} />;`,
    // null / undefined
    `const h = <PageHeader title="x" status={null} dataAsOf={undefined} />;`,
    // dataAsOf 接受宿主已格式化的文案
    `const h = <PageHeader title="x" dataAsOf="数据截至 10:30" />;`,
    "const h = <PageHeader title=\"x\" dataAsOf={`数据截至 ${time}`} />;",
    // 布尔写法 / 展开属性
    `const h = <PageHeader title="x" status />;`,
    `const h = <PageHeader title="x" {...rest} />;`,
    // 其它组件的 meta / status 不管
    `const h = <Card meta={<span>x</span>} status="ok" dataAsOf="x" />;`,
    // 非 JSX
    `const o = { meta: "x", status: "y" };`,
    // 名字以 StatusBadge / StateBadge 结尾的领域徽标默认放行(如 ApprovalStateBadge / RuleStatusBadge)
    `const h = <PageHeader title="x" status={<ApprovalStateBadge state={s} />} />;`,
    `const h = <PageHeader title="x" status={<RuleStatusBadge rule={r} />} />;`,
    `const h = <PageHeader title="x" status={<App.ApprovalStateBadge />} />;`,
    // 替换 statusComponents 不影响后缀放行
    { code: `const h = <PageHeader title="x" status={<RuleStatusBadge />} />;`, options: [{ statusComponents: ["Pill"] }] },
    // 自定义后缀
    { code: `const h = <PageHeader title="x" status={<RiskPill />} />;`, options: [{ statusSuffixes: ["Pill"] }] },
    // 库里所有状态徽标都允许
    `const h = <PageHeader title="x" status={<ActiveBadge active />} />;`,
    `const h = <PageHeader title="x" status={<EnabledBadge enabled />} />;`,
    `const h = <PageHeader title="x" status={<EnterpriseDeliveryStatusBadge status="ok" />} />;`,
    // DetailPageTemplate 只有 header(一个 PageHeader),规则只查里面的 PageHeader;模板自己的属性不再被盯
    `const d = <DetailPageTemplate header={<PageHeader title="订单" status={<StatusBadge />} facts={<dl />} />}>{x}</DetailPageTemplate>;`,
    `const d = <DetailPageTemplate meta={<Tag />} header={h} />;`,
    // extraStatusComponents / extraDataAsOfComponents 追加,默认名单仍可用
    {
      code: `const h = <PageHeader title="x" status={<ApprovalStateBadge />} dataAsOf={<AsOf />} />;`,
      options: [{ extraStatusComponents: ["ApprovalStateBadge"], extraDataAsOfComponents: ["AsOf"] }],
    },
    {
      code: `const h = <PageHeader title="x" status={<StatusBadge />} dataAsOf={<DataAsOf />} />;`,
      options: [{ extraStatusComponents: ["ApprovalStateBadge"], extraDataAsOfComponents: ["AsOf"] }],
    },
    // extra 追加在替换后的名单上
    {
      code: `const h = <PageHeader title="x" status={<ApprovalStateBadge />} />;`,
      options: [{ statusComponents: ["StatusBadge"], extraStatusComponents: ["ApprovalStateBadge"] }],
    },
    // views:视图切换控件(默认 SegmentedToggle / TabList),条件渲染与标识符同样穿透 / 放行
    `const h = <PageHeader title="客户" views={<SegmentedToggle options={o} value={v} onChange={set} />} actions={<Button>新建</Button>} />;`,
    `const h = <PageHeader title="客户" views={<Ui.TabList items={tabs} />} />;`,
    `const h = <PageHeader title="客户" views={canSeeTeam ? <SegmentedToggle /> : null} />;`,
    `const h = <PageHeader title="客户" views={scopeSwitch} />;`,
    // views 只在页头上查,别的组件的 views 不管
    `const c = <Card views={<span />} />;`,
    `const d = <DetailPageTemplate views={<span />} header={h} />;`,
    // extraViewsComponents 追加 / viewsComponents 替换
    { code: `const h = <PageHeader title="x" views={<ScopeSwitch />} />;`, options: [{ extraViewsComponents: ["ScopeSwitch"] }] },
    { code: `const h = <PageHeader title="x" views={<ScopeSwitch />} />;`, options: [{ viewsComponents: ["ScopeSwitch"] }] },
    // actions:按钮 / 溢出菜单放行;看不见内容的表达式放行;宿主切换控件不在名单里时放行
    `const h = <PageHeader title="x" actions={<><Button>导出</Button><Button variant="primary">新建</Button></>} />;`,
    `const h = <PageHeader title="x" actions={canCreate && <MenuButton items={items}>更多</MenuButton>} />;`,
    `const h = <PageHeader title="x" actions={headerActions} />;`,
    `const h = <PageHeader title="x" actions={<OpenToggle />} />;`,
    // filterComponents 替换后默认名单失效
    { code: `const h = <PageHeader title="x" actions={<SegmentedToggle />} />;`, options: [{ filterComponents: ["LineFilter"] }] },
    // views: "forbid" 只管页头;"allow" 照旧
    { code: `const t = <ListPageTemplate views={<TabList inset />} header={<PageHeader title="x" />} />;`, options: [{ views: "forbid" }] },
    { code: `const h = <PageHeader title="x" views={<TabList />} />;`, options: [{ views: "allow" }] },
    // views: "forbid" 下 null / undefined 什么都不渲染,不算用了 views
    { code: `const h = <PageHeader title="x" views={null} />;`, options: [{ views: "forbid" }] },
    { code: `const h = <PageHeader title="x" views={undefined} />;`, options: [{ views: "forbid" }] },
    // actions 不往浮层里走:按钮打开的「高级筛选」侧滑 / 对话框里的 FilterBar 不在页头上
    `const h = <PageHeader title="x" actions={<><Button onClick={open}>高级筛选</Button><SlideOver open={o}><FilterBar /></SlideOver></>} />;`,
    `const h = <PageHeader title="x" actions={<Ui.Dialog open={o}><SegmentedToggle /></Ui.Dialog>} />;`,
    // extraOverlayComponents 追加宿主浮层
    { code: `const h = <PageHeader title="x" actions={<FilterSheet><FilterBar /></FilterSheet>} />;`, options: [{ extraOverlayComponents: ["FilterSheet"] }] },
    // filterComponents: [] 关闭 actions 检查
    { code: `const h = <PageHeader title="x" actions={<SegmentedToggle />} />;`, options: [{ filterComponents: [] }] },
    // tabs:页签条(默认 TabList),条件渲染与标识符同样穿透 / 放行;tabs 只在页头上查
    `const h = <PageHeader title="考试" sticky tabs={<TabList idBase="exam" label="分区" tabs={t} activeKey={k} onSelect={set} />} />;`,
    `const h = <PageHeader title="考试" tabs={<Ui.TabList />} />;`,
    `const h = <PageHeader title="考试" tabs={ready ? <TabList /> : null} />;`,
    `const h = <PageHeader title="考试" tabs={tabStrip} />;`,
    `const d = <DetailPageTemplate tabs={<span />} header={h} />;`,
    // extraTabsComponents 追加 / tabsComponents 替换
    { code: `const h = <PageHeader title="x" tabs={<CustomTabList />} />;`, options: [{ extraTabsComponents: ["CustomTabList"] }] },
    { code: `const h = <PageHeader title="x" tabs={<CustomTabList />} />;`, options: [{ tabsComponents: ["CustomTabList"] }] },
    // facts:一个事实容器(原生 dl / DescriptionList / *Facts),条件渲染与标识符同样穿透 / 放行;facts 只在页头上查
    `const h = <PageHeader title="HT-118" facts={<dl className="grid"><dt>金额</dt><dd>{amount}</dd></dl>} />;`,
    `const h = <PageHeader title="HT-118" facts={<DescriptionList items={items} />} />;`,
    `const h = <PageHeader title="HT-118" facts={<Ui.DescriptionList items={items} />} />;`,
    // facts 里的 DescriptionList:inline(字符串 / 表达式 / 模板)与动态 layout 放行;facts 之外的 DescriptionList 不管 layout
    `const h = <PageHeader title="HT-118" facts={<DescriptionList layout="inline" size="sm" items={items} />} />;`,
    `const h = <PageHeader title="HT-118" facts={<DescriptionList layout={"inline"} items={items} />} />;`,
    "const h = <PageHeader title=\"HT-118\" facts={<DescriptionList layout={`inline`} items={items} />} />;",
    `const h = <PageHeader title="HT-118" facts={<DescriptionList layout={layout} items={items} />} />;`,
    `const h = <PageHeader title="HT-118" facts={ok ? <DescriptionList layout="inline" items={a} /> : null} />;`,
    `const d = <DescriptionList layout="grid" items={items} />;`,
    `const h = <PageHeader title="HT-118" facts={<OrderFacts layout="grid" />} />;`,
    `const h = <PageHeader title="HT-118" facts={<OrderFacts order={o} />} />;`,
    `const h = <PageHeader title="HT-118" facts={loaded ? <dl /> : null} />;`,
    `const h = <PageHeader title="HT-118" facts={factsNode} />;`,
    `const c = <Card facts={<span />} />;`,
    // extraFactsComponents 追加 / factsComponents 替换 / factsSuffixes 替换
    { code: `const h = <PageHeader title="x" facts={<KeyValueGrid />} />;`, options: [{ extraFactsComponents: ["KeyValueGrid"] }] },
    { code: `const h = <PageHeader title="x" facts={<KeyValueGrid />} />;`, options: [{ factsComponents: ["KeyValueGrid"] }] },
    { code: `const h = <PageHeader title="x" facts={<OrderSummaryList />} />;`, options: [{ factsSuffixes: ["SummaryList"] }] },
    // allow:整文件放行
    {
      code: `const h = <PageHeader title="x" meta="旧页" status="ok" />;`,
      filename: "app/legacy/page.tsx",
      options: [{ allow: ["app/legacy/**"] }],
    },
    // components 替换默认:未列入的名字不管
    {
      code: `const h = <PageHeader title="x" meta="y" />;`,
      options: [{ components: ["AppHeader"] }],
    },
    // statusComponents / dataAsOfComponents 替换默认
    {
      code: `const h = <PageHeader title="x" status={<ApprovalStateBadge />} dataAsOf={<AsOf />} />;`,
      options: [{ statusComponents: ["ApprovalStateBadge"], dataAsOfComponents: ["AsOf"] }],
    },
  ],
  invalid: [
    // meta:出现即报,不看值
    { code: `const h = <PageHeader title="x" meta="数据截至 10:30" />;`, errors: [meta] },
    { code: `const h = <PageHeader title="x" meta={<DataAsOf />} />;`, errors: [meta] },
    { code: `const h = <PageHeader title="x" meta={undefined} />;`, errors: [meta] },
    // 反例:把申请人 / 单号塞进 meta
    {
      code: `const h = <PageHeader title={name} meta={<><ApprovalStateBadge /><span>{applicant}</span><span>{no}</span></>} />;`,
      errors: [meta],
    },
    // meta 与合规 status 共存仍报 meta
    { code: `const h = <PageHeader title="x" status={<StatusBadge />} meta="y" />;`, errors: [meta] },
    // status:非 StatusBadge 元素
    { code: `const h = <PageHeader title="x" status={<Tag>生效</Tag>} />;`, errors: [status("<Tag>")] },
    { code: `const h = <PageHeader title="x" status={<span>生效</span>} />;`, errors: [status("<span>")] },
    // status:Fragment / 数组 / 字符串
    { code: `const h = <PageHeader title="x" status={<><StatusBadge /><StatusBadge /></>} />;`, errors: [status("Fragment")] },
    { code: `const h = <PageHeader title="x" status={[<StatusBadge key="a" />]} />;`, errors: [status("数组")] },
    { code: `const h = <PageHeader title="x" status="生效" />;`, errors: [status("字符串")] },
    { code: `const h = <PageHeader title="x" status={"生效"} />;`, errors: [status("字符串")] },
    { code: "const h = <PageHeader title=\"x\" status={`生效 ${n}`} />;", errors: [status("字符串")] },
    // 条件渲染:不合规的分支各报各的
    {
      code: `const h = <PageHeader title="x" status={done ? <StatusBadge /> : <Tag>未完成</Tag>} />;`,
      errors: [status("<Tag>")],
    },
    { code: `const h = <PageHeader title="x" status={a ? <Tag /> : <span />} />;`, errors: [status("<Tag>"), status("<span>")] },
    { code: `const h = <PageHeader title="x" status={ready && <Tag />} />;`, errors: [status("<Tag>")] },
    { code: `const h = <PageHeader title="x" status={cached || <Tag />} />;`, errors: [status("<Tag>")] },
    // dataAsOf:非 DataAsOf 元素 / Fragment
    { code: `const h = <PageHeader title="x" dataAsOf={<StatusBadge />} />;`, errors: [dataAsOf("<StatusBadge>")] },
    { code: `const h = <PageHeader title="x" dataAsOf={<span>{applicant}</span>} />;`, errors: [dataAsOf("<span>")] },
    { code: `const h = <PageHeader title="x" dataAsOf={<><DataAsOf /><span>{no}</span></>} />;`, errors: [dataAsOf("Fragment")] },
    { code: `const h = <PageHeader title="x" dataAsOf={ok ? <DataAsOf /> : <Tag />} />;`, errors: [dataAsOf("<Tag>")] },
    // 命名空间写法取最后一段:Ui.PageHeader 同样被检查
    { code: `const h = <Ui.PageHeader title="x" meta="y" />;`, errors: [meta] },
    // 详情模板 header 里的 PageHeader 照常被查
    { code: `const d = <DetailPageTemplate header={<PageHeader title="x" facts={<StatusBadge />} />} />;`, errors: [facts("<StatusBadge>")] },
    // 没有 extra 时,宿主自己的徽标不在默认名单里
    // 关掉后缀放行(statusSuffixes: [])后,宿主自己的徽标不在默认名单里
    {
      code: `const h = <PageHeader title="x" status={<ApprovalStateBadge />} />;`,
      options: [{ statusSuffixes: [] }],
      errors: [status("<ApprovalStateBadge>", DEFAULT_STATUS_LIST, "(无)")],
    },
    // 只是含有 Badge / State 不算:后缀必须是 StatusBadge / StateBadge
    { code: `const h = <PageHeader title="x" status={<CountBadge />} />;`, errors: [status("<CountBadge>")] },
    { code: `const h = <PageHeader title="x" status={<StatusBadgeGroup />} />;`, errors: [status("<StatusBadgeGroup>")] },
    // 自定义后缀替换默认
    {
      code: `const h = <PageHeader title="x" status={<RuleStatusBadge />} />;`,
      options: [{ statusSuffixes: ["Pill"] }],
      errors: [status("<RuleStatusBadge>", DEFAULT_STATUS_LIST, "*Pill")],
    },
    // extra 追加后,提示里列全
    {
      code: `const h = <PageHeader title="x" status={<Tag />} />;`,
      options: [{ extraStatusComponents: ["ApprovalStateBadge"] }],
      errors: [status("<Tag>", `${DEFAULT_STATUS_LIST} / <ApprovalStateBadge>`)],
    },
    {
      code: `const h = <PageHeader title="x" dataAsOf={<Tag />} />;`,
      options: [{ extraDataAsOfComponents: ["AsOf"] }],
      errors: [dataAsOf("<Tag>", "<DataAsOf> / <AsOf>")],
    },
    // 同一个页头各槽各报各的
    {
      code: `const h = <PageHeader title="x" meta="y" status={<Tag />} dataAsOf={<span />} />;`,
      errors: [meta, status("<Tag>"), dataAsOf("<span>")],
    },
    // 同一文件多个页头
    {
      code: `const a = <PageHeader title="a" meta="x" />; const b = <PageHeader title="b" meta="y" />;`,
      errors: [meta, meta],
    },
    // components 替换默认:自定义页头组件被盯,PageHeader 不再被盯
    {
      code: `const h = <AppHeader title="x" meta="y" />; const g = <PageHeader title="x" meta="y" />;`,
      options: [{ components: ["AppHeader"] }],
      errors: [meta],
    },
    // statusComponents 替换默认:StatusBadge 不再允许
    {
      code: `const h = <PageHeader title="x" status={<StatusBadge />} />;`,
      options: [{ statusComponents: ["ApprovalStateBadge"], statusSuffixes: [] }],
      errors: [status("<StatusBadge>", "<ApprovalStateBadge>", "(无)")],
    },
    // dataAsOfComponents 支持多个,提示里列全
    {
      code: `const h = <PageHeader title="x" dataAsOf={<Tag />} />;`,
      options: [{ dataAsOfComponents: ["DataAsOf", "AsOf"] }],
      errors: [dataAsOf("<Tag>", "<DataAsOf> / <AsOf>")],
    },
    // views:非切换控件 / Fragment / 数组 / 字符串
    { code: `const h = <PageHeader title="x" views={<Button>导出</Button>} />;`, errors: [views("<Button>")] },
    { code: `const h = <PageHeader title="x" views={<><SegmentedToggle /><Button /></>} />;`, errors: [views("Fragment")] },
    { code: `const h = <PageHeader title="x" views={[<TabList key="a" />]} />;`, errors: [views("数组")] },
    { code: `const h = <PageHeader title="x" views="我的" />;`, errors: [views("字符串")] },
    { code: `const h = <PageHeader title="x" views={team ? <TabList /> : <span>我的</span>} />;`, errors: [views("<span>")] },
    // extraViewsComponents 追加后提示里列全;viewsComponents 替换后默认名单失效
    {
      code: `const h = <PageHeader title="x" views={<Tag />} />;`,
      options: [{ extraViewsComponents: ["ScopeSwitch"] }],
      errors: [views("<Tag>", `${DEFAULT_VIEWS_LIST} / <ScopeSwitch>`)],
    },
    {
      code: `const h = <PageHeader title="x" views={<TabList />} />;`,
      options: [{ viewsComponents: ["ScopeSwitch"] }],
      errors: [views("<TabList>", "<ScopeSwitch>")],
    },
    // tabs:非页签条 / Fragment / 数组 / 字符串;SegmentedToggle 是 views 的,不能进 tabs
    { code: `const h = <PageHeader title="x" tabs={<SegmentedToggle />} />;`, errors: [tabs("<SegmentedToggle>")] },
    { code: `const h = <PageHeader title="x" tabs={<><TabList /><Button /></>} />;`, errors: [tabs("Fragment")] },
    { code: `const h = <PageHeader title="x" tabs={[<TabList key="a" />]} />;`, errors: [tabs("数组")] },
    { code: `const h = <PageHeader title="x" tabs="题目" />;`, errors: [tabs("字符串")] },
    // extraTabsComponents 追加后提示里列全;tabsComponents 替换后默认名单失效
    {
      code: `const h = <PageHeader title="x" tabs={<Tabs />} />;`,
      options: [{ extraTabsComponents: ["CustomTabList"] }],
      errors: [tabs("<Tabs>", "<TabList> / <CustomTabList>")],
    },
    {
      code: `const h = <PageHeader title="x" tabs={<TabList />} />;`,
      options: [{ tabsComponents: ["CustomTabList"] }],
      errors: [tabs("<TabList>", "<CustomTabList>")],
    },
    // facts:非事实容器 / Fragment / 数组 / 字符串;徽标、按钮、零散文字不进事实行
    { code: `const h = <PageHeader title="x" facts={<span>{applicant}</span>} />;`, errors: [facts("<span>")] },
    { code: `const h = <PageHeader title="x" facts={<Button>编辑</Button>} />;`, errors: [facts("<Button>")] },
    { code: `const h = <PageHeader title="x" facts={<><dl /><Button /></>} />;`, errors: [facts("Fragment")] },
    { code: `const h = <PageHeader title="x" facts={[<dl key="a" />]} />;`, errors: [facts("数组")] },
    { code: `const h = <PageHeader title="x" facts="金额 12,000" />;`, errors: [facts("字符串")] },
    { code: `const h = <PageHeader title="x" facts={ok ? <dl /> : <Tag />} />;`, errors: [facts("<Tag>")] },
    // 只是含有 Facts 不算:后缀必须在结尾
    { code: `const h = <PageHeader title="x" facts={<FactsPanel />} />;`, errors: [facts("<FactsPanel>")] },
    // facts 里的 DescriptionList 显式写了非 inline 的静态 layout:报在 layout 属性上,命名空间与条件分支同样查
    { code: `const h = <PageHeader title="x" facts={<DescriptionList layout="horizontal" size="sm" items={items} />} />;`, errors: [factsLayout("horizontal")] },
    { code: `const h = <PageHeader title="x" facts={<Ui.DescriptionList layout="grid" items={items} />} />;`, errors: [factsLayout("grid")] },
    { code: `const h = <PageHeader title="x" facts={<DescriptionList layout={"pairs"} items={items} />} />;`, errors: [factsLayout("pairs")] },
    { code: "const h = <PageHeader title=\"x\" facts={<DescriptionList layout={`stack`} items={items} />} />;", errors: [factsLayout("stack")] },
    { code: `const h = <PageHeader title="x" facts={ok ? <DescriptionList layout="grid" items={a} /> : <DescriptionList layout="inline" items={b} />} />;`, errors: [factsLayout("grid")] },
    { code: `const d = <DetailPageTemplate header={<PageHeader title="x" facts={<DescriptionList layout="horizontal" items={items} />} />} />;`, errors: [factsLayout("horizontal")] },
    // extraFactsComponents 追加后提示里列全;factsComponents 替换后默认名单失效;factsSuffixes [] 关闭后缀
    {
      code: `const h = <PageHeader title="x" facts={<Tag />} />;`,
      options: [{ extraFactsComponents: ["KeyValueGrid"] }],
      errors: [facts("<Tag>", `${DEFAULT_FACTS_LIST} / <KeyValueGrid>`)],
    },
    {
      code: `const h = <PageHeader title="x" facts={<dl />} />;`,
      options: [{ factsComponents: ["KeyValueGrid"] }],
      errors: [facts("<dl>", "<KeyValueGrid>")],
    },
    {
      code: `const h = <PageHeader title="x" facts={<OrderFacts />} />;`,
      options: [{ factsSuffixes: [] }],
      errors: [facts("<OrderFacts>", DEFAULT_FACTS_LIST, "(无)")],
    },
    // actions:切换 / 筛选控件,穿透 Fragment、子元素、条件分支、数组
    { code: `const h = <PageHeader title="x" actions={<SegmentedToggle />} />;`, errors: [actionsFilter("<SegmentedToggle>")] },
    { code: `const h = <PageHeader title="x" actions={<><TabList /><Button>新建</Button></>} />;`, errors: [actionsFilter("<TabList>")] },
    { code: `const h = <PageHeader title="x" actions={<div>{team ? <Ui.FilterBar /> : null}</div>} />;`, errors: [actionsFilter("<FilterBar>")] },
    { code: `const h = <PageHeader title="x" actions={[<SegmentedToggle key="v" />, <Button key="b" />]} />;`, errors: [actionsFilter("<SegmentedToggle>")] },
    // extraFilterComponents 追加宿主切换控件
    {
      code: `const h = <PageHeader title="x" actions={<><OpenToggle /><LineFilter /><Button /></>} />;`,
      options: [{ extraFilterComponents: ["OpenToggle", "LineFilter"] }],
      errors: [actionsFilter("<OpenToggle>"), actionsFilter("<LineFilter>")],
    },
    // views: "forbid":views 出现即报(不论内容),合规的 SegmentedToggle 也报
    { code: `const h = <PageHeader title="x" views={<SegmentedToggle />} />;`, options: [{ views: "forbid" }], errors: [viewsForbidden] },
    { code: `const h = <PageHeader title="x" views={tabs} />;`, options: [{ views: "forbid" }], errors: [viewsForbidden] },
    { code: `const h = <PageHeader title="x" views={team ? <TabList /> : null} />;`, options: [{ views: "forbid" }], errors: [viewsForbidden] },
    // 浮层旁边(不在浮层里)的切换控件照样报;overlayComponents 替换后默认浮层不再放行
    {
      code: `const h = <PageHeader title="x" actions={<><SegmentedToggle /><SlideOver><FilterBar /></SlideOver></>} />;`,
      errors: [actionsFilter("<SegmentedToggle>")],
    },
    {
      code: `const h = <PageHeader title="x" actions={<SlideOver><FilterBar /></SlideOver>} />;`,
      options: [{ overlayComponents: ["FilterSheet"] }],
      errors: [actionsFilter("<FilterBar>")],
    },
    // titleExtra:按钮、页签、切换、筛选都不放(穿透 Fragment、子元素、条件分支、数组)
    { code: `const h = <PageHeader title="x" titleExtra={<Button>编辑</Button>} />;`, errors: [titleExtra("<Button>")] },
    { code: `const h = <PageHeader title="x" titleExtra={<><Tag>发明</Tag><button type="button">展开</button></>} />;`, errors: [titleExtra("<button>")] },
    { code: `const h = <PageHeader title="x" titleExtra={<div>{team ? <Ui.SegmentedToggle /> : null}</div>} />;`, errors: [titleExtra("<SegmentedToggle>")] },
    { code: `const h = <PageHeader title="x" titleExtra={[<TabList key="t" />, <FilterBar key="f" />]} />;`, errors: [titleExtra("<TabList>"), titleExtra("<FilterBar>")] },
    {
      code: `const h = <PageHeader title="x" titleExtra={<><Tag /><TagMenuButton /></>} />;`,
      options: [{ extraTitleExtraForbiddenComponents: ["TagMenuButton"] }],
      errors: [titleExtra("<TagMenuButton>")],
    },
    // allow 只放行匹配的文件
    {
      code: `const h = <PageHeader title="x" meta="y" />;`,
      filename: "app/new/page.tsx",
      options: [{ allow: ["app/legacy/**"] }],
      errors: [meta],
    },
  ],
});

// TypeScript 解析器下行为一致(类型断言、satisfies)。
tsTester.run("easy-ui/page-header-slots (ts)", pageHeaderSlots, {
  valid: [
    `const h = <PageHeader title="x" status={(done ? <StatusBadge /> : null) as ReactNode} />;`,
    `const h = <PageHeader title="x" facts={<DescriptionList layout={"inline" as const} items={items} />} />;`,
  ],
  invalid: [
    // facts 的 layout 带类型包装(as const / satisfies / 非空断言)不改变静态值,照样报
    { code: `const h = <PageHeader title="x" facts={<DescriptionList layout={"horizontal" as const} items={items} />} />;`, errors: [factsLayout("horizontal")] },
    { code: `const h = <PageHeader title="x" facts={<DescriptionList layout={"grid" satisfies DescriptionListLayout} items={items} />} />;`, errors: [factsLayout("grid")] },
    { code: `const h = <PageHeader title="x" status={(<Tag />) as ReactNode} />;`, errors: [status("<Tag>")] },
    { code: `const h = <PageHeader title="x" status={<Tag /> satisfies ReactNode} />;`, errors: [status("<Tag>")] },
    { code: `const h = <PageHeader<Props> title="x" meta="y" />;`, errors: [meta] },
  ],
});
