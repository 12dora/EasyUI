import { Button } from "@easy-enterprise/ui";
import { Icon } from "@easy-enterprise/ui/icons";
import { ClientTable, TableCards, type MobileColumn } from "@easy-enterprise/ui/table";

import { Demo, StateGrid, Variant } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * 卡片专用渲染(`cardRender`)陈列:以「最近成交价」列为例。表格里走势按钮在价格左边、
 * 价格 + 成交日期竖排靠右;手机卡片里值一律左对齐,按钮改排到值后面,价格不被图标顶开。
 */

interface PriceRow {
  id: string;
  product: string;
  price: string;
  date: string;
}

const ROWS: readonly PriceRow[] = [
  { id: "p1", product: "标准件 A-2", price: "¥ 1,200.00 / 件", date: "2026-10-13" },
  { id: "p2", product: "配件 B-1", price: "¥ 2,500.00 / 套", date: "2026-09-28" },
];

function TrendButton() {
  return (
    <Button variant="ghost" size="xs" iconOnly aria-label="价格走势">
      <Icon glyph="trendingUp" />
    </Button>
  );
}

/** 价格 + 成交日期竖排,多行靠右用 text-right(不用 flex-col items-end);卡片里由定义表压回左边。 */
function PriceStack({ row }: { row: PriceRow }) {
  return (
    <span className="block text-right">
      <span className="block tabular-nums text-ink">{row.price}</span>
      <span className="block text-caption tabular-nums text-ink-faint">{row.date}</span>
    </span>
  );
}

const COLUMNS: MobileColumn<PriceRow>[] = [
  { title: "产品", dataIndex: "product", key: "product" },
  {
    title: "最近成交价",
    key: "price",
    dataIndex: "price",
    align: "right",
    render: (_value: string, row: PriceRow) => (
      <span className="flex items-center justify-end gap-1.5">
        <TrendButton />
        <PriceStack row={row} />
      </span>
    ),
    cardRender: (_value: string, row: PriceRow) => (
      <span className="flex items-center gap-1.5">
        <PriceStack row={row} />
        <TrendButton />
      </span>
    ),
  },
];

export function CardRenderDemo() {
  return (
    <Demo
      title="卡片专用渲染"
      description="列上的 cardRender 只在手机卡片里替代 render:表格里排在数字左边的图标按钮,卡片里排到值后面。"
      testId="data-table-card-render"
    >
      <StateGrid columns={2}>
        <Variant label="表格(render)">
          <ClientTable<PriceRow>
            testId="prices-table"
            rowKey="id"
            columns={COLUMNS}
            rows={ROWS}
            labels={TABLE_LABELS}
            pagination={false}
            mobile="table"
          />
        </Variant>
        <Variant label="手机卡片(cardRender)">
          <div className="max-w-sm">
            <TableCards<PriceRow>
              testId="prices-cards"
              rowKey="id"
              columns={COLUMNS}
              rows={ROWS}
              labels={TABLE_LABELS}
              pagination={false}
              onFilters={() => undefined}
            />
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}
