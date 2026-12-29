import { Button, formatNumber } from "@easy-enterprise/ui";
import { CHART_TOKENS } from "@easy-enterprise/ui/chart-theme";
import { CompositionBar, CountSegmentBar, type CompositionSegment, type CountSegment } from "@easy-enterprise/ui/charts";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 构成条 / 互斥计数条陈列页:颜色取 CHART_TOKENS.series。 */

/* 分段不传 color 时按位置取 CHART_TOKENS.series。 */
const PARTS_A: CompositionSegment[] = [
  { key: "base", value: 6200, label: "基础" },
  { key: "bonus", value: 2400, label: "奖励" },
  { key: "extra", value: 0, label: "补贴" },
  { key: "other", value: 900, label: "其他" },
];
const PARTS_B: CompositionSegment[] = PARTS_A.map((s, i) => ({ ...s, value: [3100, 3900, 1500, 600][i] ?? 0 }));

function Legend({ segments }: { segments: readonly CompositionSegment[] }) {
  return (
    <ul className="grid grid-cols-4 gap-2 text-caption text-ink-soft">
      {segments.map((s) => (
        <li key={s.key} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-[2px]" style={{ backgroundColor: s.color }} />
          {s.label}
          <span className="tabular-nums text-ink">{formatNumber(s.value)}</span>
        </li>
      ))}
    </ul>
  );
}

function RefreshingComposition() {
  const [alt, setAlt] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <CompositionBar segments={alt ? PARTS_B : PARTS_A} legend={(all) => <Legend segments={all} />} testId="composition-default" />
      <div>
        <Button size="sm" onClick={() => setAlt((v) => !v)}>
          刷新数据
        </Button>
      </div>
    </div>
  );
}

// 状态计数:有好坏含义的段用语义色(完成 / 失败),无好坏的过程态用分类色。
const JOBS: CountSegment[] = [
  { key: "queued", value: 4, color: CHART_TOKENS.series[1], label: "排队" },
  { key: "running", value: 2, color: CHART_TOKENS.series[0], label: "运行中" },
  { key: "failed", value: 0, color: CHART_TOKENS.semantic.danger, label: "失败" },
  { key: "done", value: 37, color: CHART_TOKENS.semantic.success, label: "完成" },
];
const ZERO_PARTS = PARTS_A.map((s) => ({ ...s, value: 0 }));

export default function CompositionBarsPage() {
  return (
    <div data-gallery-page="composition-bars" className="flex flex-col gap-8">
      <Demo title="构成条" description="展示各部分占比，点击刷新查看变化。">
        <RefreshingComposition />
      </Demo>
      <Demo title="尺寸">
        <StateGrid columns={3}>
          {([
            { value: "xs", label: "超小" },
            { value: "sm", label: "小号" },
            { value: "md", label: "中号" },
          ] as const).map(({ value: size, label }) => (
            <Variant key={size} label={label}>
              <div className="flex flex-col gap-3">
                <CompositionBar size={size} segments={PARTS_A} testId={`composition-size-${size}`} />
                <CountSegmentBar size={size} segments={JOBS} legend={false} testId={`count-segment-size-${size}`} />
              </div>
            </Variant>
          ))}
        </StateGrid>
      </Demo>
      <Demo title="无动效与全零">
        <StateGrid columns={3}>
          <Variant label="关闭动效">
            <CompositionBar segments={PARTS_A} motion="none" legend testId="composition-motion-none" />
          </Variant>
          <Variant label="构成条全零">
            <CompositionBar segments={ZERO_PARTS} legend testId="composition-empty" />
          </Variant>
          <Variant label="手机宽度">
            <div className="w-full max-w-xs">
              <CompositionBar segments={PARTS_A} legend size="sm" testId="composition-phone" />
            </div>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="状态计数条" description="按各状态数量显示占比。">
        <StateGrid columns={3}>
          <Variant label="有计数">
            <CountSegmentBar segments={JOBS} testId="count-segment-default" />
          </Variant>
          <Variant label="全为零">
            <CountSegmentBar segments={JOBS.map((s) => ({ ...s, value: 0 }))} testId="count-segment-empty" />
          </Variant>
          <Variant label="全零自定义图例">
            <CountSegmentBar
              segments={JOBS.map((s) => ({ ...s, value: 0 }))}
              legend={(all) => <span className="text-caption text-ink-soft">{all.map((s) => `${s.label} ${s.value}`).join(" · ")}</span>}
              testId="count-segment-empty-custom"
            />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
