import { useState } from "react";
import { Button } from "@easy-enterprise/ui/primitives/button";
import { PdfPreview, type PdfjsDocument, type PdfjsLike, type PdfjsPage } from "@easy-enterprise/ui/pdf";

import { Demo } from "../demo";
import { textPdfjs } from "./pdf-preview-parts";
import { ShellFillDemo } from "./pdf-preview-shell";

/*
 * PDF 预览外框陈列页。陈列站不装 pdfjs-dist:用一个满足 PdfjsLike 结构的假加载器,
 * 在画布上画占位页(A4 比例 + 页码)。真实宿主传 `() => import("pdfjs-dist/legacy/build/pdf.mjs")`。
 */

const A4_WIDTH = 595;
const A4_HEIGHT = 842;

function drawPlaceholder(context: CanvasRenderingContext2D, pageNumber: number, width: number, height: number) {
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#e5e7eb";
  const margin = width * 0.1;
  for (let line = 0; line < 14; line += 1) {
    const lineWidth = line % 4 === 3 ? (width - margin * 2) * 0.6 : width - margin * 2;
    context.fillRect(margin, margin * 2 + line * height * 0.045, lineWidth, height * 0.015);
  }
  context.fillStyle = "#6b7280";
  context.font = `${Math.round(width * 0.05)}px sans-serif`;
  context.textAlign = "center";
  context.fillText(`第 ${pageNumber} 页`, width / 2, height - margin);
}

function placeholderPage(pageNumber: number): PdfjsPage {
  return {
    getViewport: ({ scale }) => ({ width: A4_WIDTH * scale, height: A4_HEIGHT * scale }),
    render: ({ canvasContext, viewport }) => {
      let cancelled = false;
      const promise = new Promise<void>((resolve, reject) => {
        window.setTimeout(() => {
          if (cancelled) return reject(Object.assign(new Error("cancelled"), { name: "RenderingCancelledException" }));
          if (canvasContext) drawPlaceholder(canvasContext, pageNumber, viewport.width, viewport.height);
          resolve();
        }, 60);
      });
      return { promise, cancel: () => (cancelled = true) };
    },
  };
}

function fakePdfjs({ numPages, failFirst }: { numPages: number; failFirst?: boolean }): PdfjsLike {
  let failures = failFirst ? 1 : 0;
  const doc: PdfjsDocument = { numPages, getPage: (n) => Promise.resolve(placeholderPage(n)) };
  return {
    getDocument: () => {
      const fail = failures > 0;
      failures -= 1;
      const promise = new Promise<PdfjsDocument>((resolve, reject) => {
        window.setTimeout(() => (fail ? reject(new Error("demo failure")) : resolve(doc)), 600);
      });
      return { promise, destroy: () => undefined };
    },
  };
}

const READY = fakePdfjs({ numPages: 12 });
const SHORT = fakePdfjs({ numPages: 3 });
/** 永不返回的加载器:停在加载骨架。 */
const PENDING = new Promise<PdfjsLike>(() => undefined);
const FAILING = fakePdfjs({ numPages: 3, failFirst: true });
const SOURCE = { url: "https://example.com/files/contract.pdf" };
const PATENT = textPdfjs();
const PATENT_SOURCE = { url: "https://example.com/files/CN000000001A.pdf" };

function FindDemo() {
  return (
    <Demo
      title="文本层 · 查找 · 缩略图"
      description="initialQuery 带入检索词「热管散热器」，打开即定位第 1 处；Enter / Shift+Enter 或 F3 / Shift+F3 上一个 / 下一个，Ctrl+F 回到查找框，Esc 关闭。文本层可选中复制；左侧缩略图点击翻页。"
    >
      <PdfPreview source={PATENT_SOURCE} loadPdfjs={() => Promise.resolve(PATENT)} initialQuery="热管散热器" thumbnails className="h-[640px]" aria-label="专利全文 PDF" testId="pdf-demo-find" />
    </Demo>
  );
}

function ContinuousDemo() {
  const [page, setPage] = useState(1);
  return (
    <Demo title="连续滚动" description="scrollMode=continuous：全部页上下排开，只画视口附近的页；滚动时页码跟着变，翻页按钮把该页滚到顶。查找跨页计数。">
      <p className="mb-2 text-body text-ink-soft" data-test-id="pdf-continuous-page">
        当前第 {page} 页
      </p>
      <PdfPreview source={PATENT_SOURCE} loadPdfjs={() => Promise.resolve(PATENT)} scrollMode="continuous" find page={page} onPageChange={setPage} className="h-[560px]" testId="pdf-demo-continuous" />
    </Demo>
  );
}

function FillDemo() {
  const [finished, setFinished] = useState(false);
  return (
    <Demo title="占满剩余高度 · 读完通知" description="fill:在定高纵向 flex 容器里占满标题行之下的剩余高度;翻到最后一页触发 onReachedEnd。触屏左右横滑翻页。">
      <div className="flex h-[480px] flex-col gap-2 rounded-lg border border-hairline p-3" data-test-id="pdf-fill-stage">
        <p className="text-body text-ink-soft" data-test-id="pdf-fill-status">
          {finished ? "已读完" : "未读完"}
        </p>
        <PdfPreview fill source={SOURCE} loadPdfjs={() => Promise.resolve(SHORT)} onReachedEnd={() => setFinished(true)} aria-label="制度正文" testId="pdf-demo-fill" />
      </div>
    </Demo>
  );
}

function StateDemo() {
  return (
    <Demo title="加载中 · 手机宽度" description="加载中是骨架(role=status),翻页缩放不可用。390 宽:工具栏换行,适合宽度跟随窄容器。">
      <div className="flex flex-wrap items-start gap-4">
        <div className="w-full max-w-[390px]">
          <PdfPreview source={SOURCE} loadPdfjs={() => PENDING} className="h-[420px]" testId="pdf-demo-loading" />
        </div>
        <div className="w-full max-w-[390px]">
          <PdfPreview
            source={SOURCE}
            loadPdfjs={() => Promise.resolve(READY)}
            className="h-[560px]"
            testId="pdf-demo-narrow"
            renderActions={() => (
              <Button href={SOURCE.url} target="_blank" rel="noopener" variant="ghost" size="sm" testId="pdf-demo-narrow-download">
                下载
              </Button>
            )}
          />
        </div>
      </div>
    </Demo>
  );
}

export default function PdfPreviewPage() {
  return (
    <div data-gallery-page="pdf-preview" className="flex flex-col gap-8">
      <Demo title="PdfPreview" description="翻页 / 缩放 / 适合宽度;PageUp/PageDown 翻页,+/- 缩放。右侧是宿主注入的下载动作和「全屏」(焦点在预览内按 f 同样切换;Esc 退出,适合宽度随屏幕重算;浏览器不支持元素全屏时按钮不显示)。">
        <PdfPreview
          source={SOURCE}
          loadPdfjs={() => Promise.resolve(READY)}
          className="h-[560px]"
          testId="pdf-demo"
          renderActions={() => (
            <Button href={SOURCE.url} target="_blank" rel="noopener" variant="ghost" size="sm" testId="pdf-demo-download">
              下载
            </Button>
          )}
        />
      </Demo>
      <FindDemo />
      <ContinuousDemo />
      <FillDemo />
      <ShellFillDemo pdfjs={PATENT} />
      <StateDemo />
      <Demo title="关闭全屏" description="fullscreen={false}:不显示全屏按钮,f 也不响应(宿主已有自己的全屏方案时使用)。">
        <PdfPreview source={SOURCE} loadPdfjs={() => Promise.resolve(SHORT)} fullscreen={false} className="h-[420px]" testId="pdf-demo-no-fullscreen" />
      </Demo>
      <Demo title="打开失败" description="首次打开失败显示错误与重试;重试后正常打开。">
        <PdfPreview source={SOURCE} loadPdfjs={() => Promise.resolve(FAILING)} className="h-[420px]" testId="pdf-demo-error" />
      </Demo>
    </div>
  );
}
