import { InlineNotice } from "@easy-enterprise/ui";
import { PrintDocument, PrintToolbar } from "@easy-enterprise/ui/print";
import "@easy-enterprise/ui/print.css";
import { WorkspaceOwnerScope } from "@easy-enterprise/ui/shell";
import { WorkspaceFrame } from "@easy-enterprise/ui/workspace";
import type { ReactNode } from "react";

import { Demo } from "../demo";

/*
 * 打印陈列页。屏幕上就是「所见即所印」的 A4 预览;点「打印」走浏览器打印对话框
 * (另存 PDF 可看到具名页 export-doc 的页眉标题与页码,页边框需 Chromium 131+)。
 * 陈列站里关掉自动打印,否则每次打开本页都会弹打印框。挂载期间浏览器标题临时改为文档标题。
 */

const ROWS = [
  ["差旅报销", "王小明", "1,280.00"],
  ["采购申请", "张三", "36,500.00"],
  ["合同审批", "alice", "120,000.00"],
] as const;

function Stage({ children, testId, className = "h-[36rem]" }: { children: ReactNode; testId: string; className?: string }) {
  return (
    <div className={`${className} w-full overflow-auto rounded-lg border border-hairline`} data-test-id={testId}>
      {/* 嵌套预览:外框降级为 div、不登记工作区,页面只有一个 main。 */}
      <WorkspaceOwnerScope>{children}</WorkspaceOwnerScope>
    </div>
  );
}

function SampleTable() {
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr>
          {["事项", "申请人", "金额(元)"].map((head) => (
            <th key={head} className="border-b py-1 text-left font-semibold">
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ROWS.map(([item, person, amount]) => (
          <tr key={item}>
            <td className="py-1">{item}</td>
            <td className="py-1">{person}</td>
            <td className="py-1 tabular-nums">{amount}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DocumentDemo() {
  return (
    <Demo
      title="PrintDocument"
      description="工具栏(打印时隐藏)+ 灰底画布上一张 210mm 白纸;纸面固定白底黑字,深色主题下也一样。就绪后等字体与图片落定再自动打印一次,URL 带 autoprint=0 跳过。"
    >
      <Stage testId="print-document-stage">
        <WorkspaceFrame kind="print" testId="print-frame">
          <PrintDocument title="审批汇总 · 2026 年 9 月" subtitle="共 3 条 · 导出于 2026-10-01 10:30" ready autoPrint={false} testId="print-doc">
            <SampleTable />
            <p className="eui-print-muted mt-4">弱化文字用 eui-print-muted(#333),不再浅。</p>
          </PrintDocument>
        </WorkspaceFrame>
      </Stage>
    </Demo>
  );
}

/* 证书版面属于宿主(纸面内排版):单位用 pt / mm,配色固定,按原色打印。 */
const CERT_FRAME = { border: "6pt double #8a6d1f", padding: "18mm", color: "#1f1a10" } as const;

function Certificate() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-center" style={CERT_FRAME}>
      <p style={{ fontSize: "28pt", fontWeight: 700, letterSpacing: "0.3em", color: "#8a6d1f" }}>结业证书</p>
      <p style={{ fontSize: "14pt" }}>王小明 同学完成全部课程,准予结业。</p>
      <p style={{ fontSize: "10pt", color: "#555" }}>2026 年 10 月 1 日</p>
    </div>
  );
}

function OrientationDemo() {
  return (
    <Demo
      title="横版与整张纸面"
      description='orientation="landscape" 走 A4 横版具名页;variant="sheet" 整张纸交给内容(证书、奖状):无文档头、页边距 0、无页眉页脚、恰好一页、按原色印。宿主不再自写 @page 与 !important 打印复位。'
    >
      <div className="flex flex-col gap-4">
        <Stage testId="print-landscape-stage">
          <WorkspaceFrame kind="print" testId="print-landscape-frame">
            <PrintDocument title="审批汇总(横版)" subtitle="共 3 条" orientation="landscape" ready autoPrint={false} testId="print-landscape">
              <SampleTable />
            </PrintDocument>
          </WorkspaceFrame>
        </Stage>
        <Stage testId="print-sheet-stage">
          <WorkspaceFrame kind="print" testId="print-sheet-frame">
            <PrintDocument title="结业证书 · 王小明" variant="sheet" orientation="landscape" ready autoPrint={false} testId="print-sheet">
              <Certificate />
            </PrintDocument>
          </WorkspaceFrame>
        </Stage>
      </div>
    </Demo>
  );
}

function StateDemo() {
  return (
    <Demo title="未就绪与手机宽度" description="未就绪:纸面 aria-busy,「打印」不可用、不自动打印。390 宽:文档纸面随屏重排;整张纸面等比缩小到屏宽(不横向滚动,打印不缩放)。notice:工具栏与纸面之间的屏幕提示,打印时不印。">
      <div className="flex flex-wrap items-start gap-4">
        <Stage testId="print-pending-stage" className="h-[24rem] max-w-[390px]">
          <WorkspaceFrame kind="print" testId="print-pending-frame">
            <PrintDocument title="审批汇总 · 未就绪" ready={false} testId="print-pending">
              <p className="eui-print-muted">正在加载数据…</p>
            </PrintDocument>
          </WorkspaceFrame>
        </Stage>
        <Stage testId="print-narrow-stage" className="h-[24rem] max-w-[390px]">
          <WorkspaceFrame kind="print" testId="print-narrow-frame">
            <PrintDocument title="审批汇总 · 2026 年 9 月" subtitle="共 3 条" ready autoPrint={false} testId="print-narrow">
              <SampleTable />
            </PrintDocument>
          </WorkspaceFrame>
        </Stage>
        <Stage testId="print-narrow-sheet-stage" className="h-[24rem] max-w-[390px]">
          <WorkspaceFrame kind="print" testId="print-narrow-sheet-frame">
            <PrintDocument
              title="结业证书 · 王小明"
              variant="sheet"
              orientation="landscape"
              ready
              autoPrint={false}
              testId="print-narrow-sheet"
              notice={<InlineNotice tone="warning" message="该证书已撤销,仅供查阅。" />}
            >
              <Certificate />
            </PrintDocument>
          </WorkspaceFrame>
        </Stage>
      </div>
    </Demo>
  );
}

function ToolbarDemo() {
  return (
    <Demo title="PrintToolbar" description="新窗口打开的打印页给「关闭」(关不掉则后退);站内打印页给 back 渲染「返回」链接。宿主自带纸面时只用工具栏。">
      <div className="flex flex-col gap-4">
        <Stage testId="print-toolbar-close-stage" className="h-auto">
          <PrintToolbar title="审批汇总 · 2026 年 9 月" ready testId="print-toolbar-close" />
        </Stage>
        <Stage testId="print-toolbar-back-stage" className="h-auto">
          <PrintToolbar title="结业证书" ready testId="print-toolbar-back" back={{ href: "#/print" }} />
        </Stage>
        <Stage testId="print-toolbar-pending-stage" className="h-auto">
          <PrintToolbar title="审批汇总 · 未就绪" ready={false} testId="print-toolbar-pending" />
        </Stage>
      </div>
    </Demo>
  );
}

export default function PrintPage() {
  return (
    <div className="flex flex-col gap-10">
      <DocumentDemo />
      <OrientationDemo />
      <StateDemo />
      <ToolbarDemo />
    </div>
  );
}
