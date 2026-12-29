"use client";

import type { UiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { useDefaultLabels } from "../use-default-labels";
import { APP_ACCESS_LABEL_CATALOG } from "./app-access-labels";
import { OnboardingUserBadge, useOnboardingActions, type EnterprisePermissionOnboardingIdentity } from "./onboarding-chrome";

export { APP_ACCESS_LABEL_CATALOG } from "./app-access-labels";

/**
 * 应用级「进不去」整页:管理员在 EasyAuth 停用了本应用,或本应用的接入凭据已失效。
 *
 * 与无业务权限引导页同一副骨架(头像 + 姓名、重试、退出登录),但**没有申请入口**:
 * 这两种状态不是个人缺权限,申请了也批不下来,只能找系统管理员。宿主在 `/auth/me` 的
 * `appAccessState !== "active"` 时渲染本页,并且要排在零授权引导页之前。
 */

export type EnterpriseAppAccessBlockedState = "disabled" | "credential_invalid";

export interface EnterpriseAppAccessStateLabels {
  disabledTitle: string;
  disabledBody: string;
  credentialTitle: string;
  credentialBody: string;
  recheck: string;
  logout: string;
}

export interface EnterpriseAppAccessStateProps {
  state: EnterpriseAppAccessBlockedState;
  identity: EnterprisePermissionOnboardingIdentity;
  onRecheck: () => Promise<void> | void;
  onLogout: () => void;
  /** Default true: re-run `onRecheck` on window focus / visibilitychange, throttled ~10s. */
  recheckOnFocus?: boolean;
  /** 逐键覆盖 `APP_ACCESS_LABEL_CATALOG`。 */
  labels?: Partial<EnterpriseAppAccessStateLabels>;
  /** 界面语言,决定缺省文案;缺省跟随 `UiLocaleProvider`,再缺省 zh-CN。 */
  locale?: UiLocale;
  /** 整页测试标识;子部件为 `${testId}-recheck` / `${testId}-logout` 等。缺省 `app-access-state`。 */
  testId?: string;
}

export function EnterpriseAppAccessState({ state, identity, onRecheck, onLogout, recheckOnFocus = true, labels: labelOverrides, locale, testId = "app-access-state" }: EnterpriseAppAccessStateProps) {
  const labels = useDefaultLabels(APP_ACCESS_LABEL_CATALOG, labelOverrides, locale);
  const { rechecking, loggingOut, recheck, logout } = useOnboardingActions(onRecheck, onLogout, recheckOnFocus);
  const disabled = state === "disabled";
  const title = disabled ? labels.disabledTitle : labels.credentialTitle;
  const body = disabled ? labels.disabledBody : labels.credentialBody;

  return (
    <main
      className="easy-workspace flex min-h-dvh items-center justify-center overflow-y-auto bg-paper px-4 py-16"
      data-test-id={testId}
      data-state={state}
    >
      <div className="w-full max-w-md text-center">
        <OnboardingUserBadge identity={identity} testIdPrefix={testId} />
        <h1 className="mt-8 text-page-title font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-3 text-body leading-6 text-ink-soft">{body}</p>
        <div className="mt-7 flex justify-center gap-2">
          <Button size="md" variant="outline" busy={rechecking} onClick={recheck} testId={`${testId}-recheck`}>
            {labels.recheck}
          </Button>
          <Button size="md" variant="ghost" busy={loggingOut} onClick={logout} testId={`${testId}-logout`}>
            {labels.logout}
          </Button>
        </div>
      </div>
    </main>
  );
}
