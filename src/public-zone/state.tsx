"use client";

/**
 * 外网状态页:外网里进不去 / 不能用时的整页或页内画面(`AppErrorState` 的锁形圆标 + 标题 + 说明,不显示 403 / 401 状态码数字)。
 *
 * - `open-in-dingtalk`:外网只认钉钉免登(401 `public_login_required`,或登录页在钉钉外打开);
 * - `remote-access-denied`:没有「外网访问」权限(403 `remote_access_denied`);
 * - `unavailable-outside`:该页面 / 接口外网不可用(403 `public_zone_blocked`)。
 *
 * 钉钉免登落地页在外网、钉钉外时也画它(`DingTalkH5LoginLanding` 不再给「使用账号登录」),全库只此一处。
 */
import type { ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { AppErrorState, type AppErrorHeadingLevel, type AppErrorKind } from "../primitives/app-error-state";
import { useDefaultLabels } from "../use-default-labels";
import type { PublicZoneStateKind } from "./codes";
import { PUBLIC_ZONE_LABEL_CATALOG, type PublicZoneLabels } from "./labels";

/** 单个画面的文案覆盖。 */
export interface PublicZoneStateLabels {
  title: string;
  hint: string;
}

export interface PublicZoneStateProps {
  kind: PublicZoneStateKind;
  /** 覆盖本画面的标题 / 说明(缺省取 `PUBLIC_ZONE_LABEL_CATALOG`)。 */
  labels?: Partial<PublicZoneStateLabels>;
  /** 动作区(如「返回首页」「重新检查」);缺省没有动作。 */
  action?: ReactNode;
  /** `page`(缺省):占满视口的整页(外壳之外,如身份门、登录页);`section`:外壳内的页内状态。 */
  size?: "page" | "section";
  /** 界面语言;缺省跟随 `UiLocaleProvider`,再缺省 zh-CN。 */
  locale?: UiLocale;
  /** 标题层级;缺省 page → 1、section → 2。 */
  headingLevel?: AppErrorHeadingLevel;
  /** 缺省 `public-zone-state`。整页时根为 `main`,状态块 `${testId}-state`;页内时状态块即 `${testId}`。 */
  testId?: string;
}

const KIND_META: Readonly<Record<PublicZoneStateKind, { error: AppErrorKind; title: keyof PublicZoneLabels; hint: keyof PublicZoneLabels }>> = {
  "open-in-dingtalk": { error: "auth", title: "openInDingTalkTitle", hint: "openInDingTalkHint" },
  "remote-access-denied": { error: "forbidden", title: "remoteAccessDeniedTitle", hint: "remoteAccessDeniedHint" },
  "unavailable-outside": { error: "forbidden", title: "unavailableOutsideTitle", hint: "unavailableOutsideHint" },
};

export function PublicZoneState({ kind, labels, action, size = "page", locale, headingLevel, testId = "public-zone-state" }: PublicZoneStateProps) {
  const text = useDefaultLabels(PUBLIC_ZONE_LABEL_CATALOG, null, locale);
  const meta = KIND_META[kind];
  const state = (
    <AppErrorState
      kind={meta.error}
      size={size}
      title={labels?.title ?? text[meta.title]}
      description={labels?.hint ?? text[meta.hint]}
      actions={action}
      headingLevel={headingLevel}
      hideCode
      testId={size === "page" ? `${testId}-state` : testId}
    />
  );
  if (size === "section") return <div data-public-zone-kind={kind}>{state}</div>;
  return (
    <main className="easy-workspace flex min-h-dvh items-center justify-center overflow-y-auto bg-paper px-4 py-16" data-test-id={testId} data-public-zone-kind={kind}>
      {state}
    </main>
  );
}
