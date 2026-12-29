import { Button, formatNumber } from "@easy-enterprise/ui";
import { VersionHistoryDrawer, type VersionHistoryEntry, type VersionHistoryField } from "@easy-enterprise/ui/primitives/version-history-drawer";
import { useState } from "react";

import { Demo } from "../demo";

/* VersionHistoryDrawer 陈列页:版本化规则表(检索配额)的一行历史;每版对上一版只列变化的字段。 */

interface QuotaRule {
  dailyLimit: number;
  bulkRatio: number;
  enabled: boolean;
  scopes: string[];
  note: string;
}

const FIELDS: VersionHistoryField<QuotaRule>[] = [
  { key: "dailyLimit", label: "每日检索上限", render: (value) => `${formatNumber(Number(value))} 次` },
  { key: "bulkRatio", label: "批量配额提醒线", render: (value) => `${Math.round(Number(value) * 100)}%` },
  { key: "enabled", label: "启用" },
  { key: "scopes", label: "适用范围" },
  { key: "note", label: "说明" },
];

const VERSIONS: VersionHistoryEntry<QuotaRule>[] = [
  {
    version: 4,
    createdBy: "王小明",
    createdAt: "2026-10-30T02:15:00Z",
    active: true,
    note: "年底集中检索热管散热器相关专利,临时上调。",
    values: { dailyLimit: 3000, bulkRatio: 0.7, enabled: true, scopes: ["检索", "导出", "译文"], note: "研发部共用" },
  },
  { version: 3, createdBy: "张三", createdAt: "2026-10-12T08:00:00Z", values: { dailyLimit: 2000, bulkRatio: 0.7, enabled: true, scopes: ["检索", "导出"], note: "研发部共用" } },
  { version: 2, createdBy: "张三", createdAt: "2026-09-20T06:30:00Z", values: { dailyLimit: 2000, bulkRatio: 0.8, enabled: true, scopes: ["检索"], note: "研发部共用" } },
  { version: 1, createdBy: "alice", createdAt: "2026-09-01T01:00:00Z", values: { dailyLimit: 1500, bulkRatio: 0.8, enabled: false, scopes: ["检索"], note: "" } },
];

type Mode = "ready" | "loading" | "error" | "empty";

export default function VersionHistoryPage() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [showUnchanged, setShowUnchanged] = useState(false);
  const open = (next: Mode, unchanged = false) => {
    setShowUnchanged(unchanged);
    setMode(next);
  };
  return (
    <div data-gallery-page="version-history" className="flex flex-col gap-8">
      <Demo title="版本历史" description="新版本在前;「当前生效」、操作人 · 时间;每版只列与上一版不同的字段,首个版本列全部。">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => open("ready")} testId="gallery-version-history-open">
            查看版本历史
          </Button>
          <Button onClick={() => open("ready", true)}>含未变化字段</Button>
          <Button onClick={() => open("loading")}>加载中</Button>
          <Button onClick={() => open("error")}>加载失败</Button>
          <Button onClick={() => open("empty")}>无版本</Button>
        </div>
      </Demo>
      <VersionHistoryDrawer<QuotaRule>
        open={mode !== null}
        onClose={() => setMode(null)}
        title="检索配额 · 版本历史"
        description="规则表 quota_rules · 研发部"
        versions={mode === "ready" ? VERSIONS : mode === "empty" ? [] : null}
        fields={FIELDS}
        loading={mode === "loading"}
        error={mode === "error"}
        onRetry={() => setMode("ready")}
        showUnchanged={showUnchanged}
        testId="gallery-version-history"
      />
    </div>
  );
}
