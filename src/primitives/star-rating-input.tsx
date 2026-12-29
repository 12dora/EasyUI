"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useDefaultLabels } from "../use-default-labels";
import { STAR_RATING_LABEL_CATALOG, type StarRatingLabels } from "./star-rating-labels";
import { clamp, levelOf, Star, STAR_PX, TEXT_SIZE, type StarRatingBaseProps } from "./star-rating-parts";

/** 输入态必须有读屏名:`aria-label` 或 `aria-labelledby` 至少给一个(类型层强制)。 */
export type StarRatingAccessibleName =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-label"?: string; "aria-labelledby": string };

export type StarRatingInputProps = StarRatingBaseProps &
  StarRatingAccessibleName & {
    onChange: (value: number) => void;
    /** 只读:即使给了 `onChange` 也渲染展示态(表单详情 / 编辑切换用)。 */
    readOnly?: boolean;
    /** 输入态禁用(仍渲染 radiogroup,`aria-disabled`)。 */
    disabled?: boolean;
    compact?: never;
    count?: never;
  };

/**
 * 触屏:`easy-hit` 把命中区补到 44×44;相邻星的 ::after 若各自外扩会互相重叠(28px 间距),
 * 所以粗指针下把横向内边距补到星宽 + 2×padding = 44px,::after 只需纵向外扩,左右不重叠。
 */
const COARSE_PAD: Record<NonNullable<StarRatingBaseProps["size"]>, string> = { sm: "pointer-coarse:px-3.75", md: "pointer-coarse:px-3" };

function nextValue(key: string, current: number, max: number): number | null {
  if (key === "ArrowRight" || key === "ArrowUp") return Math.min(max, current + 1);
  if (key === "ArrowLeft" || key === "ArrowDown") return Math.max(1, current - 1);
  if (key === "Home") return 1;
  if (key === "End") return max;
  return null;
}

function starLabel(text: StarRatingLabels, value: number, max: number): string {
  const level = levelOf(text.levels, value, max);
  return level ? text.starWithLevel(value, level) : text.star(value);
}

/** 鼠标悬停预览:指向第 n 颗星时先画到 n 星并显示该档文案;触屏不预览(没有离开事件)。 */
function useHoverPreview(disabled: boolean) {
  const [hover, setHover] = useState<number | null>(null);
  const enter = (value: number) => (event: PointerEvent) => {
    if (!disabled && event.pointerType !== "touch") setHover(value);
  };
  return { hover: disabled ? null : hover, enter, leave: () => setHover(null) };
}

function starClass(size: NonNullable<StarRatingBaseProps["size"]>, disabled: boolean): string {
  return `easy-hit inline-flex p-1 ${COARSE_PAD[size]} rounded-sm ${disabled ? "cursor-not-allowed" : "cursor-pointer"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45`;
}

function part(testId: string | undefined, name: string): string | undefined {
  return testId ? `${testId}-${name}` : undefined;
}

/** 星后的分档文案(可见);读屏名已含在每颗星里,这里 `aria-hidden`。 */
function LevelText({ level, size, testId }: { level?: string; size: NonNullable<StarRatingBaseProps["size"]>; testId?: string }) {
  if (!level) return null;
  return (
    <span aria-hidden="true" className={`ml-1.5 ${TEXT_SIZE[size]} text-ink-soft`} data-test-id={testId}>
      {level}
    </span>
  );
}

export function StarRatingInput(props: StarRatingInputProps) {
  const { value, max = 5, size = "md", onChange, labels, locale, className, testId } = props;
  const disabled = props.disabled === true;
  const text = useDefaultLabels(STAR_RATING_LABEL_CATALOG, labels, locale);
  const radioClass = starClass(size, disabled);
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  const { hover, enter, leave } = useHoverPreview(disabled);
  const current = clamp(value, max, 1);
  const shown = hover ?? current;
  const level = levelOf(text.levels, shown, max);

  const select = (next: number) => {
    if (disabled) return;
    refs.current[next - 1]?.focus();
    if (next !== current) onChange(next);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    const next = nextValue(event.key, current, max);
    if (next === null) return;
    event.preventDefault();
    select(next);
  };

  return (
    <span
      role="radiogroup"
      aria-label={props["aria-label"]}
      aria-labelledby={props["aria-labelledby"]}
      aria-disabled={disabled || undefined}
      onKeyDown={onKeyDown}
      onPointerLeave={leave}
      className={`inline-flex items-center ${disabled ? "opacity-50" : ""} ${className ?? ""}`}
      data-hover={hover ?? undefined}
      data-test-id={testId}
    >
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          ref={(node) => {
            refs.current[i] = node;
          }}
          role="radio"
          aria-checked={i + 1 === current}
          aria-label={starLabel(text, i + 1, max)}
          tabIndex={!disabled && i === Math.max(0, current - 1) ? 0 : -1}
          onClick={() => select(i + 1)}
          onPointerEnter={enter(i + 1)}
          className={radioClass}
          data-test-id={part(testId, `star-${i + 1}`)}
        >
          <Star portion={i < shown ? 1 : 0} px={STAR_PX[size]} />
        </span>
      ))}
      <LevelText level={level} size={size} testId={part(testId, "level")} />
    </span>
  );
}
