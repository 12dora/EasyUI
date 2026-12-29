import type { HTMLAttributes, ReactNode } from "react";

/**
 * 语义色调:徽标只表达状态、计数、异常,与 `defineStatusMap` 的色调同一套词汇。success 成功 / warning 待处理 /
 * danger 失败异常 / info 信息(链接色 `--amber` 的浅底,不是「进行中」)/ neutral 中性 / progress 进行中(靛蓝)/
 * muted 淡色(草稿 / 已归档 / 停用)/ action 强调(操作色实底,随主色,如「置顶」)。
 */
export type BadgeTone = "success" | "warning" | "danger" | "info" | "neutral" | "progress" | "muted" | "action";

// Indigo needs no `-ink` sibling: #4F46E5 is 5.58:1 on paper / 5.34:1 on paper-deep over its
// own 8% wash, so the label clears AA on the fill token itself.
const INDIGO = "border-[rgb(var(--bond))]/40 text-[rgb(var(--bond))] bg-[rgb(var(--bond))]/[0.08]";

const TONE: Record<BadgeTone, string> = {
  // Status tones sit on the SOLID `-soft` washes (T1 tokens): the `-ink` text colours are AA-checked on
  // those, over paper and the gray canvas alike.
  neutral: "border-ink/20 text-ink bg-paper-soft",
  muted: "border-ink/10 text-ink-faint bg-paper-deep/60",
  // 强调实底:走「深色统一」的 action 色族,随主色走;深色模式下自动换成浅底深字。
  action: "border-action bg-action text-on-action",
  info: "border-[rgb(var(--amber))]/40 text-[rgb(var(--amber))] bg-amber-soft",
  // Green badge: same fill/`-ink` split as `danger` and `warning`. On this tone's own 8% wash
  // #059669 is 3.42:1 on paper / 3.28:1 on paper-deep and misses AA; #047857 gives 4.98:1 / 4.77:1,
  // clear of the 4.5:1 floor the 12px label needs.
  success:
    "border-[rgb(var(--evergreen))]/40 text-[rgb(var(--evergreen-ink))] bg-evergreen-soft",
  // Red badge: fill + border keep `--signal`, the label itself goes `--signal-ink` — the
  // status word is text, and it sits on a red-tinted surface where #DC2626 loses contrast.
  danger:
    "border-[rgb(var(--signal))]/40 text-[rgb(var(--signal-ink))] bg-signal-soft",
  // Amber badge: the real amber lives in the status ramp (`--amber` is the blue primary action),
  // so border + tint take `--status-pending` and the label takes `--status-pending-ink` — same
  // split as `danger`, for the same reason. On this tone's own 8% wash the fill #D97706 measures
  // 2.93:1 on paper / 2.80:1 on paper-deep and fails AA outright; #92400E gives 6.51:1 / 6.24:1,
  // clear of the 4.5:1 floor the 12px label needs.
  warning:
    "border-[rgb(var(--status-pending))]/40 text-[rgb(var(--status-pending-ink))] bg-status-pending-soft",
  progress: INDIGO,
};

export interface BadgeProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children" | "className"> {
  children: ReactNode;
  className?: string;
  tone?: BadgeTone;
  /** → `data-test-id`。 */
  testId?: string;
}

/**
 * Status badge. Content is a translated status word ("已启用", "同步失败"), never a code,
 * so it follows the kit's label rules: 12px floor, no `uppercase` (a no-op on CJK, shouting
 * in Latin), no `tracking` (spread glyphs read as separate marks at this size).
 *
 * 盒高固定 20px = `leading-4`(16)+ `py-px`(2)+ 上下边框(2):不随字号档的行高(`text-caption` 带 18px)变,
 * 所以正文升到 14px / 22px 行高也不影响;放进列表行 / 表格单元 / 页头副信息行都不把行撑高。
 *
 * 字体用正文字体 + `tabular-nums`,不用 `font-mono`:徽标里常带日期(「草稿 2026-10-13」),
 * 等宽字体会和卡片上其他日期不一致;数字等宽对齐由 `tabular-nums` 保留。
 * `StatusBadge` 基于它,一并生效。
 *
 * 其余 span 属性(data-* / aria-* / id / title …)原样透传,宿主不必再套一层 span 才能挂语义;
 * class 由 tone 决定,透传的属性不改变渲染出的 class。
 *
 * 色调只表达状态,只有语义名(success / warning / danger / info / neutral / progress / muted / action);属性(类型 / 来源 / 角色 …)不进徽标。
 * 业务状态 → 色调请用 `defineStatusMap` + `StatusBadge` 集中定义,不要在各页面写 tone。
 */
export function Badge({ tone = "neutral", children, className = "", testId, ...rest }: BadgeProps) {
  return (
    <span
      data-part="badge"
      {...rest}
      {...(testId === undefined ? {} : { "data-test-id": testId })}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap border rounded-[var(--radius-control)] px-1.5 py-px font-sans tabular-nums text-caption leading-4 ${TONE[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
