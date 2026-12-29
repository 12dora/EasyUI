import type { ReactNode } from "react";

export type EmptyIllustrationKind =
  | "inbox"
  | "search"
  | "done"
  | "locked"
  | "error"
  | "customers"
  | "chart"
  | "calendar";

export interface EmptyIllustrationProps {
  kind: EmptyIllustrationKind;
  size?: number;
  className?: string;
  testId?: string;
}

/* 原创极简线稿:每张 2–3 个形状,1.5px 墨色描边 + 一块淡强调色填充。viewBox 统一 120。
   0.34:描边 35% → 55% 墨色、填充 10% → 16% 链接档 —— 1440 宽页面里原来的线稿像水印。 */
const ILLUSTRATION_STROKE = "rgb(var(--ink) / 0.55)";
const ILLUSTRATION_TINT = "rgb(var(--amber) / 0.16)";
const LINE = { stroke: ILLUSTRATION_STROKE, strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;
const TINT = ILLUSTRATION_TINT;

const ART: Record<EmptyIllustrationKind, ReactNode> = {
  inbox: (
    <>
      <path d="M22 66l12-30h52l12 30v20a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4z" fill={TINT} />
      <path d="M22 66l12-30h52l12 30v20a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4z" {...LINE} />
      <path d="M22 66h22l4 8h24l4-8h22" {...LINE} />
    </>
  ),
  search: (
    <>
      <circle cx="52" cy="52" r="24" fill={TINT} />
      <circle cx="52" cy="52" r="24" {...LINE} />
      <path d="M70 70l22 22" {...LINE} />
    </>
  ),
  done: (
    <>
      <circle cx="60" cy="60" r="34" fill={TINT} />
      <circle cx="60" cy="60" r="34" {...LINE} />
      <path d="M45 61l10 10 21-22" {...LINE} />
    </>
  ),
  locked: (
    <>
      <rect x="34" y="54" width="52" height="38" rx="6" fill={TINT} />
      <rect x="34" y="54" width="52" height="38" rx="6" {...LINE} />
      <path d="M46 54V42a14 14 0 0 1 28 0v12M60 70v8" {...LINE} />
    </>
  ),
  error: (
    <>
      <path d="M60 24l38 66H22z" fill={TINT} />
      <path d="M60 24l38 66H22z" {...LINE} />
      <path d="M60 50v18M60 78v1" {...LINE} />
    </>
  ),
  customers: (
    <>
      <circle cx="48" cy="46" r="12" fill={TINT} />
      <path d="M48 34a12 12 0 1 1 0 24 12 12 0 0 1 0-24zM26 88c0-13 10-22 22-22s22 9 22 22" {...LINE} />
      <path d="M76 40a10 10 0 1 1 0 20M80 68c9 2 16 9 16 20" {...LINE} />
    </>
  ),
  chart: (
    <>
      <rect x="64" y="44" width="14" height="44" rx="2" fill={TINT} />
      <path d="M24 28v60h74" {...LINE} />
      <path d="M40 88V64M58 88V52M71 88V44M88 88V36" {...LINE} />
    </>
  ),
  calendar: (
    <>
      <rect x="26" y="34" width="68" height="56" rx="6" fill={TINT} />
      <rect x="26" y="34" width="68" height="56" rx="6" {...LINE} />
      <path d="M26 50h68M44 26v14M76 26v14" {...LINE} />
    </>
  ),
};

/** 空状态配图(装饰性,aria-hidden)。文字含义由 EmptyState 的 title/description 承担。 */
export function EmptyIllustration({ kind, size = 120, className = "", testId }: EmptyIllustrationProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
      className={className || undefined}
      data-illustration-kind={kind}
      data-test-id={testId}
    >
      {ART[kind]}
    </svg>
  );
}
