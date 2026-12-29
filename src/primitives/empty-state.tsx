"use client";

import { useState, type CSSProperties, type ReactNode } from "react";

import { useEntryOnce } from "../motion-policy";
import { EmptyIllustration, type EmptyIllustrationKind } from "./illustrations";

export type EmptyStateKind = "empty" | "noResults" | "notFound" | "prerequisite";
export type EmptyStateSize = "compact" | "section" | "page";
export type EmptyStateSurface = "none" | "card";
export type EmptyStateAlign = "start" | "center";
export type EmptyStateHeadingLevel = 2 | 3 | 4 | 5;

export interface EmptyStateProps {
  kind?: EmptyStateKind;
  /** 缺省 `section`(页内区块最常见),与 `AppErrorState` 同一缺省。 */
  size?: EmptyStateSize;
  /**
   * 标题层级。缺省按 `size`:page → h2、section → h3、compact → 不是标题(`<p>`);`align="start"` 的一行内联文案同样是 `<p>`。
   * 显式给了就总是渲染成该级标题。
   */
  headingLevel?: EmptyStateHeadingLevel;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /**
   * 可选配图(如 <EmptyIllustration />),渲染在标题上方并带 .easy-pop-in。
   * 缺省:`size="page"` 按 `kind` 取配图(empty → inbox、noResults / notFound → search、prerequisite → locked),section / compact 不配图;
   * 给 `null` 则不显示配图。
   */
  illustration?: ReactNode;
  /** `card`:自带卡片表面(边框、圆角、阴影、内边距),用于周围没有卡片的位置。缺省:`size="page"` 为 card,其余 none。 */
  surface?: EmptyStateSurface;
  /**
   * 对齐。缺省 `center`:列表、表格、卡片、页签正文里的空态(含配图 / 操作)一律居中,不随所在容器切换。
   * `start`:字段 / 标题行级的一行弱化文案(caption、左对齐、不加纵向内边距),只给确实要内联的位置。
   */
  align?: EmptyStateAlign;
  className?: string;
  style?: CSSProperties;
  testId?: string;
}

const SIZE_CLASS: Record<EmptyStateSize, string> = {
  compact: "py-4",
  section: "py-8",
  page: "py-14",
};

/**
 * 标题 / 说明分级(0.34):section / page 标题 16 semibold(`text-card-title`)、说明 14(`text-body`);
 * compact(表格、列表、侧栏里的小块)标题 14 medium、说明 12(`text-caption`),不比所在行的正文更重。
 */
const TEXT_CLASS: Record<EmptyStateSize, { title: string; description: string }> = {
  compact: { title: "text-body font-medium", description: "text-caption" },
  section: { title: "text-card-title font-semibold", description: "text-body" },
  page: { title: "text-card-title font-semibold", description: "text-body" },
};

/** `align="start"`:一行 caption、弱化、左对齐。 */
const START_TEXT = { title: "text-caption font-normal text-ink-faint", description: "text-caption" };

/** 与 Card 同一套表面令牌;水平内边距同 md 卡片。 */
const CARD_SURFACE = "rounded-[var(--radius-surface,0.5rem)] border border-hairline bg-paper px-4 shadow-card";

function usesCardSurface(surface: EmptyStateSurface | undefined, size: EmptyStateSize): boolean {
  return (surface ?? (size === "page" ? "card" : "none")) === "card";
}

const DEFAULT_ILLUSTRATION: Record<EmptyStateKind, EmptyIllustrationKind> = { empty: "inbox", noResults: "search", notFound: "search", prerequisite: "locked" };

/** 整页空态没有显式配图时按 kind 补一张(`null` = 明确不要);区块 / 紧凑尺寸不补。 */
function resolveIllustration(illustration: ReactNode, kind: EmptyStateKind, size: EmptyStateSize): ReactNode {
  if (illustration !== undefined) return illustration;
  return size === "page" ? <EmptyIllustration kind={DEFAULT_ILLUSTRATION[kind]} /> : null;
}

const DEFAULT_HEADING: Record<EmptyStateSize, EmptyStateHeadingLevel | null> = { compact: null, section: 3, page: 2 };

/** 标题的元素:显式层级优先;内联一行(`align="start"`)与 compact 缺省是 `p`。 */
function titleTag(level: EmptyStateHeadingLevel | undefined, size: EmptyStateSize, start: boolean): "p" | "h2" | "h3" | "h4" | "h5" {
  const resolved = level ?? (start ? null : DEFAULT_HEADING[size]);
  return resolved ? (`h${resolved}` as const) : "p";
}

/** 整页 / 区块空态替换的是异步内容:出现时以 `role="status"` 礼貌播报;compact 与内联行不播。 */
function liveRole(size: EmptyStateSize, start: boolean): "status" | undefined {
  return !start && size !== "compact" ? "status" : undefined;
}

function emptyPad(start: boolean, illustrated: boolean, size: EmptyStateSize): string {
  if (!start) return SIZE_CLASS[size];
  return illustrated ? "py-2" : "py-0";
}

function illustrationClass(pop: boolean, start: boolean): string {
  const enter = pop ? "easy-pop-in " : "";
  return `${enter}${start ? "mb-2 flex justify-start" : "mb-3 flex justify-center"}`;
}

function descriptionClass(start: boolean, size: EmptyStateSize): string {
  const text = start ? START_TEXT.description : TEXT_CLASS[size].description;
  const tone = start ? "text-ink-faint" : "text-ink-soft";
  const box = start ? "mt-1" : "mx-auto mt-1 max-w-xl";
  return `${box} ${text} ${tone}`;
}

export function EmptyState({ kind = "empty", size = "section", headingLevel, title, description, actions, illustration: illustrationProp, surface, align = "center", className = "", style, testId }: EmptyStateProps) {
  const illustration = resolveIllustration(illustrationProp, kind, size);
  const card = usesCardSurface(surface, size);
  const start = align === "start";
  // 配图弹入只在首次出现时播;`MotionEntryScope entry={false}` 之下(同分区切页签重挂)直接呈现。挂载时锁定。
  const entryOnce = useEntryOnce();
  const [pop] = useState(entryOnce);
  return (
    <div
      className={`${start ? "text-left" : "text-center"} ${emptyPad(start, Boolean(illustration || actions), size)} ${card ? CARD_SURFACE : ""} ${className}`.replace(/\s+/g, " ").trim()}
      style={style}
      role={liveRole(size, start)}
      data-empty-state-kind={kind}
      data-align={align}
      data-surface={card ? "card" : undefined}
      data-test-id={testId}
    >
      <EmptyStateBody title={title} description={description} actions={actions} illustration={illustration} pop={pop} size={size} start={start} headingLevel={headingLevel} />
    </div>
  );
}

/** 配图 → 标题 → 说明 → 操作。 */
function EmptyStateBody({ title, description, actions, illustration, pop, size, start, headingLevel }: Pick<EmptyStateProps, "title" | "description" | "actions" | "illustration" | "headingLevel"> & { pop: boolean; size: EmptyStateSize; start: boolean }) {
  const Title = titleTag(headingLevel, size, start);
  const text = start ? START_TEXT : TEXT_CLASS[size];
  return (
    <>
      {illustration ? <div className={illustrationClass(pop, start)}>{illustration}</div> : null}
      <Title data-part="empty-state-title" className={`${text.title} ${start ? "" : "text-ink"}`.trim()}>{title}</Title>
      {description ? <div data-part="empty-state-description" className={descriptionClass(start, size)}>{description}</div> : null}
      {actions ? <div className={`${start ? "mt-[var(--ui-gap-md,4px)] flex justify-start" : "mt-[var(--ui-section-gap,12px)] flex justify-center"} gap-2`}>{actions}</div> : null}
    </>
  );
}
