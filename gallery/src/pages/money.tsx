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
      <Demo title="基础" description="默认两位小数、千分位;负数使用真正的减号。">
        <StateGrid columns={4}>
          <Variant label="默认">
            <Money value={1286400} />
          </Variant>
          <Variant label="currency=CNY">
            <Money value={1286400} currency="CNY" />
          </Variant>
          <Variant label="currency=USD">
            <Money value={49600.5} currency="USD" />
          </Variant>
          <Variant label="compact(悬停看完整金额)">
            <span className="flex flex-wrap gap-4">
              <Money value={1286400} compact />
              <Money value={358000000} currency="CNY" compact />
            </span>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="单价" description="unit 弱化色紧跟金额;decimals 可按币种决定位数。">
        <StateGrid columns={4}>
          <Variant label="unit=/kg">
            <Money value={12.5} currency="CNY" unit="/kg" />
          </Variant>
          <Variant label="decimals=函数(外币 4 位)">
            <Money value={1.23456} currency="USD" unit="/kg" decimals={(currency) => (currency === "CNY" ? 2 : 4)} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="零值与符号">
        <StateGrid columns={4}>
          <Variant label="默认 0">
            <Money value={0} />
          </Variant>
          <Variant label="zero=fallback">
            <Money value={0} zero="fallback" />
          </Variant>
          <Variant label="sign=always">
            <span className="flex flex-wrap gap-4">
              <Money value={12300} sign="always" />
              <Money value={-8000} sign="always" />
            </span>
          </Variant>
          <Variant label="无法解析">
            <span className="flex flex-wrap gap-4">
              <Money value="abc" />
              <Money value={null} fallback="未填写" />
            </span>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="汇率说明">
        <StateGrid columns={2}>
          <Variant label="fxNotePlacement=inline">
            <Money value={352000} currency="CNY" fxNote="按 7.10 折算" />
          </Variant>
          <Variant label="fxNotePlacement=below">
            <Money value={352000} currency="CNY" fxNote="按 7.10 折算" fxNotePlacement="below" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="万 / 亿换算(primary & readable)" description="primary=exact 主文精确、次要提示;primary=readable 主文万/亿(无≈)、次要精确值;inline 同基线放不下再换行。">
        <StateGrid columns={4}>
          <Variant label="exact · below">
            <Money value={123456789.5} currency="CNY" readable="below" />
          </Variant>
          <Variant label="readable · below">
            <Money value={123456789.5} currency="CNY" primary="readable" readable="below" />
          </Variant>
          <Variant label="readable · inline">
            <Money value={123456789.5} currency="CNY" primary="readable" readable="inline" />
          </Variant>
          <Variant label="readable · title(悬停看精确值)">
            <Money value={-12500000} currency="CNY" primary="readable" readable="title" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="数值列" description="右对齐;带汇率说明的行把说明放在金额下方,金额仍与上下行对齐。">
        <AlignedColumn />
      </Demo>
    </div>
  );
}
