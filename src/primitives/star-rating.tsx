"use client";

import { useDefaultLabels } from "../use-default-labels";
import { StarRatingInput, type StarRatingInputProps } from "./star-rating-input";
import { STAR_RATING_LABEL_CATALOG, type StarRatingLabels } from "./star-rating-labels";
import { clamp, portionOf, Star, STAR_PX, TEXT_SIZE, type StarRatingBaseProps } from "./star-rating-parts";

export type { StarRatingLabels } from "./star-rating-labels";
export type { StarRatingSize } from "./star-rating-parts";
export type { StarRatingAccessibleName, StarRatingInputProps } from "./star-rating-input";

/**
 * 星级评分。展示态(无 `onChange` 或 `readOnly`)支持半星,读屏念「4.5 / 5」;
 * `compact` 只画一颗实星 + 分值(「★ 4.7」,表格 / 卡片角落),`count` 在后面跟评价数「(128)」并并入读屏名。
 * 输入态是 `role="radiogroup"`:每颗星 `role="radio"`,漫游 tabindex,←↓ 减、→↑ 加、Home / End 到两端;
 * 鼠标悬停先预览到所指星数;`levels` 长度等于 `max` 时星后显示当前(或悬停)档的文案,并并入每颗星的读屏名。
 * 输入态必须给 `aria-label` 或 `aria-labelledby`(类型层强制)。
 * 实星用 `--status-pending`(琥珀),空星用 `--hairline-strong`,与主色无关,深色自动换值。
 */
export interface StarRatingDisplayProps extends StarRatingBaseProps {
  onChange?: undefined;
  readOnly?: boolean;
  disabled?: undefined;
  /** 单星 + 分值(保留 1 位小数)。 */
  compact?: boolean;
  /** 评价数;给了就在后面显示「(n)」。 */
  count?: number;
  /** 读屏名;缺省按文案目录念「4.5 / 5」(有 `count` 时带评价数)。 */
  "aria-label"?: string;
  "aria-labelledby"?: undefined;
}

export type StarRatingProps = StarRatingDisplayProps | StarRatingInputProps;

export function StarRating(props: StarRatingProps) {
  if (props.onChange && !props.readOnly) return <StarRatingInput {...props} />;
  return <StarRatingDisplay {...(props as StarRatingDisplayProps)} />;
}

function summaryOf(text: StarRatingLabels, value: string, max: number, count: number | undefined): string {
  if (count === undefined) return text.summary(value, max);
  return text.summaryWithCount(value, max, count);
}

function part(testId: string | undefined, name: string): string | undefined {
  return testId ? `${testId}-${name}` : undefined;
}

/** 单星 + 分值。 */
function CompactScore({ shown, score, px, testId }: { shown: number; score: string; px: number; testId?: string }) {
  return (
    <>
      <Star portion={shown > 0 ? 1 : 0} px={px} />
      <span className="ml-0.5 font-medium tabular-nums text-ink" data-test-id={part(testId, "score")}>
        {score}
      </span>
    </>
  );
}

function CountText({ text, count, testId }: { text: StarRatingLabels; count?: number; testId?: string }) {
  if (count === undefined) return null;
  return (
    <span className="ml-1 tabular-nums text-ink-soft" data-test-id={part(testId, "count")}>
      {text.count(count)}
    </span>
  );
}

function StarRatingDisplay(props: StarRatingDisplayProps) {
  const { value, max = 5, size = "md", compact, count, labels, locale, className, testId } = props;
  const text = useDefaultLabels(STAR_RATING_LABEL_CATALOG, labels, locale);
  const shown = clamp(value, max, compact ? 0.1 : 0.5);
  const score = compact ? shown.toFixed(1) : String(shown);
  const px = STAR_PX[size];
  return (
    <span
      role="img"
      aria-label={props["aria-label"] ?? summaryOf(text, score, max, count)}
      className={`inline-flex items-center gap-0.5 ${TEXT_SIZE[size]} ${className ?? ""}`}
      data-compact={compact ? "" : undefined}
      data-test-id={testId}
    >
      {compact ? (
        <CompactScore shown={shown} score={score} px={px} testId={testId} />
      ) : (
        Array.from({ length: max }, (_, i) => <Star key={i} portion={portionOf(i, shown)} px={px} />)
      )}
      <CountText text={text} count={count} testId={testId} />
    </span>
  );
}
