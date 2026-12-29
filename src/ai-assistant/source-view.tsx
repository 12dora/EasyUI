"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";

import { formatFileSize } from "../file-size";
import { Card } from "../primitives/card";
import { CardBody } from "../primitives/card-body";
import { nearestScrollContainer } from "../primitives/scroll-container";
import type { AiAssistantLabels } from "./ai-labels";
import { locateEvidence, sectionsOf, type EvidenceRange, type SourceSection } from "./ai-evidence";
import type { AiEvidence, AiSource, AiSourceFile } from "./types";

export interface SourceViewProps {
  source: AiSource;
  evidence: AiEvidence | null;
  /** 正在显示;从别的页签切过来时要重新滚动到依据处。 */
  visible: boolean;
  /** 自己滚动(并排);否则随页面滚动。 */
  scroll: boolean;
  labels: AiAssistantLabels;
  testId: string;
}

/** 标出的原文滚到滚动区中部;只滚最近的滚动容器,不带动整页。 */
function useScrollToMark(root: RefObject<HTMLElement | null>, evidence: AiEvidence | null, visible: boolean): void {
  useEffect(() => {
    const mark = visible && evidence ? root.current?.querySelector<HTMLElement>("[data-part='ai-evidence']") : null;
    if (!mark) return;
    const container = nearestScrollContainer(mark);
    if (!container) {
      mark.scrollIntoView?.({ block: "center" });
      return;
    }
    const offset = mark.getBoundingClientRect().top - container.getBoundingClientRect().top;
    container.scrollTop += offset - (container.clientHeight - mark.offsetHeight) / 2;
  }, [root, evidence, visible]);
}

/** 原文:正文与附件文字,一律纯文字;当前字段的依据用底色标出。 */
export function SourceView({ source, evidence, visible, scroll, labels, testId }: SourceViewProps) {
  const root = useRef<HTMLDivElement>(null);
  const sections = useMemo(() => sectionsOf(source), [source]);
  const range = useMemo(() => (evidence ? locateEvidence(sections, evidence) : null), [sections, evidence]);
  useScrollToMark(root, evidence, visible);
  const files = source.files ?? [];
  return (
    <div ref={root} className="flex min-h-0 min-w-0 flex-1 flex-col" data-part="ai-source" data-test-id={testId}>
      <Card className={scroll ? "min-h-0 flex-1" : ""}>
        <CardBody scroll={scroll}>
          <div className="ui-stack">
            {evidence && !range ? <Unlocated evidence={evidence} labels={labels} testId={testId} /> : null}
            {sections.map((section, index) => (
              <Section key={section.key} section={section} file={section.file && section.file !== sections[index - 1]?.file ? files.find((file) => file.id === section.file) : undefined} range={range?.section === section.key ? range : null} labels={labels} />
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

/** 扫描件等定位不到的依据:直接给出识别到的原话与页码。 */
function Unlocated({ evidence, labels, testId }: { evidence: AiEvidence; labels: AiAssistantLabels; testId: string }) {
  return (
    <div className="sticky top-0 rounded-md bg-action-soft px-3 py-2" role="status" data-test-id={`${testId}-unlocated`}>
      <p className="text-caption text-ink-soft">{[labels.notLocated, evidence.page ? labels.page(evidence.page) : ""].filter(Boolean).join(" · ")}</p>
      <p className="break-words text-body text-ink">{labels.quote(evidence.quote)}</p>
    </div>
  );
}

interface SectionProps {
  section: SourceSection;
  /** 附件的第一段才写附件名。 */
  file: AiSourceFile | undefined;
  range: EvidenceRange | null;
  labels: AiAssistantLabels;
}

function Section({ section, file, range, labels }: SectionProps) {
  return (
    <div className="min-w-0" data-part="ai-source-section" data-section={section.key}>
      {file ? (
        <h3 className="mb-2 flex min-w-0 items-baseline gap-2 border-t border-hairline-soft pt-3 text-body font-medium text-ink">
          <span className="min-w-0 break-all">{file.name}</span>
          {file.size !== undefined ? <span className="shrink-0 text-caption font-normal text-ink-faint">{formatFileSize(file.size)}</span> : null}
        </h3>
      ) : null}
      {section.page !== undefined ? <p className="mb-1 text-caption text-ink-faint">{labels.page(section.page)}</p> : null}
      {section.text ? (
        <p className="m-0 whitespace-pre-wrap break-words text-body text-ink">
          <Marked text={section.text} range={range} />
        </p>
      ) : (
        <p className="m-0 text-caption text-ink-faint">{labels.noText}</p>
      )}
    </div>
  );
}

function Marked({ text, range }: { text: string; range: EvidenceRange | null }) {
  if (!range) return text;
  return (
    <>
      {text.slice(0, range.start)}
      <mark data-part="ai-evidence" className="rounded-sm bg-action-soft box-decoration-clone px-0.5 text-ink underline decoration-action decoration-2 underline-offset-4">
        {text.slice(range.start, range.end)}
      </mark>
      {text.slice(range.end)}
    </>
  );
}
