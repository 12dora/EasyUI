"use client";

import { Splitter, type SplitterPanel } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo } from "../demo";

/*
 * Splitter 陈列页:可拖动调整尺寸的分栏 —— 左右 / 上下、最小 / 最大尺寸、可折叠、尺寸持久化(localStorage)、锁定面板。
 * 与「主从布局」(SplitPane,固定比例版面、窄屏堆叠)不是一回事。
 */

function Pane({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex h-full flex-col gap-1 p-3">
      <p className="text-body-plus font-medium text-ink">{title}</p>
      {note ? <p className="text-caption text-ink-faint">{note}</p> : null}
    </div>
  );
}

const FRAME = "h-48 overflow-hidden rounded-[var(--radius-surface)] border border-hairline";

const HORIZONTAL: SplitterPanel[] = [
  { key: "list", content: <Pane title="列表" note="defaultSize 30%,min 20%,max 50%" />, defaultSize: "30%", min: "20%", max: "50%" },
  { key: "detail", content: <Pane title="详情" note="未给 defaultSize:占剩余空间" /> },
];

const COLLAPSIBLE: SplitterPanel[] = [
  { key: "nav", content: <Pane title="导航" note="可折叠:点分隔条上的箭头" />, defaultSize: 160, min: 120, collapsible: true },
  { key: "main", content: <Pane title="内容" /> },
];

const THREE: SplitterPanel[] = [
  { key: "a", content: <Pane title="A" />, defaultSize: "25%", min: "10%" },
  { key: "b", content: <Pane title="B" note="中间面板两侧分隔条都可拖" />, min: "20%" },
  { key: "c", content: <Pane title="C" />, defaultSize: "25%", min: "10%" },
];

const LOCKED: SplitterPanel[] = [
  { key: "fixed", content: <Pane title="固定" note="resizable: false" />, defaultSize: "30%", resizable: false },
  { key: "rest", content: <Pane title="其余" /> },
];

function PersistDemo() {
  const [sizes, setSizes] = useState<number[]>([]);
  return (
    <Demo title="尺寸持久化" description="persistKey:拖动结束后按比例存 localStorage,刷新后恢复(折叠状态不存)。">
      <div className="flex flex-col gap-2">
        <div className={FRAME}><Splitter panels={HORIZONTAL} persistKey="gallery-splitter-demo" onResizeEnd={setSizes} testId="demo-splitter-persist" /></div>
        <p className="text-caption text-ink-faint">{sizes.length ? `最近一次:${sizes.map((size) => Math.round(size)).join(" / ")} px` : "拖动分隔条后在此显示像素尺寸"}</p>
      </div>
    </Demo>
  );
}

export default function SplitterPage() {
  return (
    <div data-gallery-page="splitter" className="flex flex-col gap-8">
      <Demo title="左右分栏" description="defaultSize / min / max;悬停或拖动分隔条时由发丝线变为操作色。">
        <div className={FRAME}><Splitter panels={HORIZONTAL} testId="demo-splitter-horizontal" /></div>
      </Demo>
      <PersistDemo />
      <Demo title="上下分栏" description='layout="vertical":父级需给确定高度。'>
        <div className="h-64 overflow-hidden rounded-[var(--radius-surface)] border border-hairline"><Splitter layout="vertical" panels={HORIZONTAL} testId="demo-splitter-vertical" /></div>
      </Demo>
      <Demo title="可折叠" description="collapsible:点分隔条上的折叠按钮收起 / 展开,按 Enter 或空格亦可。">
        <div className={FRAME}><Splitter panels={COLLAPSIBLE} testId="demo-splitter-collapsible" /></div>
      </Demo>
      <Demo title="三栏与锁定面板">
        <div className="flex flex-col gap-4">
          <div className={FRAME}><Splitter panels={THREE} testId="demo-splitter-three" /></div>
          <div className={FRAME}><Splitter panels={LOCKED} testId="demo-splitter-locked" /></div>
        </div>
      </Demo>
    </div>
  );
}
