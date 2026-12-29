"use client";

import { useRef, useState } from "react";
import { Button, SlideOver } from "@easy-enterprise/ui";
import { BackToTop, FloatAction, GuideTour } from "@easy-enterprise/ui/antd";

import { Demo } from "../demo";

/* misc-widgets 页的悬浮按钮 / 新手引导分区(BackToTop、FloatAction、GuideTour)。 */

const SNOOZE_OPTIONS = [
  { key: "7d", label: "7 天内" },
  { key: "30d", label: "30 天内" },
  { key: "never", label: "永不" },
];

/** 目标在内部滚动容器里、且带一段入场位移:引导的高亮孔必须跟上它。 */
function FollowDemo() {
  const [open, setOpen] = useState(false);
  const targetRef = useRef<HTMLDivElement>(null);
  const start = () => {
    targetRef.current?.animate([{ transform: "translateY(8px)" }, { transform: "none" }], { duration: 300, easing: "ease-out" });
    setOpen(true);
  };
  return (
    <Demo title="引导跟随目标" description="目标在内部滚动容器里、入场位移未结束时,高亮孔仍对齐目标;容器滚动、尺寸变化后同样跟随。">
      <Button testId="misc-follow-start" onClick={start}>
        开始引导
      </Button>
      <div className="h-40 overflow-y-auto rounded-lg border border-hairline p-3" data-scroll-root data-test-id="misc-follow-scroll">
        <div className="h-80" />
        <div ref={targetRef} className="inline-block">
          <Button testId="misc-follow-target">折叠线下的目标</Button>
        </div>
        <div className="h-80" />
      </div>
      <GuideTour
        testId="misc-follow"
        open={open}
        onOpenChange={setOpen}
        steps={[{ target: "misc-follow-target", title: "跟随目标", description: "容器滚动后,高亮孔仍在目标上。" }]}
      />
    </Demo>
  );
}

export function MiscFloatSection() {
  const [tour, setTour] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [snoozed, setSnoozed] = useState<string | null>(null);
  return (
    <>
      <Demo title="回到顶部 / 悬浮操作" description="滚动根自动取最近的滚动容器(AppShell 的 <main>);不传 target,自动取最近的滚动容器;有底部导航时自动抬高并计入安全区。">
        <div className="easy-workspace relative h-60 overflow-y-auto rounded-lg border border-hairline p-3" data-scroll-root data-test-id="misc-float-scroll">
          <div className="text-body" style={{ height: 1200 }}>向下滚动,出现「回到顶部」。</div>
          <BackToTop visibilityHeight={100} testId="misc-back-to-top" />
        </div>
        <FloatAction
          testId="misc-float-action"
          offsetBottom={96}
          icon="+"
          items={[
            { key: "add", icon: "+", label: "新建" },
            { key: "help", icon: "?", label: "帮助" },
          ]}
        />
      </Demo>
      <Demo
        title="新手引导"
        description="步骤按 data-test-id 定位;目标不在视口内时居中;Esc 跳过;storageKey 记住已看过。在目标上动手(点「目标按钮」)或任一模态层打开(它会开侧滑)时引导自动结束。传 snooze 时页脚出现「不再显示」,选项由宿主给。"
      >
        <div className="flex gap-2">
          <Button testId="misc-tour-start" onClick={() => setTour(true)}>
            开始引导
          </Button>
          <Button testId="misc-tour-target" onClick={() => setSheet(true)}>
            目标按钮
          </Button>
        </div>
        <GuideTour
          testId="misc-tour"
          open={tour}
          onOpenChange={setTour}
          snooze={{ options: SNOOZE_OPTIONS, onSelect: setSnoozed }}
          steps={[
            { target: "misc-tour-start", title: "在这里处理", description: "从这里重新打开引导。" },
            { target: "misc-tour-target", title: "目标", description: "气泡指向带 data-test-id 的节点。" },
            { title: "完成", description: "没有目标的步骤居中显示。" },
          ]}
        />
        {snoozed ? (
          <span className="text-caption text-ink-faint" data-test-id="misc-tour-snoozed">
            已选「不再显示」:{snoozed}
          </span>
        ) : null}
        <SlideOver open={sheet} onClose={() => setSheet(false)} title="目标打开的侧滑" testId="misc-tour-sheet">
          引导已结束:侧滑在模态层(与对话框同档),不会被引导的灰罩盖住。
        </SlideOver>
      </Demo>
      <FollowDemo />
    </>
  );
}
