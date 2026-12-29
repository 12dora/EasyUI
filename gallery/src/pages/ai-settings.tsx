"use client";

import { AiSettingsSurface, type AiSettings } from "@easy-enterprise/ui/ai-assistant";
import { useState } from "react";

const MODELS = [
  { id: "group:standard", name: "标准模型", efforts: ["low", "medium", "high"] },
  { id: "group:fast", name: "快速模型", efforts: [] },
];

const INITIAL: AiSettings = {
  enabled: true,
  baseUrl: "https://ai.example.com",
  appId: "example-app",
  tokenSaved: true,
  publicKey: "MCowBQYDK2VwAyEAexampleexampleexampleexampleexampleexam=",
  model: "group:standard",
  effort: "medium",
  maxOutputTokens: 8000,
  timeoutSeconds: 180,
  tasks: [
    { key: "inquiry", name: "询价与客户", enabled: true },
    { key: "order", name: "客户订单", enabled: true, model: "group:standard", effort: "high" },
    { key: "rates", name: "货代报价", enabled: true },
    { key: "shipment", name: "船期与提单", enabled: false },
  ],
  dailyRunsPerPerson: 50,
  concurrentPerPerson: 2,
  concurrentTotal: 4,
  dailyTokens: 3_000_000,
  retentionDays: 30,
};

const USAGE = {
  days: 30,
  rows: [
    { key: "inquiry", name: "询价与客户", runs: 126, tokens: 812_400, accepted: 88, edited: 41, dismissed: 9 },
    { key: "order", name: "客户订单", runs: 42, tokens: 365_100, accepted: 25, edited: 15, dismissed: 2 },
    { key: "rates", name: "货代报价", runs: 37, tokens: 298_700, accepted: 30, edited: 6, dismissed: 1 },
  ],
};

export default function AiSettingsPage() {
  const [settings, setSettings] = useState(INITIAL);
  return (
    <AiSettingsSurface
      settings={settings}
      models={MODELS}
      usage={USAGE}
      onSave={async ({ token, ...next }) => setSettings((current) => ({ ...current, ...next, tokenSaved: current.tokenSaved || token !== undefined }))}
      onTest={async () => ({ ok: true })}
      locale="zh-CN"
      testId="ai-settings-demo"
    />
  );
}
