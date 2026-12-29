"use client";

import { useState } from "react";

import { safeAvatarUrl } from "./avatar";

/**
 * 实体头像(公司、项目、产品):方 / 圆,显示首个汉字或西文前两段首字母;底色按名称哈希落在固定的 8 色分类色板上,
 * 不随主题 / 主色变化。色板是独立的静态令牌 `--avatar-N`(文字)/ `--avatar-N-soft`(浅底),浅色 / 深色各一套,
 * 不与图表色系共用(图表色随主色走,头像颜色必须永远不变)。人物头像用 `UserAvatar`(主色浅底),两者不混用。
 */
export type EntityAvatarSize = "xs" | "sm" | "md" | "lg";
export type EntityAvatarShape = "square" | "circle";

/** 浅底 + 同色文字(令牌已保证文字对浅底 ≥ 5:1,深色模式自动换亮色)。类名必须写全,Tailwind 才会生成。 */
const PALETTE_CLASS = [
  "bg-avatar-1-soft text-avatar-1",
  "bg-avatar-2-soft text-avatar-2",
  "bg-avatar-3-soft text-avatar-3",
  "bg-avatar-4-soft text-avatar-4",
  "bg-avatar-5-soft text-avatar-5",
  "bg-avatar-6-soft text-avatar-6",
  "bg-avatar-7-soft text-avatar-7",
  "bg-avatar-8-soft text-avatar-8",
] as const;

/** 与 `UserAvatar` 同一尺寸族:32 / 36 / 40 / 56;字号取字号档(13 / 14 / 15 / 22)。 */
const SIZE_CLASS: Record<EntityAvatarSize, string> = {
  xs: "h-8 w-8 text-body",
  sm: "h-9 w-9 text-body-plus",
  md: "h-10 w-10 text-prose",
  lg: "h-14 w-14 text-page-title",
};

const SHAPE_CLASS: Record<EntityAvatarShape, string> = { square: "rounded-md", circle: "rounded-full" };

const HAN = /\p{Script=Han}/u;

/** 实体取字:首个汉字;否则西文前两段首字母,单词取首字母;空名回落「?」。 */
export function entityInitials(name: string): string {
  const trimmed = name.trim();
  const han = Array.from(trimmed).find((ch) => HAN.test(ch));
  if (han) return han;
  const parts = trimmed.split(/[\s\-_.·]+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => Array.from(p)[0] ?? "").join("");
  return letters ? letters.toUpperCase() : "?";
}

/** 稳定哈希(FNV-1a,按码点):同名永远同色,跨端一致。 */
export function entityPaletteIndex(name: string): number {
  let hash = 0x811c9dc5;
  for (const ch of name.trim()) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % PALETTE_CLASS.length;
}

export interface EntityAvatarProps {
  readonly name: string;
  /** 图片地址;校验规则同 `safeAvatarUrl`,不合格或加载失败退回文字。 */
  readonly src?: string | null;
  readonly size?: EntityAvatarSize;
  /** 默认 square(组织 / 物品);circle 用于需要与人物头像并排对齐的场景。 */
  readonly shape?: EntityAvatarShape;
  readonly className?: string;
  readonly testId?: string;
}

export function EntityAvatar({ name, src: imageUrl, size = "sm", shape = "square", className = "", testId }: EntityAvatarProps) {
  const src = safeAvatarUrl(imageUrl);
  const [failedSrc, setFailedSrc] = useState("");
  const base = `${SIZE_CLASS[size]} ${SHAPE_CLASS[shape]} shrink-0`;
  if (src && src !== failedSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- 实体图片来自宿主任意域名, 不走 next/image 域名白名单
      <img
        src={src}
        alt={name}
        onError={() => setFailedSrc(src)}
        className={`${base} border border-hairline object-cover ${className}`}
        data-test-id={testId}
      />
    );
  }
  const tone = entityPaletteIndex(name);
  return (
    <span
      role="img"
      aria-label={name}
      className={`${base} flex items-center justify-center overflow-hidden whitespace-nowrap font-semibold ${PALETTE_CLASS[tone]} ${className}`}
      data-test-id={testId}
      data-tone={`avatar-${tone + 1}`}
    >
      <span aria-hidden="true">{entityInitials(name)}</span>
    </span>
  );
}
