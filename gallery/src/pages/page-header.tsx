import {
  Badge,
  Button,
  Card,
  DescriptionList,
  PageBackLink,
  PageHeader,
  SegmentedToggle,
  StatusBadge,
  TabList,
  type DescriptionItem,
  type SegmentedToggleOption,
  type TabDefinition,
} from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, useGalleryParam, Variant } from "../demo";

/* 页头四槽:标题 / 状态 / 数据时间 / 操作;back 让返回控件与 h1 同行;views 放页面级视图切换(排在操作之前);
   facts 是详情页标题之下的关键事实行(DescriptionList 或 <dl>),动作与标题行垂直居中;工作区 ≥ 640px 才并排。
   density="compact" 是紧凑手机外壳的页头(文字返回、16px 标题、无底线)。
   编号、创建人、客户等单据要素放正文摘要卡,不进页头。页头不带下外边距:间距归父级栈(这里的 gap-6),
   单独使用且父级没有间距时传 spaced。tabs 是页头最后一行的页签条(TabList,下划线压在页头底线上);
   sticky 让页头吸在滚动区顶部,贴住后带 data-stuck 与下阴影。工作区窄时竖排,动作行靠右。
   `#/page-header?break=gap` 追加一个反例:页头放进 gap 栈里还带 spaced 外边距,到下方内容变成 32px —— 几何巡检必须报出 header-content-gap。 */

type Scope = "mine" | "team" | "all";

const SCOPES: readonly SegmentedToggleOption<Scope>[] = [
  { value: "mine", label: "我的" },
  { value: "team", label: "团队" },
  { value: "all", label: "全部" },
];

const BACK = { href: "#/page-header", label: "返回合同列表" };

function FullHeaderDemo() {
  return (
    <Demo title="页头">
      <div className="flex flex-col gap-6">
        <Variant label="完整">
          <PageHeader
            eyebrow="销售管理"
            title="合同审批"
            subtitle="待你处理的合同与变更申请。"
            dataAsOf="数据截至 10:30"
            actions={
              <>
                <Button>导出</Button>
                <Button variant="primary">新建合同</Button>
              </>
            }
          />
        </Variant>
        <Variant label="仅标题">
          <PageHeader title="客户档案" />
        </Variant>
        <Variant label="视图切换 + 操作(390 宽时各占一行)">
          <ViewsHeader />
        </Variant>
        <Variant label="详情页头 · 关键事实(facts)">
          <DetailFactsHeader />
        </Variant>
        <Variant label="标题行标签(titleExtra)· 页签行">
          <TitleExtraHeader />
        </Variant>
        <Variant label="带返回 · 超长标题截断">
          <PageHeader
            back={BACK}
            title="HT-2026-118 华东精密制造年度框架采购合同及补充协议(第二版)"
            status={<StatusBadge status="pending" labels={{ pending: "审批中" }} />}
            dataAsOf="数据截至 10:30"
          />
        </Variant>
      </div>
    </Demo>
  );
}

const FACTS: readonly DescriptionItem[] = [
  { key: "amount", label: "金额", value: "¥ 1,280,000.00" },
  { key: "owner", label: "负责人", value: "王小明" },
  { key: "signed", label: "签订日期", value: "2026-10-12" },
  { key: "customer", label: "客户", value: "华东精密制造" },
];

/** 详情页头:返回 + 标题 + 状态 + 动作同一行(动作与标题行垂直居中),关键事实是标题之下的一整行 DescriptionList(行内、紧凑)。 */
function DetailFactsHeader() {
  return (
    <PageHeader
      back={BACK}
      title="HT-2026-118"
      status={<StatusBadge status="pending" labels={{ pending: "审批中" }} />}
      dataAsOf="数据截至 10:30"
      facts={<DescriptionList items={FACTS} />}
      actions={
        <>
          <Button>编辑</Button>
          <Button variant="primary">提交审批</Button>
        </>
      }
      testId="gallery-page-header-facts"
    />
  );
}

const DOC_TABS: readonly TabDefinition[] = [
  { key: "overview", label: "概览" },
  { key: "fulltext", label: "全文" },
  { key: "pdf", label: "原件" },
];

/**
 * 标题行标签:分类标签跟在标题与状态之后(不再单独占一行副标题),放不下时整组落到标题下一行;
 * 关键事实 → 页签行用 --ui-gap-md,页签下划线压在页头底线上。
 */
function TitleExtraHeader() {
  const [tab, setTab] = useState("overview");
  return (
    <PageHeader
      back={BACK}
      title="一种高导热热管散热器及其制备方法"
      status={<StatusBadge status="success" labels={{ success: "有效" }} />}
      titleExtra={
        <>
          <span>发明</span>
          <span>热管理</span>
          <span>散热器</span>
        </>
      }
      facts={<DescriptionList items={FACTS} />}
      actions={<Button>下载</Button>}
      tabs={<TabList idBase="gallery-page-header-extra-tabs" aria-label="文档分区" tabs={DOC_TABS} activeKey={tab} onSelect={setTab} anchor="header-line" />}
      testId="gallery-page-header-title-extra"
    />
  );
}

/** 紧凑密度:手机外壳用,返回是标题之上的一行文字链,16px 标题,无底线。 */
function CompactDemo() {
  return (
    <Demo title="紧凑密度(density=compact)" description="紧凑手机外壳用:返回是标题之上可见的文字链,16px 标题、小号副标题,无底线、无下内边距。">
      <div className="easy-workspace max-w-[24rem]" data-test-id="gallery-page-header-compact-frame">
        <PageHeader
          density="compact"
          back={{ href: "#/page-header", label: "首页" }}
          title="待我审批"
          status={<StatusBadge status="pending" labels={{ pending: "3 项待办" }} />}
          subtitle="按提交时间排列。"
          testId="gallery-page-header-compact"
        />
      </div>
    </Demo>
  );
}

/**
 * 几何回归(tests/page-header-layout.spec.ts):长标题 + 返回 + 状态 + 视图切换 + 3 个动作,放在可调宽度的工作区里,
 * 量 480 / 700 / 1024 下标题宽度、是否溢出、副标题是否贴着标题。
 */
function LongDetailDemo() {
  const [scope, setScope] = useState<Scope>("mine");
  return (
    <Demo title="长标题 + 多动作" description="工作区 ≥ 640px 才并排,动作列不超过一半、放不下在自己的列里折行;更窄时动作单独一行靠右。">
      <div className="easy-workspace w-full max-w-[64rem]" data-test-id="gallery-page-header-long-frame">
        <PageHeader
          back={BACK}
          title="HT-2026-118 华东精密制造年度框架采购合同及补充协议(第二版)"
          status={<StatusBadge status="pending" labels={{ pending: "审批中" }} />}
          subtitle="合同金额超过授权额度,需财务复核。"
          dataAsOf="数据截至 10:30"
          views={<SegmentedToggle value={scope} options={SCOPES} onChange={setScope} aria-label="查看范围" />}
          actions={
            <>
              <Button>导出</Button>
              <Button>编辑</Button>
              <Button variant="primary">提交审批</Button>
            </>
          }
          testId="gallery-page-header-long"
        />
      </div>
    </Demo>
  );
}

function ViewsHeader() {
  const [scope, setScope] = useState<Scope>("mine");
  return (
    <PageHeader
      eyebrow="客户经营"
      title="客户"
      dataAsOf="数据截至 10:30"
      views={<SegmentedToggle value={scope} options={SCOPES} onChange={setScope} aria-label="查看范围" />}
      actions={<Button variant="primary">新建客户</Button>}
      testId="gallery-page-header-views"
    />
  );
}

const EXAM_TABS: readonly TabDefinition[] = [
  { key: "questions", label: "题目", count: 24 },
  { key: "roster", label: "考生" },
  { key: "settings", label: "设置" },
];

/** 吸顶 + 页签行:放在一个自带上内边距(模拟外壳 <main>)的滚动容器里,滚动后页头贴住、出现阴影。 */
function StickyTabsDemo() {
  const [tab, setTab] = useState("questions");
  return (
    <Demo title="吸顶 + 页签行(sticky · tabs)" description="长页面编辑用:滚动时标题、动作、页签一直可见;页签下划线与页头底线重合。">
      {/* 模拟外壳 <main> 的滚动区只画一圈发丝线:里面的题目卡片是页面内容,不能再套在 Card 里(卡套卡)。 */}
      <div className="overflow-hidden rounded-md border border-hairline">
        <div className="h-80 overflow-y-auto px-4 pt-3 [--app-shell-main-pt:0.75rem]" data-test-id="gallery-page-header-sticky-scroller">
          <div className="flex flex-col gap-4 pb-4">
            <PageHeader
              sticky
              back={BACK}
              title="2026 秋季期末考试"
              status={<StatusBadge status="draft" labels={{ draft: "草稿" }} />}
              actions={
                <>
                  <Button>预览</Button>
                  <Button variant="primary">发布</Button>
                </>
              }
              tabs={<TabList idBase="gallery-page-header-tabs" aria-label="考试分区" tabs={EXAM_TABS} activeKey={tab} onSelect={setTab} />}
              testId="gallery-page-header-sticky"
            />
            {Array.from({ length: 8 }, (_, index) => (
              <Card key={index}>第 {index + 1} 题:单选题,2 分。</Card>
            ))}
          </div>
        </div>
      </div>
    </Demo>
  );
}

/** 窄工作区(< ws-md):标题、动作各占一行,动作靠右。 */
function NarrowDemo() {
  return (
    <Demo title="窄工作区" description="工作区窄于 640px 时竖排,动作行占满一行、按钮靠右。">
      <div className="easy-workspace max-w-[22rem]" data-test-id="gallery-page-header-narrow">
        <PageHeader
          title="合同审批"
          dataAsOf="数据截至 10:30"
          actions={
            <>
              <Button>导出</Button>
              <Button variant="primary">新建合同</Button>
            </>
          }
        />
      </div>
    </Demo>
  );
}

function SpacedDemo() {
  return (
    <Demo title="单独使用(spaced)" description="父级没有间距时传 spaced,页头自带 16px 下外边距;放进页面模板时不要传。">
      <div>
        <PageHeader title="通知设置" spaced testId="gallery-page-header-spaced" />
        <Card>正文第一张卡片,与页头相距 16px。</Card>
      </div>
    </Demo>
  );
}

function BackLinkDemo() {
  return (
    <Demo title="返回控件(PageBackLink)" description="也可单独用于详情卡片;renderLink 接宿主路由器的链接。">
      <StateGrid columns={2}>
        <Variant label="默认 <a>">
          <PageBackLink back={BACK} />
        </Variant>
        <Variant label="自定义 renderLink">
          <Card>
            <div className="flex items-center gap-2">
              <PageBackLink
                back={{ ...BACK, testId: "gallery-back-custom" }}
                renderLink={(args) => (
                  <a href={args.href} className={args.className} aria-label={args.ariaLabel} title={args.title} data-test-id={args.testId}>
                    {args.children}
                  </a>
                )}
              />
              <span className="text-card-title font-semibold text-ink">合同详情</span>
              <Badge tone="warning">审批中</Badge>
            </div>
          </Card>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/** 反例:栈已经给了 16px 的 gap,页头又自带 16px 下外边距(spaced),叠成 32px。 */
function DoubleGapDemo() {
  return (
    <Demo title="反例:栈 gap + 页头外边距" description="页头在 gap-4 的栈里又传了 spaced,与下方内容相距 32px。" testId="page-header-double-gap">
      <div className="flex flex-col gap-4">
        <PageHeader title="通知设置" spaced testId="gallery-page-header-double-gap" />
        <Card>正文第一张卡片,与页头相距应为 16px。</Card>
      </div>
    </Demo>
  );
}

export default function PageHeaderPage() {
  const broken = useGalleryParam("break") === "gap";
  return (
    <div data-gallery-page="page-header" className="flex flex-col gap-8">
      {broken ? <DoubleGapDemo /> : null}
      <FullHeaderDemo />
      <StickyTabsDemo />
      <LongDetailDemo />
      <CompactDemo />
      <NarrowDemo />
      <SpacedDemo />
      <BackLinkDemo />
    </div>
  );
}
