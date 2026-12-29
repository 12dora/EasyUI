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
    <Demo title="引导跟随目标" description="目标移动或滚动时，高亮框同步跟随。">
      <Button testId="misc-follow-start" onClick={start}>
        开始引导
      </Button>
      <div className="h-40 overflow-y-auto rounded-lg border border-hairline p-3" data-scroll-root data-test-id="misc-follow-scroll">
        <div className="h-80" />
        <div ref={targetRef} className="inline-block">
          <Button testId="misc-follow-target">提交审批</Button>
        </div>
        <div className="h-80" />
      </div>
      <GuideTour
        testId="misc-follow"
        open={open}
        onOpenChange={setOpen}
        steps={[{ target: "misc-follow-target", title: "提交审批", description: "核对单据明细无误后，点击此处提交审批。" }]}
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
      <Demo title="回到顶部与悬浮操作" description="滚动后显示回到顶部，右下角提供快捷操作菜单。">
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
        description="逐步高亮目标元素，支持跳过、延后提醒与自动结束。"
      >
        <div className="flex gap-2">
          <Button testId="misc-tour-start" onClick={() => setTour(true)}>
            开始引导
          </Button>
          <Button testId="misc-tour-target" onClick={() => setSheet(true)}>
            查看详情
          </Button>
        </div>
        <GuideTour
          testId="misc-tour"
          open={tour}
          onOpenChange={setTour}
          snooze={{ options: SNOOZE_OPTIONS, onSelect: setSnoozed }}
          steps={[
            { target: "misc-tour-start", title: "在这里处理", description: "从这里重新打开引导。" },
            { target: "misc-tour-target", title: "查看详情", description: "点击此处打开侧栏查看单据明细。" },
            { title: "引导完成", description: "现在可以开始处理日常审批任务。" },
          ]}
        />
        {snoozed ? (
          <span className="text-caption text-ink-faint" data-test-id="misc-tour-snoozed">
            已选「不再显示」:{snoozed}
          </span>
        ) : null}
        <SlideOver open={sheet} onClose={() => setSheet(false)} title="单据详情" testId="misc-tour-sheet">
          客户：华东精密制造 · 负责人：王小明 · 金额：¥ 128,600.00
        </SlideOver>
      </Demo>
      <FollowDemo />
    </>
  );
}
