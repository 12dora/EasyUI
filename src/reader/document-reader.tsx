"use client";

import { useId, useMemo, useRef, useState, type ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { SectionNav, type SectionNavItem } from "../primitives/section-nav";
import { SplitPane } from "../primitives/split-pane";
import { partId } from "../primitives/test-id";
import { useDefaultLabels } from "../use-default-labels";
import { DOCUMENT_READER_LABEL_CATALOG, type DocumentReaderLabels } from "./document-reader-labels";
import {
  claimLayout,
  collectHits,
  DOCUMENT_READER_VIRTUALIZE_AFTER,
  hasHighlight,
  highlightKey,
  indexTranslation,
  paragraphCount,
  translatedTitles,
  type DocumentParagraph,
  type DocumentReaderHighlight,
  type DocumentReaderMode,
  type DocumentSection,
  type DocumentSide,
  type ReaderHits,
  type ReaderParagraphAction,
} from "./document-reader-model";
import { ReaderParagraph } from "./document-reader-paragraph";
import { ReaderToolbar, type ReaderToolbarHeader } from "./document-reader-toolbar";
import { useF3Navigation, useReaderHitNavigation } from "./use-reader-hits";

export interface DocumentReaderProps {
  /** 原文分节(摘要 / 权利要求 / 说明书…)。请保持稳定引用:长文的命中与段落 memo 按引用判断。 */
  sections: readonly DocumentSection[];
  /** 译文,与原文同形,按段落 id 对齐(分节标题按 `key` 对齐)。不给则不显示原文 / 译文 / 对照切换。 */
  translation?: readonly DocumentSection[];
  /** 受控显示方式;与 `onModeChange` 配对。没有译文时恒为原文。 */
  mode?: DocumentReaderMode;
  defaultMode?: DocumentReaderMode;
  onModeChange?: (mode: DocumentReaderMode) => void;
  /** 关键词(组件按 NFKC 折叠、不区分大小写找命中)或宿主算好的区间(检索引擎的高亮偏移)。 */
  highlight?: DocumentReaderHighlight;
  /** 两种文字的 `lang`(如 `en` / `zh-CN`):读屏发音与字体回落。 */
  lang?: { original?: string; translation?: string };
  /** 左侧分节目录(SectionNav);缺省多于一节时显示。 */
  nav?: boolean;
  /** 段落总数超过它时视口外段落跳过渲染;缺省 300。 */
  virtualizeAfter?: number;
  /** 分节标题级别,缺省 3(页内已有页头与页签)。 */
  headingLevel?: 2 | 3 | 4;
  /** 标题行左侧筛选槽(单节无目录时排在标题旁、留白之前;多节时排在工具栏最左)。 */
  filters?: ReactNode;
  /** 工具栏右侧宿主动作(复制全文、下载等)。 */
  actions?: ReactNode;
  /**
   * 段落动作:每段每侧(`paragraph` 是 `sections` 里的原文段落)返回「⋯」菜单项,空数组不显示「⋯」。
   * 细指针下悬停 / 焦点进入该列时显示,触屏常显。请保持稳定引用(`useCallback`):段落 memo 按引用判断。
   */
  paragraphActions?: (paragraph: DocumentParagraph, side: DocumentSide) => readonly ReaderParagraphAction[];
  /** 锚点 id 前缀;缺省自动生成。分享「#…-p-<段落 id>」链接时给固定值。 */
  idBase?: string;
  labels?: Partial<DocumentReaderLabels>;
  locale?: UiLocale;
  /** 外框 region 的读屏名;缺省 `labels.readerLabel`。 */
  "aria-label"?: string;
  className?: string;
  /**
   * 根 `${testId}`;工具栏 `-toolbar`,显示方式 `-mode`(选项带 `data-mode`),命中 `-prev-hit` `-hit-counter` `-next-hit`,
   * 宿主动作 `-actions`,目录 `-nav`(每项 `-nav-<分节 key>`),分节 `-section-<key>`,
   * 段落动作 `-p-<段落 id>-<original|translation>-actions`(菜单 `…-actions-menu`,项 `…-actions-item-<key>`)。不给则整组不写 test id。
   */
  testId?: string;
}

function useMode(props: DocumentReaderProps, hasTranslation: boolean) {
  const [inner, setInner] = useState<DocumentReaderMode>(props.defaultMode ?? "original");
  const mode = hasTranslation ? (props.mode ?? inner) : "original";
  const setMode = (next: DocumentReaderMode) => {
    if (props.mode === undefined) setInner(next);
    props.onModeChange?.(next);
  };
  return [mode, setMode] as const;
}

function sectionDomId(idBase: string, key: string): string {
  return `${idBase}-s-${key}`;
}

function sectionTitle(section: DocumentSection, titles: Map<string, string>, mode: DocumentReaderMode): string {
  return mode === "translation" ? (titles.get(section.key) ?? section.title) : section.title;
}

interface SectionsProps {
  sections: readonly DocumentSection[];
  translation: Map<string, DocumentParagraph>;
  titles: Map<string, string>;
  mode: DocumentReaderMode;
  hits: ReaderHits;
  activeIndex: number;
  idBase: string;
  virtualize: boolean;
  headingLevel: 2 | 3 | 4;
  hideHeading: boolean;
  labels: DocumentReaderLabels;
  lang: DocumentReaderProps["lang"];
  paragraphActions: DocumentReaderProps["paragraphActions"];
  testId?: string;
}

function ParallelHeads({ labels }: { labels: DocumentReaderLabels }) {
  return (
    <div aria-hidden="true" className="hidden gap-x-8 text-caption text-ink-faint ws-md:grid ws-md:grid-cols-2" data-part="reader-parallel-heads">
      <span>{labels.originalColumn}</span>
      <span>{labels.translationColumn}</span>
    </div>
  );
}

function ReaderSection({ section, props }: { section: DocumentSection; props: SectionsProps }) {
  const { mode, titles, idBase, headingLevel, hideHeading, hits, activeIndex, translation, labels } = props;
  const Heading = `h${headingLevel}` as const;
  const id = sectionDomId(idBase, section.key);
  const claims = useMemo(() => claimLayout(section.paragraphs), [section.paragraphs]);
  const activeParagraph = hits.paragraphOf[activeIndex];
  const title = sectionTitle(section, titles, mode);
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex flex-col gap-3" data-part="reader-section" data-test-id={partId(props.testId, `section-${section.key}`)}>
      {hideHeading ? null : (
        <Heading id={`${id}-title`} className="text-card-title font-semibold text-ink">
          {title}
        </Heading>
      )}
      {mode === "parallel" ? <ParallelHeads labels={labels} /> : null}
      {section.paragraphs.map((paragraph, index) => (
        <ReaderParagraph
          key={paragraph.id}
          paragraph={paragraph}
          translated={translation.get(paragraph.id)}
          mode={mode}
          hits={hits}
          active={activeParagraph === paragraph.id ? activeIndex : -1}
          claim={claims.get(paragraph.id)}
          idBase={idBase}
          virtualize={props.virtualize}
          labels={labels}
          lang={props.lang}
          paragraphActions={props.paragraphActions}
          section={title}
          ordinal={index + 1}
          testId={props.testId}
        />
      ))}
    </section>
  );
}

function useNavItems(sections: readonly DocumentSection[], titles: Map<string, string>, mode: DocumentReaderMode, idBase: string): SectionNavItem[] {
  return useMemo(
    () =>
      sections.map((section) => ({
        id: sectionDomId(idBase, section.key),
        key: section.key,
        label: sectionTitle(section, titles, mode),
      })),
    [sections, titles, mode, idBase],
  );
}

function useIdBase(idBase: string | undefined): string {
  const generated = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return idBase ?? `reader-${generated}`;
}

/** 命中按内容判断:宿主每次渲染新建的同内容数组不重算。 */
function useHits(sections: readonly DocumentSection[], translation: Map<string, DocumentParagraph>, mode: DocumentReaderMode, highlight: DocumentReaderHighlight | undefined) {
  const key = highlightKey(highlight);
  // `key` 已涵盖 highlight 的内容,不把数组引用列进依赖。
  return useMemo(() => collectHits({ sections, translation, mode, highlight }), [sections, translation, mode, key]);
}

/** 外框:region + 读屏名 + 状态属性。 */
function rootAttributes(props: DocumentReaderProps, labels: DocumentReaderLabels, mode: DocumentReaderMode, virtualize: boolean) {
  return {
    role: "region",
    "aria-label": props["aria-label"] ?? labels.readerLabel,
    className: props.className,
    "data-part": "document-reader",
    "data-mode": mode,
    "data-virtualized": virtualize ? "" : undefined,
    "data-test-id": props.testId,
  };
}

function isVirtualized(props: DocumentReaderProps): boolean {
  return paragraphCount(props.sections) > (props.virtualizeAfter ?? DOCUMENT_READER_VIRTUALIZE_AFTER);
}

/**
 * 长文阅读:分节目录(SectionNav)+ 原文 / 译文 / 对照 + 命中高亮与「3/27」上一个 / 下一个(F3 / Shift+F3)。
 * 权利要求(`kind: "claim"`)显示号码、从属权利要求按引用层级缩进。正文是普通文字流(可选中复制、浏览器查找、读屏顺读);
 * 段落多于 `virtualizeAfter` 时视口外的段落跳过渲染(`content-visibility`),DOM 仍完整。桌面版式;对照两列在工作区窄于 ws-md 时上下堆叠。
 */
export function DocumentReader(props: DocumentReaderProps) {
  const { sections, testId } = props;
  const labels = useDefaultLabels(DOCUMENT_READER_LABEL_CATALOG, props.labels, props.locale);
  const idBase = useIdBase(props.idBase);
  const rootRef = useRef<HTMLDivElement>(null);
  const translation = useMemo(() => indexTranslation(props.translation), [props.translation]);
  const titles = useMemo(() => translatedTitles(props.translation), [props.translation]);
  const hasTranslation = translation.size > 0;
  const [mode, setMode] = useMode(props, hasTranslation);
  const hits = useHits(sections, translation, mode, props.highlight);
  const showHits = hasHighlight(props.highlight);
  const nav = useReaderHitNavigation(hits, rootRef);
  useF3Navigation(rootRef, showHits, nav.step);
  const navItems = useNavItems(sections, titles, mode, idBase);
  const virtualize = isVirtualized(props);
  const headingLevel = props.headingLevel ?? 3;
  const showNav = props.nav ?? sections.length > 1;
  const singleSection = !showNav && sections.length === 1 ? sections[0] : undefined;
  const header: ReaderToolbarHeader | undefined = singleSection
    ? {
        title: sectionTitle(singleSection, titles, mode),
        titleId: `${sectionDomId(idBase, singleSection.key)}-title`,
        headingLevel,
      }
    : undefined;
  const sectionProps: SectionsProps = {
    sections, translation, titles, mode, hits, idBase, virtualize, labels, testId,
    activeIndex: nav.revealed ? nav.index : -1,
    headingLevel,
    hideHeading: singleSection !== undefined,
    lang: props.lang,
    paragraphActions: props.paragraphActions,
  };
  const body = (
    <div className={`flex min-w-0 flex-col ${singleSection ? "gap-3" : "gap-4"}`} data-part="reader-body">
      <ReaderToolbar labels={labels} testId={testId} header={header} modeSwitch={hasTranslation} mode={mode} onMode={setMode} showHits={showHits} nav={nav} filters={props.filters} actions={props.actions} />
      <div className="flex flex-col gap-8" data-part="reader-sections">
        {sections.map((section) => (
          <ReaderSection key={section.key} section={section} props={sectionProps} />
        ))}
        <SectionNav.Tail />
      </div>
    </div>
  );
  return (
    <div ref={rootRef} {...rootAttributes(props, labels, mode, virtualize)}>
      {showNav ? (
        <SplitPane
          mode="document"
          sideWidth="12rem"
          sideStickyTop="var(--easy-section-nav-top, 0px)"
          side={<SectionNav items={navItems} aria-label={labels.navTitle} testId={partId(testId, "nav")} />}
          main={body}
        />
      ) : (
        body
      )}
    </div>
  );
}
