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
    <Demo title="变动提示保存" description="有未保存改动时自动出现，支持保存与放弃。">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setCount((n) => n + 1)} testId="gallery-save-dirty">
          改一项
        </Button>
        <Button variant="outline" size="sm" onClick={() => setError("保存失败，请重试")} testId="gallery-save-fail">
          模拟失败
        </Button>
      </div>
      <Card flush className="relative mt-6 min-h-24 overflow-hidden">
        <p className="p-4 text-caption text-ink-soft">客户基础资料与开票信息设置，修改后请点击下方保存。</p>
        <SaveBar dirtyCount={count} onSave={save} onDiscard={() => { setCount(0); setError(undefined); }} busy={busy} error={error} testId="gallery-save" />
      </Card>
    </Demo>
  );
}

function CopyDemo() {
  return (
    <Demo title="多语言文案">
      <StateGrid columns={2}>
        <Variant label="中文 · 3 项">
          <SaveBar dirtyCount={3} onSave={() => undefined} onDiscard={() => undefined} testId="gallery-save-zh" />
        </Variant>
        <Variant label="English">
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
