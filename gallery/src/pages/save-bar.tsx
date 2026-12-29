import { Button, Card, SaveBar } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 整页吸底保存栏:有改动才出现。每卡一个「保存」是反例。 */

function LiveDemo() {
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const save = () => {
    setBusy(true);
    setError(undefined);
    window.setTimeout(() => {
      setBusy(false);
      setCount(0);
    }, 600);
  };
  return (
    <Demo title="有改动才出现" description="dirtyCount 为 0 时不渲染。放弃清零;保存带 busy。出现时淡入,清零后先淡出再卸载,计数变化先出后入;减少动态时直接切换。吸底复用 FormFooter 的 sticky / scroll-padding。">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setCount((n) => n + 1)} testId="gallery-save-dirty">
          改一项
        </Button>
        <Button variant="outline" size="sm" onClick={() => setError("保存失败，请重试")} testId="gallery-save-fail">
          模拟失败
        </Button>
      </div>
      <Card flush className="relative mt-6 min-h-24 overflow-hidden">
        <p className="p-4 text-caption text-ink-soft">页面内容。保存栏贴在这列滚动区底部。</p>
        <SaveBar dirtyCount={count} onSave={save} onDiscard={() => { setCount(0); setError(undefined); }} busy={busy} error={error} testId="gallery-save" />
      </Card>
    </Demo>
  );
}

function CopyDemo() {
  return (
    <Demo title="文案" description="中文「N 项改动 · 放弃 · 保存」;英文 1 change / N changes · Discard · Save。">
      <StateGrid columns={2}>
        <Variant label="zh-CN · 3 项">
          <SaveBar dirtyCount={3} onSave={() => undefined} onDiscard={() => undefined} testId="gallery-save-zh" />
        </Variant>
        <Variant label="en · 1 change">
          <SaveBar dirtyCount={1} onSave={() => undefined} onDiscard={() => undefined} locale="en" testId="gallery-save-en" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function SaveBarPage() {
  return (
    <div data-gallery-page="save-bar" className="flex flex-col gap-8">
      <LiveDemo />
      <CopyDemo />
    </div>
  );
}
