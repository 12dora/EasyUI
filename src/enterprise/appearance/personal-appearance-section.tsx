"use client";

/**
 * 「个人外观」卡片(每个用户都有):读写 `useAppearance()` —— 外壳的 `AccountPreferenceProvider`
 * 挂着个人偏好与写回口,改动先乐观生效、再经 `setUser` 写回。设置页自己不持有一份 state。
 *
 * - 「跟随全站」开 = 三项偏好都是 `"site"`;关掉时把当前生效值落成个人值(界面不跳)。
 * - 单独改某一项只写那一项;于是「跟随全站」会自然变成关。
 * - 管理员锁定时:开关禁用并显示一句提示,控件显示全站值且不可改。
 */

import { useAppearance } from "../../appearance/appearance-provider";
import type { AppearanceSettings, UserAppearancePreference } from "../../appearance/types";
import { Switch } from "../../primitives/switch";
import { AppearanceControls } from "./appearance-controls";
import type { EnterpriseAppearanceThemeLabels } from "./appearance-theme-labels";

const FOLLOW_SITE: UserAppearancePreference = { theme: "site", accent: "site", colorScheme: "site" };

function followsSite(user: UserAppearancePreference): boolean {
  return user.theme === "site" && user.accent === "site" && user.colorScheme === "site";
}

/** `testId` 为整页的测试标识;本卡片的子部件挂在 `${testId}-personal…` 下。 */
export function PersonalAppearanceSection({ labels, testId }: { labels: EnterpriseAppearanceThemeLabels; testId: string }) {
  const { user, resolved, locked, setUser, saving } = useAppearance();
  const following = locked || followsSite(user);
  const value: AppearanceSettings = { theme: resolved.theme, accent: resolved.accent, colorScheme: resolved.colorSchemeSetting };
  const toggleFollow = (next: boolean) => setUser(next ? FOLLOW_SITE : value);
  return (
    <div className="rounded-[var(--radius-surface)] border border-hairline bg-paper" data-test-id={`${testId}-personal-section`}>
      <AppearanceControls
        labels={labels}
        value={value}
        previewScheme={resolved.colorScheme}
        disabled={locked}
        onChange={(patch) => setUser(patch)}
        testIdPrefix={`${testId}-personal`}
        heading={labels.personalTitle}
        headingDescription={labels.personalDescription}
        themeAside={
          <>
            {saving ? (
              <span className="text-caption text-ink-faint" role="status" data-test-id={`${testId}-personal-saving`}>
                {labels.saving}
              </span>
            ) : null}
            <Switch
              checked={following}
              disabled={locked}
              label={labels.followSite}
              labelPlacement="start"
              onChange={toggleFollow}
              data-test-id={`${testId}-follow-site-switch`}
            />
          </>
        }
        notice={
          locked ? (
            <p className="mb-3 rounded-[var(--radius-control,6px)] bg-paper-subtle px-3 py-2 text-caption text-ink-soft" data-test-id={`${testId}-locked-note`}>
              {labels.lockedNote}
            </p>
          ) : null
        }
      />
    </div>
  );
}
