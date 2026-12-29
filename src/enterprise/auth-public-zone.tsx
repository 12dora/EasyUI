"use client";

/**
 * 登录页的外网分支(`EnterpriseLoginController` 的 `zone="public"`):外网只认钉钉免登,
 * 永不画账号密码 / 工作账号(OIDC)表单。钉钉内交给宿主的免登落地页(一般是 `DingTalkH5LoginLanding`),
 * 钉钉外画「请在钉钉中打开」。两者都包在 `PublicZoneProvider zone="public"` 里,落地页的失败面板因此不给「使用账号登录」。
 */
import { useSyncExternalStore, type ReactNode } from "react";

import { isInDingTalk } from "../dingtalk/jsapi";
import { PageLoadingSkeleton } from "../primitives/page-loading";
import { PublicZoneProvider, type PublicZone } from "../public-zone/context";
import { PublicZoneState } from "../public-zone/state";

export interface EnterprisePublicZoneLoginProps {
  /** `null` = 区域还没读到(画占位,不闪出账号表单)。 */
  zone: Exclude<PublicZone, "internal"> | null;
  /** 钉钉内的免登落地页。 */
  renderDingTalkLanding: () => ReactNode;
  /** 判断是否在钉钉内;缺省 `isInDingTalk()`(按 UA)。 */
  isInDingTalk?: () => boolean;
  testId?: string;
}

const noopSubscribe = () => () => undefined;

/** 客户端同步判定;服务端与水合首帧为 null(不知道 UA),画占位。 */
function useInDingTalk(inside: () => boolean): boolean | null {
  return useSyncExternalStore(noopSubscribe, () => inside(), () => null);
}

export function EnterprisePublicZoneLogin({ zone, renderDingTalkLanding, isInDingTalk: inside = isInDingTalk, testId = "enterprise-login-page" }: EnterprisePublicZoneLoginProps) {
  const inDingTalk = useInDingTalk(inside);
  if (zone === null || inDingTalk === null) return <PageLoadingSkeleton testId={`${testId}-zone-pending`} />;
  return (
    <PublicZoneProvider zone="public">
      {inDingTalk ? renderDingTalkLanding() : <PublicZoneState kind="open-in-dingtalk" size="section" testId={`${testId}-public`} />}
    </PublicZoneProvider>
  );
}
