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
      title="双语对照阅读"
      description="按段对齐原文与译文，支持标注与段落操作。"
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
        title="分节全文阅读"
        description="含目录导航、层级缩进与关键词高亮跳转。"
      >
        <DocumentReader sections={CN_PATENT} highlight={CN_TERMS} idBase="reader-cn" testId="reader-demo" />
      </Demo>
      <TranslationDemo />
      <Demo title="单节卡片阅读" description="适合只有一节的短内容。">
        <Card>
          <CardBody>
            <DocumentReader sections={CN_PATENT.slice(1, 2)} highlight={CN_HIT_RANGES} idBase="reader-ranges" testId="reader-demo-ranges" />
          </CardBody>
        </Card>
      </Demo>
      <Demo title="长文性能" description="360 段长文流畅滚动，保留完整复制与查找。">
        <div className="h-[480px] overflow-y-auto rounded-lg border border-hairline px-4" data-scroll-root="" data-test-id="reader-demo-long-scroll">
          <DocumentReader sections={LONG_PATENT} highlight={LONG_TERMS} nav={false} idBase="reader-long" testId="reader-demo-long" />
        </div>
      </Demo>
    </div>
  );
}
