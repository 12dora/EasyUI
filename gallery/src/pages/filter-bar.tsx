import {
  Button,
  Card,
  CardInset,
  CompactLayoutProvider,
  FilterBar,
  FilterChip,
  FilterMergeScope,
  FilterToggleChip,
  Input,
  RemovablePill,
  SegmentedToggle,
  Select,
  TabList,
  TabPanel,
} from "@easy-enterprise/ui";
import { ClientTable } from "@easy-enterprise/ui/table";
import { ListPageTemplate } from "@easy-enterprise/ui/templates";
import { useState } from "react";

import { Demo, StateGrid, useGalleryParam, Variant } from "../demo";
import { MEMBERS, NO_MEMBER_FILTERS, memberFiltersOf, useMemberColumns, type Member } from "./client-table-parts";
import { TABLE_LABELS } from "./data-table-parts";
import { PillExitDemo } from "./filter-bar-pill-exit-demo";
import { QueryFilterDemo } from "./filter-bar-query-parts";
import { SavedFiltersInlineDemo, SavedFiltersRowDemo } from "./filter-bar-saved-parts";

/* FilterBar / FilterChip 陈列页:第一行控件(缺省 sm 24px,一行一个高度),第二行已生效条件,可逐个或全部清除。
   `#/filter-bar?break=controls` 追加一个反例:同一筛选栏里混用 24px 与 32px 控件 —— 几何巡检必须在这一行报出 control-height。 */

/** 宿主常见写法:再包一层组件;FilterBar 经 context 找尾槽,不需要宿主声明什么。 */
function CurrencyFilterBar() {
  return (
    <FilterBar
      trailing={<SegmentedToggle aria-label="币种" value="cny" options={[{ value: "cny", label: "人民币" }, { value: "orig", label: "原币" }]} onChange={() => undefined} />}
    />
  );
}

const LABELS = { clearChip: (label: string) => `清除 ${label}` };

function InteractiveBar() {
  const [keyword, setKeyword] = useState("华东");
  const [status, setStatus] = useState("pending");
  const [range, setRange] = useState<"week" | "month">("week");
  const [focusOnly, setFocusOnly] = useState(false);
  const chips = [
    ...(keyword ? [{ key: "keyword", label: `关键字：${keyword}`, onClear: () => setKeyword("") }] : []),
    ...(status ? [{ key: "status", label: status === "pending" ? "状态：待审批" : "状态：已通过", onClear: () => setStatus("") }] : []),
  ];
  return (
    <FilterBar
      chips={chips}
      labels={LABELS}
      onClearAll={() => {
        setKeyword("");
        setStatus("");
      }}
      testId="filter-bar-default"
    >
      <Input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="客户名称" aria-label="关键字" width={160} />
      <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="状态" width="auto">
        <option value="">全部状态</option>
        <option value="pending">待审批</option>
        <option value="approved">已通过</option>
      </Select>
      <SegmentedToggle
        value={range}
        options={[{ value: "week", label: "本周" }, { value: "month", label: "本月" }]}
        onChange={setRange}
        aria-label="周期"
      />
      <FilterToggleChip label="只看重点" pressed={focusOnly} onToggle={() => setFocusOnly((on) => !on)} testId="filter-bar-default-focus" />
    </FilterBar>
  );
}

function ToggleChips() {
  const [picked, setPicked] = useState<readonly string[]>(["A"]);
  const toggle = (value: string) => setPicked((list) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]));
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="信用等级">
      <FilterToggleChip label="全部" pressed={picked.length === 0} onToggle={() => setPicked([])} />
      {["A", "B", "C"].map((value) => (
        <FilterToggleChip key={value} label={`${value} 级`} pressed={picked.includes(value)} onToggle={() => toggle(value)} />
      ))}
    </div>
  );
}

/** 反例:显式把其中一个输入框设成 md(32px),另一个跟随筛选栏的 sm(24px)。 */
function MixedHeightDemo() {
  return (
    <Demo title="反例:混用 24 / 32px" description="同一筛选栏的两个输入框高度不一致,对齐巡检必须报出。" testId="filter-bar-mixed">
      <FilterBar testId="filter-bar-mixed-bar">
        <Input placeholder="客户名称" aria-label="关键字 sm" width={160} />
        <Input size="md" placeholder="联系人" aria-label="关键字 md" width={160} />
      </FilterBar>
    </Demo>
  );
}

/** className / trailing / ReactNode 胶囊 + textValue。 */
function TrailingBar() {
  const [vip, setVip] = useState(true);
  const chips = vip
    ? [{ key: "vip", label: <strong className="font-semibold">重点客户</strong>, textValue: "重点客户", testId: "filter-chip-vip", onClear: () => setVip(false) }]
    : [];
  return (
    <FilterBar
      className="rounded border border-hairline p-3"
      chips={chips}
      onClearAll={() => setVip(false)}
      trailing={<Button variant="outline">导出</Button>}
      testId="filter-bar-trailing"
    >
      <Input placeholder="客户名称" aria-label="关键字 trailing" width={160} />
    </FilterBar>
  );
}

const MERGE_VIEWS = [
  { key: "all", label: "全部" },
  { key: "active", label: "在职" },
];

/** 卡片配方列表页(不用 ListPageTemplate):FilterMergeScope 包住同一张卡片里的 FilterBar 与表格,手机上只有一个「筛选」。 */
function MergeRecipeDemo() {
  const [view, setView] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [title, setTitle] = useState("");
  const [filters, setFilters] = useState(NO_MEMBER_FILTERS);
  const columns = useMemberColumns(filters);
  const rows = MEMBERS.filter((row) => (view === "all" || row.active) && row.name.includes(keyword) && (!title || row.title === title));
  return (
    <CompactLayoutProvider compact>
      <Card flush phoneSurface="plain">
        <TabList idBase="filter-merge-views" aria-label="视图" tabs={MERGE_VIEWS} activeKey={view} onSelect={setView} inset />
        <FilterMergeScope>
          <CardInset>
            <FilterBar testId="filter-merge-bar" activeKeys={title ? ["title"] : []}>
              <Input key="keyword" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="姓名" aria-label="姓名" width={160} />
              <Select key="title" value={title} onChange={(event) => setTitle(event.target.value)} aria-label="职务" width="auto">
                <option value="">全部职务</option>
                <option value="经理">经理</option>
                <option value="工程师">工程师</option>
              </Select>
            </FilterBar>
          </CardInset>
          <TabPanel idBase="filter-merge-views" activeKey={view}>
            <ClientTable<Member> testId="filter-merge-table" rowKey="id" columns={columns} rows={rows} labels={TABLE_LABELS} pagination={{ pageSize: 5 }} onFilters={(next) => setFilters(memberFiltersOf(next))} />
          </TabPanel>
        </FilterMergeScope>
      </Card>
    </CompactLayoutProvider>
  );
}

export default function FilterBarPage() {
  const broken = useGalleryParam("break") === "controls";
  return (
    <div data-gallery-page="filter-bar" className="flex flex-col gap-8">
      {broken ? <MixedHeightDemo /> : null}
      <Demo title="筛选栏" description="修改控件后条件实时出现在第二行;开关芯片与输入框、分段切换同一圆角,第二行的条件胶囊是全圆角。">
        <InteractiveBar />
      </Demo>
      <Demo title="尾部操作与自定义胶囊" description="trailing 靠右、与控件同档；胶囊文字可为 ReactNode，读屏名取 textValue。">
        <TrailingBar />
      </Demo>
      <Demo title="查询表单折叠" description="collapsible + form：按宽度 1–4 列，收起只留一行，「展开(N)」数收起区里生效的条件；回车或「查询」提交，「重置」回到初始值；窄屏只留关键字，其余收进「筛选」开关；已保存的搜索连同收起状态一起恢复。" testId="filter-bar-query-demo">
        <QueryFilterDemo />
      </Demo>
      <Demo
        title="卡片配方:一个「筛选」(FilterMergeScope)"
        description="手机版式:Card flush + TabList inset + FilterBar + 表格,用 FilterMergeScope 包住 FilterBar 与表格;表格的部门筛选并进 FilterBar 的「筛选」,徽标两边相加,卡片上只留排序。"
        testId="filter-merge-demo"
      >
        <MergeRecipeDemo />
      </Demo>
      <Demo title="已保存的搜索" description="独立一行，按账号 + 视图存于本地：当前项高亮，名称超长省略、悬停看全名，× 删除可撤销（鼠标悬停才显示，触屏常显），超出 3 个收进 +N，保存 / 重命名是条上的直接动作。">
        <SavedFiltersRowDemo />
      </Demo>
      <Demo title="已保存的搜索：并入动作行" description={`placement="inline"：分隔线随换行显隐，缺省显示 4 个；条目来自模拟服务端（加载、失败重试、乐观保存 / 删除失败回滚），不做重命名。`}>
        <SavedFiltersInlineDemo />
      </Demo>
      <Demo title="变体">
        <StateGrid columns={3}>
          <Variant label="无已生效条件">
            <FilterBar>
              <Input placeholder="客户名称" aria-label="关键字" width={160} />
            </FilterBar>
          </Variant>
          <Variant label="size=md(与表单同档)">
            <FilterBar size="md">
              <Input placeholder="客户名称" aria-label="关键字 md" width={160} />
            </FilterBar>
          </Variant>
          <Variant label={`locale="en"(英文文案)`}>
            <FilterBar locale="en" chips={[{ key: "region", label: "Region: East", onClear: () => undefined }]} onClearAll={() => undefined} testId="filter-bar-en">
              <Input placeholder="Customer" aria-label="Keyword" width={160} />
            </FilterBar>
          </Variant>
          <Variant label="开关芯片(FilterToggleChip,控件圆角)">
            <ToggleChips />
          </Variant>
          <Variant label="RemovablePill(悬停显示 ×)">
            <RemovablePill label="本月待办" onSelect={() => undefined} onRemove={() => undefined} />
          </Variant>
          <Variant label="RemovablePill 删除退场(usePresenceList)">
            <PillExitDemo />
          </Variant>
          <Variant label="RemovablePill 选中">
            <RemovablePill label="我的客户" selected onSelect={() => undefined} onRemove={() => undefined} />
          </Variant>
          <Variant label="单个条件">
            <FilterChip label="区域:华东" clearLabel="清除 区域:华东" onClear={() => undefined} />
          </Variant>
          <Variant label="超长文字">
            <FilterChip
              label="客户:华东区域重点客户季度经营分析专项组"
              clearLabel="清除 客户"
              onClear={() => undefined}
            />
          </Variant>
          <Variant label="FilterBar 内的超长条件胶囊(单行省略,不撑出筛选行)">
            <div className="w-full max-w-[22rem]" data-test-id="filter-bar-long-chip">
              <FilterBar
                chips={[{ key: "customer", label: "客户:华东区域重点客户季度经营分析专项组与跨区域协同项目联合小组", onClear: () => undefined }]}
                onClearAll={() => undefined}
                labels={LABELS}
              />
            </div>
          </Variant>
          <Variant label="仅 trailing:并进视图页签行右端(ListPageTemplate,宿主包装也可)">
            <ListPageTemplate
              header={<span className="text-body font-medium">合同</span>}
              views={<TabList idBase="fb-trailing-views" aria-label="视图" tabs={MERGE_VIEWS} activeKey="all" onSelect={() => undefined} inset />}
              filters={<CurrencyFilterBar />}
              framed="always"
            >
              <div className="px-3 py-6 text-caption text-ink-soft">列表本体</div>
            </ListPageTemplate>
          </Variant>
          <Variant label="仅 trailing、没有视图页签行:回退为靠右的单独一行">
            <ListPageTemplate header={<span className="text-body font-medium">合同</span>} filters={<CurrencyFilterBar />} framed="always">
              <div className="px-3 py-6 text-caption text-ink-soft">列表本体</div>
            </ListPageTemplate>
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
