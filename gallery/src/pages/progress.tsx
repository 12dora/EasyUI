import { Button, MetricValue, ProgressBar, StackBar } from "@easy-enterprise/ui";
import { useEffect, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* ProgressBar / StackBar / MetricValue 陈列页:单值、色调、阈值线、堆叠分段;首次出现从左向右生长。MetricValue = 指标数字 + 细条 + 样本。 */

const STACKS: ReadonlyArray<readonly [number, number, number]> = [
  [80, 30, 18],
  [40, 60, 28],
  [100, 10, 18],
];

/* 首次生长之后数值变化:各段按 state 档补间 transform(scaleX),布局立即到位。 */
function LiveDemo() {
  const [percent, setPercent] = useState(20);
  const [stack, setStack] = useState(0);
  const [done, pending, stop] = STACKS[stack] ?? STACKS[0] ?? [0, 0, 0];
  return (
    <Demo title="动态更新">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setPercent((value) => (value >= 100 ? 10 : Math.min(100, value + 30)))} testId="progress-live-step">
            推进
          </Button>
          <Button size="sm" variant="outline" onClick={() => setPercent(0)}>
            重置
          </Button>
          <Button size="sm" variant="outline" onClick={() => setStack((index) => (index + 1) % STACKS.length)} testId="progress-live-stack-step">
            切换堆叠
          </Button>
        </div>
        <ProgressBar value={percent} label="导入进度" valueLabel={({ percent: p }) => `${Math.round(p)}%`} completeTone="success" testId="progress-live" />
        <StackBar
          label="订单状态"
          valueLabel="128 单"
          max={128}
          segments={[
            { key: "done", value: done, tone: "success", label: `已发货 ${done}` },
            { key: "pending", value: pending, tone: "warning", label: `待审批 ${pending}` },
            { key: "stop", value: stop, tone: "danger", label: `已取消 ${stop}` },
          ]}
          testId="progress-live-stack"
        />
      </div>
    </Demo>
  );
}

/* 模拟 1 s 一次的轮询:点「开始」后每秒推进 7–19 个百分点,到头后回 0 重来;默认静止(截图稳定)。 */
function usePolledPercent(running: boolean): number {
  const [percent, setPercent] = useState(35);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setPercent((value) => (value >= 100 ? 0 : Math.min(100, value + 7 + ((value * 7) % 13)))), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  return percent;
}

/* 流式补间 + 进行中柔光 + 百分比:同一份 1 s 轮询数据,左边 state 档(每次到达会「跳」一下),右边 stream(连续前进)。 */
function StreamDemo() {
  const [running, setRunning] = useState(false);
  const percent = usePolledPercent(running);
  return (
    <Demo title="流式进度" description="对比普通更新与流式平滑推进效果。">
      <div className="mb-4">
        <Button size="sm" variant="outline" onClick={() => setRunning((on) => !on)} testId="progress-tween-toggle">
          {running ? "暂停更新" : "开始更新"}
        </Button>
      </div>
      <StateGrid columns={2}>
        <Variant label="普通更新">
          <ProgressBar value={percent} size="md" label="传入文件" showPercent active completeTone="success" testId="progress-tween-state" />
        </Variant>
        <Variant label="流式平滑">
          <ProgressBar value={percent} size="md" label="传入文件" showPercent active tween="stream" completeTone="success" testId="progress-tween-stream" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function IndeterminateDemo() {
  return (
    <Demo title="不确定态">
      <StateGrid columns={2}>
        <Variant label="常规不确定">
          <ProgressBar indeterminate size="md" aria-label="扫描中" label="安全扫描" testId="progress-indeterminate" />
        </Variant>
        <Variant label="超小不确定">
          <ProgressBar indeterminate size="xs" aria-label="排队中" />
        </Variant>
        <Variant label="部分已知">
          <ProgressBar indeterminate value={75} size="md" label="正在连接" valueLabel="3 / 4" testId="progress-indeterminate-partial" />
        </Variant>
        <Variant label="进行中光效">
          <ProgressBar value={40} size="md" label="导入中" showPercent active testId="progress-active" />
        </Variant>
        <Variant label="显示百分比">
          <ProgressBar value={99.9} size="md" label="归档校验" showPercent />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function ProgressPage() {
  return (
    <div data-gallery-page="progress" className="flex flex-col gap-8">
      <Demo title="基础进度">
        <ProgressBar value={68} label="本月回款" valueLabel={({ percent }) => `${Math.round(percent)}%`} testId="progress-single" />
      </Demo>
      <Demo title="色调与尺寸">
        <StateGrid columns={2}>
          <Variant label="成功">
            <ProgressBar value={100} tone="success" label="已完成" valueLabel="100%" />
          </Variant>
          <Variant label="警告">
            <ProgressBar value={85} tone="warning" label="预算使用" valueLabel="85%" />
          </Variant>
          <Variant label="危险">
            <ProgressBar value={112} max={100} tone="danger" label="超支" valueLabel="112%" />
          </Variant>
          <Variant label="大号">
            <ProgressBar value={40} size="lg" aria-label="导出进度" />
          </Variant>
          <Variant label="中号">
            <ProgressBar value={40} size="md" aria-label="采集进度" />
          </Variant>
          <Variant label="小号">
            <ProgressBar value={40} size="sm" aria-label="上传进度" />
          </Variant>
          <Variant label="超小号">
            <ProgressBar value={62} size="xs" aria-label="回款进度" />
          </Variant>
          <Variant label="满值变绿">
            <ProgressBar value={8} max={8} completeTone="success" label="交付" valueLabel="8 / 8" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="阈值标记" description="在轨道上标注提醒阈值与悬停说明。">
        <ProgressBar
          value={1264}
          max={2000}
          label="本月批量导出配额"
          valueLabel="1,264 / 2,000"
          markers={[{ key: "bulk", value: 1400, label: "批量配额提醒线 70%", tone: "warning" }]}
          testId="progress-markers"
        />
      </Demo>
      <Demo title="堆叠分段">
        <StackBar
          label="订单状态"
          valueLabel="128 单"
          max={128}
          segments={[
            { key: "done", value: 80, tone: "success", label: "已发货 80" },
            { key: "pending", value: 30, tone: "warning", label: "待审批 30" },
            { key: "stop", value: 18, tone: "danger", label: "已取消 18" },
          ]}
          testId="progress-stack"
        />
      </Demo>
      <LiveDemo />
      <StreamDemo />
      <IndeterminateDemo />
      <Demo title="指标值" description="数字搭配细进度条、阈值配色与样本量。">
        <StateGrid columns={3}>
          <Variant label="正向指标">
            <MetricValue value={0.95} bar thresholds={{ good: 0.9, bad: 0.8 }} sample={100} asOf="2026-11-05" source="eval-v1" testId="metric-accuracy" />
          </Variant>
          <Variant label="反向指标">
            <MetricValue value={0.15} sense="lower" bar thresholds={{ good: 0.05, bad: 0.2 }} sample={100} asOf="2026-11-05" testId="metric-major" />
          </Variant>
          <Variant label="最优标记">
            <MetricValue value={0.02} sense="lower" bar best sample={100} asOf="2026-11-05" />
          </Variant>
          <Variant label="当前选用">
            <MetricValue value={0.9} bar current sample={100} asOf="2026-11-05" />
          </Variant>
          <Variant label="数值与单位">
            <MetricValue value={2000} format="number" decimals={0} unit="字/秒" bar={{ max: 4000 }} />
          </Variant>
          <Variant label="下方样本说明">
            <MetricValue value={0.75} bar meta="caption" sample={100} asOf="2026-10-28" />
          </Variant>
          <Variant label="空值">
            <MetricValue value={null} />
          </Variant>
          <Variant label="左对齐">
            <MetricValue value={0.5} bar align="start" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
