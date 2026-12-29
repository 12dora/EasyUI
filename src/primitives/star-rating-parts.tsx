/**
 * StarRating 内部件:单颗星与取整。见 star-rating.tsx。
 */
import type { ReactNode } from "react";
import type { UiLocale } from "../label-locale";
import type { StarRatingLabels } from "./star-rating-labels";

export type StarRatingSize = "sm" | "md";

/** 展示态与输入态共有的属性。 */
export interface StarRatingBaseProps {
  /** 0–max;展示态按 0.5 取整(`compact` 按 0.1),输入态按整星取整。 */
  value: number;
  /** 星数,默认 5。 */
  max?: number;
  /** sm = 14px(表格、列表行内),md = 20px(默认,表单)。 */
  size?: StarRatingSize;
  labels?: Partial<StarRatingLabels>;
  locale?: UiLocale;
  className?: string;
  testId?: string;
}

export const STAR_PX: Record<StarRatingSize, number> = { sm: 14, md: 20 };
export const TEXT_SIZE: Record<StarRatingSize, string> = { sm: "text-caption", md: "text-body" };
const STAR_PATH = "M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95L12 2.5z";

export function clamp(value: number, max: number, step: number): number {
  const rounded = Math.round(value / step) * step;
  return Math.min(max, Math.max(0, Number.isFinite(rounded) ? rounded : 0));
}

export function portionOf(index: number, value: number): number {
  return Math.min(1, Math.max(0, value - index));
}

/** 第 `value` 档的文案;`levels` 长度与 `max` 不等或 `value` 为 0 时没有。 */
export function levelOf(levels: readonly string[], value: number, max: number): string | undefined {
  if (levels.length !== max || value < 1) return undefined;
  return levels[value - 1];
}

/** 一颗星:`portion` 0 / 0.5 / 1;半星用裁切的实星叠在空星上。 */
export function Star({ portion, px }: { portion: number; px: number }): ReactNode {
  return (
    <span className="relative inline-block shrink-0" style={{ width: px, height: px }} aria-hidden="true" data-portion={portion}>
      <svg viewBox="0 0 24 24" width={px} height={px} className="absolute inset-0 fill-current text-hairline-strong">
        <path d={STAR_PATH} />
      </svg>
      {portion > 0 ? (
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${portion * 100}%` }}>
          <svg viewBox="0 0 24 24" width={px} height={px} className="fill-current text-status-pending">
            <path d={STAR_PATH} />
          </svg>
        </span>
      ) : null}
    </span>
  );
}
