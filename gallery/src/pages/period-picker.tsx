import { FilterBar, formatPeriodToken, type PeriodGranularity, type PeriodValue } from "@easy-enterprise/ui";
import { PeriodPicker } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 期间选择器:年 / 季 / 月 / 周 / 区间一个控件。 */

const MONTH: PeriodValue = { granularity: "month", from: "2026-10-01", to: "2026-10-31" };

function LivePeriod({ initial, granularities, allowClear, max }: { initial: PeriodValue | null; granularities?: readonly PeriodGranularity[]; allowClear?: boolean; max?: string }) {
  const [value, setValue] = useState<PeriodValue | null>(initial);
  return (
    <div className="flex flex-col gap-2">
      <PeriodPicker value={value} onChange={setValue} granularities={granularities} allowClear={allowClear} max={max} />
      <span className="text-caption text-ink-faint">{value ? `${formatPeriodToken(value)}(${value.from} ~ ${value.to})` : "未选择"}</span>
    </div>
  );
}

export default function PeriodPickerPage() {
  return (
    <div data-gallery-page="period-picker" className="flex flex-col gap-8">
      <Demo
        title="期间选择器 PeriodPicker"
        description="统计周期筛选:前面切粒度,后面是对应的日期面板;值是闭区间日期,URL 用 formatPeriodToken / parsePeriodToken。换粒度沿用当前期间里最近的一天。"
      >
        <StateGrid columns={2}>
          <Variant label="年 / 季 / 月 / 周(缺省)">
            <LivePeriod initial={MONTH} />
          </Variant>
          <Variant label="含日期区间、可清空、上限 2026-11-02">
            <LivePeriod initial={null} granularities={["month", "week", "range"]} allowClear max="2026-11-02" />
          </Variant>
          <Variant label="单一粒度(不显示切换)">
            <LivePeriod initial={MONTH} granularities={["month"]} />
          </Variant>
          <Variant label="筛选行里(随 FilterBar 变 sm)">
            <FilterBar>
              <LivePeriod initial={MONTH} granularities={["quarter", "month"]} />
            </FilterBar>
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
