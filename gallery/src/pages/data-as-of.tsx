import { DataAsOf, type DataAsOfLabels } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* DataAsOf 陈列页:now 固定,今天 / 往日 / 跨年 / 月结口径输出稳定。 */

const NOW = new Date("2026-10-17T10:30:00+08:00");
const LABELS: DataAsOfLabels = {
  at: (time) => `数据截至 ${time}`,
  closedThrough: (month) => `已月结至 ${month} 月`,
};

const CASES = [
  { label: "今天", at: "2026-10-17T10:30:00+08:00" },
  { label: "往日", at: "2026-10-14T18:00:00+08:00" },
  { label: "跨年", at: "2025-12-31T23:59:00+08:00" },
] as const;

export default function DataAsOfPage() {
  return (
    <div data-gallery-page="data-as-of" className="flex flex-col gap-8">
      <Demo title="时间口径" description="悬停可看完整时间。">
        <StateGrid columns={4}>
          {CASES.map((item) => (
            <Variant key={item.label} label={item.label}>
              <DataAsOf at={item.at} labels={LABELS} now={NOW} />
            </Variant>
          ))}
          <Variant label="含月结">
            <DataAsOf at="2026-10-17T10:30:00+08:00" closedThrough="2026-09" labels={LABELS} now={NOW} testId="data-as-of-closed" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
