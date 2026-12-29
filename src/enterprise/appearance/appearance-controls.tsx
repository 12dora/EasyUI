"use client";

/**
 * 外观三件控件:主题卡片(带实时缩略图)、主色色块、模式分段。个人卡片与全站卡片共用这一份,
 * 差别(读谁的值、写到哪、能不能改)全部从 props 进来。
 *
 * 卡片与色块是单选组(`role="radiogroup"` + `role="radio"`),方向键移动并选中,只有选中项在 Tab 序列里;
 * 点击 / 空格 / 回车立即保存,方向键停手约 400ms 后只保存最后一个值(见 `useRovingRadio`)。
 * 缩略图的颜色取自色板模块(`themePreviewColors`),与真实界面同源。
 */

import type { CSSProperties, ReactNode } from "react";
import { ACCENT_IDS, THEME_IDS, type AccentId, type AppearanceSettings, type ColorScheme, type ResolvedColorScheme, type ThemeId } from "../../appearance/types";
import { Icon } from "../../icons/icon";
import { SegmentedToggle } from "../../primitives/segmented-toggle";
import { ENTERPRISE_SETTINGS_ROW_CLASS } from "../settings-body";
import type { EnterpriseAppearanceThemeLabels } from "./appearance-theme-labels";
import { accentSwatchColor, themePreviewColors } from "./theme-preview-colors";
import { useRovingRadio } from "./use-roving-radio";

export type AppearanceControlKey = keyof AppearanceSettings;

export interface AppearanceControlsProps {
  labels: EnterpriseAppearanceThemeLabels;
  value: AppearanceSettings;
  /** 缩略图 / 色块按哪种明暗画(通常是页面当前生效的明暗)。 */
  previewScheme: ResolvedColorScheme;
  disabled: boolean;
  /** 正在写回的控件(各自显示保存中,互不影响)。 */
  saving?: Partial<Record<AppearanceControlKey, boolean>>;
  onChange: (patch: Partial<AppearanceSettings>) => void;
  /** 例如 `${页面 testId}-personal` / `${页面 testId}-site`。 */
  testIdPrefix: string;
  /** 第一段(主题卡片)的标题与说明:即卡片标题,例如「个人外观」/「全站外观」。 */
  heading: string;
  headingDescription?: string;
  /** 第一段标题旁的内容(个人卡片放「跟随全站」开关)。 */
  themeAside?: ReactNode;
  /** 主题卡片组上方的说明行(例如锁定提示)。 */
  notice?: ReactNode;
}

const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))]/60";

/** 一段:左标题 + 说明,右侧可选内容,下面是控件。段与段之间一条浅分隔线。 */
export function AppearanceBlock({
  title,
  description,
  aside,
  children,
  testId,
}: {
  title: string;
  description?: string;
  aside?: ReactNode;
  children?: ReactNode;
  testId?: string;
}) {
  return (
    // 分隔线随卡片铺满;行内容(标题 … 行尾开关 / 分段)收在设置可读宽里,操作贴着说明(0.70)。
    <div className="border-b border-hairline-soft px-4 py-4 last:border-b-0" data-test-id={testId}>
      <div className={ENTERPRISE_SETTINGS_ROW_CLASS}>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <p className="text-card-title font-semibold text-ink">{title}</p>
            {description ? <p className="mt-0.5 text-caption text-ink-faint">{description}</p> : null}
          </div>
          {aside ? <div className="flex flex-wrap items-center gap-3">{aside}</div> : null}
        </div>
        {children ? <div className="mt-3">{children}</div> : null}
      </div>
    </div>
  );
}

export function SavingText({ label, testId }: { label: string; testId: string }) {
  return (
    <span className="text-caption text-ink-faint" data-test-id={testId} role="status">
      {label}
    </span>
  );
}

function ThemeMiniPreview({ theme, scheme, accent }: { theme: ThemeId; scheme: ResolvedColorScheme; accent: AccentId | null }) {
  const colors = themePreviewColors(theme, scheme, accent);
  const line = (width: string, color: string, opacity: number): CSSProperties => ({ width, background: color, opacity });
  return (
    <span
      aria-hidden="true"
      className="grid h-15.5 grid-cols-[1rem_1fr] gap-1.25 overflow-hidden rounded-[var(--radius-control)] border p-1.5"
      style={{ background: colors.canvas, borderColor: colors.border }}
      data-part="theme-preview"
    >
      <span className="rounded-xs" style={{ background: colors.surface }} />
      <span className="grid content-start gap-1 rounded-sm border p-1.25" style={{ background: colors.surface, borderColor: colors.border }}>
        <span className="h-1 rounded-sm" style={line("60%", colors.text, 0.85)} />
        <span className="h-1 rounded-sm" style={line("85%", colors.textFaint, 0.5)} />
        <span className="h-1 rounded-sm" style={line("70%", colors.textFaint, 0.35)} />
        <span className="mt-0.5 h-2 w-6.5 rounded-xs" style={{ background: colors.action }} data-part="theme-preview-action" />
      </span>
    </span>
  );
}

function themeCardClass(checked: boolean): string {
  const tone = checked
    ? "border-[rgb(var(--amber))] ring-2 ring-[rgb(var(--amber))]/25"
    : "border-hairline enabled:hover:border-hairline-strong";
  return `flex flex-col rounded-[var(--radius-surface)] border bg-paper p-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${tone} ${FOCUS_RING}`;
}

function ThemeCards({ labels, value, previewScheme, disabled, onChange, testIdPrefix }: AppearanceControlsProps) {
  const select = (theme: ThemeId) => onChange({ theme });
  const roving = useRovingRadio(THEME_IDS, value.theme, select, disabled);
  return (
    <div
      role="radiogroup"
      aria-label={labels.theme}
      aria-disabled={disabled || undefined}
      className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3"
      onKeyDown={roving.onKeyDown}
      onBlur={roving.onBlur}
      data-test-id={`${testIdPrefix}-themes`}
    >
      {THEME_IDS.map((theme) => {
        const checked = theme === roving.current;
        return (
          <button
            key={theme}
            ref={roving.itemRef(theme)}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={labels.themes[theme]}
            tabIndex={roving.tabIndexOf(theme)}
            disabled={disabled}
            className={themeCardClass(checked)}
            onClick={() => roving.choose(theme)}
            data-theme-option={theme}
          >
            <ThemeMiniPreview theme={theme} scheme={previewScheme} accent={value.accent} />
            <span className="flex items-center justify-between gap-1 px-0.5 pt-1.5 text-caption text-ink">
              <span className="truncate">{labels.themes[theme]}</span>
              {checked ? (
                <span className="grid size-4 shrink-0 place-items-center rounded-full bg-[rgb(var(--action))] text-[rgb(var(--on-action))]" data-part="theme-check">
                  <Icon glyph="check" size={14} strokeWidth={3} className="size-2.5" />
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** 色块选项:`null` = 主题自带。 */
type AccentChoice = AccentId | null;
const ACCENT_CHOICES: readonly AccentChoice[] = [null, ...ACCENT_IDS];

function swatchBackground(theme: ThemeId, scheme: ResolvedColorScheme, accent: AccentChoice): string {
  const color = accentSwatchColor(theme, scheme, accent);
  if (accent !== null) return color;
  // 「主题自带」:半边是预设自己的主色、半边是底色,和具体色块区分开。
  return `linear-gradient(135deg, ${color} 0 50%, ${themePreviewColors(theme, scheme, null).surface} 50% 100%)`;
}

function AccentSwatches({ labels, value, previewScheme, disabled, onChange, testIdPrefix }: AppearanceControlsProps) {
  const select = (accent: AccentChoice) => onChange({ accent });
  const roving = useRovingRadio(ACCENT_CHOICES, value.accent, select, disabled);
  return (
    <div
      role="radiogroup"
      aria-label={labels.accent}
      aria-disabled={disabled || undefined}
      className="flex flex-wrap gap-2.5"
      onKeyDown={roving.onKeyDown}
      onBlur={roving.onBlur}
      data-test-id={`${testIdPrefix}-accents`}
    >
      {ACCENT_CHOICES.map((accent) => {
        const checked = accent === roving.current;
        const name = accent === null ? labels.presetAccent : labels.accents[accent];
        return (
          <button
            key={accent ?? "preset"}
            ref={roving.itemRef(accent)}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={name}
            title={name}
            tabIndex={roving.tabIndexOf(accent)}
            disabled={disabled}
            className={`grid size-6.5 place-items-center rounded-full border-2 border-paper text-paper disabled:cursor-not-allowed disabled:opacity-60 ${checked ? "ring-2 ring-ink" : "ring-1 ring-hairline-strong"} ${FOCUS_RING} focus-visible:outline-offset-4`}
            style={{ background: swatchBackground(value.theme, previewScheme, accent) }}
            onClick={() => roving.choose(accent)}
            data-accent-option={accent ?? "preset"}
          >
            {checked && accent !== null ? <Icon glyph="check" size={14} strokeWidth={3} className="size-3" /> : null}
          </button>
        );
      })}
    </div>
  );
}

function ColorSchemeToggle({ labels, value, disabled, onChange, testIdPrefix }: AppearanceControlsProps) {
  const options = [
    { value: "light" as const, label: labels.schemeLight, disabled },
    { value: "dark" as const, label: labels.schemeDark, disabled },
    { value: "system" as const, label: labels.schemeSystem, disabled },
  ];
  return (
    <SegmentedToggle<ColorScheme>
      value={value.colorScheme}
      options={options}
      aria-label={labels.colorScheme}
      testId={`${testIdPrefix}-scheme`}
      dataOptionAttribute="data-scheme"
      onChange={(next) => {
        if (next !== value.colorScheme) onChange({ colorScheme: next });
      }}
    />
  );
}

/** 三段:卡片标题 + 主题卡片 → 主色 → 模式。 */
export function AppearanceControls(props: AppearanceControlsProps) {
  const { labels, saving = {}, testIdPrefix, heading, headingDescription, themeAside, notice } = props;
  const savingText = (key: AppearanceControlKey) =>
    saving[key] ? <SavingText label={labels.saving} testId={`${testIdPrefix}-${key}-saving`} /> : null;
  return (
    <>
      <AppearanceBlock
        title={heading}
        description={headingDescription}
        aside={<>{savingText("theme")}{themeAside}</>}
        testId={`${testIdPrefix}-theme-block`}
      >
        {notice}
        <ThemeCards {...props} />
      </AppearanceBlock>
      <AppearanceBlock title={labels.accent} description={labels.accentDescription} aside={savingText("accent")}>
        <AccentSwatches {...props} />
      </AppearanceBlock>
      <AppearanceBlock
        title={labels.colorScheme}
        description={labels.colorSchemeDescription}
        aside={<>{savingText("colorScheme")}<ColorSchemeToggle {...props} /></>}
      />
    </>
  );
}
