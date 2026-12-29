"use client";

import { Button } from "@easy-enterprise/ui";
import { ClientTable, metricColumn, type MobileColumn } from "@easy-enterprise/ui/table";
import { useMemo, useState } from "react";

import { Demo } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * 指标列陈列页片段:同一场景下各模型的正确率 / 重大错误率 / 速度。
 * 越低越好的指标传 sense="lower";最优 = 加粗 + 勾 + evergreen 条;当前选用 = 实心点;样本与日期在悬停里(meta="hover")。
 * 带单位 / 当前点 / 最优勾的列传 fitRows 按内容定宽(数字右对齐,放不下会被裁掉高位);操作列里「当前选用」用 actions.note(弱化说明),与其它行按钮标签对齐。
 */

interface ModelRow {
  id: string;
  model: string;
  accuracy: number | null;
  majorError: number | null;
  speed: number | null;
  n: number | null;
  judgedAt: string | null;
  source: string;
}

const ROWS: readonly ModelRow[] = [
  { id: "m1", model: "模型 A", accuracy: 0.95, majorError: 0.02, speed: 2400, n: 200, judgedAt: "2026-11-05", source: "eval-demo" },
  { id: "m2", model: "模型 B", accuracy: 0.88, majorError: 0.06, speed: 1200, n: 200, judgedAt: "2026-11-05", source: "eval-demo" },
  { id: "m3", model: "模型 C", accuracy: 0.75, majorError: 0.22, speed: 3200, n: 100, judgedAt: "2026-10-28", source: "demo-bench" },
  { id: "m4", model: "模型 D", accuracy: null, majorError: null, speed: 980, n: null, judgedAt: null, source: "" },
];

const CURRENT_ID = "m2";
const BEST_ACCURACY = Math.max(...ROWS.map((r) => r.accuracy ?? 0));
const BEST_ERROR = Math.min(...ROWS.map((r) => r.majorError ?? 1));

function useModelColumns(meta: "hover" | "caption"): MobileColumn<ModelRow>[] {
  return useMemo(() => {
    const evidence = { sample: (r: ModelRow) => r.n, asOf: (r: ModelRow) => r.judgedAt, source: (r: ModelRow) => r.source || undefined, meta };
    return [
      { title: "模型", dataIndex: "model", key: "model", mobile: "title" as const, width: 120 },
      metricColumn<ModelRow>(
        { title: "正确率", key: "accuracy" },
        { pick: (r) => r.accuracy, bar: true, thresholds: { good: 0.9, bad: 0.8 }, best: (r) => r.accuracy === BEST_ACCURACY, current: (r) => r.id === CURRENT_ID, fitRows: ROWS, ...evidence },
      ),
      metricColumn<ModelRow>(
        { title: "重大错误率", key: "majorError" },
        { pick: (r) => r.majorError, sense: "lower", bar: true, thresholds: { good: 0.05, bad: 0.2 }, best: (r) => r.majorError === BEST_ERROR, ...evidence },
      ),
      metricColumn<ModelRow>({ title: "速度", key: "speed" }, { pick: (r) => r.speed, format: "number", decimals: 0, unit: "字/秒", bar: { max: 4000 }, fitRows: ROWS, ...evidence }),
    ];
  }, [meta]);
}

/** 数据表页的指标列演示:点表头按数值排序(空值始终排最后);切换 meta 看样本 / 日期的两种呈现。 */
export function MetricColumnDemo() {
  const [meta, setMeta] = useState<"hover" | "caption">("hover");
  const columns = useModelColumns(meta);
  return (
    <Demo
      title="指标列 metricColumn"
      description="数字 + 细条 + 样本 / 日期;sense=lower 的重大错误率反向算好坏;最优 / 当前选用是强调态,不是徽标。点表头排序,空值排最后。"
    >
      <div className="mb-2 flex gap-2">
        <Button variant="link" size="xs" onClick={() => setMeta(meta === "hover" ? "caption" : "hover")} testId="metric-meta-toggle">
          {meta === "hover" ? "改为数字下方显示样本与日期" : "改为悬停显示样本与日期"}
        </Button>
      </div>
      <ClientTable<ModelRow>
        testId="metric-column"
        rowKey="id"
        columns={columns}
        rows={ROWS}
        labels={TABLE_LABELS}
        pagination={false}
        actions={{
          title: "操作",
          width: "one",
          items: (row) => (row.id === CURRENT_ID ? [] : [{ key: "use", label: "设为选用" }]),
          note: (row) => (row.id === CURRENT_ID ? "当前选用" : null),
        }}
      />
    </Demo>
  );
}
