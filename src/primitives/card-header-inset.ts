"use client";

import { blockHeaderHasDivider } from "./block-header";
import { useCardInset, useCardLayout, type CardSize } from "./card-context";

const CARD_HEADER_BLEED: Record<CardSize, string> = {
  // 与 card.tsx 的 sm 内边距同值(`--ui-card-pad` 封顶 12px,随「行距」)。
  sm: "-mx-[min(var(--ui-card-pad,12px),12px)] px-[min(var(--ui-card-pad,12px),12px)]",
  md: "-mx-[var(--ui-card-pad,16px)] px-[var(--ui-card-pad,16px)]",
  lg: "-mx-5 px-5",
};

/**
 * 卡片标题带的通栏出血 / 贴边内边距 class(供 CardHeader 与 DocumentReader 单节卡片标题带共用):
 * 贴边卡片补水平内边距,普通卡片带发丝线时按卡片尺寸负外边距通栏出血,紧凑 plain 表面或卡片外为空串。
 */
export function useCardHeaderInset(divider?: boolean, hasBody = true): string {
  const { size, flush, phoneSurface, inCard } = useCardLayout();
  const flushInset = useCardInset("x");
  const bleeds = inCard && phoneSurface === "card" && blockHeaderHasDivider(size, divider, hasBody);
  return flush ? flushInset : bleeds ? CARD_HEADER_BLEED[size] : "";
}

