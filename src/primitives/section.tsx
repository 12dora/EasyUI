"use client";

import { Children, isValidElement, useLayoutEffect, useRef, useState, type AnimationEvent, type CSSProperties, type ReactElement, type ReactNode, type RefObject } from "react";

import { useMotion, type MotionProp } from "../motion-policy";
import { BlockHeader } from "./block-header";
import { CardBodyFrame } from "./card-body-frame";
import type { CardHeaderAction } from "./card-header-actions";
import { LazyCardHeaderActions, isCardHeaderActionList } from "./card-header-actions-lazy";
import { useCardInset } from "./card-context";
import { EmptyState, type EmptyStateProps } from "./empty-state";
import { hasContent } from "./has-content";
import { useStaggerEnter } from "./use-presence-list";

export interface SectionProps {
  index?: string;
  title: ReactNode;
  description?: ReactNode;
  /** 标题行左侧的内联筛选控件(FilterToggleChip、紧凑 Select 等),紧跟标题 / 徽标之后、留白之前,永不收进「⋯」。 */
  filters?: ReactNode;
  /** 标题行右侧的内联工具 / 视图切换控件(SearchInput、SegmentedToggle 等),排在 `actions` 左侧且不收进「⋯」。 */
  toolbar?: ReactNode;
  /** 右侧操作:React 节点,或结构化 `CardHeaderAction[]`(同一规格小文字按钮,超出 2 个 / 标题行剩余宽度不够时收进「⋯」)。 */
  actions?: ReactNode | readonly CardHeaderAction[];
  children?: ReactNode;
  /** 标题后的状态徽标:只放状态(`StatusBadge` / `EnabledBadge`)或计数,不放属性 / 分类 / 装饰(UI-RULES §3)。 */
  badge?: ReactNode;
  /**
   * When true, omit the default trailing section gap. Use for the sole / last
   * section inside a padded panel so the panel padding is not doubled with
   * an empty margin. Default keeps `--ui-section-gap` so stacked
   * sections in enterprise settings keep their existing gaps.
   */
  flush?: boolean;
  /**
   * 正文贴边(表格 / 列表出血到卡片边)。缺省 false:贴边卡片里正文补回内边距,名值清单 / 短文 / 空状态不再顶到边。
   * 与 `flush`(去掉区块下外边距)无关。
   */
  bodyFlush?: boolean;
  /** 空态文案:正文为空或只有纯文本 EmptyState 时,标题行右侧用 caption 弱化显示,不画分隔线、不留高正文。 */
  empty?: ReactNode;
  /** Extra classes on the outer `<section>` (merged after spacing defaults). */
  className?: string;
  /**
   * 入场动效覆盖(enter 类):"none" 关闭,"subtle" 减弱,或预设名 / 局部 spec;缺省跟随 MotionPolicy。
   * 只在本区块首次挂载时播一次;处在正在入场的祖先(模板区域、页签面板、另一个 Section)里时不再叠加。
   */
  motion?: MotionProp;
  testId?: string;
}

/**
 * 正在播入场的祖先:模板区域 / 网格项(.easy-motion-enter)、Reveal、页签面板切换。
 * 区块与它们同一次提交挂载时整体已在淡入,自己再播一遍就是双重位移。
 */
const ENTERING_ANCESTOR =
  ".easy-motion-enter, .easy-fade-up, .easy-tab-switch-enter-forward, .easy-tab-switch-enter-backward, .easy-tab-switch-enter-fade";

interface SectionEnter {
  ref: RefObject<HTMLElement | null>;
  className: string;
  style: CSSProperties | undefined;
  onAnimationEnd: ((event: AnimationEvent<HTMLElement>) => void) | undefined;
}

/**
 * 区块入场:首次挂载播一次 `.easy-motion-enter`(fill backwards,播完摘类 —— 常驻页签切回不重播、不留 transform);
 * 挂载那一刻若祖先正在入场,绘制前撤掉(layout effect),不叠加两层位移。
 */
function useSectionEnter(motion: MotionProp | undefined): SectionEnter {
  const spec = useMotion("enter", motion);
  const stagger = useStaggerEnter({ spec, parentEntry: false, index: 0 });
  const [nested, setNested] = useState(false);
  const ref = useRef<HTMLElement | null>(null);
  const enter = nested ? null : stagger;
  const entering = enter !== null;
  useLayoutEffect(() => {
    if (!entering) return;
    if (ref.current?.parentElement?.closest(ENTERING_ANCESTOR)) setNested(true);
  }, [entering]);
  return { ref, className: enter?.className ?? "", style: enter?.style, onAnimationEnd: enter?.onAnimationEnd };
}

/** 纯文本空态才收成一行:只有标题,没有说明 / 操作 / 插画 / 前置条件。 */
function emptyStateCompactCopy(node: ReactNode): ReactNode | undefined {
  if (!isValidElement(node) || node.type !== EmptyState) return undefined;
  const props = (node as ReactElement<EmptyStateProps>).props;
  if (hasContent(props.description) || hasContent(props.actions) || hasContent(props.illustration) || props.kind === "prerequisite") return undefined;
  return props.title;
}

/** 正文为空、或只有一个纯文本 EmptyState:收成标题行上的一行弱化文案。 */
function compactEmptyOf(children: ReactNode, empty: ReactNode | undefined): { compact: boolean; copy: ReactNode | undefined } {
  const nodes = Children.toArray(children).filter((child) => hasContent(child));
  if (nodes.length === 0) return { compact: true, copy: hasContent(empty) ? empty : undefined };
  if (nodes.length === 1) {
    const copy = emptyStateCompactCopy(nodes[0]);
    if (copy !== undefined) return { compact: true, copy: hasContent(empty) ? empty : copy };
  }
  return { compact: false, copy: undefined };
}

function sectionActions(actions: SectionProps["actions"]): ReactNode {
  if (isCardHeaderActionList(actions)) return <LazyCardHeaderActions items={actions} />;
  return hasContent(actions) ? actions : undefined;
}

/** 外层 class:入场类 + 区块下外边距(`flush` 时不加) + 调用方 className。 */
function sectionClassName(enterClass: string, flush: boolean, extra: string): string {
  const spacing = flush ? "" : "mb-[var(--ui-section-gap,40px)]";
  return `easy-section ${enterClass} ${spacing} ${extra}`.replace(/\s+/g, " ").trim();
}

/** 标题行 class:有正文时标题与正文用 `--ui-gap-md`;贴边卡片里标题补回水平内边距。 */
function sectionHeaderClassName(compact: boolean, inset: string): string {
  const gap = compact ? "" : "mb-[var(--ui-gap-md,16px)]";
  return `${gap} ${inset}`.trim();
}

/** 结构化操作列表且至少一项(且无 filters / toolbar):标题行 nowrap,由 `CardHeaderActions` 自己收进「⋯」;带 filters 或 toolbar 时允许换行以守住标题区。 */
function wrapHeaderActions(actions: SectionProps["actions"], toolbar: ReactNode, filters: ReactNode): boolean {
  return !(isCardHeaderActionList(actions) && actions.length > 0) || hasContent(toolbar) || hasContent(filters);
}

/**
 * 标题带 = BlockHeader(与 CardHeader / FormSection 同一规格:16px semibold 标题,说明在发丝线之上,操作靠右)。
 *
 * Section spacing contract:
 * - Default: `mb-[var(--ui-section-gap,40px)]` between stacked sections — the
 *   section step of the shared 行距 scale (`theme.css`: 紧凑 24px / 宽松 32px), so 紧凑 / 宽松 moves it.
 * - Header (title + description + hairline) → body uses `--ui-gap-md` (紧凑 16px / 宽松 20px), so the
 *   whole section follows the same 行距 preference as the form inside it.
 * - Terminal / sole child of a panel: pass `flush` so the parent owns padding.
 * - Custom spacing: don't hand-write `mb-*` / `mt-*` on a Section — inside page
 *   templates `easy-ui/no-adhoc-form-spacing` flags it (templates own the gap
 *   between blocks). Last block in a container: `flush`. A looser / tighter
 *   stack: wrap the sections in `ui-stack-lg` (or another `ui-stack*` step) and
 *   pass `flush` to each, so the gap stays on the shared 行距 scale.
 *
 * 贴边卡片里正文与 `CardBody` 共用 `CardBodyFrame` 缺省补回内边距;表格 / 列表出血传 `bodyFlush`。空正文或纯文本 EmptyState 收成标题行一行,不画分隔线。
 */
export function Section({
  index,
  title,
  description,
  filters,
  toolbar,
  actions,
  children,
  badge,
  flush = false,
  bodyFlush = false,
  empty,
  className = "",
  motion,
  testId,
}: SectionProps) {
  const enter = useSectionEnter(motion);
  const inset = useCardInset("x");
  const { compact, copy } = compactEmptyOf(children, empty);
  return (
    <section
      ref={enter.ref}
      className={sectionClassName(enter.className, flush, className)}
      style={enter.style}
      onAnimationEnd={enter.onAnimationEnd}
      data-part="section"
      data-empty={compact || undefined}
      data-body-flush={bodyFlush || undefined}
      data-test-id={testId}
    >
      <BlockHeader
        as="header"
        part="section"
        size="lg"
        titleAs="h2"
        index={index}
        title={title}
        badge={badge}
        description={description}
        meta={copy}
        filters={filters}
        toolbar={toolbar}
        actions={sectionActions(actions)}
        actionsWrap={wrapHeaderActions(actions, toolbar, filters)}
        hasBody={!compact}
        className={sectionHeaderClassName(compact, inset)}
      />
      {compact ? null : (
        <CardBodyFrame part="section-body" flush={bodyFlush}>
          {children}
        </CardBodyFrame>
      )}
    </section>
  );
}
