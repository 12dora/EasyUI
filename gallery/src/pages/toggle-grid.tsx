import { ToggleGrid, type ToggleGridItem } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, Variant } from "../demo";

/* 即时生效开关:与 FormGrid 同一套等宽列(列最小 12rem、等分拉伸),长名称只在格内换行。需保存的布尔用 FieldSwitch。 */

const STAGE_KEYS = [
  { key: "collect", label: "采集阶段", description: "关闭后不再拉新任务" },
  { key: "parse", label: "解析" },
  { key: "index", label: "建索引", description: "写入检索库" },
  { key: "export", label: "导出" },
  { key: "notify", label: "完成通知" },
  { key: "archive", label: "归档已完成的批次" },
  { key: "replay", label: "失败重放" },
  { key: "sample", label: "抽样质检" },
] as const;

const SOURCE_KEYS = [
  { key: "cnipa", label: "国知局" },
  { key: "epo", label: "欧专局", description: "周末暂停" },
  { key: "uspto", label: "美国专利商标局" },
  { key: "jpo", label: "日本特许厅" },
] as const;

function useChecked<K extends string>(initial: readonly K[]): [Record<K, boolean>, (key: string, next: boolean) => void] {
  const [checked, setChecked] = useState(() => Object.fromEntries(initial.map((key) => [key, true])) as Record<K, boolean>);
  return [checked, (key, next) => setChecked((current) => ({ ...current, [key]: next }))];
}

function itemsOf<K extends string>(defs: readonly { key: K; label: string; description?: string }[], checked: Record<K, boolean>, extra?: Partial<Record<K, Pick<ToggleGridItem, "disabled" | "busy">>>): ToggleGridItem[] {
  return defs.map((def) => ({ ...def, checked: checked[def.key], ...extra?.[def.key] }));
}

function StagesDemo() {
  const [checked, onChange] = useChecked(STAGE_KEYS.map((item) => item.key));
  return (
    <Demo title="采集阶段" description="即时生效。与表单同一套等宽列(列最小 12rem),8 项与 4 项落在同一套列线上;名称再长也只在格内换行。">
      <ToggleGrid items={itemsOf(STAGE_KEYS, checked)} onChange={onChange} testId="gallery-stages" />
    </Demo>
  );
}

function SourcesDemo() {
  const [checked, onChange] = useChecked(SOURCE_KEYS.map((item) => item.key));
  return (
    <Demo title="来源暂停" description="4 项时列位置与上面 8 项对齐。禁用 / 忙的项不可点。">
      <ToggleGrid
        items={itemsOf(SOURCE_KEYS, checked, { uspto: { disabled: true }, jpo: { busy: true } })}
        onChange={onChange}
        testId="gallery-sources"
      />
    </Demo>
  );
}

function LocaleDemo() {
  const [checked, onChange] = useChecked(["collect"] as const);
  return (
    <Demo title="英文读屏名">
      <Variant label="locale=en">
        <ToggleGrid items={[{ key: "collect", label: "Ingest", description: "Stop pulling new jobs", checked: checked.collect }]} onChange={onChange} locale="en" testId="gallery-en" />
      </Variant>
    </Demo>
  );
}

export default function ToggleGridPage() {
  return (
    <div data-gallery-page="toggle-grid" className="flex flex-col gap-8">
      <StagesDemo />
      <SourcesDemo />
      <LocaleDemo />
    </div>
  );
}
