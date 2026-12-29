import { FreshnessBadge, type FreshnessStatus } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* FreshnessBadge 陈列页:now 固定,相对时间输出稳定;悬停 ⓘ 看绝对时间与说明。 */

const NOW = new Date("2026-10-17T10:30:00+08:00");

const CASES: { status: FreshnessStatus; label: string; at: string; hint?: string }[] = [
  { status: "live", label: "实时", at: "2026-10-17T10:30:00+08:00" },
  { status: "cached", label: "缓存", at: "2026-10-17T10:25:00+08:00" },
  { status: "stale", label: "过期", at: "2026-10-16T18:00:00+08:00" },
  { status: "partial", label: "部分", at: "2026-10-17T09:30:00+08:00", hint: "部分数据源未返回，结果可能不全。" },
];

export default function FreshnessBadgePage() {
  return (
    <div data-gallery-page="freshness-badge" className="flex flex-col gap-8">
      <Demo title="状态" description="相对时间在屏幕上，绝对时间在说明浮层。实时状态默认不显示时间。">
        <StateGrid columns={4}>
          {CASES.map((item) => (
            <Variant key={item.status} label={item.label}>
              <FreshnessBadge status={item.status} at={item.at} hint={item.hint} now={NOW} testId={`freshness-${item.status}`} />
            </Variant>
          ))}
        </StateGrid>
      </Demo>
      <Demo title="English">
        <StateGrid columns={4}>
          {CASES.map((item) => (
            <Variant key={item.status} label={item.status}>
              <FreshnessBadge status={item.status} at={item.at} now={NOW} locale="en" />
            </Variant>
          ))}
        </StateGrid>
      </Demo>
    </div>
  );
}
