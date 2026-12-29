import { Button, Card, CardBody, CardHeader } from "@easy-enterprise/ui";
import { DensityTable, StackedCell, actionsColumn, controlledSearchColumn, moneyColumn, numericColumn, quantityColumn, withEllipsis, type MobileColumn, type RowMotionProp } from "@easy-enterprise/ui/table";
import { useCallback, useMemo, useState, type Key } from "react";

import { Demo, Variant } from "../demo";
import { CONTRACTS, type Contract } from "./data-table-parts";

/*
 * DensityTable 陈列页:薄包 antd Table,行高跟随 TableDensityProvider,根节点 .eui-table,
 * 选中 / 悬停 / 当前行底色对固定列同样生效,宿主不必写 !important。
 * `rowMotion`:进入 / 退出 / 重排 / 状态闪烁与 DataTable 同一形状;展开的明细行随所在行一起退场。
 */

const ROWS = CONTRACTS.slice(0, 6);

const COLUMNS: MobileColumn<Contract>[] = [
  { title: "合同编号", dataIndex: "code", key: "code", width: 140, fixed: "left" },
  { title: "客户", dataIndex: "customer", key: "customer", width: 200 },
  { title: "负责人", dataIndex: "owner", key: "owner", width: 120 },
  { title: "区域", dataIndex: "region", key: "region", width: 120 },
  moneyColumn<Contract>({ title: "金额", key: "amount" }, { pick: (row) => row.amount, currency: "CNY" }),
];

function CurrentRowTable({ testId }: { testId: string }) {
  const [current, setCurrent] = useState<Key>(ROWS[1]!.id);
  const [selected, setSelected] = useState<Key[]>([ROWS[2]!.id]);
  return (
    <DensityTable<Contract>
      testId={testId}
      rowKey="id"
      columns={COLUMNS}
      dataSource={ROWS}
      pagination={false}
      scroll={{ x: 760 }}
      currentRowKey={current}
      rowSelection={{ selectedRowKeys: selected, onChange: setSelected }}
      onRow={(row) => ({ onClick: () => setCurrent(row.id) })}
    />
  );
}

const ROW_MOTION: RowMotionProp<Contract> = { flash: (row) => row.amount };

/** 行动画:「调价」让金额变了的行闪一次;「移出」原位淡出,展开的明细行一起淡出;「恢复」后新行淡入。 */
function RowMotionTable({ testId }: { testId: string }) {
  const [rows, setRows] = useState<readonly Contract[]>(ROWS);
  const reprice = (id: string) => setRows((current) => current.map((row) => (row.id === id ? { ...row, amount: row.amount + 1000 } : row)));
  const remove = (id: string) => setRows((current) => current.filter((row) => row.id !== id));
  const columns: MobileColumn<Contract>[] = [
    ...COLUMNS.slice(0, 2),
    COLUMNS[4]!,
    actionsColumn<Contract>(
      { title: "操作" },
      {
        width: 132,
        items: (row) => [
          { key: "reprice", label: "调价", testId: `${testId}-reprice-${row.id}`, onSelect: () => reprice(row.id) },
          { key: "remove", label: "移出", danger: true, testId: `${testId}-remove-${row.id}`, onSelect: () => remove(row.id) },
        ],
      },
    ),
  ];
  return (
    <div className="flex flex-col gap-2">
      <DensityTable<Contract>
        testId={testId}
        rowKey="id"
        columns={columns}
        dataSource={rows as Contract[]}
        pagination={false}
        rowMotion={ROW_MOTION}
        expandable={{ expandedRowRender: (row) => `${row.owner} · ${row.region}`, defaultExpandedRowKeys: [ROWS[0]!.id] }}
      />
      <div>
        <Button variant="outline" size="sm" testId={`${testId}-reset`} onClick={() => setRows(ROWS)}>
          恢复全部
        </Button>
      </div>
    </div>
  );
}

/** 一千行、不分页:`virtual={{ height }}` 固定表体高度,只渲染视口里的行。 */
const MANY_ROWS: Contract[] = Array.from({ length: 1000 }, (_, index) => {
  const base = CONTRACTS[index % CONTRACTS.length]!;
  return { ...base, id: `v-${index}`, code: `${base.code}-${Math.floor(index / CONTRACTS.length)}` };
});

function VirtualTable({ testId }: { testId: string }) {
  return <DensityTable<Contract> testId={testId} rowKey="id" columns={COLUMNS} dataSource={MANY_ROWS} pagination={false} virtual={{ height: 320 }} />;
}

interface Receipt {
  id: string;
  customer: string;
  caption: string;
  product: string;
  qty: number;
  amount: number;
  days: number;
}

const RECEIPTS: Receipt[] = [
  { id: "r1", customer: "示例制造", caption: "散装 · 抽检差异 −0.1% · 复核中 12 天 · FH-202601-0006", product: "工业标准件 PA-10（标准包装）", qty: 10000.00, amount: 100000.00, days: 12 },
  { id: "r2", customer: "示例精工", caption: "散装 · 抽检差异 −0.2% · 复核中 15 天 · FH-202601-0009", product: "工业标准件 PA-10（标准包装）", qty: 8000.00, amount: 80000.00, days: 15 },
  { id: "r3", customer: "示例机电", caption: "托盘 · 抽检差异 −0.1% · 复核中 8 天 · FH-202601-0001", product: "通用连接件 B-20", qty: 5000.00, amount: 60000.00, days: 8 },
];

const RECEIPT_COLUMNS: MobileColumn<Receipt>[] = [
  {
    key: "customer",
    title: "客户",
    width: 160,
    render: (_: unknown, row: Receipt) => <StackedCell primary={row.customer} secondary={row.caption} />,
  },
  withEllipsis<Receipt>({ key: "product", title: "产品", render: (_: unknown, row: Receipt) => row.product }, 140, { lines: 2 }),
  quantityColumn<Receipt>({ key: "qty", title: "数量" }, { pick: (row) => row.qty, decimals: 2, unit: "kg" }),
  moneyColumn<Receipt>({ key: "amount", title: "金额" }, { pick: (row) => row.amount, currency: "CNY" }),
  numericColumn<Receipt>({ key: "days", title: "天数" }, { pick: (row) => row.days, decimals: 0 }),
];

/** 半幅栏里的宽表:缺省横向滚动;客户列两行,长说明不撑宽列,悬停看全文。 */
function NarrowTable({ testId }: { testId: string }) {
  return <DensityTable<Receipt> testId={testId} rowKey="id" columns={RECEIPT_COLUMNS} dataSource={RECEIPTS} pagination={false} />;
}

/** 待开票半幅栏:5 列 + 右固定操作列(实测宽);放不下时横向滚动,滚到最右「天数」完整露出、不被操作列盖住。 */
function PinnedActionsTable({ testId }: { testId: string }) {
  const columns = useMemo<MobileColumn<Receipt>[]>(
    () => [...RECEIPT_COLUMNS, actionsColumn<Receipt>({ title: "操作" }, { width: 96, items: () => [{ key: "invoice", label: "登记发票" }] })],
    [],
  );
  return <DensityTable<Receipt> testId={testId} rowKey="id" columns={columns} dataSource={RECEIPTS} pagination={false} />;
}

/** 行定位:表格自己带纵向滚动区(`scroll.y`),`highlightRowKey` 把第 29 行滚到中间并闪一下底色。 */
const LOCATE_ROWS = MANY_ROWS.slice(0, 40);
const LOCATE_TARGET = LOCATE_ROWS[28]!.id;

function LocateRowTable({ testId }: { testId: string }) {
  const [target, setTarget] = useState<Key | undefined>();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Button variant="outline" size="sm" testId={`${testId}-locate`} onClick={() => setTarget(LOCATE_TARGET)}>
          定位到第 29 行
        </Button>
        <Button variant="ghost" size="sm" testId={`${testId}-clear`} onClick={() => setTarget(undefined)}>
          清除定位
        </Button>
      </div>
      <DensityTable<Contract> testId={testId} rowKey="id" columns={COLUMNS} dataSource={LOCATE_ROWS} pagination={false} scroll={{ x: 760, y: 240 }} highlightRowKey={target} />
    </div>
  );
}

const SERVER_PAGE_SIZE = 5;

/**
 * 服务端分页 + 表头检索,不要 TableQuery:`controlledSearchColumn` 的值在宿主状态里,提交经 `onSearch` 回来,
 * 宿主回到第一页再「取数」(这里用内存切片模拟接口)。嵌套 / 弹层里的表固定 `density="compact"`(UI-RULES §14)。
 */
function ServerSearchTable({ testId }: { testId: string }) {
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const onSearch = useCallback((value: string) => {
    setKeyword(value);
    setPage(1);
  }, []);
  const matched = useMemo(() => MANY_ROWS.filter((row) => !keyword || row.customer.includes(keyword) || row.code.includes(keyword)), [keyword]);
  const rows = matched.slice((page - 1) * SERVER_PAGE_SIZE, page * SERVER_PAGE_SIZE);
  const columns = useMemo<MobileColumn<Contract>[]>(
    () => [
      controlledSearchColumn<Contract>(COLUMNS[1]!, { param: "q", value: keyword, onSearch, placeholder: "客户 / 合同编号", testId: `${testId}-q` }),
      // 合同编号不再是首列:去掉它的左固定(固定列只能从首列起连续排)。
      { ...COLUMNS[0]!, fixed: undefined },
      COLUMNS[4]!,
    ],
    [keyword, onSearch, testId],
  );
  return (
    <DensityTable<Contract>
      testId={testId}
      rowKey="id"
      density="compact"
      columns={columns}
      dataSource={rows}
      pagination={{ current: page, pageSize: SERVER_PAGE_SIZE, total: matched.length, onChange: setPage, showSizeChanger: false }}
    />
  );
}

export default function DensityTablePage() {
  return (
    <div data-gallery-page="density-table" className="flex flex-col gap-8">
      <Demo
        title="密度表格"
        description="DensityTable:行高跟随行高偏好;点击行设为当前行(下钻 / 正在查看),勾选是另一回事,两者同在一行时选中优先。横向滚动时固定列底色跟随行状态。"
        testId="density-table"
      >
        <>
          <Variant label="当前行 + 勾选 + 固定列">
            <Card flush>
              <CardHeader title="合同" count={ROWS.length} />
              <CardBody flush>
                <CurrentRowTable testId="density-table-contracts" />
              </CardBody>
            </Card>
          </Variant>
        </>
      </Demo>
      <Demo
        title="窄容器"
        description="缺省 scroll.x = max-content:放在半幅栏 / 卡片 / 滑窗里放不下时横向滚动(两侧渐隐),列不被挤成一两个字一行。StackedCell:客户名 + 次行,次行不参与列宽,单行省略、悬停看全文。"
        testId="density-table-narrow"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card flush>
            <CardHeader title="收货核对中" count={RECEIPTS.length} />
            <CardBody flush>
              <NarrowTable testId="density-table-narrow-list" />
            </CardBody>
          </Card>
        </div>
      </Demo>
      <Demo
        title="右固定操作列"
        description="列宽(含实测的操作列)放得下就不滚动;放不下横向滚动,滚到最右时最后一列数据完全让开右固定的操作列(与 DataTable / ClientTable 同一套防遮挡)。"
        testId="density-table-pinned"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card flush>
            <CardHeader title="待开票" count={RECEIPTS.length} />
            <CardBody flush>
              <PinnedActionsTable testId="density-table-pinned-list" />
            </CardBody>
          </Card>
        </div>
      </Demo>
      <Demo
        title="行动画"
        description="rowMotion:新行淡入、移出的行原位淡出(展开的明细行一起)、其余行平移补位、flash 状态签名变了的行闪一次;首屏与整页替换不播,跟随动效档位。"
        testId="density-table-row-motion"
      >
        <Card flush>
          <CardBody flush>
            <RowMotionTable testId="density-table-motion" />
          </CardBody>
        </Card>
      </Demo>
      <Demo
        title="服务端检索"
        description="controlledSearchColumn:表头同一个检索漏斗,值由宿主持有、提交经 onSearch 交回宿主去服务端取数(不要 TableQuery);density 固定 compact 档,弹层 / 嵌套表用。"
        testId="density-table-server-search"
      >
        <Card flush>
          <CardBody flush>
            <ServerSearchTable testId="density-table-server" />
          </CardBody>
        </Card>
      </Demo>
      <Demo
        title="行定位"
        description="highlightRowKey:从详情页逐条浏览回到列表时,把刚看过的那一行滚进视野并闪一下底色(表格自己的滚动区、树形子行、手机卡片同样适用);减少动态时直接跳到该行并保持底色。清除定位后再点可重新定位。"
        testId="density-table-locate"
      >
        <Card flush>
          <CardHeader title="合同" count={LOCATE_ROWS.length} />
          <CardBody flush>
            <LocateRowTable testId="density-table-locate-list" />
          </CardBody>
        </Card>
      </Demo>
      <Demo
        title="虚拟滚动"
        description="virtual:与 ClientTable 同一套。{ height } 固定表体高度,true 填满父容器;不分页且超过 200 行时自动打开。"
        testId="density-table-virtual"
      >
        <Card flush>
          <CardHeader title="合同" count={MANY_ROWS.length} />
          <CardBody flush>
            <VirtualTable testId="density-table-virtual-list" />
          </CardBody>
        </Card>
      </Demo>
    </div>
  );
}
