import { Quantity } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* Quantity 陈列页:数字 + 淡色小字单位;重量按需加吨 / 万吨提示,非重量永远没有。 */

export default function QuantityPage() {
  return (
    <div data-gallery-page="quantity" className="flex flex-col gap-8">
      <Demo title="基础">
        <StateGrid columns={4}>
          <Variant label="吨">
            <Quantity value="12.5" unit="吨" />
          </Variant>
          <Variant label="整数">
            <Quantity value={1200} unit="件" decimals={0} />
          </Variant>
          <Variant label="0">
            <Quantity value={0} unit="吨" />
          </Variant>
          <Variant label="无法解析">
            <Quantity value="abc" unit="吨" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="重量换算" description="千克与吨按需自动显示可读换算提示。">
        <StateGrid columns={4}>
          <Variant label="千克 · 下方">
            <Quantity value={25000} unit="kg" weight="kg" readable="below" decimals={2} />
          </Variant>
          <Variant label="千克 · 悬停">
            <Quantity value={5000000} unit="kg" weight="kg" readable="title" decimals={2} />
          </Variant>
          <Variant label="吨 · 下方">
            <Quantity value={12345} unit="吨" weight="t" readable="below" />
          </Variant>
          <Variant label="无换算提示">
            <span className="flex flex-wrap gap-4">
              <Quantity value={820} unit="kg" weight="kg" readable="below" decimals={2} />
              <Quantity value={1200000} unit="件" decimals={0} readable="below" />
            </span>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="主单位换算" description="以换算后的吨或万吨为主显示。">
        <StateGrid columns={3}>
          <Variant label="下方显示精确值">
            <Quantity value={1250000.5} unit="kg" weight="kg" decimals={2} primary="readable" readable="below" />
          </Variant>
          <Variant label="行内显示精确值">
            <Quantity value={1250000.5} unit="kg" weight="kg" decimals={2} primary="readable" readable="inline" />
          </Variant>
          <Variant label="悬停看精确值">
            <Quantity value={-25000} unit="kg" weight="kg" primary="readable" readable="title" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
