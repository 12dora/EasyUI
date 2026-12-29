import { Button, Card, CardBody, EmptyState } from "@easy-enterprise/ui";
import { useAsyncData } from "@easy-enterprise/ui/data";
import {
  DataTable,
  TableCards,
  actionsColumn,
  useLocalTableQuery,
  useTableQueryWith,
  type Page,
  type TableCardsPagination,
  type TableHistory,
  type TableQuery,
  type TableQueryConfig,
} from "@easy-enterprise/ui/table";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import {
  CONTRACT_QUERY,
  CONTRACTS,
  ContractLines,
  TABLE_LABELS,
  listContracts,
  useContractColumns,
  useFakeServer,
  type Contract,
} from "./data-table-parts";
import { CardRenderDemo } from "./data-table-card-render";
import { MetricColumnDemo } from "./data-table-metric";
import { RowLinkDemo } from "./data-table-row-link";
import { RowMotionDemo } from "./data-table-row-presence";
import { TreeTableDemo } from "./data-table-tree";

/*
 * DataTable 陈列页:服务端分页表格。假后端带 450ms 延迟,首屏是加载态,之后的筛选 / 翻页 / 刷新是
 * 「刷新态」(行留在原地调暗 + 顶边进度条)。地址栏用内存里的假路由代替,演示 useTableQueryWith 的写回。
 */

const EXPANDABLE = {
  expandedRowRender: (row: Contract) => <ContractLines contract={row} />,
  rowExpandable: (row: Contract) => row.lines.length > 1,
};

const ACTIONS = {
  title: "操作",
  width: 88,
  items: () => [{ key: "view", label: "查看" }],
};

/** 内存里的「地址栏」:宿主在 Next 里用 usePathname / useSearchParams / router.replace 填这三项。 */
function useMemoryHistory(pathname: string): TableHistory {
  const [search, setSearch] = useState("");
  return {
    pathname,
    search,
    replace: (href) => setSearch(href.includes("?") ? href.slice(href.indexOf("?") + 1) : ""),
  };
}

function QueryToolbar({ table, history, onRefresh, loading }: { table: TableQuery; history: TableHistory; onRefresh: () => void; loading: boolean }) {
  const href = history.search ? `${history.pathname}?${history.search}` : history.pathname;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <code className="min-w-0 break-all text-caption text-ink-faint" data-test-id="data-table-url">
        {href}
      </code>
      <div className="flex shrink-0 items-center gap-2">
        <Button variant="ghost" size="sm" disabled={!table.filtered} onClick={table.reset}>
          清除筛选
        </Button>
        {/* 刷新按钮直接绑表格的取数标志:与表格自己的 loading 同时出现,兼防连点。 */}
        <Button size="sm" busy={loading} onClick={onRefresh}>
          刷新
        </Button>
      </div>
    </div>
  );
}

function ServerDemo() {
  const history = useMemoryHistory("/contracts");
  const table = useTableQueryWith(CONTRACT_QUERY, history);
  const server = useFakeServer(table.listParams, listContracts);
  const columns = useContractColumns(table, server.page?.facets);
  return (
    <Demo
      title="服务端分页"
      description="检索、状态 / 区域多选筛选(区域选项取自服务端分面)、排序、签订日期区间都在表头;条件写回地址栏,带多行明细的合同可展开(箭头在首个数据格,与名称首行对齐)。合计行来自服务端 totals,金额按币种分开显示。"
      testId="data-table-server"
    >
      <Card>
        <CardBody>
          <div className="flex flex-col gap-3">
            <QueryToolbar table={table} history={history} onRefresh={server.refresh} loading={server.loading} />
            <DataTable<Contract>
              testId="contracts"
              rowKey="id"
              columns={columns}
              page={server.page}
              loading={server.loading}
              query={table}
              labels={TABLE_LABELS}
              actions={ACTIONS}
              expandable={EXPANDABLE}
            />
          </div>
        </CardBody>
      </Card>
      <PhoneCards table={table} page={server.page} loading={server.loading} />
    </Demo>
  );
}

/**
 * 手机形态:DataTable 在紧凑版式(工作区窄于 ws-md)下自动换成 TableCards。陈列站的 390 舞台不改视口,
 * 所以这里直接渲染卡片,并接到上面同一个 TableQuery —— 在任一形态里改条件,另一边同步变化。
 */
function PhoneCards({ table, page, loading }: { table: TableQuery; page: Page<Contract> | null; loading: boolean }) {
  const columns = useContractColumns(table, page?.facets);
  return (
    <div className="mt-4 max-w-sm">
      <Variant label="手机卡片(同一份查询状态)">
        <TableCards<Contract>
          testId="contracts-phone"
          rowKey="id"
          columns={[...columns, actionsColumn<Contract>({ title: ACTIONS.title }, { items: ACTIONS.items })]}
          rows={page?.items ?? []}
          labels={TABLE_LABELS}
          loading={loading}
          expandable={EXPANDABLE}
          onFilters={(filters) => table.apply({ filters })}
          sort={table.query.sort}
          onSortChange={(sort) => {
            if (sort) table.apply({ sort });
          }}
          sortClearable={false}
          totals={page?.totals}
          pagination={phonePagination(table, page)}
        />
      </Variant>
    </div>
  );
}

/** 卡片分页与表格读同一组数字;换页大小回到第 1 页。 */
function phonePagination(table: TableQuery, page: Page<Contract> | null): TableCardsPagination {
  const pageSize = page?.pageSize ?? table.query.pageSize;
  return {
    current: page?.page ?? table.query.page,
    pageSize,
    total: page?.total ?? 0,
    onChange: (next, size) => table.apply(size !== pageSize ? { pageSize: size, page: 1 } : { page: next }),
  };
}

// 状态矩阵各用一份本地查询(不写地址栏);配置必须是模块常量,列定义才不会每次重建。
const STATE_QUERY: TableQueryConfig = { ...CONTRACT_QUERY, defaults: { ...CONTRACT_QUERY.defaults, pageSize: 5 } };

const FIRST_PAGE: Page<Contract> = listContracts({ page: 1, pageSize: 5, sort: "signedAt:desc" });
const EMPTY_PAGE: Page<Contract> = { items: [], page: 1, pageSize: 5, total: 0 };

interface StateTableProps {
  testId: string;
  page: Page<Contract> | null;
  loading?: boolean;
  error?: boolean;
}

function StateTable({ testId, page, loading = false, error = false }: StateTableProps) {
  const table = useLocalTableQuery(STATE_QUERY);
  const columns = useContractColumns(table);
  const empty = error ? (
    <EmptyState
      kind="notFound"
      size="compact"
      title="加载失败"
      description="网络超时,请稍后重试。"
      actions={<Button size="sm">重试</Button>}
    />
  ) : undefined;
  return (
    <DataTable<Contract>
      testId={testId}
      rowKey="id"
      columns={columns.slice(0, 5)}
      page={page}
      loading={loading}
      query={table}
      labels={TABLE_LABELS}
      empty={empty}
    />
  );
}

function StateDemo() {
  return (
    <Demo title="状态" description="首次加载只转圈;已有数据时再加载是刷新态,行不消失。">
      <StateGrid columns={2}>
        <Variant label="首次加载">
          <StateTable testId="contracts-loading" page={null} loading />
        </Variant>
        <Variant label="刷新中">
          <StateTable testId="contracts-refreshing" page={FIRST_PAGE} loading />
        </Variant>
        <Variant label="空">
          <StateTable testId="contracts-empty" page={EMPTY_PAGE} />
        </Variant>
        <Variant label="出错">
          <StateTable testId="contracts-error" page={null} error />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/** 假接口:600ms 后给一页;中途卸载 / 重取时按 signal 放弃。 */
function delayedPage(page: Page<Contract>) {
  return (signal: AbortSignal) =>
    new Promise<Page<Contract>>((resolve, reject) => {
      const timer = window.setTimeout(() => resolve(page), 600);
      signal.addEventListener("abort", () => {
        window.clearTimeout(timer);
        reject(signal.reason);
      });
    });
}

const LOAD_FIRST_PAGE = delayedPage(FIRST_PAGE);
const LOAD_EMPTY_PAGE = delayedPage(EMPTY_PAGE);

/** `state={asyncData}`:整个 useAsyncData 结果交给表格,首载转圈、重新加载走刷新态(空页也一样)。 */
function AsyncStateTable({ testId, load }: { testId: string; load: (signal: AbortSignal) => Promise<Page<Contract>> }) {
  const table = useLocalTableQuery(STATE_QUERY);
  const columns = useContractColumns(table);
  const contracts = useAsyncData(load);
  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button size="sm" onClick={contracts.reload} testId={`${testId}-reload`}>
          重新加载
        </Button>
      </div>
      <DataTable<Contract> testId={testId} rowKey="id" columns={columns.slice(0, 5)} state={contracts} query={table} labels={TABLE_LABELS} />
    </div>
  );
}

function AsyncStateDemo() {
  return (
    <Demo
      title="state={asyncData}"
      description="直接交 useAsyncData 的结果：首次加载转圈；点「重新加载」是刷新态 —— 行留在原地调暗 + 顶边进度条，空页重取同样不转圈。"
    >
      <StateGrid columns={2}>
        <Variant label="有数据">
          <AsyncStateTable testId="contracts-state" load={LOAD_FIRST_PAGE} />
        </Variant>
        <Variant label="空页">
          <AsyncStateTable testId="contracts-state-empty" load={LOAD_EMPTY_PAGE} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function DensityDemo() {
  const table = useLocalTableQuery(STATE_QUERY);
  const columns = useContractColumns(table);
  const page = listContracts({ ...table.listParams }, CONTRACTS.slice(0, 3));
  return (
    <Demo title="行高" description="缺省跟随 TableDensityProvider;density 显式给值时压过上下文。">
      <StateGrid columns={2}>
        <Variant label="compact(默认)">
          <DataTable<Contract> testId="contracts-compact" rowKey="id" columns={columns.slice(0, 4)} page={page} query={table} labels={TABLE_LABELS} density="compact" />
        </Variant>
        <Variant label="comfortable">
          <DataTable<Contract> testId="contracts-comfortable" rowKey="id" columns={columns.slice(0, 4)} page={page} query={table} labels={TABLE_LABELS} density="comfortable" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function DataTablePage() {
  return (
    <div data-gallery-page="data-table" className="flex flex-col gap-8">
      <ServerDemo />
      <RowLinkDemo />
      <RowMotionDemo />
      <TreeTableDemo />
      <CardRenderDemo />
      <MetricColumnDemo />
      <StateDemo />
      <AsyncStateDemo />
      <DensityDemo />
    </div>
  );
}
