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
    <Demo title="TabList + TabPanel(含 trailing)" description="下划线变体;右侧 trailing 槽与页签同一行对齐(窄屏换行靠右);「附件」为空状态。">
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
  const [prefetched, setPrefetched] = useState<string[]>([]);
  const record = (key: string) => setPrefetched((list) => [...list.slice(-4), key]);
  return (
    <Demo title="页签预取 onTabIntent" description="指针移入或键盘聚焦未选中的页签时回调一次,宿主在这里预取该页签的数据;与导航链接预取同一套去重。SegmentedToggle 同名属性同一套规则。">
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
        <p className="text-caption text-ink-faint" data-test-id="tabs-intent-log">
          预取记录:{prefetched.length ? prefetched.join(" → ") : "无"}
        </p>
      </div>
    </Demo>
  );
}

function KeepMountedDemo() {
  const [active, setActive] = useState("overview");
  const [draft, setDraft] = useState("");
  return (
    <Demo title="TabSwitch + TabSwitchPanel" description="默认只淡入(navigation 位移 0);这里传 motion={{ distance: 12 }} 按方向滑入;keepMounted 保留输入内容。">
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
    <Demo title="宿主延迟提交(乐观选中 + 待定面板)" description="activeKey / value 延迟 1.2 秒才变:页签与分段当帧选中、指示条立即滑过去;同 idBase 的面板 aria-busy,150 ms 后显出顶边进度条并调暗旧内容。">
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
    <Demo title="计数 · 禁用 · 链接页签" description="count 跟在标签后;禁用页签方向键跳过;href 页签经 RouterLink 跳转(方向键只移焦点)。">
      <TabList idBase="gallery-tabs-rich" aria-label="范围" tabs={SCOPE_TABS} activeKey={active} onSelect={setActive} testId="tabs-rich" />
    </Demo>
  );
}

function OverflowDemo() {
  const [active, setActive] = useState("t0");
  return (
    <Demo title="标签多 · 超长文字" description={`缺省 overflow="scroll":放不下时横向滚动,滚动条隐藏(触屏 / 触控板照常滑动)。`}>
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
  const [prefetched, setPrefetched] = useState<string[]>([]);
  return (
    <Demo title="收进「+N」菜单" description={`overflow="menu":放不下的页签收进条尾菜单(菜单代码按需加载);当前页签总在条上,菜单项同样触发 onTabIntent。第二条 locale="en"。拖窄窗口查看。`}>
      <div className="flex max-w-md flex-col gap-4">
        <TabList idBase="gallery-tabs-menu" aria-label="客户档案" tabs={LONG_TABS} activeKey={active} onSelect={setActive} overflow="menu" onTabIntent={(key) => setPrefetched((list) => [...list.slice(-4), key])} testId="tabs-menu" />
        <TabList idBase="gallery-tabs-menu-en" aria-label="Profile" tabs={EN_TABS} activeKey={enActive} onSelect={setEnActive} overflow="menu" locale="en" size="sm" testId="tabs-menu-en" />
        <p className="text-caption text-ink-faint" data-test-id="tabs-menu-intent-log">
          预取记录:{prefetched.length ? prefetched.join(" → ") : "无"}
        </p>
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
    <Demo title="竖向导航" description={`orientation="vertical" verticalAt="ws-lg":宽工作区竖排(↑/↓,起始边 3px 指示条),窄时回到横排。`}>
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
    <Demo title="页头页签 · 贴边" description={`anchor="header-line":指示条落在页头分隔线上(一条线);bleed="shell":手机上贴到外壳边缘。`}>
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
    <Demo title="胶囊变体" description={`variant="pill":当前页签的圆角浅底就是指示条,随选中滑动;横向用于卡片头 / 工具栏,竖向用于设置导航。`}>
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
    <Demo title="等分整行" description={`layout="fill":页签等宽铺满,手机上至少 44px 高;适合窄屏收件箱等少量分区。`}>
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
