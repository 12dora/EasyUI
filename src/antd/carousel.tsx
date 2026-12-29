"use client";

import { Carousel as AntdCarousel } from "antd";
import type { CarouselRef } from "antd/es/carousel";
import { useRef, useState, type ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { useMotion, useMotionDomLevel, type MotionProp } from "../motion-policy";
import { Button } from "../primitives/button";
import { usePrefersReducedMotion } from "../primitives/use-prefers-reduced-motion";
import { useDefaultLabels } from "../use-default-labels";
import { CAROUSEL_LABEL_CATALOG, type CarouselLabels } from "./misc-widget-labels";

/*
 * 轮播:antd Carousel 薄适配。自动播放在系统减少动态 / MotionPolicy none 下强制关闭,
 * 指针悬停或键盘焦点在内时暂停,另有显式「暂停 / 播放」按钮(触屏用户、WCAG 2.2.2);
 * 前后翻页按钮与「第 n / m 张」文案走库内目录。不循环(infinite=false):slick 循环会克隆整张幻灯片,
 * testId 重复、隐藏副本仍可 Tab 进入;非当前张一律 inert。
 */

export interface CarouselSlide {
  key: string;
  content: ReactNode;
}

export interface CarouselProps {
  slides: readonly CarouselSlide[];
  /** 自动播放;减少动态时恒关。 */
  autoplay?: boolean;
  /** 自动播放间隔 ms,默认 5000。 */
  interval?: number;
  motion?: MotionProp;
  onChange?: (index: number) => void;
  "aria-label"?: string;
  labels?: Partial<CarouselLabels>;
  locale?: UiLocale;
  className?: string;
  /** 根 → `data-test-id`;`-prev` / `-next` / `-position` / `-dot-<n>`(从 0 起)。 */
  testId?: string;
}


function part(testId: string | undefined, name: string): string | undefined {
  return testId ? `${testId}-${name}` : undefined;
}

function useAutoplay(autoplay: boolean, motion: MotionProp | undefined) {
  const reduced = usePrefersReducedMotion();
  const level = useMotionDomLevel(motion);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const still = reduced || level === "none";
  return {
    still,
    /** 显示「暂停 / 播放」按钮:要求自动播放且未被动效策略关闭。 */
    controllable: autoplay && !still,
    paused,
    togglePaused: () => setPaused((value) => !value),
    running: autoplay && !still && !paused && !hovered && !focused,
    handlers: {
      onMouseEnter: () => setHovered(true),
      onMouseLeave: () => setHovered(false),
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
    },
  };
}

interface ControlsProps {
  text: CarouselLabels;
  index: number;
  total: number;
  play: ReturnType<typeof useAutoplay>;
  testId?: string;
  onPrev: () => void;
  onNext: () => void;
}

function CarouselControls({ text, index, total, play, testId, onPrev, onNext }: ControlsProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Button size="sm" variant="ghost" onClick={onPrev} disabled={index === 0} testId={part(testId, "prev")}>{text.prev}</Button>
      <div className="flex items-center gap-2">
        {/* 自动轮换期间不播报,免得每张都打断读屏(APG carousel)。 */}
        <span className="text-caption text-ink-faint" aria-live={play.running ? "off" : "polite"} data-test-id={part(testId, "position")}>{text.position(index + 1, total)}</span>
        {play.controllable ? <Button size="sm" variant="ghost" onClick={play.togglePaused} testId={part(testId, "pause")}>{play.paused ? text.play : text.pause}</Button> : null}
      </div>
      <Button size="sm" variant="ghost" onClick={onNext} disabled={index === total - 1} testId={part(testId, "next")}>{text.next}</Button>
    </div>
  );
}

export function Carousel({ slides, autoplay = false, interval = 5000, motion, onChange, labels, locale, className, testId, ...rest }: CarouselProps) {
  const text = useDefaultLabels(CAROUSEL_LABEL_CATALOG, labels, locale);
  const carousel = useRef<CarouselRef>(null);
  const [index, setIndex] = useState(0);
  const play = useAutoplay(autoplay, motion);
  const slide = useMotion("enter", motion);
  const total = slides.length;
  return (
    <section aria-roledescription="carousel" aria-label={rest["aria-label"] ?? text.label} className={["flex flex-col gap-2", className].filter(Boolean).join(" ")} data-test-id={testId} data-autoplay={play.running ? "on" : "off"} {...play.handlers}>
      <AntdCarousel
        ref={carousel}
        infinite={false}
        autoplay={play.running}
        autoplaySpeed={interval}
        speed={play.still || !slide ? 0 : Math.round(slide.duration * 1000)}
        afterChange={(next: number) => { setIndex(next); onChange?.(next); }}
        customPaging={(i: number) => <button type="button" aria-label={text.position(i + 1, total)} aria-current={i === index || undefined} data-test-id={part(testId, `dot-${i}`)} />}
      >
        {slides.map((slide, i) => (
          <div key={slide.key} role="group" aria-roledescription="slide" aria-label={text.position(i + 1, total)} inert={i !== index} data-test-id={part(testId, `slide-${i}`)}>{slide.content}</div>
        ))}
      </AntdCarousel>
      <CarouselControls text={text} index={index} total={total} play={play} testId={testId} onPrev={() => carousel.current?.prev()} onNext={() => carousel.current?.next()} />
    </section>
  );
}
