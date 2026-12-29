"use client";

import { useState, type ReactNode } from "react";

import { avatarInitials, safeAvatarUrl } from "./avatar";
import type { BadgeTone } from "./badge";
import { Checkbox } from "./checkbox";

/**
 * ListRow 的前导控件(复选框 / 圆点 / 图标 / 头像)与列表尺寸表。
 * 前导列宽由 List 按「尺寸 × 种类」统一给出(CSS 变量),行本身不决定宽度 —— 有无前导、前导种类不同的行,
 * 标题仍从同一条竖线开始;前导盒高度 = 标题首行行高,控件在首行内垂直居中。
 */

export type ListSize = "sm" | "md" | "lg";
export type ListLeadingWidth = "none" | "control" | "icon" | "avatar";

/** 圆点色调:与 `Badge` / `defineStatusMap` 同一套语义词汇;圆点只有一档淡灰,neutral 与 muted 同色。 */
export type ListDotTone = BadgeTone;

export type ListRowLeading =
  | { kind: "checkbox"; checked: boolean; onChange(checked: boolean): void; label: string; disabled?: boolean }
  | { kind: "dot"; tone?: ListDotTone }
  | { kind: "icon"; icon: ReactNode }
  | { kind: "avatar"; name: string; src?: string };

/** 前导列宽(px):control 14/14/16,icon 16/16/20,avatar 20/24/32。 */
export const LIST_LEADING_PX: Record<ListLeadingWidth, Record<ListSize, number>> = {
  none: { sm: 0, md: 0, lg: 0 },
  control: { sm: 14, md: 14, lg: 16 },
  icon: { sm: 16, md: 16, lg: 20 },
  avatar: { sm: 20, md: 24, lg: 32 },
};

/**
 * 每个尺寸的排版:行内边距 / 下方内容(`below`)的下内边距(= 行内边距,与下一行分隔线的间距同行内上下间距)/ 标题字号(行高随类型档:正文 14/22、加大 16/24,不另写 leading)/
 * 首行行盒高度 `lineBox`(= 标题首行行盒;前导格与右侧首行共用,控件在盒内居中,高出行盒的 24px 控件上下对称外溢、不撑高行)/ 辅助行字号。
 */
export const LIST_SIZE_CLASS: Record<ListSize, { row: string; below: string; title: string; lineBox: string; meta: string }> = {
  // sm / md 行内边距随「行距」偏好(`--ui-list-row-py`:紧凑 4、适中 6、宽松 10);sm 封顶 6px(4 / 6 / 6),任何档位都不比 md 松。lg 是固定档。
  sm: { row: "py-[min(var(--ui-list-row-py,4px),6px)]", below: "pb-[min(var(--ui-list-row-py,4px),6px)]", title: "text-body", lineBox: "h-[1.375rem]", meta: "text-caption" },
  md: { row: "py-[var(--ui-list-row-py,10px)]", below: "pb-[var(--ui-list-row-py,10px)]", title: "text-body", lineBox: "h-[1.375rem]", meta: "text-caption" },
  lg: { row: "py-3", below: "pb-3", title: "text-body-plus", lineBox: "h-6", meta: "text-body" },
};

/** 圆点色调类(列表行前导点、日程事项点共用)。 */
export const DOT_TONE: Record<ListDotTone, string> = {
  neutral: "bg-[rgb(var(--ink-faint))]",
  muted: "bg-[rgb(var(--ink-faint))]",
  action: "bg-action",
  info: "bg-[rgb(var(--amber))]",
  progress: "bg-[rgb(var(--bond))]",
  warning: "bg-[rgb(var(--status-pending))]",
  danger: "bg-[rgb(var(--signal))]",
  success: "bg-[rgb(var(--evergreen))]",
};

const AVATAR_SIZE: Record<ListSize, string> = { sm: "size-5", md: "size-6", lg: "size-8" };

/** 20 / 24px 的圆放不下两个 12px 字,只取一个字;32px 显示完整的两字。 */
function ListAvatar({ name, src: avatarUrl, size }: { name: string; src?: string; size: ListSize }) {
  const box = `${AVATAR_SIZE[size]} shrink-0 rounded-full`;
  const src = safeAvatarUrl(avatarUrl);
  const [failedSrc, setFailedSrc] = useState("");
  if (src && src !== failedSrc) {
    // eslint-disable-next-line @next/next/no-img-element -- 头像来自上游 IdP 任意域名
    return <img src={src} alt={name} onError={() => setFailedSrc(src)} className={`${box} border border-hairline object-cover`} data-part="list-row-avatar" />;
  }
  const initials = avatarInitials(name);
  const text = size === "lg" ? initials : Array.from(initials)[0] ?? "";
  return (
    <span
      className={`${box} flex items-center justify-center overflow-hidden whitespace-nowrap bg-action-soft text-caption font-semibold text-action-ink`}
      role="img"
      aria-label={name}
      data-part="list-row-avatar"
    >
      {text}
    </span>
  );
}

function LeadingControl({ leading, size, testId }: { leading: ListRowLeading; size: ListSize; testId?: string }) {
  switch (leading.kind) {
    case "checkbox":
      return (
        <Checkbox
          checked={leading.checked}
          disabled={leading.disabled}
          aria-label={leading.label}
          onChange={(event) => leading.onChange(event.currentTarget.checked)}
          onClick={(event) => event.stopPropagation()}
          data-test-id={testId ? `${testId}-checkbox` : undefined}
        />
      );
    case "dot":
      return <span className={`size-2 shrink-0 rounded-full ${DOT_TONE[leading.tone ?? "neutral"]}`} aria-hidden="true" data-part="list-row-dot" data-tone={leading.tone ?? "neutral"} />;
    case "icon":
      return (
        <span className="inline-flex shrink-0 items-center justify-center text-ink-soft [&>svg]:size-4" aria-hidden="true" data-part="list-row-icon">
          {leading.icon}
        </span>
      );
    case "avatar":
      return <ListAvatar name={leading.name} src={leading.src} size={size} />;
  }
}

/** 前导格:始终渲染(没有前导也占列),高度等于标题首行行盒,控件居中。 */
export function ListRowLeadingCell({ leading, size, testId }: { leading?: ListRowLeading; size: ListSize; testId?: string }) {
  return (
    <span className={`flex ${LIST_SIZE_CLASS[size].lineBox} items-center justify-center self-start`} data-part="list-row-leading" data-kind={leading?.kind ?? "none"}>
      {leading ? <LeadingControl leading={leading} size={size} testId={testId} /> : null}
    </span>
  );
}
