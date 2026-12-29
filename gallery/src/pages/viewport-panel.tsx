"use client";

import { useState } from "react";
import { Button, PANEL_EDGE_GAP, ViewportPanel, type ViewportPanelLayout } from "@easy-enterprise/ui";

import { Demo } from "../demo";

/* ViewportPanel 陈列页:主区内可拖动的常驻浮窗。拖柄行拖动、把手按钮用方向键微调;同一会话记住停靠。 */

function PanelBody() {
  return (
    <div className="flex w-[18rem] flex-col gap-2 p-3">
      {["结构", "论证", "表达"].map((item, index) => (
        <div key={item} className="flex items-center justify-between text-body text-ink">
          <span>{item}</span>
          <span className="tabular-nums text-ink-soft">{[8, 6, 9][index]} / 10</span>
        </div>
      ))}
    </div>
  );
}

export default function ViewportPanelPage() {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [layout, setLayout] = useState<ViewportPanelLayout | null>(null);
  const reserve = open && layout?.dock.y === "bottom" ? layout.size.height + PANEL_EDGE_GAP : 0;
  return (
    <div data-gallery-page="viewport-panel" className="flex flex-col gap-8">
      <Demo title="常驻浮窗" description="拖动停靠两侧或贴底，支持方向键微调并记忆位置。" testId="viewport-panel-demo">
        <Button onClick={() => setOpen((value) => !value)} testId="viewport-panel-toggle">
          {open ? "关闭浮窗" : "打开浮窗"}
        </Button>
        {open ? (
          <ViewportPanel
            storageKey="gallery-viewport-panel"
            testId="viewport-panel"
            onLayoutChange={setLayout}
            bar={
              <div className="flex items-center justify-between gap-2">
                <span className="text-body font-medium text-ink">评分</span>
                <Button variant="ghost" size="xs" onClick={() => setCollapsed((value) => !value)} testId="viewport-panel-collapse">
                  {collapsed ? "展开" : "收起"}
                </Button>
              </div>
            }
          >
            {collapsed ? null : <PanelBody />}
          </ViewportPanel>
        ) : null}
        <div aria-hidden="true" style={{ height: reserve }} data-test-id="viewport-panel-reserve" />
      </Demo>
    </div>
  );
}
