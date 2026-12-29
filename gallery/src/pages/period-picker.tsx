import { FilterBar, type PeriodGranularity, type PeriodValue } from "@easy-enterprise/ui";
import { PeriodPicker } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 期间选择器:年 / 季 / 月 / 周 / 区间一个控件。 */

const MONTH: PeriodValue = { granularity: "month", from: "2026-10-01", to: "2026-10-31" };

function LivePeriod({ initial, granularities, allowClear, max }: { initial: PeriodValue | null; granularities?: readonly PeriodGranularity[]; allowClear?: boolean; max?: string }) {
  const [value, setValue] = useState<PeriodValue | null>(initial);
  return <PeriodPicker value={value} onChange={setValue} granularities={granularities} allowClear={allowClear} max={max} />;
}

export default function PeriodPickerPage() {
  return (
    <div data-gallery-page="period-picker" className="flex flex-col gap-8">
      <Demo title="期间选择" description="先切换统计粒度，再选择对应日期范围。">
        <StateGrid columns={2}>
          <Variant label="默认粒度">
            <LivePeriod initial={MONTH} />
          </Variant>
          <Variant label="区间与上限">
            <LivePeriod initial={null} granularities={["month", "week", "range"]} allowClear max="2026-11-02" />
          </Variant>
          <Variant label="单一粒度">
            <LivePeriod initial={MONTH} granularities={["month"]} />
          </Variant>
          <Variant label="筛选栏内">
            <FilterBar>
              <LivePeriod initial={MONTH} granularities={["quarter", "month"]} />
            </FilterBar>
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
