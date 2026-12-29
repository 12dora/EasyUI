"use client";

import { Button, buttonClasses } from "../primitives/button";
import { OnboardingUserBadge, useOnboardingActions, type EnterprisePermissionOnboardingIdentity } from "./onboarding-chrome";

/**
 * 无业务权限引导页。
 *
 * 登录成功但一项功能都用不了的账号,看到的应该是「怎么拿到权限」,而不是一个
 * 空工作台或设置页上的「没有访问此页面的权限」。所以整页替掉外壳:头像 + 姓名
 * 坐实「你是谁、确实登进来了」,一句话说清下一步,再给申请入口、复查与退出。
 *
 * 申请通常在新标签的 EasyAuth 门户完成:回到本标签即重新拉 `/auth/me`(由宿主的
 * `onRecheck` 执行),批下来就自动放行。本组件只在无权限态挂载,拿到权限即卸载。
 *
 * 退出由宿主接到 `performEnterpriseLogout`;本组件只调用 `onLogout`。
 */

export { PERMISSION_ONBOARDING_RECHECK_THROTTLE_MS, type EnterprisePermissionOnboardingIdentity } from "./onboarding-chrome";

// 外部申请链接与旁边的「重试」同一套按钮尺寸(md):用 buttonClasses 取样式,不手写高度 / 字号。
const REQUEST_LINK_CLASS = buttonClasses({ variant: "primary", size: "md" });

function permissionRequestHref(raw: string | null): string | null {
  const url = raw?.trim() ?? "";
  if (url.startsWith("https://") || url.startsWith("http://") || url.startsWith("/")) return url;
  return null;
}

export interface EnterprisePermissionOnboardingLabels {
  title: string;
  body: string;
  requestAccess: string;
  recheck: string;
  logout: string;
}

export interface EnterprisePermissionOnboardingProps {
  identity: EnterprisePermissionOnboardingIdentity;
  permissionRequestUrl: string | null;
  onRecheck: () => Promise<void> | void;
  onLogout: () => void;
  /** Default true: re-run `onRecheck` on window focus / visibilitychange, throttled ~10s. */
  recheckOnFocus?: boolean;
  labels: EnterprisePermissionOnboardingLabels;
  /** 缺省 `permission-onboarding`;子部件为 `${testId}-user|avatar|name|secondary|request|recheck|logout`。 */
  testId?: string;
}

export function EnterprisePermissionOnboarding({
  identity,
  permissionRequestUrl,
  onRecheck,
  onLogout,
  recheckOnFocus = true,
  labels,
  testId = "permission-onboarding",
}: EnterprisePermissionOnboardingProps) {
  const { rechecking, loggingOut, recheck, logout } = useOnboardingActions(onRecheck, onLogout, recheckOnFocus);
  const requestUrl = permissionRequestHref(permissionRequestUrl);

  return (
    <main className="easy-workspace flex min-h-dvh items-center justify-center overflow-y-auto bg-paper px-4 py-16" data-test-id={testId}>
      <div className="w-full max-w-md text-center">
        <OnboardingUserBadge identity={identity} testIdPrefix={testId} />
        <h1 className="mt-8 text-page-title font-semibold tracking-tight text-ink">{labels.title}</h1>
        <p className="mt-3 text-body leading-6 text-ink-soft">{labels.body}</p>
        <div className="mt-7 flex justify-center gap-2">
          {requestUrl ? (
            <a href={requestUrl} target="_blank" rel="noreferrer noopener" className={REQUEST_LINK_CLASS} data-test-id={`${testId}-request`}>
              {labels.requestAccess}
            </a>
          ) : null}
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
