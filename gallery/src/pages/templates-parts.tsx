import {
  Button,
  CaptionLink,
  Card,
  CardBody,
  CardHeader,
  DescriptionList,
  FilterBar,
  InlineNotice,
  Input,
  List,
  ListRow,
  PageHeader,
  Section,
  SegmentedToggle,
  Select,
  StatCard,
  StatGrid,
  TabList,
  TabPanel,
  formatPeriodToken,
  type DescriptionItem,
  type PeriodValue,
} from "@easy-enterprise/ui";
import { PeriodPicker } from "@easy-enterprise/ui/antd";
import { ClientTable, useColumnSettings, type MobileColumn, type TableDensity } from "@easy-enterprise/ui/table";
import { DetailPageTemplate, ListPageTemplate } from "@easy-enterprise/ui/templates";
import { useState, type ReactNode } from "react";

import { DEPARTMENTS, MEMBERS, type Member } from "./client-table-parts";
import { CONTRACTS, ContractLines, StatusBadge, TABLE_LABELS, formatAmount } from "./data-table-parts";

/*
 * 模板页的列表 / 详情两个子演示。模板只排版不出文案,内容全部是宿主式的插槽填充。
 */

/**
 * 工作区底色的演示框:模板本身不带背景,放在 paper-deep 上才看得出卡片表面。
 * 演示框就是一个工作区(`main.easy-workspace`,同 AppShell 的 `<main>`):几何巡检 `page-width`(≥ 1024)据此量模板是否占满工作区、
 * 吸底条是否与页头同宽;框内 ws-* 变体按框宽生效。
 */
export function TemplateFrame({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <main className="easy-workspace min-w-0 border border-hairline bg-paper-deep p-4" data-test-id={testId}>
      {children}
    </main>
  );
}

// 列表页模板里筛选放在 FilterBar,表头只留展示列。
const LIST_COLUMNS: MobileColumn<Member>[] = [
  { title: "姓名", dataIndex: "name", key: "name", mobile: "title", width: 120 },
  { title: "部门", dataIndex: "department", key: "department", width: 104 },
  { title: "职务", dataIndex: "title", key: "title", width: 96 },
  { title: "入职日期", dataIndex: "joinedAt", key: "joinedAt", width: 120 },
];

const VIEW_TABS = [
  { key: "active", label: "在职" },
  { key: "left", label: "已离职" },
];

const DENSITY_OPTIONS: ReadonlyArray<{ value: TableDensity; label: string }> = [
  { value: "comfortable", label: "宽松" },
  { value: "compact", label: "紧凑" },
];

interface MemberQuery {
  view: string;
  department: string;
  joined: PeriodValue | null;
  keyword: string;
}

const NO_FILTERS = { department: "", joined: null, keyword: "" } as const;

function joinedWithin(row: Member, joined: PeriodValue | null): boolean {
  return !joined || (row.joinedAt >= joined.from && row.joinedAt <= joined.to);
}

function matchesFilters(row: Member, query: MemberQuery): boolean {
  if (query.keyword && !row.name.includes(query.keyword)) return false;
  if (query.department && row.department !== query.department) return false;
  return joinedWithin(row, query.joined);
}

function filterMembers(query: MemberQuery): readonly Member[] {
  return MEMBERS.filter((row) => row.active === (query.view === "active") && matchesFilters(row, query));
}

function memberChips(query: MemberQuery, patch: (next: Partial<MemberQuery>) => void) {
  return [
    ...(query.department ? [{ key: "dept", label: `部门:${query.department}`, onClear: () => patch({ department: "" }) }] : []),
    ...(query.joined ? [{ key: "joined", label: `入职:${formatPeriodToken(query.joined)}`, onClear: () => patch({ joined: null }) }] : []),
    ...(query.keyword ? [{ key: "q", label: `姓名:${query.keyword}`, onClear: () => patch({ keyword: "" }) }] : []),
  ];
}

/** 筛选行:左侧 范围(部门)→ 期间 → 其它(姓名);右侧 trailing 显示方式 → 列设置。 */
function MemberFilterBar({ query, patch, trailing }: { query: MemberQuery; patch: (next: Partial<MemberQuery>) => void; trailing: ReactNode }) {
  const chips = memberChips(query, patch);
  return (
    <FilterBar chips={chips} activeKeys={chips.map((chip) => chip.key)} onClearAll={() => patch(NO_FILTERS)} trailing={trailing} testId="tpl-list-filters">
      <Select key="dept" className="w-36" value={query.department} aria-label="部门" onChange={(event) => patch({ department: event.target.value })}>
        <option value="">全部部门</option>
        {DEPARTMENTS.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </Select>
      <PeriodPicker key="joined" value={query.joined} onChange={(joined) => patch({ joined })} granularities={["year", "quarter", "month"]} allowClear max="2026-11-02" testId="tpl-list-period" />
      <Input key="q" className="w-40" value={query.keyword} placeholder="搜索姓名" aria-label="搜索姓名" onChange={(event) => patch({ keyword: event.target.value })} />
    </FilterBar>
  );
}

const LIST_STATS = (
  <StatGrid columns={3}>
    <StatCard label="成员总数" value={MEMBERS.length} unit="人" />
    <StatCard label="部门" value={DEPARTMENTS.length} unit="个" />
    <StatCard label="本周新增" value={2} unit="人" footnote="上周 1 人" />
  </StatGrid>
);

/**
 * 列表页五层:页头(标题 + 操作)→ 卡顶视图页签 → 筛选行(左筛选、右 trailing)→ 表格;列设置在筛选行最后,表格上方不再另起一行。
 * 表格包在同 idBase / activeKey 的 TabPanel 里,视图页签的 aria-controls 才有着落。
 */
export function ListTemplateDemo({ stale }: { stale: boolean }) {
  const [query, setQuery] = useState<MemberQuery>({ view: "active", ...NO_FILTERS });
  const [density, setDensity] = useState<TableDensity>("comfortable");
  const patch = (next: Partial<MemberQuery>) => setQuery((current) => ({ ...current, ...next }));
  const columnSettings = useColumnSettings<Member>({ columns: LIST_COLUMNS, testId: "tpl-list-table" });
  const trailing = (
    <>
      <SegmentedToggle aria-label="显示方式" value={density} options={DENSITY_OPTIONS} onChange={setDensity} />
      {columnSettings.trigger}
    </>
  );
  return (
    <ListPageTemplate
      testId="tpl-list"
      stale={stale}
      surface={{ flush: true }}
      header={<PageHeader title="成员" subtitle="组织内的全部账号。" dataAsOf="数据截至 10:30" actions={<Button variant="primary">新建成员</Button>} />}
      notice={<InlineNotice tone="warning" message="通讯录同步延迟,最近 1 小时的变更可能尚未出现。" />}
      stats={LIST_STATS}
      views={<TabList idBase="tpl-list-views" aria-label="成员视图" tabs={VIEW_TABS} activeKey={query.view} onSelect={(view) => patch({ view })} inset testId="tpl-list-views" />}
      filters={<MemberFilterBar query={query} patch={patch} trailing={trailing} />}
    >
      <TabPanel idBase="tpl-list-views" activeKey={query.view}>
        <ClientTable<Member>
          testId="tpl-list-table"
          rowKey="id"
          columns={LIST_COLUMNS}
          rows={filterMembers(query)}
          labels={TABLE_LABELS}
          density={density}
          columnSettings={columnSettings}
          pagination={{ pageSize: 5 }}
        />
      </TabPanel>
    </ListPageTemplate>
  );
}

const DETAIL = CONTRACTS[0];

const DETAIL_TABS = [
  { key: "lines", label: "合同明细" },
  { key: "payments", label: "回款计划" },
] as const;

const PAYMENTS = [
  { key: "p1", title: "首付款 30%", meta: "2026-10-20", status: "已到账" },
  { key: "p2", title: "到货款 60%", meta: "2026-11-30", status: "待收" },
  { key: "p3", title: "质保金 10%", meta: "2027-11-30", status: "待收" },
];

/** 关键事实:识别这份合同的几条要素,放进 PageHeader `facts`(状态在标题之后,编辑在 actions)。 */
function DetailFacts() {
  if (!DETAIL) return null;
  const items: DescriptionItem[] = [
    { key: "amount", label: "金额", value: formatAmount(DETAIL.amount) },
    { key: "owner", label: "负责人", value: DETAIL.owner },
    { key: "signed", label: "签订日期", value: DETAIL.signedAt },
    { key: "customer", label: "客户", value: DETAIL.customer },
  ];
  return <DescriptionList items={items} />;
}

function DetailSide() {
  return (
    <>
      <Card size="sm">
        <CardHeader title="操作记录" />
        <CardBody>
          <ul className="flex flex-col gap-2 text-body text-ink-soft">
            <li>10-16 王小明 提交审批</li>
            <li>10-15 张三 修改金额</li>
            <li>10-14 王小明 创建合同</li>
          </ul>
          <CaptionLink href="#/templates">查看审批</CaptionLink>
        </CardBody>
      </Card>
      <Card size="sm">
        <CardHeader title="跟进记录" empty="暂无跟进记录" actions={[{ key: "add", label: "添加记录" }]} />
      </Card>
    </>
  );
}

const DETAIL_BACK = { href: "#/templates", label: "返回合同列表" };

/** 详情页:PageHeader 一张页头卡承载返回、标题、状态、数据时间、关键事实、操作与页签;模板只排页头 → 主体 / 侧栏。 */
export function DetailTemplateDemo({ stale, testId = "tpl-detail" }: { stale: boolean; testId?: string }) {
  const [tab, setTab] = useState<string>("lines");
  if (!DETAIL) return null;
  return (
    <DetailPageTemplate
      testId={testId}
      stale={stale}
      header={
        <PageHeader
          back={DETAIL_BACK}
          title={DETAIL.code}
          status={<StatusBadge status={DETAIL.status} />}
          dataAsOf="数据截至 10:30"
          facts={<DetailFacts />}
          actions={
            <>
              <Button>编辑</Button>
              <Button variant="primary">提交审批</Button>
            </>
          }
          tabs={<TabList idBase={testId} aria-label="合同详情" tabs={DETAIL_TABS} activeKey={tab} onSelect={setTab} />}
          testId={`${testId}-header`}
        />
      }
      side={<DetailSide />}
    >
      <TabPanel idBase={testId} activeKey={tab}>
        {tab === "lines" ? (
          <Card flush>
            <Section title="合同明细" bodyFlush flush>
              <ContractLines contract={DETAIL} />
            </Section>
          </Card>
        ) : (
          <Card>
            <CardBody>
              <List divided>
                {PAYMENTS.map((item) => (
                  <ListRow key={item.key} title={item.title} meta={item.meta} trailing={item.status} />
                ))}
              </List>
            </CardBody>
          </Card>
        )}
      </TabPanel>
    </DetailPageTemplate>
  );
}
