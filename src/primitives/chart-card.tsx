"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import { CHART_HEIGHT } from "../chart-theme";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { Button } from "./button";
import { CardBody } from "./card-body";
import type { CardSize } from "./card-context";
import { CardHeader } from "./card-header";
import { Card, CardFooter } from "./card-root";
import { CHART_CARD_LABEL_CATALOG } from "./chart-card-labels";
import { EmptyState } from "./empty-state";
import { EmptyIllustration } from "./illustrations";

export interface ChartCardLabels {
  empty: string;
  error: string;
  retry: string;
}

export interface ChartCardProps {
  title: ReactNode;
  /** 标题行左侧、紧跟标题后的内联筛选控件(透传给 `CardHeader filters`,保持常驻内联且不收进「⋯」)。 */
  filters?: ReactNode;
  /** 标题右侧(通常是 SegmentedToggle;内部透传给 `CardHeader toolbar`,保持常驻内联且不收进「⋯」)。 */
  actions?: ReactNode;
  /** 数据加载中:图区显示骨架(`aria-busy`)。 */
  loading?: boolean;
  error?: boolean;
  empty?: boolean;
  onRetry?: () => void;
  /** 缺省取 `CHART_CARD_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<ChartCardLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 图区固定高度(px),各状态一致,切换不跳动。 */
  height?: number;
  /**
   * 图区下方、同一张卡片里的明细区(`data-part="chart-card-below"`,上方一条分隔线):
   * 「图表 + 明细表」分析面板把明细 `DataTable` / 列表放这里。不受图区三态影响,自带自己的加载 / 空态。
   */
  below?: ReactNode;
  /** 卡片页脚带(口径说明、「查看全部」链接),两端对齐;各状态都显示。数据来源 / 口径 / 日期写 `<SourceLine>`(普通 Card 的 CardFooter 里同样用它)。 */
  footer?: ReactNode;
  size?: CardSize;
  /** 根 section 的 data-test-id;子部件为 `${testId}-body` / `-retry` / `-below` / `-footer`。 */
  testId?: string;
  /** 追加到根 section。 */
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export type ChartCardState = "loading" | "error" | "empty" | "ready";

const SHIMMER = "animate-shimmer h-full w-full rounded-[calc(var(--radius-control)+1px)]";
/** 空 / 错误态在固定高度的图区里垂直居中(水平居中由 EmptyState 自己负责)。 */
const FILL = "flex h-full flex-col justify-center";

function chartState({ loading, error, empty }: Pick<ChartCardProps, "loading" | "error" | "empty">): ChartCardState {
  if (loading) return "loading";
  if (error) return "error";
  if (empty) return "empty";
  return "ready";
}

type BodyProps = Pick<ChartCardProps, "onRetry" | "children"> & { labels: ChartCardLabels; state: ChartCardState; testId?: string };

const part = (testId: string | undefined, name: string) => (testId ? `${testId}-${name}` : undefined);

function ChartBody({ state, onRetry, labels, testId, children }: BodyProps) {
  if (state === "loading") return <div className={SHIMMER} aria-hidden="true" data-part="chart-card-skeleton" />;
  if (state === "error") {
    const retry = onRetry ? (
      <Button variant="outline" size="sm" onClick={onRetry} testId={part(testId, "retry")}>
        {labels.retry}
      </Button>
    ) : undefined;
    return <EmptyState className={FILL} size="compact" title={labels.error} illustration={<EmptyIllustration kind="error" size={72} />} actions={retry} />;
  }
  if (state === "empty") return <EmptyState className={FILL} size="compact" title={labels.empty} illustration={<EmptyIllustration kind="chart" size={72} />} />;
  return <>{children}</>;
}

/**
 * 图表卡片:标题带 + 固定高度图区;加载 / 错误重试 / 空 三态统一处理,
 * 各状态高度一致,并排放进 CardGrid 时同排等高。
 * 「图表 + 明细表」面板用同一个外壳:明细放 `below`(图区下方、分隔线之后),说明 / 链接放 `footer`。
 */
export function ChartCard(props: ChartCardProps) {
  const { title, filters, actions, onRetry, height = CHART_HEIGHT, size, testId, className, style, below, footer, children } = props;
  const labels = useDefaultLabels(CHART_CARD_LABEL_CATALOG, props.labels, props.locale);
  const state = chartState(props);
  const titleId = useId();
  // 外包一层 section 承载 aria-labelledby(保持既有 DOM 与 data-part 结构);h-full 保持 CardGrid 同排等高。
  return (
    <section
      className={className ? `h-full min-w-0 ${className}` : "h-full min-w-0"}
      style={style}
      aria-labelledby={titleId}
      data-part="chart-card"
      data-test-id={testId}
    >
      <Card size={size}>
        <CardHeader titleAs="h3" title={<span id={titleId}>{title}</span>} filters={filters} toolbar={actions} />
        <CardBody>
          <div
            className="relative w-full min-w-0"
            style={{ height }}
            data-part="chart-card-body"
            data-test-id={part(testId, "body")}
            data-state={state}
            aria-busy={state === "loading" || undefined}
          >
            <ChartBody state={state} onRetry={onRetry} labels={labels} testId={testId}>
              {children}
            </ChartBody>
          </div>
          {below ? (
            <div className="mt-3 min-w-0 border-t border-hairline pt-3" data-part="chart-card-below" data-test-id={part(testId, "below")}>
              {below}
            </div>
          ) : null}
        </CardBody>
        {footer ? <ChartCardFooter testId={testId}>{footer}</ChartCardFooter> : null}
      </Card>
    </section>
  );
}

/** 页脚带:CardFooter 两端对齐,说明文字用辅助字号。 */
function ChartCardFooter({ testId, children }: { testId?: string; children: ReactNode }) {
  return (
    <CardFooter align="between" className="text-caption text-ink-faint">
      <div className="flex min-w-0 flex-1 items-center justify-between gap-2" data-part="chart-card-footer" data-test-id={part(testId, "footer")}>
        {children}
      </div>
    </CardFooter>
  );
}
