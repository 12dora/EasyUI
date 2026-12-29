import { Button, ChoiceList, type ChoiceOption } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo } from "../demo";

/* 单选行的行操作:`actions` 画在行框内靠右,有无操作的行外宽一致;窄宽时换到文字下方。 */

function rowActions() {
  return (
    <>
      <Button size="xs" variant="link">
        重命名
      </Button>
      <Button size="xs" variant="ghost-danger">
        删除
      </Button>
    </>
  );
}

const OPTIONS: ChoiceOption[] = [
  { value: "weekly", title: "周报", description: "每周一发送", actions: rowActions() },
  { value: "blank", title: "空白任务" },
  { value: "long", title: "逐项复核后再提交的月度汇总任务,适合金额较大、需要多人确认的单据", description: "每月 1 日发送,附上明细与上月对比", actions: rowActions() },
  { value: "locked", title: "季度盘点", disabled: true, disabledReason: "数据来源已停用", actions: rowActions() },
];

function ActionRows({ testId, label }: { testId: string; label: string }) {
  const [value, setValue] = useState<string | null>("weekly");
  return <ChoiceList aria-label={label} options={OPTIONS} value={value} onChange={setValue} testId={testId} />;
}

const COMPACT_OPTIONS: ChoiceOption[] = [
  { value: "weekly", title: "周报", actions: rowActions() },
  { value: "daily", title: "日报", description: "工作日 09:00" },
  { value: "long", title: "逐项复核后再提交的月度汇总任务,适合金额较大、需要多人确认的单据", description: "每月 1 日发送", actions: rowActions() },
  { value: "locked", title: "季度盘点", disabled: true, disabledReason: "数据来源已停用", actions: rowActions() },
  { value: "blank", title: "空白任务" },
];

function CompactRows({ testId, label }: { testId: string; label: string }) {
  const [value, setValue] = useState<string | null>("weekly");
  return <ChoiceList variant="compact" aria-label={label} options={COMPACT_OPTIONS} value={value} onChange={setValue} testId={testId} />;
}

export function ChoiceActionsDemo() {
  return (
    <Demo title="单选行的行操作">
      <div className="flex flex-col gap-4">
        <div className="max-w-md">
          <ActionRows testId="demo-row-actions" label="任务模板" />
        </div>
        <div className="w-80 max-w-full">
          <ActionRows testId="demo-row-actions-narrow" label="任务模板(手机宽度)" />
        </div>
        <div className="max-w-md">
          <CompactRows testId="demo-row-compact" label="任务模板(紧凑)" />
        </div>
        <div className="w-80 max-w-full">
          <CompactRows testId="demo-row-compact-narrow" label="任务模板(紧凑,手机宽度)" />
        </div>
      </div>
    </Demo>
  );
}
