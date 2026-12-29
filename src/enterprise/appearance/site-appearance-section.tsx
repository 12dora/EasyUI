"use client";

/**
 * 「全站外观」卡片(只有管理员,即宿主判定持有 `settings.app_setting.update` 且给了通用设置 adapter 时才画):
 * 主题 / 主色 / 模式绑定通用设置的 `appearance*` 字段,外加「锁定，成员不能修改」与原有的「显示页脚」。
 * 每一项改动各自保存(重读 → 合并 → PUT),见 `useSiteAppearanceController`。
 */

import { useAppearance } from "../../appearance/appearance-provider";
import { siteAppearanceFromSettings } from "../../appearance/resolve";
import { DEFAULT_SITE_APPEARANCE, type AppearanceSettings, type ResolvedColorScheme } from "../../appearance/types";
import { Button } from "../../primitives/button";
import { Switch } from "../../primitives/switch";
import type { EnterpriseAppearanceSettingsLabels } from "../appearance-settings-surface";
import type { EnterpriseGeneralSettingsAdapter } from "../general-settings-surface";
import { resolveEnterpriseShowFooter } from "../general-settings-store";
import { ENTERPRISE_SETTINGS_ROW_CLASS } from "../settings-body";
import { AppearanceControls, SavingText, type AppearanceControlKey } from "./appearance-controls";
import type { EnterpriseAppearanceThemeLabels } from "./appearance-theme-labels";
import { useSiteAppearanceController, type SiteAppearanceController, type SiteAppearanceField, type SiteAppearancePatch } from "./site-appearance-controller";

const FIELD_OF: Record<AppearanceControlKey, SiteAppearanceField> = {
  theme: "appearanceTheme",
  accent: "appearanceAccent",
  colorScheme: "appearanceColorScheme",
};

function toPatch(patch: Partial<AppearanceSettings>): SiteAppearancePatch {
  const out: SiteAppearancePatch = {};
  if (patch.theme !== undefined) out.appearanceTheme = patch.theme;
  if (patch.accent !== undefined) out.appearanceAccent = patch.accent;
  if (patch.colorScheme !== undefined) out.appearanceColorScheme = patch.colorScheme;
  return out;
}

interface SiteSectionProps {
  labels: EnterpriseAppearanceSettingsLabels;
  themeLabels: EnterpriseAppearanceThemeLabels;
  adapter: EnterpriseGeneralSettingsAdapter;
  /** 整页的测试标识;本卡片的子部件挂在 `${testId}-global…` / `${testId}-site…` 下。 */
  testId: string;
}

function SwitchRow({
  label,
  hint,
  checked,
  disabled,
  saving,
  savingLabel,
  testId,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled: boolean;
  saving: boolean;
  savingLabel: string;
  testId: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[var(--radius-control,6px)] bg-paper-subtle px-3 py-1.5">
      <span className="min-w-0 text-caption text-ink-soft">{hint}</span>
      <span className="flex items-center gap-3">
        {saving ? <SavingText label={savingLabel} testId={`${testId}-saving`} /> : null}
        <Switch checked={checked} disabled={disabled} label={label} labelPlacement="start" onChange={onChange} testId={`${testId}-switch`} />
      </span>
    </div>
  );
}

function GlobalSwitches({ labels, themeLabels, controller, testId }: { labels: EnterpriseAppearanceSettingsLabels; themeLabels: EnterpriseAppearanceThemeLabels; controller: SiteAppearanceController; testId: string }) {
  const { display, savingFields } = controller;
  const site = siteAppearanceFromSettings(display) ?? DEFAULT_SITE_APPEARANCE;
  return (
    <div className="px-4 py-4" data-test-id={`${testId}-site-switches`}>
      <div className={`space-y-2 ${ENTERPRISE_SETTINGS_ROW_CLASS}`}>
      <SwitchRow
        label={themeLabels.lock}
        hint={themeLabels.lockHint}
        checked={site.locked}
        disabled={!display || savingFields.has("appearanceLocked")}
        saving={savingFields.has("appearanceLocked")}
        savingLabel={labels.saving}
        testId={`${testId}-site-lock`}
        onChange={(next) => controller.save({ appearanceLocked: next })}
      />
      <SwitchRow
        label={labels.showFooter}
        hint={labels.showFooterHint}
        checked={resolveEnterpriseShowFooter(display)}
        disabled={!display || savingFields.has("showFooter")}
        saving={savingFields.has("showFooter")}
        savingLabel={labels.saving}
        testId={`${testId}-show-footer`}
        onChange={(next) => controller.save({ showFooter: next })}
      />
      </div>
    </div>
  );
}

export function SiteAppearanceSection({ labels, themeLabels, adapter, testId }: SiteSectionProps) {
  const controller = useSiteAppearanceController(adapter, labels);
  const { resolved } = useAppearance();
  const site = siteAppearanceFromSettings(controller.display) ?? DEFAULT_SITE_APPEARANCE;
  const previewScheme: ResolvedColorScheme = site.colorScheme === "system" ? resolved.colorScheme : site.colorScheme;
  const saving = Object.fromEntries(
    (Object.keys(FIELD_OF) as AppearanceControlKey[]).map((key) => [key, controller.savingFields.has(FIELD_OF[key])]),
  ) as Record<AppearanceControlKey, boolean>;
  return (
    <div className="rounded-[var(--radius-surface)] border border-hairline bg-paper" data-test-id={`${testId}-global-section`}>
      <AppearanceControls
        labels={themeLabels}
        value={site}
        previewScheme={previewScheme}
        disabled={!controller.display}
        saving={saving}
        onChange={(patch) => controller.save(toPatch(patch))}
        testIdPrefix={`${testId}-site`}
        heading={themeLabels.siteTitle}
        headingDescription={themeLabels.siteDescription}
      />
      <GlobalSwitches labels={labels} themeLabels={themeLabels} controller={controller} testId={testId} />
      {controller.loadFailed ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-hairline-soft px-4 py-3 text-caption text-ink-soft" data-test-id={`${testId}-global-load-failed`}>
          <span>{labels.globalLoadFailed}</span>
          <Button variant="ghost" size="sm" onClick={() => void controller.reload()} testId={`${testId}-global-retry`}>
            {labels.retry}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
