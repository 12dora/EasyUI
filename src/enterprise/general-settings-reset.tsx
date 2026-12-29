"use client";

/** 字段生效值与默认值不同时,在标签行右侧给一个「恢复默认」文字按钮。 */
export function ResetToDefault({
  label,
  "aria-label": ariaLabel,
  visible,
  disabled,
  onReset,
  testId,
}: {
  label: string;
  "aria-label": string;
  visible: boolean;
  disabled: boolean;
  onReset: () => void;
  testId: string;
}) {
  if (!visible) return null;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onReset}
      aria-label={ariaLabel}
      className="ml-auto rounded-[var(--radius-control)] text-caption text-ink-soft outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45 disabled:cursor-not-allowed disabled:opacity-60"
      data-test-id={testId}
    >
      {label}
    </button>
  );
}
