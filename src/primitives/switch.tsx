"use client";

import type { UiLocale } from "../label-locale";
import { forwardRef, useId, type ButtonHTMLAttributes, type ReactNode } from "react";

import { useStandardControlSize } from "../control-size";
import { CONTROL_SIZE_MIN_HEIGHT_CLASS } from "../control-size-tokens";
import { joinIds, useHelpId } from "./control-help-id";
import { useFieldContext } from "./field-context";
import type { FieldLabels } from "./field-labels";
import { LazyFieldHelp } from "./lazy-field-help";

/** 开关旁的状态文字:开启 / 关闭各一段(`FieldSwitch` 缺省取文案目录的「开启 / 关闭」)。 */
export interface SwitchStateLabels {
  on: ReactNode;
  off: ReactNode;
}

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "type" | "role"> {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Visible text rendered beside the track. When set, the button is wrapped in a
   *  <label> so the text becomes the accessible name *and* a click target. Omit it
   *  when the control is captioned elsewhere and pass `aria-label` instead. */
  label?: ReactNode;
  /** Which side of the track the `label` sits on. `"end"` (default) keeps the control-first
   *  order (track, then text); `"start"` prints the text first and puts the track on its
   *  right — for settings rows that read "what it is → on/off". Ignored without `label`.
   *  有 `help` 时顺序为「文字 ? 〔开关〕」:? 紧跟文字,开关在最后。 */
  labelPlacement?: "start" | "end";
  /**
   * 开关说明:`label` 后渲染 ?(与 Checkbox / Field `help` 同一浮层与无障碍接线,浮层代码按需加载),
   * 正文挂到开关的 aria-describedby;? 读屏名为「说明：<label>」。没有 `label` 时不渲染。
   */
  help?: ReactNode;
  /** 说明正文节点的 id(缺省自动生成 `${id}-switch-help`);宿主另有控件要引用同一说明时传入。 */
  descriptionId?: string;
  /**
   * 开关右侧的状态文字(开启时显示 `on`,关闭时 `off`)。缺省不显示 —— 保存型的是/否项走 `FieldSwitch`,它缺省带「开启 / 关闭」;
   * 文字对读屏隐藏(状态已由 `aria-checked` 表达),点它同样切换开关。
   */
  stateLabels?: SwitchStateLabels;
  /** 文案逐键覆盖(? 按钮读屏名)。 */
  labels?: Partial<FieldLabels>;
  /** 文案语言,缺省跟随 UiLocaleProvider。 */
  locale?: UiLocale;
  /** 开关按钮的 `data-test-id`(与直接写 `data-test-id` 等价,两者都给时 `testId` 优先)。`help` 的 ? 为 `${testId}-help`,浮层为 `${testId}-help-content`。 */
  testId?: string;
}

/**
 * Geometry is sized to the `text-body` control text, not to iOS: 32×18 track, 14px thumb,
 * 2px inset — so the thumb travels
 * 32 - 14 - 2*2 = 14px. The track keeps the pill radius because a switch *reads* as a
 * pill; everything else stays flat like the rest of the kit — no drop shadow on the
 * thumb, just a hairline `ring-1 ring-ink/10`.
 *
 * Colour comes from the existing tokens only: the off track is a neutral ink alpha
 * (same family as Button's `border-ink/30` / `bg-ink/[0.04]`), the on track is
 * `bg-action` — the same fill as the primary Button, so "on" reads as the site's action colour —
 * and the focus ring is byte-for-byte Checkbox's.
 *
 * Motion uses the kit tokens (`--duration-fast` / `--ease-out-paper`) rather than a raw
 * literal; `prefers-reduced-motion` is neutralised by the global rule in `theme.css`
 * (it zeroes `transition-duration`, not `transform`, so the thumb still lands in the
 * right place — no second media query needed here).
 */
const trackClass =
  "easy-hit relative inline-flex h-4.5 w-8 shrink-0 items-center justify-self-start rounded-full p-0.5 " +
  "transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))]/50 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const thumbClass =
  "size-3.5 rounded-full bg-white ring-1 ring-ink/10 " +
  "transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-paper)]";

interface SwitchRowProps {
  control: ReactNode;
  label: ReactNode;
  placement: "start" | "end";
  disabled?: boolean;
  className?: string;
}

/**
 * 禁用的淡化只落一次:开关轨道自己 `disabled:opacity-50`,文字(标签 / 状态字)由这里淡化;包着它们的 <label> / 行只管指针,
 * 不再叠一层透明度(叠了就是 0.5 × 0.6)。
 */
const TEXT_DISABLED = "opacity-50";

function textClass(disabled: boolean | undefined): string | undefined {
  return disabled ? TEXT_DISABLED : undefined;
}

/** 文字 + 开关,整行是 <label>:点文字同样切换。 */
function SwitchRow({ control, label, placement, disabled, className = "" }: SwitchRowProps) {
  const text = <span className={textClass(disabled)}>{label}</span>;
  return (
    <label className={`inline-flex items-center gap-2 justify-self-start ${stateClass(disabled)} ${className}`}>
      {placement === "start" ? (
        <>
          {text}
          {control}
        </>
      ) : (
        <>
          {control}
          {text}
        </>
      )}
    </label>
  );
}

/** 带文字的行:最小高 = 当前控件尺寸(所在 Field 的 `size` → ControlSizeProvider → md),与同尺寸输入框同高。 */
function useRowClass(): string {
  const size = useStandardControlSize(useFieldContext()?.size);
  return `inline-flex ${CONTROL_SIZE_MIN_HEIGHT_CLASS[size]} items-center justify-self-start text-body text-ink`;
}

/** 文字在前 + 说明时 <label> 只包文字、经 htmlFor 指向开关,开关需要 id(宿主给的 id 优先)。 */
function useControlId(needed: boolean, id: string | undefined): string | undefined {
  const autoId = useId();
  return needed ? (id ?? `${autoId}-switch`) : id;
}

function stateClass(disabled: boolean | undefined): string {
  return disabled ? "cursor-not-allowed" : "cursor-pointer";
}

interface SwitchWithStateProps {
  control: ReactNode;
  checked: boolean;
  stateLabels: SwitchStateLabels;
  disabled?: boolean;
  /** 外面没有 <label> 包着开关时(无 `label`,或文字在前 + 说明:<label> 只包文字)由这里包一层,点状态文字同样切换。 */
  wrapLabel: boolean;
}

/** 开关 + 右侧状态文字(对读屏隐藏,状态由 aria-checked 表达)。 */
function SwitchWithState({ control, checked, stateLabels, disabled, wrapLabel }: SwitchWithStateProps) {
  const className = `inline-flex items-center gap-2 justify-self-start${wrapLabel ? ` ${stateClass(disabled)}` : ""}`;
  const children = (
    <>
      {control}
      <span aria-hidden="true" className={`text-body text-ink${disabled ? ` ${TEXT_DISABLED}` : ""}`} data-part="switch-state">
        {checked ? stateLabels.on : stateLabels.off}
      </span>
    </>
  );
  return wrapLabel ? <label className={className}>{children}</label> : <span className={className}>{children}</span>;
}

interface SwitchHelpRowProps {
  rowClass: string;
  control: ReactNode;
  controlId: string | undefined;
  label: ReactNode;
  placement: "start" | "end";
  disabled?: boolean;
  helpId: string;
  labels?: Partial<FieldLabels>;
  locale?: UiLocale;
  testId?: string;
  children: ReactNode;
}

/**
 * 带说明的开关行。? 在 <label> 外:点它不切换开关,它的读屏名也不并进开关的名字。
 * - `end`:「〔开关〕文字 ?」。
 * - `start`:「文字 ? 〔开关〕」(设置行的习惯顺序);<label htmlFor> 只包文字,点文字同样切换。
 */
function SwitchHelpRow({ rowClass, control, controlId, label, placement, disabled, helpId, labels, locale, testId, children }: SwitchHelpRowProps) {
  const help = (
    <LazyFieldHelp label={label} descriptionId={helpId} labels={labels} locale={locale} testId={testId ? `${testId}-help` : undefined}>
      {children}
    </LazyFieldHelp>
  );
  if (placement === "end") {
    return (
      <span className={`${rowClass} gap-1.5`} data-part="switch">
        <SwitchRow control={control} label={label} placement="end" disabled={disabled} />
        {help}
      </span>
    );
  }
  return (
    <span className={`${rowClass} gap-2`} data-part="switch" data-label-placement="start">
      <span className="inline-flex items-center gap-1.5">
        <label htmlFor={controlId} className={`${stateClass(disabled)}${disabled ? ` ${TEXT_DISABLED}` : ""}`}>
          {label}
        </label>
        {help}
      </span>
      <span className="inline-flex">{control}</span>
    </span>
  );
}

interface SwitchButtonProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  describedBy: string | undefined;
  controlId: string | undefined;
  className: string;
  testId?: string;
  rest: ButtonHTMLAttributes<HTMLButtonElement>;
}

/** 开关本体:轨道 + 滑块。 */
const SwitchButton = forwardRef<HTMLButtonElement, SwitchButtonProps>(function SwitchButton({ checked, onChange, disabled, describedBy, controlId, className, testId, rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      aria-describedby={describedBy}
      disabled={disabled}
      {...rest}
      id={controlId}
      onClick={(event) => {
        rest.onClick?.(event);
        if (!disabled) onChange(!checked);
      }}
      className={`${trackClass} ${checked ? "bg-action" : "bg-ink/[0.14]"} ${className}`}
      {...(testId === undefined ? {} : { "data-test-id": testId })}
    >
      <span className={`${thumbClass} ${checked ? "translate-x-3.5" : "translate-x-0"}`} />
    </button>
  );
});

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch(
  {
    checked,
    onChange,
    disabled,
    label,
    labelPlacement = "end",
    help,
    descriptionId,
    labels,
    locale,
    stateLabels,
    className = "",
    testId,
    "aria-describedby": describedBy,
    ...rest
  },
  ref,
) {
  const helpId = useHelpId(Boolean(help) && label !== undefined, descriptionId, rest.id, "switch-help");
  const textFirstWithHelp = Boolean(helpId) && labelPlacement === "start";
  const controlId = useControlId(textFirstWithHelp, rest.id);
  const rowClass = useRowClass();
  const button = (
    <SwitchButton
      ref={ref}
      checked={checked}
      onChange={onChange}
      disabled={disabled}
      describedBy={joinIds(helpId, describedBy)}
      controlId={controlId}
      className={className}
      testId={testId}
      rest={rest}
    />
  );
  // 文字在前 + 说明时 <label htmlFor> 只包文字,开关与状态字在它外面:状态字自己包一层 <label>,点它照样切换。
  const wrapLabel = label === undefined || textFirstWithHelp;
  const control = stateLabels ? <SwitchWithState control={button} checked={checked} stateLabels={stateLabels} disabled={disabled} wrapLabel={wrapLabel} /> : button;
  if (label === undefined) return control;
  if (!helpId) return <SwitchRow control={control} label={label} placement={labelPlacement} disabled={disabled} className={rowClass} />;
  return (
    <SwitchHelpRow rowClass={rowClass} control={control} controlId={controlId} label={label} placement={labelPlacement} disabled={disabled} helpId={helpId} labels={labels} locale={locale} testId={testId}>
      {help}
    </SwitchHelpRow>
  );
});
