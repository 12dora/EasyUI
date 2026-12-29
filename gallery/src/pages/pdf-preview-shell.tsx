import { useMemo, useState } from "react";
import { PageHeader, StatusBadge, TabList, TabPanel, type TabDefinition } from "@easy-enterprise/ui";
import { PdfPreview, type PdfjsLike } from "@easy-enterprise/ui/pdf";
import { AppShell } from "@easy-enterprise/ui/shell";
import { DetailPageTemplate } from "@easy-enterprise/ui/templates";

import { Demo } from "../demo";
import { BrandMark, SHELL_LABELS, buildNavModel, renderMemoryLink } from "./shell-parts";

/*
 * 外壳 + 页脚里的全高阅读页:AppShell(带页脚)→ DetailPageTemplate fill(width="full")→ TabPanel → PdfPreview fill,
 * 连续滚动 + 查找(文本层)。几何巡检量 `<main>` 不出现滚动、PDF 不越过页脚(tests/alignment.spec.ts)。
 */

const TABS: readonly TabDefinition[] = [
  { key: "overview", label: "概览" },
  { key: "pdf", label: "原件" },
];

const SOURCE = { url: "https://example.com/files/CN000000001A.pdf" };

export function ShellFillDemo({ pdfjs }: { pdfjs: PdfjsLike }) {
  const [tab, setTab] = useState("pdf");
  const model = useMemo(() => buildNavModel("/contracts"), []);
  const fill = tab === "pdf";
  return (
    <Demo
      title="外壳内全高阅读 · 页脚"
      description="DetailPageTemplate fill + PdfPreview fill:PDF 占满页头与页脚之间的高度,外壳内容区不滚动、不越过页脚;视口过矮时模板根自身滚动,页脚仍在底边。"
    >
      <div className="h-[36rem] min-w-0 overflow-hidden border border-hairline [&>div]:h-full" data-test-id="pdf-shell-frame">
        <AppShell
          testId="pdf-shell"
          brand={<BrandMark />}
          nav={{ model, openPanelId: null, onOpenPanel: () => undefined, onBack: () => undefined, renderLink: renderMemoryLink, pathKey: "/contracts" }}
          labels={SHELL_LABELS}
          footer={<p className="text-caption text-ink-faint">© 2026 示例公司</p>}
        >
          <DetailPageTemplate
            fill={fill}
            width="full"
            testId="pdf-shell-detail"
            header={
              <PageHeader
                title="一种高导热热管散热器及其制备方法"
                status={<StatusBadge status="success" labels={{ success: "有效" }} />}
                titleExtra={
                  <>
                    <span>发明</span>
                    <span>热管理</span>
                  </>
                }
                tabs={<TabList idBase="gallery-pdf-shell" aria-label="文档分区" tabs={TABS} activeKey={tab} onSelect={setTab} anchor="header-line" />}
              />
            }
          >
            <TabPanel idBase="gallery-pdf-shell" activeKey={tab}>
              {fill ? (
                <PdfPreview source={SOURCE} loadPdfjs={() => Promise.resolve(pdfjs)} scrollMode="continuous" find fill aria-label="专利原件" testId="pdf-shell-pdf" />
              ) : (
                <p className="text-body text-ink-soft">摘要与著录项目。</p>
              )}
            </TabPanel>
          </DetailPageTemplate>
        </AppShell>
      </div>
    </Demo>
  );
}
