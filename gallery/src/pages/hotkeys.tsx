"use client";

import { Button, Dialog } from "@easy-enterprise/ui";
import { HotkeyKeys, HotkeyProvider, useHotkey } from "@easy-enterprise/ui/hotkeys";
import { useState } from "react";

import { Demo } from "../demo";

/* 快捷键陈列页:useHotkey 注册 + 「?」帮助对话框(按作用域分组)。 */

function Shortcuts() {
  const [log, setLog] = useState("按 ⌘S / Ctrl+S 或 N 试试,按 ? 查看全部快捷键");
  useHotkey("mod+s", () => setLog("已保存"), { description: "保存" });
  useHotkey("n", () => setLog("新建一行"), { description: "新建行", scope: "table" });
  useHotkey("mod+k", () => setLog("打开搜索"), { description: "搜索", scope: "global" });
  return (
    <div className="flex flex-col gap-3">
      <p className="text-body text-ink" data-test-id="hotkeys-log">
        {log}
      </p>
      <div className="flex flex-wrap items-center gap-4 text-caption text-ink-faint">
        <span className="flex items-center gap-2">
          保存 <HotkeyKeys keys="mod+s" />
        </span>
        <span className="flex items-center gap-2">
          搜索 <HotkeyKeys keys="mod+k" />
        </span>
      </div>
      <input className="rounded border border-hairline px-2 text-body" placeholder="输入框内不触发快捷键" data-test-id="hotkeys-input" />
    </div>
  );
}

function SuspendDemo() {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [global, setGlobal] = useState(0);
  useHotkey("j", () => setPage((n) => n + 1), { description: "页面计数" });
  useHotkey("mod+j", () => setGlobal((n) => n + 1), { description: "全局计数", scope: "global" });
  const counts = (testId: string) => (
    <p className="text-body text-ink" data-test-id={testId}>
      J(页面):{page} 次 · ⌘J / Ctrl+J(全局):{global} 次
    </p>
  );
  return (
    <Demo title="模态层打开时挂起" description="打开对话框后按 J 不计数(页面作用域挂起),⌘J / Ctrl+J 照常;Esc 关闭对话框,不能绑定。" testId="hotkeys-suspend">
      <div className="flex flex-col gap-3">
        {counts("hotkeys-suspend-counts")}
        <div>
          <Button onClick={() => setOpen(true)} testId="hotkeys-suspend-open">
            打开对话框
          </Button>
        </div>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="快捷键挂起" size="sm" testId="hotkeys-suspend-dialog">
        {counts("hotkeys-suspend-dialog-counts")}
      </Dialog>
    </Demo>
  );
}

export default function HotkeysPage() {
  return (
    <HotkeyProvider testId="hotkeys" scopeLabels={{ table: "表格" }}>
      <div className="flex flex-col gap-8">
        <Demo title="注册与帮助" description="mod 在 Mac 显示 ⌘,其它平台显示 Ctrl;触屏设备与钉钉内不启用。" testId="hotkeys-demo">
          <Shortcuts />
        </Demo>
        <SuspendDemo />
      </div>
    </HotkeyProvider>
  );
}
