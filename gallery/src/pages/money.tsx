import { Money } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* Money 陈列页:等宽数字、不换行;正负零经 data-sign 暴露,颜色由宿主决定。 */

const ROWS = [
  { name: "华东精工", amount: 1286400, usd: null },
  { name: "Northwind Trading", amount: 352000, usd: "按 7.10 折算" },
  { name: "南方物流", amount: -8000, usd: null },
] as const;

function AlignedColumn() {
  return (
    <div className="max-w-sm overflow-hidden rounded-[var(--radius-surface,0.5rem)] border border-hairline" data-part="money-column-sample">
      <div className="flex justify-between gap-4 border-b border-hairline bg-paper-deep px-3 py-2 text-caption text-ink-faint">
        <span>客户</span>
        <span>应收金额</span>
      </div>
      {ROWS.map((row) => (
        <div key={row.name} className="flex items-start justify-between gap-4 border-b border-hairline px-3 py-2 text-body last:border-b-0">
          <span className="min-w-0 truncate text-ink">{row.name}</span>
          <Money value={row.amount} currency="CNY" fxNote={row.usd ?? undefined} fxNotePlacement="below" className="text-right" />
        </div>
      ))}
    </div>
  );
}

export default function MoneyPage() {
  return (
    <div data-gallery-page="money" className="flex flex-col gap-8">
      <Demo title="基础">
        <StateGrid columns={4}>
          <Variant label="默认">
            <Money value={1286400} />
          </Variant>
          <Variant label="人民币">
            <Money value={1286400} currency="CNY" />
          </Variant>
          <Variant label="美元">
            <Money value={49600.5} currency="USD" />
          </Variant>
          <Variant label="缩写格式">
            <span className="flex flex-wrap gap-4">
              <Money value={1286400} compact />
              <Money value={358000000} currency="CNY" compact />
            </span>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="单价">
        <StateGrid columns={4}>
          <Variant label="带单位">
            <Money value={12.5} currency="CNY" unit="/kg" />
          </Variant>
          <Variant label="按币种设小数">
            <Money value={1.23456} currency="USD" unit="/kg" decimals={(currency) => (currency === "CNY" ? 2 : 4)} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="零值与符号">
        <StateGrid columns={4}>
          <Variant label="默认零值">
            <Money value={0} />
          </Variant>
          <Variant label="零值占位">
            <Money value={0} zero="fallback" />
          </Variant>
          <Variant label="始终带正负号">
            <span className="flex flex-wrap gap-4">
              <Money value={12300} sign="always" />
              <Money value={-8000} sign="always" />
            </span>
          </Variant>
          <Variant label="无效值兜底">
            <span className="flex flex-wrap gap-4">
              <Money value="abc" />
              <Money value={null} fallback="未填写" />
            </span>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="汇率说明">
        <StateGrid columns={2}>
          <Variant label="行内说明">
            <Money value={352000} currency="CNY" fxNote="按 7.10 折算" />
          </Variant>
          <Variant label="下方说明">
            <Money value={352000} currency="CNY" fxNote="按 7.10 折算" fxNotePlacement="below" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="万亿换算" description="大额数字换算为万、亿，悬停查看原值。">
        <StateGrid columns={4}>
          <Variant label="精确为主 · 下方">
            <Money value={123456789.5} currency="CNY" readable="below" />
          </Variant>
          <Variant label="缩写为主 · 下方">
            <Money value={123456789.5} currency="CNY" primary="readable" readable="below" />
          </Variant>
          <Variant label="缩写为主 · 行内">
            <Money value={123456789.5} currency="CNY" primary="readable" readable="inline" />
          </Variant>
          <Variant label="缩写为主 · 悬停">
            <Money value={-12500000} currency="CNY" primary="readable" readable="title" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="数值列" description="金额右对齐，便于上下比较。">
        <AlignedColumn />
      </Demo>
    </div>
  );
}
