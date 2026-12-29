import { CompactLayoutProvider } from "@easy-enterprise/ui";
import {
  ClientTable,
  ColumnSettings,
  DataTable,
  EMPTY_COLUMN_STATE,
  TableColumnDefaultsProvider,
  useColumnState,
  useLocalTableQuery,
  type ColumnState,
  type ColumnStateStore,
  type MobileColumn,
  type TableQuery,
} from "@easy-enterprise/ui/table";
import { useMemo, useState, useSyncExternalStore } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { CONTRACTS, CONTRACT_QUERY, TABLE_LABELS, listContracts, useContractColumns, useFakeServer, type Contract } from "./data-table-parts";

/*
 * 列设置与拖动列宽:`columnSettings` 在表格上方右侧放「列设置」按钮(显隐 / 拖动或上移下移调顺序 / 重置),
 * 列上 `resizable` 出现表头列宽拖柄(拖动或聚焦后 ←/→);状态按 `columnStorageKey` 存本地,
 * 或 `columnState` + `onColumnStateChange` 受控(宿主存服务端)。
 */

const ACTIONS = {
  title: "操作",
  width: 88,
  items: () => [{ key: "view", label: "查看" }],
};

/** 合同列:全部可拖宽(编号列钉在左侧,不能隐藏、不参与排序)。 */
function useResizableColumns(table: TableQuery): MobileColumn<Contract>[] {
  const columns = useContractColumns(table);
  return useMemo(() => columns.map((column, index) => ({ ...column, resizable: true, ...(index === 0 ? { fixed: "left" as const } : {}) })), [columns]);
}

function ServerColumns() {
  const table = useLocalTableQuery(CONTRACT_QUERY);
  const server = useFakeServer(table.listParams, listContracts);
  const columns = useResizableColumns(table);
  return (
    <DataTable<Contract>
      testId="contracts-columns"
      rowKey="id"
      columns={columns}
      page={server.page}
      loading={server.loading}
      query={table}
      labels={TABLE_LABELS}
      actions={ACTIONS}
      columnSettings
      columnStorageKey="gallery:contracts"
    />
  );
}

const ROWS = CONTRACTS.slice(0, 6);

const CLIENT_COLUMNS: MobileColumn<Contract>[] = [
  { title: "合同编号", dataIndex: "code", key: "code", width: 140, resizable: true, required: true },
  { title: "客户", dataIndex: "customer", key: "customer", width: 120, resizable: true },
  { title: "负责人", dataIndex: "owner", key: "owner", width: 96, resizable: true },
  { title: "区域", dataIndex: "region", key: "region", width: 80 },
];

/** 宿主自己放按钮 + 受控状态(这里用内存代替服务端);下方显示存下的 JSON。 */
function HostControlled() {
  const [saved, setSaved] = useState<ColumnState>(EMPTY_COLUMN_STATE);
  const { state, setState } = useColumnState({ columnState: saved, onColumnStateChange: setSaved });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption text-ink-faint">宿主工具条</span>
        <ColumnSettings columns={CLIENT_COLUMNS} value={state} onChange={setState} testId="client-columns-settings" />
      </div>
      <ClientTable<Contract>
        testId="client-columns"
        rowKey="id"
        columns={CLIENT_COLUMNS}
        rows={ROWS}
        labels={TABLE_LABELS}
        pagination={false}
        mobile="table"
        columnState={state}
        onColumnStateChange={setState}
      />
      <code className="break-all text-caption text-ink-faint" data-test-id="client-columns-state">
        {JSON.stringify(saved)}
      </code>
    </div>
  );
}

/** 内存存储(代替账号偏好):读同步、写即更新缓存并通知;空状态 = 删除。 */
function createMemoryStore(): ColumnStateStore & { subscribe: (listener: () => void) => () => void; snapshot: () => string } {
  const data = new Map<string, ColumnState>();
  const listeners = new Set<() => void>();
  let text = "{}";
  return {
    read: (key) => data.get(key),
    write: (key, state) => {
      if (state.order.length + state.hidden.length + Object.keys(state.widths).length === 0) data.delete(key);
      else data.set(key, state);
      text = JSON.stringify(Object.fromEntries(data));
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    snapshot: () => text,
  };
}

const PLAIN_COLUMNS: MobileColumn<Contract>[] = CLIENT_COLUMNS.map(({ resizable: _resizable, ...column }) => column);

interface Member {
  id: string;
  name: string;
  role: string;
  team: string;
  logs: string;
  weekly: string;
  absent: number;
  trips: number;
  claims: string;
  deduction: string;
  target: string;
}

const MEMBERS: Member[] = [
  { id: "m1", name: "王小明", role: "组长", team: "华东一组", logs: "5 / 5", weekly: "已交", absent: 0, trips: 3, claims: "2 笔 ¥1,280.00", deduction: "¥0.00", target: "¥82,000 / ¥100,000 82%" },
  { id: "m2", name: "张三", role: "组员", team: "华东一组", logs: "3 / 5", weekly: "未交", absent: 1, trips: 1, claims: "0", deduction: "¥200.00", target: "¥40,500 / ¥60,000 68%" },
];

/**
 * 多列无宽度、首列钉左的总览表(0.96.1 回归):挂了 Provider 后表头多了拖柄槽,列宽合计超出窄屏容器 → 切数字 `scroll.x`;
 * 此时各列仍要按内容 / 表头定宽,不能被定宽布局平分到比表头还窄。
 */
const OVERVIEW_COLUMNS: MobileColumn<Member>[] = [
  {
    key: "name",
    title: "姓名",
    fixed: "left",
    render: (_value: unknown, row: Member) => (
      <span className="whitespace-nowrap">
        {row.name}
        <span className="text-caption text-ink-faint"> {row.role}</span>
      </span>
    ),
  },
  { key: "team", dataIndex: "team", title: "销售组", className: "whitespace-nowrap" },
  { key: "logs", dataIndex: "logs", title: "本周日志", align: "right", className: "whitespace-nowrap" },
  { key: "weekly", dataIndex: "weekly", title: "上周周总结", className: "whitespace-nowrap" },
  { key: "absent", dataIndex: "absent", title: "本月出勤异常", align: "right", className: "whitespace-nowrap" },
  { key: "trips", dataIndex: "trips", title: "本月公出", align: "right", className: "whitespace-nowrap" },
  { key: "claims", dataIndex: "claims", title: "待处理报销", align: "right", className: "whitespace-nowrap" },
  { key: "deduction", dataIndex: "deduction", title: "11月考核扣款", align: "right", className: "whitespace-nowrap" },
  { key: "target", dataIndex: "target", title: "本月目标完成", align: "right", className: "whitespace-nowrap" },
];

/** 全应用缺省:外壳挂一次 Provider,表格不再逐列写 `resizable`;列状态按 `${scope}|${testId}` 存进宿主存储。 */
function AppDefaults() {
  const [store] = useState(createMemoryStore);
  const saved = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  return (
    <TableColumnDefaultsProvider resizable store={store} scope="gallery">
      <div className="flex flex-col gap-2">
        <ClientTable<Contract> testId="app-columns" rowKey="id" columns={PLAIN_COLUMNS} rows={ROWS} labels={TABLE_LABELS} pagination={false} mobile="table" columnSettings />
        <ClientTable<Contract> testId="app-columns-fixed" rowKey="id" columns={PLAIN_COLUMNS} rows={ROWS.slice(0, 2)} labels={TABLE_LABELS} pagination={false} mobile="table" resizableColumns={false} />
        <ClientTable<Member> testId="app-columns-overview" rowKey="id" columns={OVERVIEW_COLUMNS} rows={MEMBERS} labels={TABLE_LABELS} pagination={false} mobile="table" virtual={false} />
        <code className="break-all text-caption text-ink-faint" data-test-id="app-columns-store">
          {saved}
        </code>
      </div>
    </TableColumnDefaultsProvider>
  );
}

function PhoneColumns() {
  return (
    <CompactLayoutProvider compact>
      <ClientTable<Contract>
        testId="client-columns-cards"
        rowKey="id"
        columns={CLIENT_COLUMNS}
        rows={ROWS.slice(0, 3)}
        labels={TABLE_LABELS}
        pagination={false}
        columnSettings
      />
    </CompactLayoutProvider>
  );
}

export default function DataTableColumnsPage() {
  return (
    <div data-gallery-page="data-table-columns" className="flex flex-col gap-8">
      <Demo
        title="列设置 + 拖动列宽"
        description="右上角「列设置」:勾选显隐、拖动或上移下移调顺序、重置;钉住的列与操作列不能隐藏。表头右沿拖动(或聚焦后 ←/→)调列宽,刷新后保留。"
        testId="data-table-columns-server"
      >
        <ServerColumns />
      </Demo>
      <Demo
        title="全应用缺省 · 存账号"
        description="外壳挂 TableColumnDefaultsProvider(resizable + store + scope):每列都能拖宽,双击拖柄恢复该列;列状态按 scope|testId 存进宿主存储(这里用内存代替账号偏好,下方为存下的内容)。第二张表 resizableColumns={false} 不可拖;第三张(首列钉左、各列无宽度)窄屏下横向滚动,表头不截断。"
        testId="data-table-columns-defaults"
      >
        <AppDefaults />
      </Demo>
      <Demo title="宿主放按钮 · 受控状态" description="useColumnState + ColumnSettings 放在宿主自己的工具条上,columnState / onColumnStateChange 交给表格;适合存服务端。">
        <StateGrid columns={2}>
          <Variant label="受控(下方为存下的状态)">
            <HostControlled />
          </Variant>
          <Variant label="手机卡片(隐藏的列卡片里也不出现)">
            <PhoneColumns />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
