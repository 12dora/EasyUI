import { Button, RemovablePill, usePresenceList } from "@easy-enterprise/ui";
import { useState } from "react";

/* 胶囊删除退场:宿主用 usePresenceList 留住被删项,胶囊收起淡出后才真正移除,同一行其余胶囊随之左移。 */

const INITIAL = ["本月待办", "我的客户", "华东区域", "逾期应收"];
const keyOf = (label: string) => label;

export function PillExitDemo() {
  const [labels, setLabels] = useState<readonly string[]>(INITIAL);
  const entries = usePresenceList(labels, keyOf);
  return (
    <div className="flex flex-wrap items-center gap-2" data-test-id="pill-exit-demo">
      {entries.map(({ key, item, exiting, onExited }) => (
        <RemovablePill
          key={key}
          label={item}
          exiting={exiting}
          onExited={onExited}
          onSelect={() => undefined}
          onRemove={() => setLabels((current) => current.filter((label) => label !== item))}
        />
      ))}
      <Button variant="ghost" size="xs" onClick={() => setLabels(INITIAL)}>
        重置
      </Button>
    </div>
  );
}
