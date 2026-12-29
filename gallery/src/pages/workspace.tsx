import { Card, CardBody } from "@easy-enterprise/ui";
import { WorkspaceOwnerScope } from "@easy-enterprise/ui/shell";
import { WorkspaceFrame } from "@easy-enterprise/ui/workspace";
import type { ReactNode } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * 无外框工作区陈列页。WorkspaceFrame 的根是整屏 `<main>`(fill = h-dvh),这里关进定高舞台
 * (`[&>div]:h-full` / `min-h-full` 覆盖 dvh)。舞台是嵌套预览(`WorkspaceOwnerScope`):外框根节点
 * 降级为 div、不登记工作区所有者 —— 与宿主把外框嵌进外壳时的行为一致,页面只有一个 main。
 */

function Stage({ children, testId, className = "" }: { children: ReactNode; testId: string; className?: string }) {
  return (
    <div className={`h-80 w-full ${className} overflow-auto rounded-lg border border-hairline [&>div]:h-full [&>div]:min-h-full`.trim()} data-test-id={testId}>
      <WorkspaceOwnerScope>{children}</WorkspaceOwnerScope>
    </div>
  );
}

function FillBody() {
  return (
    <>
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-hairline px-4">
        <span className="text-body font-medium text-ink">期中测验 · 第 3 / 20 题</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-paper-deep p-4">
        <Card>
          <CardBody>
            <p className="text-body text-ink">以下哪项属于企业内部控制的基本要素？请选择最符合的一项。</p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function PrintBody() {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3 p-6">
      <div className="border border-hairline bg-paper p-6">
        <p className="text-body text-ink">2026 年第三季度合同履约汇总表 · 华东大区，共计 18 份。</p>
      </div>
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <div className="flex flex-col gap-10">
      <Demo title="无外框工作区" description="提供全屏填充与打印预览两种无外框页面模式。">
        <StateGrid columns={2}>
          <Variant label="全屏填充">
            <Stage testId="workspace-fill-stage">
              <WorkspaceFrame kind="fill" testId="workspace-fill">
                <FillBody />
              </WorkspaceFrame>
            </Stage>
          </Variant>
          <Variant label="打印预览">
            <Stage testId="workspace-print-stage">
              <WorkspaceFrame kind="print" testId="workspace-print">
                <PrintBody />
              </WorkspaceFrame>
            </Stage>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="手机宽度">
        <StateGrid columns={2}>
          <Variant label="全屏填充">
            <Stage testId="workspace-fill-phone-stage" className="max-w-[390px]">
              <WorkspaceFrame kind="fill" testId="workspace-fill-phone">
                <FillBody />
              </WorkspaceFrame>
            </Stage>
          </Variant>
          <Variant label="打印预览">
            <Stage testId="workspace-print-phone-stage" className="max-w-[390px]">
              <WorkspaceFrame kind="print" testId="workspace-print-phone">
                <PrintBody />
              </WorkspaceFrame>
            </Stage>
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
