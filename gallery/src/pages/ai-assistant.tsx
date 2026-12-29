"use client";

import { AiAssistantSurface, type AiAssistantSurfaceProps, type AiRenderEntity, type AiSegment } from "@easy-enterprise/ui/ai-assistant";
import { FieldSelect } from "@easy-enterprise/ui/antd/field-select";
import { Button } from "@easy-enterprise/ui/primitives/button";
import { SegmentedToggle } from "@easy-enterprise/ui/primitives/segmented-toggle";
import { useState } from "react";

import { useGalleryParam } from "../demo";
import { DEMO_DETAILS, DEMO_ITEMS, demoApply, demoDismiss } from "./ai-assistant-fixtures";

/*
 * 智能识别整页:一套演示数据,上方切换状态;`?state=<键>` 直达,`?item=<id>` 指定打开哪一封。
 * 宿主插槽 `renderEntity` 这里用一个普通下拉代替真实的客户 / 产品选择器。
 */

const STATES = {
  done: { label: "识别完成", item: "inquiry" },
  table: { label: "表格结果", item: "rates" },
  new: { label: "未识别", item: "new" },
  running: { label: "识别中", item: "running" },
  failed: { label: "识别失败", item: "failed" },
  nothing: { label: "无结果", item: "nothing" },
  handled: { label: "已处理", item: "handled" },
  empty: { label: "空列表", item: null },
  consent: { label: "未授权", item: null },
  none: { label: "未连接", item: null },
  reauth: { label: "登录过期", item: null },
  limit: { label: "次数用完", item: "new" },
} as const;
type StateKey = keyof typeof STATES;

const isState = (value: string | null): value is StateKey => value !== null && value in STATES;

const ENTITIES = [
  { value: "c1", label: "示例制造（苏州）有限公司" },
  { value: "c2", label: "示例制造集团有限公司" },
  { value: "p1", label: "标准件 A 型" },
  { value: "w1", label: "示例国际货运代理有限公司" },
];

const renderEntity: AiRenderEntity = (_field, value, onChange, { size, testId }) => (
  <FieldSelect
    value={value?.id ?? undefined}
    valueLabel={value?.label}
    placeholder={value?.label}
    options={ENTITIES}
    onChange={(id: string | undefined) => onChange(id ? { id, label: ENTITIES.find((item) => item.value === id)?.label ?? id } : null)}
    allowClear
    size={size}
    testId={testId}
  />
);

function overridesOf(state: StateKey): Partial<AiAssistantSurfaceProps> {
  if (state === "consent" || state === "none" || state === "reauth") return { connection: state, connectHref: "#/ai-assistant", items: [] };
  if (state === "empty") return { items: [] };
  return state === "limit" ? { limit: { used: 50, total: 50, reason: "daily" } } : {};
}

function DemoSurface({ state, item }: { state: StateKey; item: string | null }) {
  const [segment, setSegment] = useState<AiSegment>("mail");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(item);
  const items = DEMO_ITEMS.filter((entry) => segment === "mail" || (segment === "pending" ? Boolean(entry.pending) || entry.state === "running" : entry.id === "handled"));
  return (
    <AiAssistantSurface
      actions={<Button variant="outline">设置</Button>}
      segment={segment}
      onSegmentChange={setSegment}
      pendingCount={2}
      query={query}
      onQueryChange={setQuery}
      items={items.filter((entry) => `${entry.title}${entry.from ?? ""}`.includes(query))}
      selectedId={selectedId}
      onSelect={setSelectedId}
      detail={selectedId ? DEMO_DETAILS[selectedId] : null}
      limit={{ used: 12, total: 50 }}
      onRecognise={demoDismiss}
      onSubmitFiles={demoDismiss}
      onSubmitText={demoDismiss}
      onApply={demoApply}
      onDismiss={demoDismiss}
      renderEntity={renderEntity}
      locale="zh-CN"
      testId="ai-demo"
      {...overridesOf(state)}
    />
  );
}

export default function AiAssistantPage() {
  const param = useGalleryParam("state");
  const itemParam = useGalleryParam("item");
  const bare = useGalleryParam("bare") !== null;
  const [state, setState] = useState<StateKey>(isState(param) ? param : "done");
  const surface = <DemoSurface key={state} state={state} item={itemParam ?? STATES[state].item} />;
  if (bare) return surface;
  return (
    <div className="ui-stack-lg">
      <SegmentedToggle aria-label="演示状态" size="sm" value={state} onChange={setState} options={(Object.keys(STATES) as StateKey[]).map((value) => ({ value, label: STATES[value].label }))} testId="ai-demo-state" />
      {surface}
    </div>
  );
}
