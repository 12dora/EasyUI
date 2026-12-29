import { Button, CardGrid, ChartCard, SegmentedToggle, SourceLine, type ChartCardLabels } from "@easy-enterprise/ui";
import { ColumnChart, type ChartPoint } from "@easy-enterprise/ui/charts";
import { ClientTable } from "@easy-enterprise/ui/table";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* ChartCard 陈列页:图区放 `@easy-enterprise/ui/charts` 的 ColumnChart;卡片只管标题、操作与三态。 */

const LABELS: ChartCardLabels = { empty: "暂无数据", error: "加载失败", retry: "重试" };

const MONTHLY: ChartPoint[] = [42, 58, 51, 66, 73, 69].map((value, i) => ({ label: `2025-0${i + 1}`, value }));
const QUARTERLY: ChartPoint[] = [151, 208, 190, 236].map((value, i) => ({ label: `2025-Q${i + 1}`, value }));

function Bars({ values, metricKey }: { values: ChartPoint[]; metricKey?: string }) {
  return <ColumnChart data={values} metricKey={metricKey} unitLabel="万元" aria-label="回款" />;
}

type Period = "month" | "quarter";
const PERIODS = [
  { value: "month", label: "月" },
  { value: "quarter", label: "季" },
] as const;

function InteractiveChart() {
  const [period, setPeriod] = useState<Period>("month");
  return (
    <ChartCard
      title="回款趋势"
      labels={LABELS}
      actions={<SegmentedToggle value={period} options={PERIODS} onChange={setPeriod} aria-label="周期" />}
      testId="chart-card-default"
    >
      <Bars values={period === "month" ? MONTHLY : QUARTERLY} metricKey={period} />
    </ChartCard>
  );
}

function ErrorChart() {
  const [error, setError] = useState(true);
  return (
    <ChartCard title="新签合同" labels={LABELS} error={error} onRetry={() => setError(false)}>
      <Bars values={MONTHLY} />
    </ChartCard>
  );
}

const DETAIL_COLUMNS = [
  { title: "月份", dataIndex: "label", key: "label" },
  { title: "回款(万元)", dataIndex: "value", key: "value", align: "right" as const },
];

/** 「图表 + 明细表」分析面板:明细放 below,口径放 footer(用 SourceLine);图区加载时明细与页脚照常显示。 */
function DetailPanel() {
  const [loading, setLoading] = useState(false);
  return (
    <ChartCard
      title="回款明细"
      labels={LABELS}
      loading={loading}
      actions={
        <Button size="xs" variant="ghost" onClick={() => setLoading((v) => !v)}>
          {loading ? "完成加载" : "模拟加载"}
        </Button>
      }
      below={<ClientTable testId="chart-card-detail-table" rowKey="label" columns={DETAIL_COLUMNS} rows={MONTHLY} pagination={false} />}
      footer={<SourceLine basis="按到账日期" asOf="2025-06-30" source="财务系统" href="#/chart-card?basis" testId="chart-card-source" />}
      testId="chart-card-detail"
    >
      <Bars values={MONTHLY} />
    </ChartCard>
  );
}

export default function ChartCardPage() {
  return (
    <div data-gallery-page="chart-card" className="flex flex-col gap-8">
      <Demo title="默认" description="右上角切换周期。">
        <CardGrid columns={2}>
          <InteractiveChart />
          <ChartCard title="季度回款" labels={LABELS}>
            <Bars values={QUARTERLY} />
          </ChartCard>
        </CardGrid>
      </Demo>
      <Demo title="图表 + 明细表" description="below 放明细表(分隔线之后,不受图区三态影响),footer 放 SourceLine(口径 · 日期 · 来源)。">
        <DetailPanel />
      </Demo>
      <Demo title="状态" description="各状态图区高度一致,切换不跳动。">
        <StateGrid columns={3}>
          <Variant label="加载中">
            <ChartCard title="回款趋势" labels={LABELS} loading>
              <Bars values={MONTHLY} />
            </ChartCard>
          </Variant>
          <Variant label="空">
            <ChartCard title="退货趋势" labels={LABELS} empty>
              <Bars values={MONTHLY} />
            </ChartCard>
          </Variant>
          <Variant label="出错(可重试)">
            <ErrorChart />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
