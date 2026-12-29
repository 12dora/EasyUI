"use client";

/**
 * FormSection:表单里的一组字段。标题带走全库唯一的块标题(`BlockHeader`:16px semibold 标题、说明在发丝线之上、操作靠右),
 * 正文与 FormGrid 是同一种列线栅格(`FormGridFrame`),所以分组之间、分组与外层栅格的字段边缘都落在同一套列线上。
 *
 * `collapsible`:标题行变成披露按钮(箭头 + 标题,`aria-expanded`),正文装进 `CollapseReveal`,缺省收起。
 * 没给标题时用文案目录的「高级设置」/ "Advanced"。收起时正文保持挂载(惰性 + aria-hidden),表单字段仍登记、草稿不丢。
 * 这是「高级设置」的唯一做法:不要再用描边 / 幽灵按钮当披露开关。
 */

import { useId, useState, type ReactNode } from "react";

import { Icon } from "../icons/icon";
import type { UiLocale } from "../label-locale";
import { useMotionDomLevel } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { BlockHeader } from "./block-header";
import { CardBody } from "./card-body";
import { CardHeader } from "./card-header";
import { Card } from "./card-root";
import { CollapseReveal } from "./collapse-reveal";
import { FormGridFrame, type FormGridGap } from "./form-grid-frame";
import { FORM_SECTION_LABEL_CATALOG, type FormSectionLabels } from "./form-grid-section-labels";
import { hasContent } from "./has-content";
import { partId } from "./test-id";

export type FormSectionSurface = "plain" | "card";

export interface FormSectionProps {
  title?: ReactNode;
  /** 标题下、分隔线之上的说明(caption,可换行)。 */
  description?: ReactNode;
  /** 标题行左侧的内联筛选控件(FilterToggleChip、紧凑 Select 等):紧跟标题之后、右侧留白之前,不随标题截断。 */
  filters?: ReactNode;
  /** 标题行右侧的操作(`surface="card"` 时透传给 `CardHeader toolbar`,以承载任意 ReactNode 并保持常驻内联)。 */
  actions?: ReactNode;
  /** `plain`(默认)= 标题带 + 正文;`card` = 整段装进 Card,标题走 CardHeader。 */
  surface?: FormSectionSurface;
  /** 正文栅格的行距 / 列距,缺省 `md`(同 FormGrid)。 */
  gap?: FormGridGap;
  /** 可折叠分组(「高级设置」):标题行带箭头,点按展开 / 收起正文。 */
  collapsible?: boolean;
  /** 非受控时的初始展开状态,缺省 false(收起)。 */
  defaultOpen?: boolean;
  /** 受控展开状态(分组可能被卸载、要由外层记住展开状态时用)。 */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 文案逐键覆盖(`advanced`:可折叠且没给标题时的标题)。 */
  labels?: Partial<FormSectionLabels>;
  locale?: UiLocale;
  /** 根 section;子部件 `${testId}-toggle`(披露按钮)、`${testId}-body`(折叠区)。 */
  testId?: string;
  /** 追加到根 section。 */
  className?: string;
  children: ReactNode;
}

interface Disclosure {
  open: boolean;
  toggle: () => void;
}

/** 受控 / 非受控展开状态;不可折叠时恒为展开。 */
function useDisclosure({ collapsible, open, defaultOpen = false, onOpenChange }: Pick<FormSectionProps, "collapsible" | "open" | "defaultOpen" | "onOpenChange">): Disclosure {
  const [inner, setInner] = useState(defaultOpen);
  const current = open ?? inner;
  return {
    open: !collapsible || current,
    toggle: () => {
      const next = !current;
      if (open === undefined) setInner(next);
      onOpenChange?.(next);
    },
  };
}

const CHEVRON_TRANSITION = "transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] motion-reduce:transition-none";

const TOGGLE_CLASS =
  "easy-hit -mx-1 inline-flex min-w-0 items-center gap-1.5 rounded-[var(--radius-control)] px-1 text-left text-ink outline-none " +
  "hover:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))]";

/** 披露箭头:收起向右、展开向下;减弱动效 / MotionPolicy none 时不转动画。 */
function DisclosureChevron({ open }: { open: boolean }) {
  const animated = useMotionDomLevel() !== "none";
  return (
    <span aria-hidden="true" data-part="form-section-chevron" className={`inline-flex shrink-0 text-ink-soft ${animated ? CHEVRON_TRANSITION : ""} ${open ? "rotate-90" : ""}`.replace(/\s+/g, " ").trim()}>
      <Icon glyph="chevronRight" size={16} />
    </span>
  );
}

interface HeadingParts {
  title: ReactNode;
  panelId: string;
  disclosure: Disclosure;
  collapsible: boolean;
  testId?: string;
}

/** 标题节点:可折叠时是披露按钮(标题文字在按钮里,标题元素仍是 h3)。 */
function headingOf({ title, panelId, disclosure, collapsible, testId }: HeadingParts): ReactNode {
  if (!collapsible) return title;
  return (
    <button type="button" className={TOGGLE_CLASS} aria-expanded={disclosure.open} aria-controls={panelId} onClick={disclosure.toggle} data-test-id={partId(testId, "toggle")}>
      <DisclosureChevron open={disclosure.open} />
      <span className="min-w-0">{title}</span>
    </button>
  );
}

/** 正文:列线栅格;可折叠时装进 CollapseReveal(保持挂载)。 */
function SectionBody({ id, gap, spaced, collapsible, open, testId, children }: { id: string; gap: FormGridGap; spaced: boolean; collapsible: boolean; open: boolean; testId?: string; children: ReactNode }) {
  const grid = (
    <FormGridFrame part="form-section-grid" gap={gap} className={spaced ? "pt-[var(--ui-gap-md,16px)]" : undefined}>
      {children}
    </FormGridFrame>
  );
  if (!collapsible) return grid;
  return (
    <div id={id}>
      <CollapseReveal open={open} keepMounted testId={partId(testId, "body")}>
        {grid}
      </CollapseReveal>
    </div>
  );
}

/** plain 标题带:有标题、筛选或操作时走 BlockHeader(lg = 16px 标题 + 发丝线);只有说明时只出一行 caption,不留空标题行。 */
function PlainHeader({ heading, titleId, description, filters, actions }: { heading: ReactNode; titleId: string; description?: ReactNode; filters?: ReactNode; actions?: ReactNode }) {
  if (heading || hasContent(filters) || hasContent(actions)) {
    return <BlockHeader part="form-section" as="header" size="lg" titleAs={heading ? "h3" : "div"} titleId={heading ? titleId : undefined} title={heading} description={description} filters={filters} actions={actions} />;
  }
  if (!description) return null;
  return (
    <p className="m-0 text-caption text-ink-soft" data-part="form-section-description">
      {description}
    </p>
  );
}

interface SectionSurfaceProps {
  surface: FormSectionSurface;
  heading: ReactNode;
  titleId: string;
  description?: ReactNode;
  filters?: ReactNode;
  actions?: ReactNode;
  body: ReactNode;
}

function hasHeaderContent(heading: ReactNode, description: ReactNode, filters: ReactNode, actions: ReactNode): boolean {
  return Boolean(heading || description || hasContent(filters) || hasContent(actions));
}

/** 表面:card 把标题带与正文装进 Card;plain 标题带在上、正文在下。 */
function SectionSurface({ surface, heading, titleId, description, filters, actions, body }: SectionSurfaceProps) {
  if (surface === "plain") {
    return (
      <>
        <PlainHeader heading={heading} titleId={titleId} description={description} filters={filters} actions={actions} />
        {body}
      </>
    );
  }
  const hasHeader = hasHeaderContent(heading, description, filters, actions);
  return (
    <Card as="div">
      {hasHeader ? <CardHeader titleAs="h3" title={heading ? <span id={titleId}>{heading}</span> : null} description={description} filters={filters} toolbar={actions} /> : null}
      <CardBody>{body}</CardBody>
    </Card>
  );
}

interface SectionHeading {
  heading: ReactNode;
  titleId: string;
  panelId: string;
  disclosure: ReturnType<typeof useDisclosure>;
}

/** 标题节点与它的 id:可折叠且没写标题时用目录里的「高级」。 */
function useSectionHeading(props: FormSectionProps): SectionHeading {
  const { title, collapsible = false, labels, locale, testId } = props;
  const text = useDefaultLabels<Required<FormSectionLabels>>(FORM_SECTION_LABEL_CATALOG, labels, locale);
  const disclosure = useDisclosure(props);
  const baseId = useId();
  const panelId = `${baseId}-panel`;
  const resolvedTitle = title ?? (collapsible ? text.advanced : null);
  const heading = resolvedTitle ? headingOf({ title: resolvedTitle, panelId, disclosure, collapsible, testId }) : null;
  return { heading, titleId: `${baseId}-title`, panelId, disclosure };
}

/**
 * 带标题的分组与上一块之间留分区间距(`--ui-section-gap`,比卡片 / 字段行距大一档,随「行距」偏好):标题离自己的分隔线比离上一块近,
 * 不会读成上一块的尾巴。与 `ActionRow` 的做法相同 —— 选择器包在 `:where()` 里(零特异性),宿主在分组上写的 `mt-*` 照常覆盖;
 * 与 `.ui-stack*` 是同一个 margin-top,不叠加。没有标题的分组只是一段栅格,不加。完整字面量,Tailwind 才扫得到。
 */
const SECTION_STACK_CLASS = "[:where(*+&)]:mt-[var(--ui-section-gap,24px)]";

function sectionClassName(titled: boolean, className: string | undefined): string | undefined {
  return [titled ? SECTION_STACK_CLASS : "", className ?? ""].filter(Boolean).join(" ") || undefined;
}

export function FormSection(props: FormSectionProps) {
  const { description, filters, actions, surface = "plain", gap = "md", collapsible = false, testId, className, children } = props;
  const { heading, titleId, panelId, disclosure } = useSectionHeading(props);
  const spaced = surface === "plain" && hasHeaderContent(heading, description, filters, actions);
  return (
    <section
      aria-labelledby={heading ? titleId : undefined}
      className={sectionClassName(Boolean(heading), className)}
      data-part="form-section"
      data-surface={surface}
      data-collapsible={collapsible || undefined}
      data-open={collapsible ? String(disclosure.open) : undefined}
      data-test-id={testId}
    >
      <SectionSurface
        surface={surface}
        heading={heading}
        titleId={titleId}
        description={description}
        filters={filters}
        actions={actions}
        body={
          <SectionBody id={panelId} gap={gap} spaced={spaced} collapsible={collapsible} open={disclosure.open} testId={testId}>
            {children}
          </SectionBody>
        }
      />
    </section>
  );
}
