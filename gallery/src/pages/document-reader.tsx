import { useCallback, useState } from "react";
import { Card, CardBody } from "@easy-enterprise/ui";
import { DocumentReader, type DocumentParagraph, type DocumentReaderMode, type DocumentSection, type DocumentSide, type ReaderParagraphAction } from "@easy-enterprise/ui/reader";
import { toast } from "@easy-enterprise/ui/toast";

import { Demo } from "../demo";
import { CN_HIT_RANGES, CN_PATENT, LONG_PATENT, US_PATENT, US_TRANSLATION } from "./document-reader-parts";

/*
 * 长文阅读陈列页:专利全文(摘要 / 权利要求 / 说明书)。数据为虚构专利,公开号格式同真实公开号。
 */

const CN_TERMS = ["热管散热器", "吸液芯"] as const;
const US_TERMS = ["heat pipe radiator", "热管散热器"] as const;
const LONG_TERMS = ["回流焊组装"] as const;

/** 机器翻译的权利要求 1 标「待复核」,摘要标来源(中性)。 */
const REVIEW_IDS = new Set(["us-cl-1"]);
const NOTED_TRANSLATION: readonly DocumentSection[] = US_TRANSLATION.map((section) => ({
  ...section,
  paragraphs: section.paragraphs.map((paragraph) => {
    if (REVIEW_IDS.has(paragraph.id)) return { ...paragraph, notes: { translation: { label: "待复核", tone: "warning" as const, title: "术语未命中词表" } } };
    if (section.key === "abstract") return { ...paragraph, notes: { translation: { label: "机译", title: "机器翻译，未经人工复核" } } };
    return paragraph;
  }),
}));

function useParagraphActions() {
  return useCallback((paragraph: DocumentParagraph, side: DocumentSide): readonly ReaderParagraphAction[] => {
    const cite = { key: "cite", label: "引用本段", onSelect: (p: DocumentParagraph) => toast.success(`已引用 ${p.id}`) };
    if (side === "original") return [cite];
    return [
      cite,
      { key: "retranslate", label: "重新翻译", onSelect: (p: DocumentParagraph) => toast.info(`已提交 ${p.id} 重新翻译`) },
      { key: "confirm", label: "标为已复核", onSelect: () => toast.success("已复核"), disabled: !REVIEW_IDS.has(paragraph.id), reason: REVIEW_IDS.has(paragraph.id) ? undefined : "本段无需复核" },
    ];
  }, []);
}

function TranslationDemo() {
  const [mode, setMode] = useState<DocumentReaderMode>("parallel");
  const paragraphActions = useParagraphActions();
  return (
    <Demo
      title="原文 / 译文 / 对照 · US20250123456A1"
      description="英文原文 + 译文按段落 id 对齐；对照两列逐段对齐，缺译文的段落右列标「暂无译文」。关键词同时在两种文字里标出，先原文后译文计数。译文段落带标注（「待复核」/「机译」），悬停或聚焦段落出现「⋯」段落操作（触屏常显）。"
    >
      <DocumentReader
        sections={US_PATENT}
        translation={NOTED_TRANSLATION}
        paragraphActions={paragraphActions}
        mode={mode}
        onModeChange={setMode}
        highlight={US_TERMS}
        lang={{ original: "en", translation: "zh-CN" }}
        idBase="reader-us"
        testId="reader-demo-translation"
      />
    </Demo>
  );
}

export default function DocumentReaderPage() {
  return (
    <div data-gallery-page="document-reader" className="flex flex-col gap-8">
      <Demo
        title="DocumentReader · CN118765432A"
        description="左侧分节目录；权利要求显示号码，从属权利要求按引用层级缩进；命中「3/27」与上一个 / 下一个，点按正文后 F3 / Shift+F3 同效。说明书第 6 段为 HTML（上下标）。"
      >
        <DocumentReader sections={CN_PATENT} highlight={CN_TERMS} idBase="reader-cn" testId="reader-demo" />
      </Demo>
      <TranslationDemo />
      <Demo title="单节卡片标题带 · 宿主给出命中区间" description="单节阅读不显示目录，分节标题自动并入卡片标题带（左侧标题、右侧工具栏控件，发丝线通栏出血），正文内不再重复画 h3。">
        <Card>
          <CardBody>
            <DocumentReader sections={CN_PATENT.slice(1, 2)} highlight={CN_HIT_RANGES} idBase="reader-ranges" testId="reader-demo-ranges" />
          </CardBody>
        </Card>
      </Demo>
      <Demo title="长说明书 · 360 段" description="超过 300 段时视口外的段落跳过渲染（content-visibility），DOM 完整：可整段复制、浏览器查找、读屏顺读。放在定高滚动区里。">
        <div className="h-[480px] overflow-y-auto rounded-lg border border-hairline px-4" data-scroll-root="" data-test-id="reader-demo-long-scroll">
          <DocumentReader sections={LONG_PATENT} highlight={LONG_TERMS} nav={false} idBase="reader-long" testId="reader-demo-long" />
        </div>
      </Demo>
    </div>
  );
}
