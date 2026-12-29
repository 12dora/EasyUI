import { SegmentedToggle, TabSwitch, TabSwitchPanel, type SegmentedToggleOption } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 分段切换:缺省是 group + aria-pressed 的筛选器;给 idBase 就渲染成 tablist,与 TabSwitchPanel 配对。 */

type Range = "day" | "week" | "month";
type View = "list" | "board" | "calendar";

const RANGES: readonly SegmentedToggleOption<Range>[] = [
  { value: "day", label: "日" },
  { value: "week", label: "周" },
  { value: "month", label: "月" },
];

const VIEWS: readonly SegmentedToggleOption<View>[] = [
  { value: "list", label: "列表" },
  { value: "board", label: "看板" },
  { value: "calendar", label: "日历" },
];

const WITH_DISABLED: readonly SegmentedToggleOption<Range>[] = [
  { value: "day", label: "日" },
  { value: "week", label: "周" },
  { value: "month", label: "月", disabled: true },
];

const MANY: readonly SegmentedToggleOption<string>[] = ["全部", "待审批", "审批中", "已通过", "已驳回", "已撤回", "已归档"].map((label) => ({
  value: label,
  label,
}));

const COUNTED: readonly SegmentedToggleOption<string>[] = [
  { value: "todo", label: "待办", count: 12 },
  { value: "doing", label: "进行中", count: 3 },
  { value: "done", label: "已完成", count: 128 },
];

function SizeDemo() {
  const [range, setRange] = useState<Range>("week");
  const [tab, setTab] = useState("todo");
  return (
    <Demo title="尺寸与计数" description="缺省 sm(24px,工具栏档);与 md 表单控件同一行时给 size=md。触屏命中区由 easy-hit 补到 44px,视觉高度不变。">
      <StateGrid columns={3}>
        <Variant label="sm(缺省)">
          <SegmentedToggle value={range} options={RANGES} onChange={setRange} aria-label="统计周期" testId="segmented-size-sm" />
        </Variant>
        <Variant label="md / lg">
          <div className="flex flex-col items-start gap-2">
            <SegmentedToggle value={range} options={RANGES} onChange={setRange} aria-label="统计周期 md" size="md" />
            <SegmentedToggle value={range} options={RANGES} onChange={setRange} aria-label="统计周期 lg" size="lg" />
          </div>
        </Variant>
        <Variant label="带计数">
          <SegmentedToggle value={tab} options={COUNTED} onChange={setTab} aria-label="任务状态" testId="segmented-count" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function FilterDemo() {
  const [range, setRange] = useState<Range>("week");
  const [limited, setLimited] = useState<Range>("day");
  const [status, setStatus] = useState("全部");
  return (
    <Demo title="筛选(group)">
      <StateGrid columns={3}>
        <Variant label="默认">
          <SegmentedToggle value={range} options={RANGES} onChange={setRange} aria-label="统计周期" testId="segmented-range" />
        </Variant>
        <Variant label="含禁用项">
          <SegmentedToggle value={limited} options={WITH_DISABLED} onChange={setLimited} aria-label="统计周期" />
        </Variant>
        <Variant label="选项多 · 横向滚动">
          <SegmentedToggle value={status} options={MANY} onChange={setStatus} aria-label="审批状态" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function MotionDemo() {
  const [range, setRange] = useState<Range>("week");
  const [still, setStill] = useState<Range>("week");
  return (
    <Demo title="选中滑块" description="选中底色与 TabList pill 指示条同一套测量,切换时滑到新选项;首次出现原地落位。motion=none 或系统减少动态时直接换位。">
      <StateGrid columns={2}>
        <Variant label="缺省(跟随 MotionPolicy)">
          <SegmentedToggle value={range} options={RANGES} onChange={setRange} aria-label="统计周期" testId="segmented-motion" />
        </Variant>
        <Variant label="motion=none">
          <SegmentedToggle value={still} options={RANGES} onChange={setStill} aria-label="统计周期" motion="none" testId="segmented-motion-none" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const VIEW_TEXT: Record<View, string> = {
  list: "按时间倒序列出 12 条拜访记录。",
  board: "按阶段分列:计划 4 · 进行中 5 · 已完成 3。",
  calendar: "本周拜访:周二华东客户,周四回访两家。",
};

function TablistDemo() {
  const [view, setView] = useState<View>("list");
  return (
    <Demo title="切换视图(tablist)" description="idBase 相同,方向键切换,面板随切换方向滑入。">
      <div className="flex flex-col gap-3">
        <SegmentedToggle value={view} options={VIEWS} onChange={setView} aria-label="视图" idBase="gallery-seg-view" testId="segmented-view" />
        <TabSwitch idBase="gallery-seg-view" activeKey={view} order={VIEWS.map((option) => option.value)}>
          {VIEWS.map((option) => (
            <TabSwitchPanel key={option.value} tab={option.value} keepMounted>
              <p className="text-body text-ink-soft">{VIEW_TEXT[option.value]}</p>
            </TabSwitchPanel>
          ))}
        </TabSwitch>
      </div>
    </Demo>
  );
}

export default function SegmentedPage() {
  return (
    <div data-gallery-page="segmented" className="flex flex-col gap-8">
      <FilterDemo />
      <SizeDemo />
      <MotionDemo />
      <TablistDemo />
    </div>
  );
}
