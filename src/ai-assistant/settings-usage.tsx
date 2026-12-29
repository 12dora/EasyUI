"use client";

import { DensityTable } from "../table/density-table";
import { numericColumn } from "../table/column-presets-value";
import type { AiSettingsLabels } from "./ai-settings-labels";
import type { AiUsage, AiUsageRow } from "./ai-settings-types";

const COUNTS = ["runs", "tokens", "accepted", "edited", "dismissed"] as const;

/** 各任务用量与确认情况:修改后确认、忽略多说明识别不够准。 */
export function SettingsUsage({ usage, labels, testId }: { usage: AiUsage; labels: AiSettingsLabels; testId: string }) {
  return (
    <DensityTable<AiUsageRow>
      density="compact"
      pagination={false}
      rowKey="key"
      dataSource={[...usage.rows]}
      locale={{ emptyText: labels.usageEmpty }}
      columns={[
        { key: "name", title: labels.task, dataIndex: "name" },
        ...COUNTS.map((key) => numericColumn<AiUsageRow>({ title: labels[key], key }, { pick: (row: AiUsageRow) => row[key], format: "integer", width: key === "tokens" ? 112 : 96 })),
      ]}
      testId={testId}
    />
  );
}
