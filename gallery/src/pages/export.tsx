import { useState } from "react";

import { Button } from "@easy-enterprise/ui/primitives/button";
import { DownloadLinkDialog, ExportChooser } from "@easy-enterprise/ui/export-ui";
import {
  parseContentDisposition,
  rowsToCsv,
  triggerBrowserDownload,
  type BrowserDownloadResult,
  type CsvColumn,
} from "@easy-enterprise/ui/export";

import { Demo } from "../demo";

/*
 * 导出陈列页:rowsToCsv 的引号 / 公式防护结果、triggerBrowserDownload、parseContentDisposition、
 * ExportChooser(当前页 / 全部)与 DownloadLinkDialog(WebView 不能下载时的签名链接兜底)。
 */

interface Row {
  name: string;
  note: string;
  amount: string;
}

const ROWS: readonly Row[] = [
  { name: "张三", note: "含逗号, 与 \"引号\"", amount: "-1280.50" },
  { name: "=HYPERLINK(\"http://example.com\")", note: "外部链接记录", amount: "+300" },
  { name: "alice", note: "第一行\n第二行", amount: "n/a" },
];

const COLUMNS: readonly CsvColumn<Row>[] = [
  { header: "姓名", value: "name" },
  { header: "备注", value: "note" },
  { header: "金额", value: "amount", numeric: true },
];

const RESULT_NOTICE: Record<BrowserDownloadResult, string> = {
  started: "已交给浏览器下载",
  unsupported: "当前环境不支持直接下载(移动端钉钉 / 微信 / 飞书内置浏览器)，请用系统浏览器打开",
  failed: "下载失败，请重试",
};

const SIGNED_URL = "https://example.com/exports/orders-2026-09.csv?expires=1760000000&sig=demo";

const DISPOSITIONS = [
  "attachment; filename=\"orders.csv\"; filename*=UTF-8''%E8%AE%A2%E5%8D%95%202026-09.csv",
  'attachment; filename="a \\"quoted\\" name.csv"',
  "inline",
];

function ChooserDemo() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const exportAll = () => {
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setMessage("导出已完成");
    }, 1500);
  };
  return (
    <Demo title="导出选择器">
      <div className="flex flex-col items-start gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <ExportChooser
            pageCount={ROWS.length}
            total={1234}
            busy={busy}
            onExportPage={() => setMessage(RESULT_NOTICE[triggerBrowserDownload(rowsToCsv(ROWS, COLUMNS), "orders-page.csv")])}
            onExportAll={exportAll}
            testId="export-chooser"
          />
          <ExportChooser onExportPage={() => undefined} onExportAll={() => undefined} busy testId="export-chooser-busy" />
          <ExportChooser onExportPage={() => undefined} onExportAll={() => undefined} disabled testId="export-chooser-disabled" />
          <ExportChooser scopes={["page"]} onExportPage={() => setMessage("已导出当前页")} testId="export-chooser-page-only" />
        </div>
        {message ? (
          <p role="status" className="text-body text-ink-soft" data-test-id="export-chooser-result">
            {message}
          </p>
        ) : null}
      </div>
    </Demo>
  );
}

function FallbackDemo() {
  const [url, setUrl] = useState<string | null>(null);
  const [external, setExternal] = useState(false);
  const [opened, setOpened] = useState("");
  const show = (withExternal: boolean) => {
    setExternal(withExternal);
    setUrl(SIGNED_URL);
  };
  return (
    <Demo
      title="下载链接弹窗"
      description="内置浏览器无法直下时，支持复制或外部打开。"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => show(true)} testId="export-fallback-external">
          使用外部浏览器打开
        </Button>
        <Button variant="outline" onClick={() => show(false)} testId="export-fallback-link">
          仅复制或打开链接
        </Button>
        {opened ? (
          <span role="status" className="text-body text-ink-soft" data-test-id="export-fallback-opened">
            已请求外部打开
          </span>
        ) : null}
      </div>
      <DownloadLinkDialog
        url={url}
        filename="订单 2026-09.csv"
        onClose={() => setUrl(null)}
        openExternal={external ? (link) => setOpened(link) : undefined}
        testId="export-fallback"
      />
    </Demo>
  );
}

function DispositionDemo() {
  return (
    <Demo title="解析文件名">
      <dl className="grid max-w-[390px] grid-cols-1 gap-2 text-body" data-test-id="export-disposition">
        {DISPOSITIONS.map((header) => (
          <div key={header} className="min-w-0 border-b border-hairline pb-2">
            <dt className="break-all font-mono text-caption text-ink-soft">{header}</dt>
            <dd className="text-ink">{parseContentDisposition(header)?.filename ?? "(无文件名)"}</dd>
          </div>
        ))}
      </dl>
    </Demo>
  );
}

export default function ExportPage() {
  const [result, setResult] = useState<BrowserDownloadResult | null>(null);
  const csv = rowsToCsv(ROWS, COLUMNS);
  return (
    <div data-gallery-page="export" className="flex flex-col gap-8">
      <Demo title="生成 CSV" description="自动处理引号、换行与公式字符。">
        <pre data-test-id="export-csv-preview" className="overflow-x-auto border border-hairline p-3 text-body">
          {JSON.stringify(csv)}
        </pre>
      </Demo>
      <Demo title="浏览器下载">
        <div className="flex flex-col items-start gap-3">
          <Button testId="export-download" onClick={() => setResult(triggerBrowserDownload(rowsToCsv(ROWS, COLUMNS), "export-demo.csv"))}>
            下载 CSV
          </Button>
          {result ? (
            <p role="status" data-test-id="export-download-result" data-result={result} className="text-body text-ink-soft">
              {RESULT_NOTICE[result]}
            </p>
          ) : null}
        </div>
      </Demo>
      <ChooserDemo />
      <FallbackDemo />
      <DispositionDemo />
    </div>
  );
}
