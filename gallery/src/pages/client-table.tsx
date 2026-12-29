import { Card, CardBody, CardHeader, CompactLayoutProvider, SegmentedToggle } from "@easy-enterprise/ui";
import {
  ClientTable,
  DataTableShell,
  TableCards,
  TableDensityProvider,
  useTableDensity,
  type DataTablePagination,
  type MobileColumn,
  type TableDensity,
} from "@easy-enterprise/ui/table";
import { useState, type Key } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { AggregateDemo } from "./client-table-aggregate";
import { ClientTableActionsDemo } from "./client-table-actions";
import { ClientTableFitDemo } from "./client-table-fit";
import { MergeDemo } from "./client-table-merge";
import { SortableDemo } from "./client-table-sortable";
import { VirtualDemo } from "./client-table-virtual";
import { MEMBERS, NO_MEMBER_FILTERS, memberFiltersOf, useMemberColumns, type Member } from "./client-table-parts";
import { CONTRACTS, StatusBadge, TABLE_LABELS, formatAmount, type Contract, type ContractStatus } from "./data-table-parts";

/*
 * 内存表格陈列页:ClientTable(本地分页 / 检索 / 筛选 / 排序)、TableCards(手机卡片单用)、
 * TableDensityProvider(全站行高偏好)、DataTableShell(三态排序的底层封装)。
 */

function ClientDemo() {
  const [filters, setFilters] = useState(NO_MEMBER_FILTERS);
  const [selected, setSelected] = useState<Key[]>([]);
  const columns = useMemberColumns(filters);
  return (
    <Demo title="本地列表" description="28 条成员,每页 10 条;姓名支持拼音与首字母检索,部门多选筛选,入职日期本地排序。">
      <Card>
        <CardHeader title="成员" count={MEMBERS.length} meta={selected.length > 0 ? `已选 ${selected.length} 项` : undefined} />
        <CardBody>
          <ClientTable<Member>
            testId="members"
            rowKey="id"
            columns={columns}
            rows={MEMBERS}
            labels={TABLE_LABELS}
            pagination={{ pageSize: 10 }}
            onFilters={(next) => setFilters(memberFiltersOf(next))}
            rowSelection={{
              selectedRowKeys: selected,
              onChange: (keys) => setSelected(keys),
              getCheckboxProps: (row) => ({ disabled: !row.active }),
            }}
          />
        </CardBody>
      </Card>
    </Demo>
  );
}

const DENSITY_OPTIONS = [
  { value: "compact", label: "紧凑" },
  { value: "comfortable", label: "宽松" },
] as const satisfies ReadonlyArray<{ value: TableDensity; label: string }>;

/** 宿主的「外观设置」:读写同一份上下文。 */
function DensitySwitch() {
  const { density, setDensity, saving } = useTableDensity();
  return (
    <div className="flex items-center gap-2">
      <SegmentedToggle<TableDensity> value={density} options={DENSITY_OPTIONS} onChange={setDensity} aria-label="表格行高" testId="density-toggle" />
      {saving ? <span className="text-caption text-ink-faint">保存中</span> : null}
    </div>
  );
}

function DensityDemo() {
  const [density, setDensity] = useState<TableDensity>("compact");
  const [saving, setSaving] = useState(false);
  const columns = useMemberColumns(NO_MEMBER_FILTERS);
  // 偏好存在账号里:乐观更新,再模拟一次保存往返。
  const save = (next: TableDensity) => {
    setDensity(next);
    setSaving(true);
    setTimeout(() => setSaving(false), 600);
  };
  return (
    <Demo title="行高偏好" description="TableDensityProvider 挂在外壳上一次,页面里的每张表都跟随。">
      <TableDensityProvider value={density} onChange={save} saving={saving}>
        <div className="flex flex-col gap-3">
          <DensitySwitch />
          <ClientTable<Member> testId="members-density" rowKey="id" columns={columns} rows={MEMBERS.slice(0, 5)} labels={TABLE_LABELS} />
        </div>
      </TableDensityProvider>
    </Demo>
  );
}

function CardsDemo() {
  const [filters, setFilters] = useState(NO_MEMBER_FILTERS);
  const [page, setPage] = useState(1);
  const columns = useMemberColumns(filters);
  return (
    <Demo title="卡片列表" description="紧凑版式(工作区窄于 ws-md)下表格自动换成 TableCards;这里直接渲染。第一列为标题,操作列贴底。">
      <StateGrid columns={2}>
        <Variant label="默认">
          <TableCards<Member>
            testId="members-cards"
            rowKey="id"
            columns={columns}
            rows={MEMBERS}
            labels={TABLE_LABELS}
            onFilters={(next) => {
              setFilters(memberFiltersOf(next));
              setPage(1);
            }}
            pagination={{ current: page, pageSize: 4, onChange: (next) => setPage(next) }}
          />
        </Variant>
        <Variant label="加载中 / 空">
          <div className="flex flex-col gap-4">
            <TableCards<Member> testId="members-cards-loading" rowKey="id" columns={columns} rows={[]} labels={TABLE_LABELS} loading />
            <TableCards<Member> testId="members-cards-empty" rowKey="id" columns={columns} rows={[]} labels={TABLE_LABELS} />
          </div>
        </Variant>
        <Variant label="刷新中（loading / refreshing）">
          <div className="flex flex-col gap-4">
            <TableCards<Member> testId="members-cards-refreshing" rowKey="id" columns={columns} rows={MEMBERS.slice(0, 2)} labels={TABLE_LABELS} loading />
            <TableCards<Member> testId="members-cards-refreshing-empty" rowKey="id" columns={columns} rows={[]} labels={TABLE_LABELS} refreshing />
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const SHELL_COLUMNS: MobileColumn<Contract>[] = [
  { title: "合同编号", dataIndex: "code", key: "code", sorter: true },
  { title: "客户", dataIndex: "customer", key: "customer" },
  { title: "状态", dataIndex: "status", key: "status", render: (value: ContractStatus) => <StatusBadge status={value} /> },
  { title: "金额", dataIndex: "amount", key: "amount", align: "right", sorter: true, render: (value: number) => formatAmount(value) },
];

function shellRows(sort: string | null, envelope: DataTablePagination): Contract[] {
  const [key, order] = (sort ?? "").split(",")[0]?.split(":") ?? [];
  const rows = [...CONTRACTS];
  if (key === "amount") rows.sort((a, b) => a.amount - b.amount);
  if (key === "code") rows.sort((a, b) => a.code.localeCompare(b.code));
  if (order === "desc") rows.reverse();
  const start = (envelope.page - 1) * envelope.pageSize;
  return rows.slice(start, start + envelope.pageSize);
}

function ShellDemo() {
  const [sort, setSort] = useState<string | null>(null);
  const [envelope, setEnvelope] = useState<DataTablePagination>({ page: 1, pageSize: 5, totalItems: CONTRACTS.length });
  return (
    <Demo title="DataTableShell" description="底层封装:排序第三次点击清空(三态),排序串按 field:asc|desc 回调。">
      <div className="flex flex-col gap-2">
        <code className="text-caption text-ink-faint" data-test-id="shell-sort">
          sort = {sort ?? "(未排序)"}
        </code>
        <DataTableShell<Contract>
          testId="contracts-shell"
          rowKey="id"
          size="small"
          scroll={{ x: "max-content" }}
          columns={SHELL_COLUMNS}
          dataSource={shellRows(sort, envelope)}
          pagination={envelope}
          onPageChange={(page, pageSize) => setEnvelope((current) => ({ ...current, page, pageSize }))}
          onSortChange={(next) => {
            setSort(next);
            setEnvelope((current) => ({ ...current, page: 1 }));
          }}
          empty="暂无数据"
        />
      </div>
    </Demo>
  );
}

/** onRowActivate:整行点击 / 回车交给宿主(这里只记下名字);表格与卡片同一手感,行内勾选框不算。 */
function ActivateDemo() {
  const [active, setActive] = useState<string | null>(null);
  const columns = useMemberColumns(NO_MEMBER_FILTERS);
  const props = {
    rowKey: "id",
    columns: columns.slice(0, 3),
    rows: MEMBERS.slice(0, 4),
    labels: TABLE_LABELS,
    pagination: false,
    onRowActivate: (row: Member) => setActive(row.name),
  } as const;
  return (
    <Demo title="整行激活" description="onRowActivate / rowHref:点击或回车激活,行可聚焦;卡片形态(紧凑版式)同样生效。">
      <p className="m-0 text-caption text-ink-faint" data-test-id="members-activated">
        {active ? `已激活:${active}` : "点任意一行"}
      </p>
      <StateGrid columns={2}>
        <Variant label="表格">
          <ClientTable<Member> testId="members-activate" {...props} />
        </Variant>
        <Variant label="卡片">
          <CompactLayoutProvider compact>
            <ClientTable<Member> testId="members-activate-cards" {...props} />
          </CompactLayoutProvider>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const REFRESH_ROWS = MEMBERS.slice(0, 4);

/** 与 useAsyncData 返回值同形:画面上有数据、新结果还在路上。宿主直接写 `state={members}`。 */
const REFRESHING_STATE = { data: REFRESH_ROWS, loading: false, refreshing: true };
/** 空列表重取:进度条 + 空状态,不像首次加载那样转圈。 */
const EMPTY_REFRESHING_STATE = { data: [] as Member[], loading: false, refreshing: true };

function StateDemo() {
  const columns = useMemberColumns(NO_MEMBER_FILTERS);
  return (
    <Demo title="状态" description="首次加载只转圈；已有行时再加载是刷新态 —— 行留在原地调暗 + 顶边进度条（与 DataTable 同一套）。">
      <StateGrid columns={3}>
        <Variant label="加载中">
          <ClientTable<Member> testId="members-loading" rowKey="id" columns={columns.slice(0, 3)} rows={[]} labels={TABLE_LABELS} loading />
        </Variant>
        <Variant label="刷新中（rows + loading）">
          <ClientTable<Member> testId="members-refreshing" rowKey="id" columns={columns.slice(0, 3)} rows={REFRESH_ROWS} labels={TABLE_LABELS} loading />
        </Variant>
        <Variant label="state={asyncData}：刷新中">
          <ClientTable<Member> testId="members-state" rowKey="id" columns={columns.slice(0, 3)} state={REFRESHING_STATE} labels={TABLE_LABELS} />
        </Variant>
        <Variant label="state={asyncData}：空列表重取">
          <ClientTable<Member> testId="members-state-empty" rowKey="id" columns={columns.slice(0, 3)} state={EMPTY_REFRESHING_STATE} labels={TABLE_LABELS} />
        </Variant>
        <Variant label="空">
          <ClientTable<Member> testId="members-empty" rowKey="id" columns={columns.slice(0, 3)} rows={[]} labels={TABLE_LABELS} />
        </Variant>
        <Variant label="不分页(pagination=false)">
          <ClientTable<Member>
            testId="members-all"
            rowKey="id"
            columns={columns.slice(0, 3)}
            rows={MEMBERS.slice(0, 6)}
            labels={TABLE_LABELS}
            pagination={false}
          />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function ClientTablePage() {
  return (
    <div data-gallery-page="client-table" className="flex flex-col gap-8">
      <ClientDemo />
      <AggregateDemo />
      <ClientTableFitDemo />
      <ClientTableActionsDemo />
      <MergeDemo />
      <DensityDemo />
      <CardsDemo />
      <ShellDemo />
      <ActivateDemo />
      <SortableDemo />
      <VirtualDemo />
      <StateDemo />
    </div>
  );
}
