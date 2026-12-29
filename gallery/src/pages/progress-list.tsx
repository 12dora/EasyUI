import { Button, ProgressList, Switch, type ProgressListItem } from "@easy-enterprise/ui";
import { useEffect, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* ProgressList 陈列页:专利采集流水线(清单 → 索引)与通用多项进度;每行是 progressbar,状态 = 圆点 + 文字。 */

const TOTAL = 12480;

function patentStages(translateOn: boolean): ProgressListItem[] {
  return [
    { key: "list", label: "清单", done: TOTAL, total: TOTAL, status: "done" },
    { key: "detail", label: "详情", done: 11920, total: TOTAL, rate: { value: 2400, unit: "篇/小时" }, etaSeconds: 840, status: "running" },
    {
      key: "pdf",
      label: "PDF",
      done: 8615,
      total: TOTAL,
      segments: [
        { key: "ok", value: 8340, tone: "accent", label: "已下载 8,340" },
        { key: "none", value: 212, tone: "neutral", label: "无 PDF 212" },
        { key: "fail", value: 63, tone: "danger", label: "下载失败 63" },
      ],
      rate: { value: 1250, unit: "篇/小时" },
      etaSeconds: 3 * 3600 + 400,
      status: "running",
    },
    { key: "ocr", label: "全文·OCR", done: 6102, total: TOTAL, rate: { value: 680, unit: "篇/小时" }, etaSeconds: 9 * 3600 + 1200, status: "running" },
    translateOn
      ? { key: "translate", label: "翻译", done: 2310, total: TOTAL, rate: { value: 420, unit: "篇/小时" }, etaSeconds: 23 * 3600, status: "running" }
      : { key: "translate", label: "翻译", done: 2310, total: TOTAL, status: "paused", reason: "已手动暂停", hint: "暂停期间新到的全文排队,开启后按入库顺序继续。" },
    { key: "annotate", label: "标注", done: 1480, total: TOTAL, status: "blocked", reason: "模型服务不可用", hint: "上游返回 503,每 10 分钟自动重试一次。" },
    { key: "index", label: "索引", done: 0, total: TOTAL, status: "waiting", reason: "等待标注" },
  ];
}

function PatentPipeline() {
  const [translateOn, setTranslateOn] = useState(false);
  const stages = patentStages(translateOn).map((stage) =>
    stage.key === "translate" ? { ...stage, action: <Switch checked={translateOn} onChange={setTranslateOn} aria-label="翻译" testId="progress-list-translate-switch" /> } : stage,
  );
  return (
    <ProgressList
      aria-label="热管散热器专利采集进度"
      summary={{ label: "总体", done: 42907, total: TOTAL * 7, etaSeconds: 2 * 86400 + 3600, status: "running" }}
      items={stages}
      testId="progress-list-patent"
    />
  );
}

const IMPORTS: ProgressListItem[] = [
  { key: "customers", label: "客户档案", done: 1860, total: 1860, status: "done" },
  { key: "contracts", label: "销售合同", done: 742, total: 1200, rate: { value: 35, unit: "份/分钟" }, etaSeconds: 13 * 60, status: "running" },
  { key: "invoices", label: "发票", done: 0, total: null, status: "waiting", reason: "等待合同导入" },
];

const EXAMS: ProgressListItem[] = [
  { key: "safety", label: "安全生产考试", done: 46, total: 52 },
  { key: "quality", label: "质检标准培训", done: 31, total: 52 },
  { key: "product", label: "散热器产品知识", done: 52, total: 52 },
];

/* 传输清单:排队 / 扫描不确定态,传输中按 1 s 轮询的百分比(stream 补间 + 柔光),百分比做数值槽。 */
function TransferList() {
  const [percent, setPercent] = useState(42);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setPercent((value) => (value >= 100 ? 0 : Math.min(100, value + 6 + ((value * 5) % 11)))), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  const items: ProgressListItem[] = [
    { key: "queued", label: "季度报表.xlsx", done: 0, total: 100, status: "waiting", reason: "排队中", indeterminate: true },
    { key: "running", label: "客户合同扫描件.pdf", done: percent, total: 100, status: "running", reason: "传输中" },
    { key: "scanning", label: "安装包.zip", done: 0, total: null, status: "running", reason: "扫描中" },
    { key: "done", label: "说明书.docx", done: 100, total: 100, status: "done", reason: "已传入 桌面 › 传输 › 收件" },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button size="sm" variant="outline" onClick={() => setRunning((on) => !on)} testId="progress-list-transfer-toggle">
          {running ? "停止模拟" : "开始模拟轮询"}
        </Button>
      </div>
      <ProgressList items={items} valueDisplay="percent" tween="stream" size="md" aria-label="文件传输" testId="progress-list-transfer" />
    </div>
  );
}

export default function ProgressListPage() {
  return (
    <div data-gallery-page="progress-list" className="flex flex-col gap-8">
      <Demo
        title="专利采集流水线"
        description="总体行在前;轨道 6px、最宽 24rem(宽页不拉成发丝)。一行一个阶段:行名 · 分段轨道 · 计数 · 速率 · 剩余时间 · 状态 · 操作;容器窄于 42rem 时每行堆叠。翻译行的开关在进度条语义之外。"
      >
        <PatentPipeline />
      </Demo>
      <Demo title="通用:数据导入与考试完成率" description="没有用到的列(速率、状态、操作)不占位;总数未知时显示已处理数、不估剩余时间。size=sm 用于侧栏 / 表格展开行。">
        <StateGrid columns={2}>
          <Variant label="md · 数据导入">
            <ProgressList items={IMPORTS} aria-label="数据导入进度" testId="progress-list-import" />
          </Variant>
          <Variant label="sm · 考试完成率">
            <ProgressList size="sm" items={EXAMS} aria-label="考试完成率" testId="progress-list-exam" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo
        title="传输清单:百分比 + 不确定态 + 流式补间"
        description='valueDisplay="percent" 让数值槽直接显示百分比(不必改写 labels.counts);排队 / 扫描用 indeterminate(总数未知且运行中会自动不确定);tween="stream" 让 1 s 轮询的数据连续前进;运行中且进度已知的行自带柔光(animateRunning={false} 关闭)。'
      >
        <TransferList />
      </Demo>
    </div>
  );
}
