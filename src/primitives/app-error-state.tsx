"use client";

import type { ReactNode } from "react";

import { Icon, type IconGlyph, type IconSize } from "../icons/icon";
import { Button } from "./button";

/** `unreachable`:请求没拿到任何答复(断网、超时、服务重启中),没有可写的状态码,所以不带状态码小标。 */
export type AppErrorKind = "notFound" | "resourceUnavailable" | "unreachable" | "unexpected" | "forbidden" | "auth";

export interface AppErrorRetry {
  label: ReactNode;
  onRetry: () => void;
  /** 重试进行中:按钮转圈、不可再点(同 Button `busy`)。 */
  busy?: boolean;
}

/** `page` 整页(独立路由 / 外壳级);`section` 页内区块、卡片;`compact` 列表、表格、侧栏里的小块。 */
export type AppErrorSize = "page" | "section" | "compact";
export type AppErrorHeadingLevel = 1 | 2 | 3 | 4;

interface AppErrorStateProps {
  kind: AppErrorKind;
  title: ReactNode;
  description?: ReactNode;
  requestId?: ReactNode;
  requestIdLabel?: ReactNode;
  actions?: ReactNode;
  retry?: AppErrorRetry;
  className?: string;
  /** 缺省 `section`(与 `EmptyState` 同一缺省)。只有 `page` 是页面级标题(h1)与 360px 最小高度:全局 / 路由级错误页须显式传 `size="page"`。 */
  size?: AppErrorSize;
  /** 标题层级;缺省 page → 1、section → 2、compact → 3。 */
  headingLevel?: AppErrorHeadingLevel;
  /** 根 `${testId}`,圆标 `-icon`;不给则不写 test id。 */
  testId?: string;
  /** 隐藏状态码小标(“403”等数字),只留图标 + 标题 + 说明;缺省显示。外网状态页使用。 */
  hideCode?: boolean;
}

/**
 * `toneClass` dresses the badge circle and colours the aria-hidden library Icon inside it (0.34: no more ASCII `!`).
 * The icon sits on the tone's own solid `-soft` wash, so it takes the `-ink` step of each tone
 * (`--signal-ink`, `--status-pending-ink`): the fill `--status-pending` is only ~2.3:1 on its wash, below the 3:1
 * graphics floor. The words on this screen are `text-ink` / `text-ink-soft`.
 */
const KIND_META: Record<AppErrorKind, { label: string; glyph: IconGlyph; toneClass: string }> = {
  notFound: {
    label: "404",
    glyph: "search",
    toneClass: "border-ink/15 bg-paper-subtle text-ink-soft",
  },
  resourceUnavailable: {
    label: "503",
    glyph: "alertTriangle",
    toneClass: "border-[rgb(var(--status-pending))]/30 bg-status-pending-soft text-[rgb(var(--status-pending-ink))]",
  },
  unreachable: {
    label: "",
    glyph: "alertTriangle",
    toneClass: "border-[rgb(var(--status-pending))]/30 bg-status-pending-soft text-[rgb(var(--status-pending-ink))]",
  },
  unexpected: {
    label: "500",
    glyph: "alertCircle",
    toneClass: "border-[rgb(var(--signal))]/25 bg-signal-soft text-[rgb(var(--signal-ink))]",
  },
  forbidden: {
    label: "403",
    glyph: "key",
    toneClass: "border-[rgb(var(--bond))]/25 bg-[rgb(var(--bond))]/[0.07] text-[rgb(var(--bond))]",
  },
  auth: {
    label: "401",
    glyph: "key",
    toneClass: "border-[rgb(var(--amber))]/25 bg-amber-soft text-[rgb(var(--amber))]",
  },
};

/** 服务端 / 未知错误打断播报(alert + assertive),其余礼貌播报。 */
function liveAttrs(kind: AppErrorKind): { role: "alert" | "status"; "aria-live": "assertive" | "polite" } {
  const urgent = kind === "unexpected" || kind === "resourceUnavailable" || kind === "unreachable";
  return urgent ? { role: "alert", "aria-live": "assertive" } : { role: "status", "aria-live": "polite" };
}

/**
 * HTTP status stamp ("404", "503"): the one place `tracking` survives — it is a purely numeric
 * monospace code, read digit by digit, not a translated label. text-caption like the rest.
 * `unreachable` has no status code, so no stamp.
 */
function StatusStamp({ label }: { label: string }) {
  if (!label) return null;
  return <div className="mb-2 font-mono text-caption font-medium tracking-[0.16em] text-ink-faint">{label}</div>;
}

const SIZE_META: Record<AppErrorSize, { level: AppErrorHeadingLevel; root: string; icon: string; glyphSize: IconSize; title: string; description: string; actions: string }> = {
  page: {
    level: 1,
    root: "min-h-90 max-w-3xl px-5 py-14",
    icon: "mb-5 h-14 w-14",
    glyphSize: 20,
    title: "text-page-title",
    description: "text-body-plus",
    actions: "mt-7",
  },
  section: {
    level: 2,
    root: "max-w-2xl px-5 py-10",
    icon: "mb-4 h-11 w-11",
    glyphSize: 20,
    title: "text-section-title",
    description: "text-body",
    actions: "mt-5",
  },
  compact: {
    level: 3,
    root: "px-4 py-6",
    icon: "mb-3 h-9 w-9",
    glyphSize: 16,
    title: "text-card-title",
    description: "text-body",
    actions: "mt-4",
  },
};

function ErrorHeading({ level, className, children }: { level: AppErrorHeadingLevel; className: string; children: ReactNode }) {
  const Tag = `h${level}` as const;
  return <Tag className={className}>{children}</Tag>;
}

function ErrorActions({ retry, actions, className }: { retry?: AppErrorRetry; actions?: ReactNode; className: string }) {
  if (!retry && !actions) return null;
  return (
    <div className={`${className} flex flex-wrap items-center justify-center gap-2`}>
      {retry && (
        <Button type="button" variant="primary" onClick={retry.onRetry} busy={retry.busy}>
          {retry.label}
        </Button>
      )}
      {actions}
    </div>
  );
}

export function AppErrorState({
  kind,
  title,
  description,
  requestId,
  requestIdLabel,
  actions,
  retry,
  className = "",
  size = "section",
  headingLevel,
  testId,
  hideCode = false,
}: AppErrorStateProps) {
  const meta = KIND_META[kind];
  const sized = SIZE_META[size];
  return (
    <section
      className={`mx-auto flex w-full flex-col items-center justify-center text-center ${sized.root} ${className}`}
      data-error-kind={kind}
      data-size={size}
      data-test-id={testId}
      {...liveAttrs(kind)}
    >
      <div className={`${sized.icon} flex items-center justify-center rounded-full border ${meta.toneClass}`} data-test-id={testId ? `${testId}-icon` : undefined} aria-hidden="true">
        <Icon glyph={meta.glyph} size={sized.glyphSize} />
      </div>
      {!hideCode && <StatusStamp label={meta.label} />}
      <ErrorHeading level={headingLevel ?? sized.level} className={`max-w-2xl ${sized.title} font-semibold text-ink`}>
        {title}
      </ErrorHeading>
      {description && <p className={`mt-3 max-w-2xl ${sized.description} text-ink-soft`}>{description}</p>}
      {requestId && (
        <p className="mt-4 max-w-full rounded-[var(--radius-control)] bg-paper-subtle px-3 py-2 font-mono text-caption text-ink-soft">
          {requestIdLabel ? <span className="mr-2 text-ink-faint">{requestIdLabel}</span> : null}
          <span>{requestId}</span>
        </p>
      )}
      <ErrorActions retry={retry} actions={actions} className={sized.actions} />
    </section>
  );
}
