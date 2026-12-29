"use client";

import { memo, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";

import type { DocumentReaderLabels } from "./document-reader-labels";
import {
  formatReaderLabel,
  hitsOf,
  noteOf,
  sidesOf,
  type ClaimInfo,
  type DocumentParagraph,
  type DocumentReaderMode,
  type DocumentSide,
  type IndexedHit,
  type ParagraphSide,
  type ReaderHits,
  type ReaderParagraphAction,
  type ReaderParagraphNote,
} from "./document-reader-model";
import { ACTIONS_SLOT_CLASS, noteDomId, ParagraphActions, ReaderNote } from "./document-reader-paragraph-aside";

/** 命中:强调在文字上(同 `HighlightText`);当前处另铺浅底 + 描边,翻到哪处一眼可见。 */
const HIT_CLASS = "rounded-[2px] bg-transparent font-medium text-amber";
const ACTIVE_HIT_CLASS = "rounded-[2px] bg-amber-soft font-medium text-amber outline outline-1 outline-[rgb(var(--amber))]";
/** 视口外的段落跳过渲染(仍在 DOM 里:复制、锚点、浏览器查找、读屏都照常);`auto` 记住上次量到的高度。 */
const VIRTUAL_STYLE: CSSProperties = { contentVisibility: "auto", containIntrinsicSize: "auto 4rem" };
const CLAIM_INDENT = ["", "pl-6", "pl-12", "pl-18"] as const;
const TEXT_CLASS = "whitespace-pre-line break-words text-prose";

function hitClass(active: boolean): string {
  return active ? ACTIVE_HIT_CLASS : HIT_CLASS;
}

/** 段落 DOM id:锚点、跳转用。 */
export function paragraphDomId(idBase: string, paragraphId: string): string {
  return `${idBase}-p-${paragraphId}`;
}

function markElement(text: string, hit: IndexedHit, active: number): HTMLElement {
  const mark = document.createElement("mark");
  mark.className = hitClass(hit.index === active);
  mark.dataset.part = "reader-hit";
  mark.dataset.hitIndex = String(hit.index);
  if (hit.index === active) mark.dataset.active = "";
  mark.textContent = text;
  return mark;
}

function wrapTextNode(node: Text, offset: number, hits: readonly IndexedHit[], active: number): void {
  const text = node.data;
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  for (const hit of hits) {
    const start = Math.max(cursor, hit.start - offset);
    const end = Math.min(text.length, hit.end - offset);
    if (end <= start) continue;
    if (start > cursor) fragment.append(text.slice(cursor, start));
    fragment.append(markElement(text.slice(start, end), hit, active));
    cursor = end;
  }
  if (cursor < text.length) fragment.append(text.slice(cursor));
  node.replaceWith(fragment);
}

/**
 * 在已渲染的 HTML 里按纯文本下标标出命中:逐个文字节点累计偏移,与区间相交的切开包 `<mark>`。
 * 一处命中跨多个节点(如中间夹着 `<sub>`)时每段各包一个、序号相同。
 */
export function markHtmlHits(root: HTMLElement, hits: readonly IndexedHit[], active: number): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
  let offset = 0;
  for (const node of nodes) {
    const length = node.data.length;
    const touching = hits.filter((hit) => hit.start < offset + length && hit.end > offset);
    if (touching.length > 0) wrapTextNode(node, offset, touching, active);
    offset += length;
  }
}

/** 宿主清洗过的 HTML:首帧直接输出(服务端可渲染),命中由布局副作用标上;命中变了先还原再标。 */
function HtmlBody({ html, hits, active }: { html: string; hits: readonly IndexedHit[]; active: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.innerHTML = html;
    if (hits.length > 0) markHtmlHits(element, hits, active);
  }, [html, hits, active]);
  return <div ref={ref} className="break-words text-prose" dangerouslySetInnerHTML={{ __html: html }} />;
}

function TextBody({ text, hits, active }: { text: string; hits: readonly IndexedHit[]; active: number }) {
  if (hits.length === 0) return <p className={TEXT_CLASS}>{text}</p>;
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const hit of hits) {
    const start = Math.max(cursor, hit.start);
    if (hit.end <= start) continue;
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(
      <mark key={hit.index} className={hitClass(hit.index === active)} data-part="reader-hit" data-hit-index={hit.index} data-active={hit.index === active ? "" : undefined}>
        {text.slice(start, hit.end)}
      </mark>,
    );
    cursor = hit.end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <p className={TEXT_CLASS}>{parts}</p>;
}

interface CellProps {
  side: ParagraphSide;
  hits: readonly IndexedHit[];
  active: number;
  claim: ClaimInfo | undefined;
  labels: DocumentReaderLabels;
  lang: string | undefined;
  parallel: boolean;
}

/** 列右栏的输入。`actions` 为 `undefined` = 宿主没给 `paragraphActions`(不留「⋯」槽位)。 */
interface AsideProps {
  paragraph: DocumentParagraph;
  note: ReaderParagraphNote | undefined;
  actions: readonly ReaderParagraphAction[] | undefined;
  domId: string;
  /** 本段在节内的位置(读屏名用):节标题 + 序号(权利要求取权利要求号)。 */
  section: string;
  ordinal: number;
  testId?: string;
}

function actionsLabel(aside: AsideProps, side: ParagraphSide, labels: DocumentReaderLabels): string {
  return formatReaderLabel(labels.paragraphActions, { section: aside.section, index: String(aside.ordinal), side: labels[side.side] });
}

/** 「⋯」槽位:有动作渲染触发器,没有也留同宽空位(动作出现 / 消失不挪正文)。 */
function ActionsSlot({ aside, side, labels }: { aside: AsideProps; side: ParagraphSide; labels: DocumentReaderLabels }) {
  const actions = aside.actions ?? [];
  if (actions.length === 0) return <span className={ACTIONS_SLOT_CLASS} aria-hidden="true" />;
  return (
    <ParagraphActions
      actions={actions}
      paragraph={aside.paragraph}
      side={side.side}
      label={actionsLabel(aside, side, labels)}
      describedBy={aside.note ? noteDomId(aside.domId, side.side) : undefined}
      testId={aside.testId ? `${aside.testId}-p-${aside.paragraph.id}-${side.side}-actions` : undefined}
    />
  );
}

/** 右栏:标注在前、「⋯」槽位在后,顶对齐首行。 */
function CellAside({ aside, side, labels }: { aside: AsideProps; side: ParagraphSide; labels: DocumentReaderLabels }) {
  return (
    <div className="flex shrink-0 items-start gap-1" data-part="reader-paragraph-aside">
      {aside.note ? <ReaderNote note={aside.note} id={noteDomId(aside.domId, side.side)} /> : null}
      {aside.actions ? <ActionsSlot aside={aside} side={side} labels={labels} /> : null}
    </div>
  );
}

/**
 * 列是「正文 + 右栏」一行(`group/reader-cell` 供「⋯」悬停显示)。给了 `paragraphActions` 时每列恒有这层包裹,
 * 动作有无变化不重挂正文;都没有(无标注、无动作函数)时原样输出正文。
 */
function WithAside({ aside, side, labels, children }: { aside: AsideProps; side: ParagraphSide; labels: DocumentReaderLabels; children: ReactNode }) {
  if (!aside.note && !aside.actions) return <>{children}</>;
  return (
    <div className="group/reader-cell flex min-w-0 items-start gap-2">
      <div className="min-w-0 flex-1" data-part="reader-paragraph-text">
        {children}
      </div>
      <CellAside aside={aside} side={side} labels={labels} />
    </div>
  );
}

function SideBody({ side, hits, active }: Pick<CellProps, "side" | "hits" | "active">) {
  return side.html !== undefined ? <HtmlBody html={side.html} hits={hits} active={active} /> : <TextBody text={side.text} hits={hits} active={active} />;
}

function Untranslated({ labels }: { labels: DocumentReaderLabels }) {
  return (
    <span className="block text-caption text-ink-faint" data-part="reader-untranslated">
      {labels.untranslated}
    </span>
  );
}

function ClaimRow({ claim, labels, children }: { claim: ClaimInfo; labels: DocumentReaderLabels; children: ReactNode }) {
  return (
    <div className={`flex gap-2 ${CLAIM_INDENT[claim.depth] ?? ""}`} data-part="reader-claim" data-claim-depth={claim.depth}>
      <span className="w-8 shrink-0 text-right text-prose font-medium tabular-nums" data-part="reader-claim-number">
        {formatReaderLabel(labels.claimNumber, { number: String(claim.number) })}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** 一列:正文(权利要求带号码与缩进);译文缺失时对照模式只写「暂无译文」,译文模式显示原文并标注。 */
function ParagraphCell({ side, hits, active, claim, labels, lang, parallel, aside }: CellProps & { aside: AsideProps }) {
  if (side.fallback && parallel) {
    return (
      <div data-side={side.side} className="min-w-0">
        <WithAside aside={aside} side={side} labels={labels}>
          <Untranslated labels={labels} />
        </WithAside>
      </div>
    );
  }
  const body = <SideBody side={side} hits={hits} active={active} />;
  return (
    <div lang={side.fallback ? undefined : lang} data-side={side.side} className={`min-w-0 ${side.fallback ? "text-ink-soft" : "text-ink"}`}>
      <WithAside aside={aside} side={side} labels={labels}>
        {side.fallback ? <Untranslated labels={labels} /> : null}
        {claim ? (
          <ClaimRow claim={claim} labels={labels}>
            {body}
          </ClaimRow>
        ) : (
          body
        )}
      </WithAside>
    </div>
  );
}

export interface ReaderParagraphProps {
  paragraph: DocumentParagraph;
  translated: DocumentParagraph | undefined;
  mode: DocumentReaderMode;
  hits: ReaderHits;
  /** 当前命中序号落在本段时为该序号,否则 -1(其余段落的 memo 不失效)。 */
  active: number;
  claim: ClaimInfo | undefined;
  idBase: string;
  virtualize: boolean;
  labels: DocumentReaderLabels;
  lang: { original?: string; translation?: string } | undefined;
  /** 各侧的段落动作;空数组不渲染「⋯」(槽位保留)。请保持稳定引用(段落 memo 按引用判断)。 */
  paragraphActions?: (paragraph: DocumentParagraph, side: DocumentSide) => readonly ReaderParagraphAction[];
  /** 当前显示的节标题与本段在节内的序号(从 1 起),用于「⋯」的读屏名。 */
  section: string;
  ordinal: number;
  testId?: string;
}

/** 一段:单列,或对照模式两列对齐(工作区窄于 ws-md 时上下堆叠)。 */
export const ReaderParagraph = memo(function ReaderParagraph(props: ReaderParagraphProps) {
  const { paragraph, translated, mode, hits, active, claim, idBase, virtualize, labels, lang } = props;
  const sides = sidesOf(paragraph, translated, mode);
  const parallel = sides.length > 1;
  const domId = paragraphDomId(idBase, paragraph.id);
  return (
    <div
      id={domId}
      data-part="reader-paragraph"
      data-paragraph-id={paragraph.id}
      className={parallel ? "grid grid-cols-1 gap-x-8 gap-y-1 ws-md:grid-cols-2" : undefined}
      style={virtualize ? VIRTUAL_STYLE : undefined}
    >
      {sides.map((side) => (
        <ParagraphCell
          key={side.side}
          side={side}
          hits={hitsOf(hits, paragraph.id, side.side)}
          active={active}
          claim={claim}
          labels={labels}
          lang={lang?.[side.side]}
          parallel={parallel}
          aside={{
            paragraph,
            note: noteOf(paragraph, translated, side),
            actions: props.paragraphActions?.(paragraph, side.side),
            domId,
            section: props.section,
            ordinal: claim?.number ?? props.ordinal,
            testId: props.testId,
          }}
        />
      ))}
    </div>
  );
});
