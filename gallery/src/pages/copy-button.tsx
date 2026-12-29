import { useState } from "react";
import { Button, CopyButton, CopySelectDialog } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* CopyButton 陈列页:文字 / 仅图标 / 尺寸;成功显示「已复制」1.5 秒。 */

export default function CopyButtonPage() {
  return (
    <div data-gallery-page="copy-button" className="flex flex-col gap-8">
      <Demo title="复制" description="点击复制文本，剪贴板不可用时弹出手动复制。">
        <div className="flex items-center gap-2 text-body">
          <span className="tabular-nums">HT-2026-118</span>
          <CopyButton text="HT-2026-118" testId="copy-contract" />
        </div>
      </Demo>
      <Demo title="变体">
        <StateGrid columns={3}>
          <Variant label="仅图标">
            <CopyButton text="https://example.com/share/1" iconOnly size="xs" />
          </Variant>
          <Variant label="线框中号">
            <CopyButton text="张三" variant="outline" size="md" />
          </Variant>
          <Variant label="English">
            <CopyButton text="alice" locale="en" variant="outline" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="剪贴板不可用" description="自动选中文本，按 Ctrl/⌘+C 手动复制。">
        <ManualCopyPreview />
      </Demo>
    </div>
  );
}

function ManualCopyPreview() {
  const [text, setText] = useState<string | null>(null);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setText("https://example.com/share/1?token=demo")} testId="copy-select-preview">
        预览手动复制
      </Button>
      <CopySelectDialog text={text} onClose={() => setText(null)} testId="copy-select-demo" />
    </>
  );
}
