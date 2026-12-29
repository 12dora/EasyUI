import { Button, Input, Select, Toolbar, ToolbarField, focusToolbarStart } from "@easy-enterprise/ui";
import { useRef, useState } from "react";

import { Demo, Variant } from "../demo";

/* Toolbar / ToolbarField 陈列页:内联标签筛选行,控件档跟随上下文(缺省 md),窄工作区自动换行。 */

function InteractiveToolbar() {
  const ref = useRef<HTMLDivElement>(null);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("all");
  return (
    <div className="flex flex-col gap-2">
      <Toolbar ref={ref} testId="toolbar-default">
        <ToolbarField label="关键字" htmlFor="toolbar-keyword">
          <Input id="toolbar-keyword" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="名称 / 编码" width={180} />
        </ToolbarField>
        <ToolbarField label="状态" htmlFor="toolbar-status">
          <Select id="toolbar-status" value={status} onChange={(event) => setStatus(event.target.value)} width="auto">
            <option value="all">全部</option>
            <option value="active">启用</option>
            <option value="disabled">停用</option>
          </Select>
        </ToolbarField>
        <Button variant="outline">导出</Button>
      </Toolbar>
      <div>
        <Button variant="ghost" onClick={() => focusToolbarStart(ref.current)}>
          聚焦首个控件
        </Button>
      </div>
    </div>
  );
}

export default function ToolbarPage() {
  return (
    <div className="flex flex-col gap-8">
      <Demo title="工具栏" description="标签在控件左侧,控件档缺省跟随上下文(ControlSizeProvider,没有时 md 32px);筛选行要 24 显式 size=sm。空间不足时整项换行;按钮文字最长 12em 再省略。" testId="toolbar-demo">
        <InteractiveToolbar />
      </Demo>
      <Demo title="sm 24px" description="与 FilterBar 同档的紧凑筛选行传 size=sm。" testId="toolbar-md">
        <Toolbar size="sm">
          <ToolbarField label="关键字" htmlFor="toolbar-md-keyword">
            <Input id="toolbar-md-keyword" placeholder="名称 / 编码" width={180} />
          </ToolbarField>
          <Button variant="outline">导出</Button>
        </Toolbar>
      </Demo>
      <Demo title="窄工作区" description="同一工具栏放进 320px 容器。" testId="toolbar-narrow">
        <Variant label="换行" className="max-w-[320px]">
          <Toolbar>
            <ToolbarField label="部门" htmlFor="toolbar-narrow-dept">
              <Input id="toolbar-narrow-dept" placeholder="全部" width={160} />
            </ToolbarField>
            <ToolbarField label="负责人" htmlFor="toolbar-narrow-owner">
              <Input id="toolbar-narrow-owner" placeholder="全部" width={160} />
            </ToolbarField>
          </Toolbar>
        </Variant>
      </Demo>
    </div>
  );
}
