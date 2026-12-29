import { Badge, formatMoney, type BadgeTone } from "@easy-enterprise/ui";
import {
  DEFAULT_DATE_RANGE_PRESETS,
  dateRangeColumn,
  facetOptions,
  filterColumn,
  moneyColumn,
  searchColumn,
  sortColumn,
  sumDecimals,
  type DataTableLabels,
  type ListParams,
  type MobileColumn,
  type Page,
  type TableFacet,
  type TableQuery,
  type TableQueryConfig,
  type TableTotals,
} from "@easy-enterprise/ui/table";
import { useEffect, useMemo, useState } from "react";

/*
 * 表格页共用的演示数据:合同列表 + 一个本地「假后端」。
 * DataTable / TableCards 两种形态读同一份列定义与同一个 TableQuery,演示状态只有一份。
 */

export type ContractStatus = "draft" | "review" | "signed" | "void";

export interface ContractLine {
  name: string;
  quantity: number;
}

export interface Contract {
  id: string;
  code: string;
  customer: string;
  owner: string;
  region: string;
  status: ContractStatus;
  amount: number;
  /** 多币种:每四份合同一份美元合同。 */
  currency: "CNY" | "USD";
  signedAt: string;
  lines: readonly ContractLine[];
}

export const STATUS_TEXT: Record<ContractStatus, string> = {
  draft: "草稿",
  review: "审批中",
  signed: "已签订",
  void: "已作废",
};

const STATUS_TONE: Record<ContractStatus, BadgeTone> = {
  draft: "muted",
  review: "warning",
  signed: "success",
  void: "danger",
};

export const STATUS_OPTIONS = (Object.keys(STATUS_TEXT) as ContractStatus[]).map((value) => ({
  value,
  text: STATUS_TEXT[value],
}));

export const TABLE_LABELS: DataTableLabels = {
  search: "搜索",
  reset: "重置",
  filter: "筛选",
  sortAsc: "升序",
  sortDesc: "降序",
  empty: "暂无数据",
  pageSize: "条/页",
  expandRow: "展开明细",
  collapseRow: "收起明细",
};

const CUSTOMERS = ["华东精工", "星河物流", "远航贸易", "宏达机电", "青松医疗", "蓝湾食品"];
const OWNERS = ["王小明", "张三", "李娜", "赵磊", "陈静"];
const REGIONS = ["华东", "华南", "华北", "西南"];
/** 区域的固定选项:后端没带分面时的兜底(`facetOptions(...) ?? REGION_OPTIONS`)。 */
const REGION_OPTIONS = REGIONS.map((value) => ({ value, text: value }));
const STATUSES: readonly ContractStatus[] = ["signed", "review", "signed", "draft", "signed", "void"];
const PRODUCTS = ["伺服电机", "控制柜", "传感器套件", "安装调试", "年度维保"];

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function contractAt(index: number): Contract {
  const month = (index % 9) + 1;
  const day = ((index * 7) % 27) + 1;
  return {
    id: `c-${index + 1}`,
    code: `HT-2026-${String(101 + index).padStart(3, "0")}`,
    customer: CUSTOMERS[index % CUSTOMERS.length] ?? "",
    owner: OWNERS[index % OWNERS.length] ?? "",
    region: REGIONS[index % REGIONS.length] ?? "",
    status: STATUSES[index % STATUSES.length] ?? "draft",
    amount: 18_000 + ((index * 37_919) % 460_000),
    currency: index % 4 === 3 ? "USD" : "CNY",
    signedAt: `2026-${pad(month)}-${pad(day)}`,
    lines: PRODUCTS.slice(0, (index % 3) + 1).map((name, line) => ({ name, quantity: line + 1 + (index % 4) })),
  };
}

export const CONTRACTS: readonly Contract[] = Array.from({ length: 36 }, (_, index) => contractAt(index));

export function formatAmount(value: number): string {
  return formatMoney(value, { currency: "CNY", decimals: 0 });
}

export function StatusBadge({ status }: { status: ContractStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_TEXT[status]}</Badge>;
}

/* ---------- 假后端:按列表参数过滤 / 排序 / 分页 ---------- */

export const CONTRACT_QUERY: TableQueryConfig = {
  keys: ["q", "status", "region", "signedFrom", "signedTo"],
  sortKeys: ["code", "amount", "signedAt"],
  dateKeys: ["signedFrom", "signedTo"],
  filterOptions: { status: Object.keys(STATUS_TEXT) },
  defaults: { sort: { key: "signedAt", order: "desc" }, pageSize: 10 },
};

function textParam(params: ListParams, key: string): string {
  const value = params[key];
  return value === undefined ? "" : String(value);
}

function listParam(params: ListParams, key: string): string[] {
  return textParam(params, key).split(",").filter(Boolean);
}

/** 没选 = 不限。 */
function inFilter(selected: readonly string[], value: string): boolean {
  return selected.length === 0 || selected.includes(value);
}

function inRange(value: string, from: string, to: string): boolean {
  return (!from || value >= from) && (!to || value <= to);
}

/** `skip`:不按这个参数过滤(分面要看「去掉自己这一维」的候选值)。 */
function matchesParams(row: Contract, params: ListParams, skip?: string): boolean {
  const keyword = textParam(params, "q").trim();
  if (keyword && !row.code.includes(keyword) && !row.customer.includes(keyword)) return false;
  if (!inFilter(listParam(params, "status"), row.status)) return false;
  if (skip !== "region" && !inFilter(listParam(params, "region"), row.region)) return false;
  return inRange(row.signedAt, textParam(params, "signedFrom"), textParam(params, "signedTo"));
}

/** 服务端合计:同一份筛选结果(不是当前页)按币种分开求和,十进制字符串。 */
function totalsOf(rows: readonly Contract[]): TableTotals {
  const codes = [...new Set(rows.map((row) => row.currency))];
  const amount = codes.map((code) => [code, sumDecimals(rows.filter((row) => row.currency === code).map((row) => row.amount))]);
  return { amount: Object.fromEntries(amount) };
}

/** 服务端分面:区域在「去掉区域筛选」的结果里各有多少行。 */
function regionFacet(source: readonly Contract[], params: ListParams): TableFacet[] {
  const counts = new Map<string, number>();
  for (const row of source) if (matchesParams(row, params, "region")) counts.set(row.region, (counts.get(row.region) ?? 0) + 1);
  return REGIONS.filter((region) => counts.has(region)).map((region) => ({ value: region, text: region, count: counts.get(region) ?? 0 }));
}

function compareBy(key: string): (a: Contract, b: Contract) => number {
  if (key === "amount") return (a, b) => a.amount - b.amount;
  if (key === "code") return (a, b) => a.code.localeCompare(b.code);
  return (a, b) => a.signedAt.localeCompare(b.signedAt);
}

/** 与真实接口同一口径:`sort=<key>:<asc|desc>`、`page` 从 1 起。 */
export function listContracts(params: ListParams, source: readonly Contract[] = CONTRACTS): Page<Contract> {
  const [sortKey = "signedAt", order = "desc"] = textParam(params, "sort").split(":");
  const compare = compareBy(sortKey);
  const rows = source.filter((row) => matchesParams(row, params)).sort((a, b) => (order === "asc" ? compare(a, b) : compare(b, a)));
  const pageSize = Number(params.pageSize) || 10;
  const page = Number(params.page) || 1;
  return {
    items: rows.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    total: rows.length,
    totals: rows.length > 0 ? totalsOf(rows) : undefined,
    facets: { region: regionFacet(source, params) },
  };
}

export interface FakeServer<T> {
  page: Page<T> | null;
  loading: boolean;
  refresh: () => void;
}

/**
 * 模拟网络延迟。加载态由「已落地的请求键 ≠ 当前请求键」推导,
 * 不在 effect 里同步 setState;刷新只是换一个请求键。
 */
export function useFakeServer<T>(params: ListParams, fetcher: (params: ListParams) => Page<T>, delay = 450): FakeServer<T> {
  const [nonce, setNonce] = useState(0);
  const key = `${JSON.stringify(params)}#${nonce}`;
  const [landed, setLanded] = useState<{ key: string; page: Page<T> } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setLanded({ key, page: fetcher(params) }), delay);
    return () => clearTimeout(timer);
  }, [delay, fetcher, key, params]);
  return { page: landed?.page ?? null, loading: landed?.key !== key, refresh: () => setNonce((value) => value + 1) };
}

/* ---------- 列定义:检索、筛选、排序、日期区间都在表头 ---------- */

export function useContractColumns(table: TableQuery, facets?: Page<Contract>["facets"]): MobileColumn<Contract>[] {
  return useMemo(() => {
    const state = table.query;
    return [
      sortColumn<Contract>(
        searchColumn<Contract>(
          { title: "合同编号", dataIndex: "code", mobile: "title", width: 140 },
          { param: "q", query: state, labels: TABLE_LABELS, placeholder: "编号或客户" },
        ),
        "code",
        state,
      ),
      { title: "客户", dataIndex: "customer", width: 120 },
      { title: "负责人", dataIndex: "owner", width: 96 },
      // 多选分面筛选:选项取自服务端分面(去掉自己这一维的候选值),没带分面就退回固定选项。
      filterColumn<Contract>(
        { title: "区域", dataIndex: "region", width: 80, mobile: "hidden" },
        { param: "region", query: state, options: facetOptions(facets, "region") ?? REGION_OPTIONS, labels: TABLE_LABELS },
      ),
      filterColumn<Contract>(
        { title: "状态", dataIndex: "status", width: 104, render: (value: ContractStatus) => <StatusBadge status={value} /> },
        { param: "status", query: state, options: STATUS_OPTIONS, multiple: true, labels: TABLE_LABELS },
      ),
      // 多币种金额列:合计行按币种分开显示(`Page.totals.amount = { CNY, USD }`),从不相加。
      sortColumn<Contract>(
        moneyColumn<Contract>({ title: "金额", dataIndex: "amount", key: "amount" }, { pick: (row) => row.amount, currency: (row) => row.currency, decimals: 0 }),
        "amount",
        state,
      ),
      sortColumn<Contract>(
        dateRangeColumn<Contract>(
          { title: "签订日期", dataIndex: "signedAt", width: 128 },
          { fromKey: "signedFrom", toKey: "signedTo", table, labels: TABLE_LABELS, presets: DEFAULT_DATE_RANGE_PRESETS },
        ),
        "signedAt",
        state,
      ),
    ];
  }, [table, facets]);
}

/** 展开行:合同明细。 */
export function ContractLines({ contract }: { contract: Contract }) {
  return (
    <ul className="flex flex-col gap-1 text-body text-ink-soft" data-part="contract-lines">
      {contract.lines.map((line) => (
        <li key={line.name} className="flex justify-between gap-4">
          <span className="min-w-0 truncate">{line.name}</span>
          <span className="tabular-nums text-ink-faint">× {line.quantity}</span>
        </li>
      ))}
    </ul>
  );
}
