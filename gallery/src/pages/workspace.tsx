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
            <p className="text-body text-ink">锁一屏:页面自己安排顶部条与滚动区,外框不滚动。</p>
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
        <p className="text-body text-ink">按内容增高,画布底色;打印时去掉最小高度与底色。</p>
      </div>
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <div className="flex flex-col gap-10">
      <Demo
        title="WorkspaceFrame"
        description="没有侧栏 / 顶栏 / 页脚的已认证页面。身份门与 antd Provider 留在宿主外层;独立页面里根 main 登记为工作区所有者;嵌在外壳 / 预览舞台里降级为 div。"
      >
        <StateGrid columns={2}>
          <Variant label='kind="fill"(答题、全屏编辑)'>
            <Stage testId="workspace-fill-stage">
              <WorkspaceFrame kind="fill" testId="workspace-fill">
                <FillBody />
              </WorkspaceFrame>
            </Stage>
          </Variant>
          <Variant label='kind="print"(打印预览,动效缺省 none)'>
            <Stage testId="workspace-print-stage">
              <WorkspaceFrame kind="print" testId="workspace-print">
                <PrintBody />
              </WorkspaceFrame>
            </Stage>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="手机宽度(390)" description="外框不加边距、不改断点;顶部条与滚动区随页面收窄。">
        <StateGrid columns={2}>
          <Variant label='kind="fill" · 390'>
            <Stage testId="workspace-fill-phone-stage" className="max-w-[390px]">
              <WorkspaceFrame kind="fill" testId="workspace-fill-phone">
                <FillBody />
              </WorkspaceFrame>
            </Stage>
          </Variant>
          <Variant label='kind="print" · 390'>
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
