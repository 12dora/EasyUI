import { Card, CardBody, EmptyState, PageHeader, SegmentedToggle, TabList, TabPanel, TabSwitch, TabSwitchPanel, Textarea, type TabDefinition } from "@easy-enterprise/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { Demo } from "../demo";

/* 标签页:TabList 只管标签条;TabPanel 一次渲染一个面板,TabSwitch/TabSwitchPanel 保留各面板状态并带切换动效。 */

const DETAIL_TABS: readonly TabDefinition[] = [
  { key: "overview", label: "概览" },
  { key: "contracts", label: "合同", count: 12 },
  { key: "visits", label: "拜访记录" },
  { key: "files", label: "附件" },
];

const LONG_TABS: readonly TabDefinition[] = [
  "基本信息",
  "联系人",
  "合同",
  "回款计划",
  "开票记录",
  "拜访记录",
  "操作日志",
  "华东区域季度经营分析",
].map((label, index) => ({ key: `t${index}`, label }));

function PanelBody({ tab }: { tab: string }) {
  if (tab === "files") return <EmptyState kind="empty" size="compact" title="暂无附件" />;
  const text: Record<string, string> = {
    overview: "华东精密制造 · 年度合同额 1,280 万元。",
    contracts: "HT-2026-118 等 12 份合同,3 份待续签。",
    visits: "最近一次拜访:10/14 王小明。",
  };
  return <p className="text-body text-ink-soft">{text[tab]}</p>;
}

function SinglePanelDemo() {
  const [active, setActive] = useState("overview");
  const [currency, setCurrency] = useState("cny");
  return (
    <Demo title="基础页签" description="右侧可放置切换控件。">
      <Card>
        <TabList
          idBase="gallery-tabs-basic"
          aria-label="客户详情"
          tabs={DETAIL_TABS}
          activeKey={active}
          onSelect={setActive}
          trailing={<SegmentedToggle aria-label="币种" value={currency} options={[{ value: "cny", label: "人民币" }, { value: "orig", label: "原币" }]} onChange={setCurrency} />}
          testId="tabs-basic"
        />
        <CardBody>
          <TabPanel idBase="gallery-tabs-basic" activeKey={active} className="pt-3">
            <PanelBody tab={active} />
          </TabPanel>
        </CardBody>
      </Card>
    </Demo>
  );
}

const VIEW_OPTIONS = [
  { value: "day", label: "日报" },
  { value: "week", label: "周报" },
  { value: "month", label: "月报" },
];

/** onTabIntent:移入 / 聚焦未选中页签时预取一次(一次接触一次,触摸点按不重复)。 */
function TabIntentDemo() {
  const [active, setActive] = useState("overview");
  const [view, setView] = useState("day");
  const record = () => undefined;
  return (
    <Demo title="提前加载" description="鼠标移到页签上时提前加载内容。">
      <div className="flex flex-col gap-3">
        <TabList
          idBase="gallery-tabs-intent"
          aria-label="客户详情"
          tabs={DETAIL_TABS}
          activeKey={active}
          onSelect={setActive}
          onTabIntent={record}
          testId="tabs-intent"
        />
        <SegmentedToggle aria-label="视图" value={view} options={VIEW_OPTIONS} onChange={setView} onTabIntent={record} testId="tabs-intent-segmented" />
      </div>
    </Demo>
  );
}

function KeepMountedDemo() {
  const [active, setActive] = useState("overview");
  const [draft, setDraft] = useState("");
  return (
    <Demo title="切换动效" description="切换页签后保留已填写内容。">
      <div className="flex flex-col gap-3">
        <TabList idBase="gallery-tabs-switch" aria-label="客户详情" tabs={DETAIL_TABS} activeKey={active} onSelect={setActive} />
        <TabSwitch idBase="gallery-tabs-switch" activeKey={active} order={DETAIL_TABS.map((tab) => tab.key)} motion={{ distance: 12 }}>
          {DETAIL_TABS.map((tab) => (
            <TabSwitchPanel key={tab.key} tab={tab.key} keepMounted>
              {tab.key === "visits" ? (
                <Textarea
                  aria-label="拜访备注"
                  rows={3}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
              ) : (
                <PanelBody tab={tab.key} />
              )}
            </TabSwitchPanel>
          ))}
        </TabSwitch>
      </div>
    </Demo>
  );
}

/** 宿主的选中值延迟才变(模拟查询串导航在途):返回当前值与延迟提交的 setter。 */
function useLaggingValue<T>(initial: T, delayMs: number): [T, (next: T) => void] {
  const [value, setValue] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const commit = useCallback(
    (next: T) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setValue(next), delayMs);
    },
    [delayMs],
  );
  return [value, commit];
}

const LAG_MS = 1200;

function PendingSwitchDemo() {
  const [active, select] = useLaggingValue("overview", LAG_MS);
  const [currency, setCurrency] = useLaggingValue("cny", LAG_MS);
  return (
    <Demo title="延迟切换反馈" description="点击立即选中页签，内容区显示加载状态。">
      <Card>
        <TabList
          idBase="gallery-tabs-pending"
          aria-label="客户详情"
          tabs={DETAIL_TABS}
          activeKey={active}
          onSelect={select}
          trailing={<SegmentedToggle aria-label="币种" value={currency} options={[{ value: "cny", label: "人民币" }, { value: "orig", label: "原币" }]} onChange={setCurrency} />}
          testId="tabs-pending"
        />
        <CardBody>
          <TabPanel idBase="gallery-tabs-pending" activeKey={active} className="pt-3" testId="tabs-pending-panel">
            <PanelBody tab={active} />
          </TabPanel>
        </CardBody>
      </Card>
    </Demo>
  );
}

const SCOPE_TABS: readonly TabDefinition[] = [
  { key: "mine", label: "我的", count: 8, testId: "gallery-scope-mine" },
  { key: "team", label: "团队", count: 126 },
  { key: "archived", label: "已归档", disabled: true },
  { key: "help", label: "使用说明", href: "#tabs" },
];

function RichTabsDemo() {
  const [active, setActive] = useState("mine");
  return (
    <Demo title="计数、禁用与链接">
      <TabList idBase="gallery-tabs-rich" aria-label="范围" tabs={SCOPE_TABS} activeKey={active} onSelect={setActive} testId="tabs-rich" />
    </Demo>
  );
}

function OverflowDemo() {
  const [active, setActive] = useState("t0");
  return (
    <Demo title="超出横向滚动">
      <TabList idBase="gallery-tabs-long" aria-label="客户档案" tabs={LONG_TABS} activeKey={active} onSelect={setActive} />
    </Demo>
  );
}

const EN_TABS: readonly TabDefinition[] = ["Overview", "Contacts", "Contracts", "Payments", "Invoices", "Visits", "Activity log"].map((label, index) => ({
  key: `e${index}`,
  label,
}));

function OverflowMenuDemo() {
  const [active, setActive] = useState("t0");
  const [enActive, setEnActive] = useState("e0");
  return (
    <Demo title="超出收进菜单" description="空间不足时多余页签自动收进尾部菜单。">
      <div className="flex max-w-md flex-col gap-4">
        <TabList idBase="gallery-tabs-menu" aria-label="客户档案" tabs={LONG_TABS} activeKey={active} onSelect={setActive} overflow="menu" testId="tabs-menu" />
        <TabList idBase="gallery-tabs-menu-en" aria-label="Profile" tabs={EN_TABS} activeKey={enActive} onSelect={setEnActive} overflow="menu" locale="en" size="sm" testId="tabs-menu-en" />
      </div>
    </Demo>
  );
}

const SECTION_TABS: readonly TabDefinition[] = [
  { key: "profile", label: "企业信息" },
  { key: "members", label: "成员", count: 24 },
  { key: "billing", label: "账单" },
  { key: "security", label: "安全" },
];

function VerticalDemo() {
  const [active, setActive] = useState("profile");
  return (
    <Demo title="竖向导航">
      <div className="flex flex-col gap-4 ws-lg:flex-row">
        <TabList
          idBase="gallery-tabs-vertical"
          aria-label="设置分区"
          tabs={SECTION_TABS}
          activeKey={active}
          onSelect={setActive}
          orientation="vertical"
          verticalAt="ws-lg"
          className="ws-lg:w-44 ws-lg:shrink-0"
          testId="tabs-vertical"
        />
        <TabPanel idBase="gallery-tabs-vertical" activeKey={active} className="min-w-0 flex-1 text-body text-ink-soft">
          {SECTION_TABS.find((tab) => tab.key === active)?.label} 的设置项。
        </TabPanel>
      </div>
    </Demo>
  );
}

function HeaderLineDemo() {
  const [active, setActive] = useState("overview");
  return (
    <Demo title="页头贴边页签">
      <PageHeader
        title="华东精密制造"
        tabs={<TabList idBase="gallery-tabs-header" aria-label="客户详情" tabs={DETAIL_TABS} activeKey={active} onSelect={setActive} anchor="header-line" bleed="shell" testId="tabs-header" />}
      />
    </Demo>
  );
}

function PillDemo() {
  const [active, setActive] = useState("profile");
  const [side, setSide] = useState("profile");
  return (
    <Demo title="胶囊样式">
      <div className="flex flex-col gap-4">
        <TabList idBase="gallery-tabs-pill" aria-label="设置分区" tabs={SECTION_TABS} activeKey={active} onSelect={setActive} variant="pill" size="sm" testId="tabs-pill" />
        <div className="w-44">
          <TabList idBase="gallery-tabs-pill-vertical" aria-label="设置分区" tabs={SECTION_TABS} activeKey={side} onSelect={setSide} variant="pill" orientation="vertical" testId="tabs-pill-vertical" />
        </div>
      </div>
    </Demo>
  );
}

const INBOX_TABS: readonly TabDefinition[] = [
  { key: "todo", label: "待办", count: 5 },
  { key: "done", label: "已办" },
  { key: "cc", label: "抄送我" },
];

function FillDemo() {
  const [active, setActive] = useState("todo");
  return (
    <Demo title="等分整行">
      <div className="max-w-sm">
        <TabList idBase="gallery-tabs-fill" aria-label="审批" tabs={INBOX_TABS} activeKey={active} onSelect={setActive} layout="fill" testId="tabs-fill" />
      </div>
    </Demo>
  );
}

export default function TabsPage() {
  return (
    <div data-gallery-page="tabs" className="flex flex-col gap-8">
      <SinglePanelDemo />
      <TabIntentDemo />
      <KeepMountedDemo />
      <PendingSwitchDemo />
      <RichTabsDemo />
      <OverflowDemo />
      <OverflowMenuDemo />
      <VerticalDemo />
      <PillDemo />
      <HeaderLineDemo />
      <FillDemo />
    </div>
  );
}
