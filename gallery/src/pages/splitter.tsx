"use client";

import { Splitter, type SplitterPanel } from "@easy-enterprise/ui/antd";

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
  { key: "list", content: <Pane title="合同列表" note="共 24 份待跟进合同" />, defaultSize: "30%", min: "20%", max: "50%" },
  { key: "detail", content: <Pane title="合同详情" note="点击左侧查看合同明细" /> },
];

const COLLAPSIBLE: SplitterPanel[] = [
  { key: "nav", content: <Pane title="导航" note="工作台 · 客户 · 合同" />, defaultSize: 160, min: 120, collapsible: true },
  { key: "main", content: <Pane title="内容" /> },
];

const THREE: SplitterPanel[] = [
  { key: "a", content: <Pane title="目录" />, defaultSize: "25%", min: "10%" },
  { key: "b", content: <Pane title="文档列表" note="共 18 份归档文档" />, min: "20%" },
  { key: "c", content: <Pane title="预览" />, defaultSize: "25%", min: "10%" },
];

const LOCKED: SplitterPanel[] = [
  { key: "fixed", content: <Pane title="固定栏" note="宽度已锁定" />, defaultSize: "30%", resizable: false },
  { key: "rest", content: <Pane title="工作区" /> },
];

function PersistDemo() {
  return (
    <Demo title="尺寸持久化" description="拖动后自动记住比例，刷新页面恢复。">
      <div className={FRAME}><Splitter panels={HORIZONTAL} persistKey="gallery-splitter-demo" testId="demo-splitter-persist" /></div>
    </Demo>
  );
}

export default function SplitterPage() {
  return (
    <div data-gallery-page="splitter" className="flex flex-col gap-8">
      <Demo title="左右分栏" description="拖动分隔条调整左右面板比例。">
        <div className={FRAME}><Splitter panels={HORIZONTAL} testId="demo-splitter-horizontal" /></div>
      </Demo>
      <PersistDemo />
      <Demo title="上下分栏">
        <div className="h-64 overflow-hidden rounded-[var(--radius-surface)] border border-hairline"><Splitter layout="vertical" panels={HORIZONTAL} testId="demo-splitter-vertical" /></div>
      </Demo>
      <Demo title="可折叠分栏" description="点击分隔条箭头或按空格收起面板。">
        <div className={FRAME}><Splitter panels={COLLAPSIBLE} testId="demo-splitter-collapsible" /></div>
      </Demo>
      <Demo title="三栏与锁定">
        <div className="flex flex-col gap-4">
          <div className={FRAME}><Splitter panels={THREE} testId="demo-splitter-three" /></div>
          <div className={FRAME}><Splitter panels={LOCKED} testId="demo-splitter-locked" /></div>
        </div>
      </Demo>
    </div>
  );
}
