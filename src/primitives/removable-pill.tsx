"use client";

import type { ReactNode } from "react";
import { Icon } from "../icons/icon";
import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { ExitCollapse } from "./exit-collapse";
import { REMOVABLE_PILL_LABEL_CATALOG, type RemovablePillLabels } from "./removable-pill-labels";
import { TruncatedText } from "./truncated-text";

/** 可删除的胶囊(RemovablePill / FilterChip):24px(CONTROL sm)、描边、caption 字号、全圆角。 */
export const PILL_BASE_CLASS = "inline-flex h-6 max-w-full items-center rounded-full border text-caption";

/** 胶囊的收起容器:展开时不裁剪焦点环与外扩的点击热区(`.easy-collapse-overflow-open`),收起中才裁剪。 */
export const PILL_COLLAPSE_CLASS = "easy-collapse-overflow-open min-w-0 max-w-full shrink-0";

/** 收起容器内层 flex:胶囊(inline-flex)成为 flex 项、不进行内盒,没有行盒 strut,静止布局与不包容器时逐像素一致。 */
export const PILL_COLLAPSE_INNER_CLASS = "flex min-w-0";

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]";

/** 选中 = action 浅底 + action 字(「深色统一」);未选中 = 纸底软字。 */
export function pillToneClass(selected: boolean): string {
  return selected ? "border-action/25 bg-action-soft font-medium text-action-ink" : "border-hairline bg-paper text-ink-soft hover:text-ink";
}

/** × 的显隐:`always` 常显;`hover` 细指针下悬停 / 焦点进入才显示,粗指针(触屏)常显 —— 纯 CSS 指针媒体查询。 */
export type PillRemoveReveal = "always" | "hover";

const REVEAL_CLASS: Record<PillRemoveReveal, string> = {
  always: "",
  hover: "pointer-fine:opacity-0 pointer-fine:group-hover/pill:opacity-100 pointer-fine:group-focus-within/pill:opacity-100",
};

export interface PillRemoveButtonProps {
  label: string;
  onRemove: () => void;
  reveal?: PillRemoveReveal;
  part: string;
  testId?: string;
}

/** 胶囊尾部 ×:视觉 20px,命中区经负外边距扩到 32px,粗指针由 easy-hit 扩到 44px。 */
export function PillRemoveButton({ label, onRemove, reveal = "always", part, testId }: PillRemoveButtonProps) {
  return (
    <button
      type="button"
      data-test-id={testId}
      className={`easy-hit relative inline-flex size-5 shrink-0 items-center justify-center rounded-full text-ink-soft transition-opacity hover:bg-paper hover:text-ink ${FOCUS_RING} before:absolute before:-inset-1.5 before:content-[''] ${REVEAL_CLASS[reveal]}`}
      aria-label={label}
      onClick={onRemove}
      data-part={part}
    >
      <Icon glyph="x" size={14} />
    </button>
  );
}

export interface RemovablePillProps {
  label: ReactNode;
  /** 胶囊纯文本,用于 × 读屏名;`label` 为字符串时缺省取它。 */
  textValue?: string;
  /** 点击胶囊主体(如应用);不给时主体是纯文字。 */
  onSelect?: () => void;
  /** 选中态(aria-pressed + action 色);只在给了 `onSelect` 时有意义。 */
  selected?: boolean;
  /** 点 ×;不给则不渲染 ×。 */
  onRemove?: () => void;
  /** × 的读屏名;缺省 `labels.remove(textValue)`。 */
  removeLabel?: string;
  /** × 显隐,默认 `hover`(粗指针常显)。 */
  removeReveal?: PillRemoveReveal;
  labels?: Partial<RemovablePillLabels>;
  /** 动作进行中(如保存中的临时胶囊):主体与 × 不可点,根节点 `aria-busy`。 */
  busy?: boolean;
  /**
   * 退场收起(配合 `usePresenceList`):宿主把被删的胶囊留在列表里并传 `exiting`,胶囊收起淡出(不可点)后调 `onExited`,宿主再真正移除。
   * 传了(含 `false`)就多包一层收起容器(行内 flex 项);不传则不包,删除即消失。
   */
  exiting?: boolean;
  onExited?: () => void;
  /** 收起动效覆盖;缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  /** 文案语言;缺省 UiLocaleProvider → 中文。 */
  locale?: UiLocale;
  /** 根节点;主体 `${testId}-body`,× 为 `${testId}-remove`,文字 `${testId}-label`(截断浮层 `${testId}-label-tooltip`)。 */
  testId?: string;
}

function sub(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

/** 文字最宽 10rem(约 10 个汉字),超出单行省略,真被截断时悬停 / 聚焦在浮层里显示全名。 */
const LABEL_CLASS = "max-w-40";

function PillBody({ label, onSelect, selected, busy, testId }: Pick<RemovablePillProps, "label" | "onSelect" | "selected" | "busy" | "testId">) {
  // 在主体按钮里时文字不单独可聚焦:胶囊只占一个 Tab 位,全名浮层跟随按钮的悬停 / 聚焦。
  const content = (
    <TruncatedText className={LABEL_CLASS} focusable={!onSelect} testId={sub(testId, "label")}>
      {label}
    </TruncatedText>
  );
  if (!onSelect) return <span className="inline-flex min-w-0 items-center pl-3">{content}</span>;
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={selected ?? undefined}
      className={`easy-hit inline-flex h-full min-w-0 items-center rounded-full pl-3 ${FOCUS_RING}`}
      data-part="removable-pill-body"
      data-test-id={sub(testId, "body")}
      onClick={onSelect}
    >
      {content}
    </button>
  );
}

function pillText(label: ReactNode, textValue: string | undefined): string {
  if (textValue !== undefined) return textValue;
  return typeof label === "string" || typeof label === "number" ? String(label) : "";
}

function pillClass(selectable: boolean, selected: boolean, removable: boolean, busy: boolean): string {
  return `group/pill ${PILL_BASE_CLASS} shrink-0 gap-1 transition-colors ${removable ? "pr-1" : "pr-3"} ${pillToneClass(selectable && selected)} ${busy ? "opacity-60" : ""}`.trim();
}

/**
 * 可删除的胶囊:主体是动作按钮(应用 / 打开),尾部 × 是独立按钮,有自己的读屏名。
 * × 在细指针下悬停 / 焦点进入才出现,触屏常显;选中用 action 色;粗指针命中区由 easy-hit 补到 44px。
 * 文字最宽 10rem,超出省略并经 `TruncatedText` 浮层给全名。
 */
export function RemovablePill(props: RemovablePillProps) {
  const pill = <PillElement {...props} />;
  if (props.exiting === undefined) return pill;
  return (
    <ExitCollapse exiting={props.exiting} onExited={props.onExited} motion={props.motion} className={PILL_COLLAPSE_CLASS} innerClassName={PILL_COLLAPSE_INNER_CLASS} testId={sub(props.testId, "collapse")}>
      {pill}
    </ExitCollapse>
  );
}

function PillElement(props: RemovablePillProps) {
  const { label, onSelect, removeReveal = "hover", busy = false, testId } = props;
  const onRemove = busy ? undefined : props.onRemove;
  const labels = useDefaultLabels(REMOVABLE_PILL_LABEL_CATALOG, props.labels, props.locale);
  const selected = onSelect ? Boolean(props.selected) : undefined;
  return (
    <span className={pillClass(Boolean(onSelect), Boolean(selected), Boolean(onRemove), busy)} aria-busy={busy || undefined} data-part="removable-pill" data-selected={selected ? "true" : undefined} data-test-id={testId}>
      <PillBody label={label} onSelect={onSelect} selected={selected} busy={busy} testId={testId} />
      {onRemove ? (
        <PillRemoveButton label={props.removeLabel ?? labels.remove(pillText(label, props.textValue))} onRemove={onRemove} reveal={removeReveal} part="removable-pill-remove" testId={sub(testId, "remove")} />
      ) : null}
    </span>
  );
}
