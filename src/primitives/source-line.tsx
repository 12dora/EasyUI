"use client";

import { Fragment, type ReactNode } from "react";

import { formatNumber, toFiniteNumber } from "../format";
import { formatDate, type DateInput } from "../format-date";
import { useDefaultLabels } from "../use-default-labels";
import { CaptionLink } from "./description-list";
import { SOURCE_LINE_LABEL_CATALOG, type SourceLineLabels } from "./source-line-labels";

export { SOURCE_LINE_LABEL_CATALOG, type SourceLineLabels } from "./source-line-labels";

export interface SourceLineProps {
  /** 口径说明,前面自动加「口径：」。 */
  basis?: ReactNode;
  /** 样本量。 */
  sample?: number | null;
  /** 数据日期(按业务时区取日)。 */
  asOf?: DateInput;
  /** 来源(批次、报表、系统名),放在日期之后,不加前缀。 */
  source?: ReactNode;
  /** 末尾的补充分句。 */
  children?: ReactNode;
  /** 给了就在行尾追加一个 caption 号链接。 */
  href?: string;
  onLinkClick?: () => void;
  /** 链接文字,缺省取目录的「查看口径」。 */
  linkLabel?: ReactNode;
  /** 业务时区,缺省 Asia/Shanghai。 */
  timeZone?: string;
  /** 缺省取 `SOURCE_LINE_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<SourceLineLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: string;
  className?: string;
  /** 根节点 data-test-id;链接为 `${testId}-link`。 */
  testId?: string;
}

function present(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

/** 按「口径 · 样本 · 日期 · 来源 · 补充」的顺序收集有内容的分句。 */
function clauses(props: SourceLineProps, labels: SourceLineLabels): ReactNode[] {
  const out: ReactNode[] = [];
  if (present(props.basis)) out.push(<span key="basis">{labels.basis}{props.basis}</span>);
  const sample = toFiniteNumber(props.sample);
  if (sample !== null) out.push(labels.sample(formatNumber(sample, { decimals: 0 })));
  const date = formatDate(props.asOf, { timeZone: props.timeZone, fallback: "" });
  if (date) out.push(date);
  if (present(props.source)) out.push(props.source);
  if (present(props.children)) out.push(props.children);
  return out;
}

/**
 * 口径 / 来源行(`口径：100 条抽样 · 2026-11-05 · eval-v1`):caption 字号、淡色、等宽数字,自动换行不截断。
 * 放在 `CardFooter` 或 `ChartCard.footer` 里,说明表格 / 图表 / 指标数字是怎么来的;可带一个「查看口径」链接。
 * 没有任何内容时不渲染。不是页头的 `DataAsOf`,也不是图内的单位角注。
 */
export function SourceLine(props: SourceLineProps) {
  const labels = useDefaultLabels(SOURCE_LINE_LABEL_CATALOG, props.labels, props.locale);
  const items = clauses(props, labels);
  const hasLink = props.href !== undefined || props.onLinkClick !== undefined;
  if (items.length === 0 && !hasLink) return null;
  return (
    <p
      data-part="source-line"
      data-test-id={props.testId}
      className={`m-0 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-caption text-ink-faint tabular-nums ${props.className ?? ""}`.trim()}
    >
      {items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 ? (
            <span aria-hidden="true" data-part="source-line-sep">
              ·
            </span>
          ) : null}
          <span data-part="source-line-item">{item}</span>
        </Fragment>
      ))}
      {hasLink && items.length > 0 ? (
        <span aria-hidden="true" data-part="source-line-sep">
          ·
        </span>
      ) : null}
      {hasLink ? (
        <CaptionLink href={props.href} onClick={props.onLinkClick} testId={props.testId ? `${props.testId}-link` : undefined}>
          {props.linkLabel ?? labels.link}
        </CaptionLink>
      ) : null}
    </p>
  );
}
