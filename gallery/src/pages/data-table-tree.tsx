import {
  ClientTable,
  DataTable,
  useLocalTableQuery,
  type MobileColumn,
  type Page,
  type TableQueryConfig,
} from "@easy-enterprise/ui/table";
import { useCallback, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * 树形表陈列:集团 → 子公司 → 门店三级,名称故意写长,看折行后的每一行是否与第一行共用一条左边线
 * (叶子行、父行、各级缩进都一样);整张表没有可展开的行时,名称应当齐左、不留箭头空槽。
 * 「展开列」变体对照混合数据:少数分组行(展开时懒加载子行)+ 大量独立行,箭头单独一列,名称全部齐左。
 * 展开 / 收起动效由表格内置驱动(直接传 expandable,无需额外钩子)。
 */

interface Account {
  id: string;
  name: string;
  owner: string;
  region: string;
  children?: Account[];
}

const TREE: Account[] = [
  {
    id: "g1",
    name: "华东精工集团有限公司(含苏州、无锡、常州三家制造子公司及配套物流公司)",
    owner: "王小明",
    region: "华东",
    children: [
      {
        id: "g1-s1",
        name: "华东精工(苏州)精密制造有限公司 —— 汽车零部件与工业自动化设备事业部",
        owner: "张三",
        region: "华东",
        children: [
          { id: "g1-s1-a", name: "苏州工业园区一号厂区(冲压、焊装与总装三条产线)", owner: "李娜", region: "华东" },
          { id: "g1-s1-b", name: "苏州相城仓储中心", owner: "李娜", region: "华东" },
        ],
      },
      { id: "g1-s2", name: "华东精工(无锡)销售服务有限公司", owner: "赵磊", region: "华东" },
    ],
  },
  { id: "c1", name: "星河物流股份有限公司(独立客户,无下属单位;名称较长用来观察叶子行折行)", owner: "陈静", region: "华南" },
  { id: "g2", name: "远航贸易集团", owner: "王小明", region: "华北", children: [] },
  { id: "c2", name: "青松医疗", owner: "张三", region: "西南" },
];

const FLAT: Account[] = TREE.map(({ id, name, owner, region }) => ({ id, name, owner, region }));

const DETAIL_ROWS: Account[] = [
  { id: "d1", name: "华东精工集团", owner: "王小明", region: "华东" },
  { id: "d2", name: "星河物流", owner: "陈静", region: "华南" },
  { id: "d3", name: "青松医疗", owner: "张三", region: "西南" },
];

const COLUMNS: MobileColumn<Account>[] = [
  { title: "客户名称", dataIndex: "name", key: "name", width: 320 },
  { title: "负责人", dataIndex: "owner", key: "owner", width: 96 },
  { title: "区域", dataIndex: "region", key: "region", width: 80 },
];

/** 受控展开:宿主常见写法(懒加载子行时在 onExpand 里取数)。 */
function useExpanded(initial: string[]) {
  const [keys, setKeys] = useState<readonly string[]>(initial);
  return {
    expandedRowKeys: [...keys],
    onExpand: (open: boolean, row: Account) => setKeys((current) => (open ? [...current, row.id] : current.filter((key) => key !== row.id))),
  };
}

function TreeTable({ testId, rows }: { testId: string; rows: Account[] }) {
  const expandable = useExpanded(["g1", "g1-s1"]);
  return <ClientTable<Account> testId={testId} rowKey="id" columns={COLUMNS} rows={rows} labels={TABLE_LABELS} expandable={expandable} pagination={false} />;
}

/** 混合数据:分组行先给 `children: []`,展开时再取子行;独立行没有 children。 */
const MIXED: Account[] = [
  { id: "m-g1", name: "华东精工集团(分组)", owner: "王小明", region: "华东", children: [] },
  { id: "m-c1", name: "星河物流股份有限公司", owner: "陈静", region: "华南" },
  { id: "m-c2", name: "青松医疗器械有限公司", owner: "张三", region: "西南" },
  { id: "m-g2", name: "远航贸易集团(分组)", owner: "赵磊", region: "华北", children: [] },
  { id: "m-c3", name: "北辰软件科技有限公司(独立客户,名称较长用来观察折行后是否仍与其他行齐左)", owner: "李娜", region: "华北" },
  { id: "m-c4", name: "南湖食品有限公司", owner: "王小明", region: "华中" },
];

const MIXED_CHILDREN: Record<string, Account[]> = {
  "m-g1": [
    { id: "m-g1-a", name: "华东精工(苏州)精密制造有限公司", owner: "张三", region: "华东" },
    { id: "m-g1-b", name: "华东精工(无锡)销售服务有限公司", owner: "赵磊", region: "华东" },
  ],
  "m-g2": [{ id: "m-g2-a", name: "远航贸易(天津)有限公司", owner: "陈静", region: "华北" }],
};

/** 懒加载:展开分组时把子行写回(真实宿主在这里请求接口)。 */
function useLazyGroups() {
  const [rows, setRows] = useState<Account[]>(MIXED);
  const [keys, setKeys] = useState<readonly string[]>([]);
  const onExpand = useCallback((open: boolean, row: Account) => {
    setKeys((current) => (open ? [...current, row.id] : current.filter((key) => key !== row.id)));
    const loaded = MIXED_CHILDREN[row.id];
    if (!open || !loaded) return;
    setRows((current) => current.map((item) => (item.id === row.id && item.children?.length === 0 ? { ...item, children: loaded } : item)));
  }, []);
  return { rows, expandable: { expandedRowKeys: [...keys], onExpand } };
}

function ExpandColumnTable({ placement }: { placement: "inline" | "column" }) {
  const { rows, expandable } = useLazyGroups();
  return (
    <ClientTable<Account>
      testId={`accounts-mixed-${placement}`}
      rowKey="id"
      columns={COLUMNS}
      rows={rows}
      labels={TABLE_LABELS}
      expandable={expandable}
      expandPlacement={placement}
      pagination={false}
    />
  );
}

// 本地查询配置必须是模块常量,列定义与查询状态才不会每次重建。
const TREE_QUERY: TableQueryConfig = { keys: [] };
const TREE_PAGE: Page<Account> = { items: TREE, page: 1, pageSize: 20, total: TREE.length };

/** 树形表直接传 `expandable`:内置展开 / 收起动效与整行点击。 */
function UncontrolledTreeTable() {
  const table = useLocalTableQuery(TREE_QUERY);
  return (
    <DataTable<Account>
      testId="accounts-animated"
      rowKey="id"
      columns={COLUMNS}
      page={TREE_PAGE}
      query={table}
      labels={TABLE_LABELS}
      expandable={{ rowExpandable: (row) => Boolean(row.children && row.children.length > 0) }}
      expandToggleLabel={(row, open) => `${open ? "收起" : "展开"} ${row.name}`}
      pagination={{ hideOnSinglePage: true }}
    />
  );
}

/** 明细行(`expandedRowRender`):直接传 `expandable`,箭头画进首个数据格,展开 / 收起平滑过渡。 */
function DetailExpandTable() {
  return (
    <ClientTable<Account>
      testId="accounts-detail"
      rowKey="id"
      columns={COLUMNS}
      rows={DETAIL_ROWS}
      labels={TABLE_LABELS}
      expandable={{
        expandedRowRender: (row) => <span className="text-body">{`负责人 ${row.owner} · 区域 ${row.region}`}</span>,
      }}
      expandToggleLabel={(row, open) => `${open ? "收起详情" : "展开详情"} ${row.name}`}
      pagination={false}
    />
  );
}

export function TreeTableDemo() {
  return (
    <Demo
      title="树形行"
      description="首列名称折行后各行共用一条左边线;叶子行留等宽占位与父行对齐;整张表没有可展开的行时名称齐左。分组行与独立行混排时用展开列:箭头单独一列,名称齐左,子行按层级缩进。展开 / 收起由表格内置平滑过渡,无需额外钩子。"
      testId="data-table-tree"
    >
      <StateGrid columns={2}>
        <Variant label="三级树形 · 长名称">
          <TreeTable testId="accounts-tree" rows={TREE} />
        </Variant>
        <Variant label="没有可展开的行">
          <TreeTable testId="accounts-flat" rows={FLAT} />
        </Variant>
        <Variant label="窄屏表格形态(手机 table 模式)" className="max-w-sm">
          <TreeTable testId="accounts-tree-narrow" rows={TREE} />
        </Variant>
        <Variant label="非受控树形(内置展开动效 + 整行点击)">
          <UncontrolledTreeTable />
        </Variant>
        <Variant label="明细行(expandedRowRender,内置展开动效)">
          <DetailExpandTable />
        </Variant>
        <Variant label="展开列(分组懒加载 + 独立行)">
          <ExpandColumnTable placement="column" />
        </Variant>
        <Variant label="同一份数据 · 默认 inline(对照)">
          <ExpandColumnTable placement="inline" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}
