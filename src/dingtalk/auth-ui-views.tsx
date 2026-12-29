"use client";

import type { ReactNode } from "react";
import { Button } from "../primitives/button";
import { InlineNotice } from "../primitives/inline-notice";
import { PageLoadingSkeleton } from "../primitives/page-loading";
import type { UiLocale } from "../label-locale";
import { usePublicZone } from "../public-zone/context";
import { PublicZoneState } from "../public-zone/state";
import { useDefaultLabels } from "../use-default-labels";
import { DingTalkAuthError, type DingTalkAuthStage } from "./jsapi";
import { DINGTALK_H5_LABEL_CATALOG, type DingTalkH5Labels } from "./labels";
import { DingTalkSessionError } from "./session";

/** 钉钉 H5 免登的缺省画面:失败面板、免登中、钉钉外。只用库原语,不带布局。 */

/** 宿主把自己的错误(多为 HTTP 错误码)映射成文案;返回 `undefined` 落到库的 JSAPI 阶段文案 / 兜底文案。 */
export type DingTalkH5MessageOf = (error: unknown) => string | undefined;

/** 画面标题层级;缺省 1(整页)。嵌在已有 h1 的页面里(陈列站、登录页局部)传 2 / 3。 */
export type DingTalkH5HeadingLevel = 1 | 2 | 3;

const STAGE_LABEL: Record<DingTalkAuthStage, keyof DingTalkH5Labels> = {
  not_in_dingtalk: "notInDingTalk",
  script_load_failed: "scriptFailed",
  ready_timeout: "readyTimeout",
  authcode_failed: "generic",
};

/** 免登失败 → 文案:宿主 `messageOf` 优先,再按 `DingTalkAuthError.stage` / `DingTalkSessionError`,最后 `generic`。 */
export function dingTalkH5MessageOf(error: unknown, labels: DingTalkH5Labels, messageOf?: DingTalkH5MessageOf): string {
  const hosted = messageOf?.(error);
  if (hosted) return hosted;
  if (error instanceof DingTalkAuthError) return labels[STAGE_LABEL[error.stage]];
  if (error instanceof DingTalkSessionError) return labels.sessionRejected;
  return labels.generic;
}

/** 能否重试:会话防循环(`DingTalkSessionError`)窗口内重试必然再被拒,只给账号登录。 */
export function dingTalkH5Retryable(error: unknown): boolean {
  return !(error instanceof DingTalkSessionError);
}

const COLUMN = "flex flex-col gap-4 pt-10";
const TITLE = "text-section-title font-semibold text-ink";

function Heading({ level = 1, children }: { level?: DingTalkH5HeadingLevel; children: ReactNode }) {
  const Tag = `h${level}` as const;
  return <Tag className={TITLE}>{children}</Tag>;
}

export interface DingTalkH5LoginFailureProps {
  error: unknown;
  onRetry: () => void;
  /** 「使用账号登录」(经 `RouterLink`);文案都以账号登录为退路,所以必填。 */
  accountLoginHref: string;
  /** 已解析好的说明;不给按 `dingTalkH5MessageOf(error, labels, messageOf)`。 */
  message?: string;
  messageOf?: DingTalkH5MessageOf;
  /** 逐键覆盖 `DINGTALK_H5_LABEL_CATALOG`。 */
  labels?: Partial<DingTalkH5Labels>;
  /** 界面语言;缺省跟随 `UiLocaleProvider`,再缺省 zh-CN。 */
  locale?: UiLocale;
  headingLevel?: DingTalkH5HeadingLevel;
  /** 缺省 `dingtalk-h5-login-failed`;按钮 `-retry`,账号链接 `-account`。 */
  testId?: string;
}

/**
 * 免登失败:标题 + 原因 + 重试(会话防循环时不给)+ 使用账号登录。
 * 外网模式(`PublicZoneProvider zone="public"`)只认钉钉免登,不给「使用账号登录」。
 */
export function DingTalkH5LoginFailure(props: DingTalkH5LoginFailureProps) {
  const { error, onRetry, accountLoginHref, testId = "dingtalk-h5-login-failed" } = props;
  const text = useDefaultLabels(DINGTALK_H5_LABEL_CATALOG, props.labels, props.locale);
  const accountLogin = !usePublicZone();
  const message = props.message ?? dingTalkH5MessageOf(error, text, props.messageOf);
  const retryable = dingTalkH5Retryable(error);
  return (
    <section className={COLUMN} data-part="dingtalk-h5-failure" data-test-id={testId}>
      <Heading level={props.headingLevel}>{text.failed}</Heading>
      <InlineNotice tone="error" message={message} />
      {retryable ? (
        <Button type="button" variant="primary" size="lg" className="w-full" onClick={onRetry} testId={`${testId}-retry`}>
          {text.retry}
        </Button>
      ) : null}
      {accountLogin ? (
        <Button href={accountLoginHref} variant={retryable ? "ghost" : "primary"} size="lg" className="w-full" testId={`${testId}-account`}>
          {text.useAccount}
        </Button>
      ) : null}
    </section>
  );
}

interface ViewProps {
  part: string;
  testId: string;
  headingLevel?: DingTalkH5HeadingLevel;
}

export function DingTalkH5PendingView({ part, testId, headingLevel, label }: ViewProps & { label: string }) {
  return (
    <section className={COLUMN} data-part={part} data-test-id={`${testId}-pending`}>
      <Heading level={headingLevel}>{label}</Heading>
      <PageLoadingSkeleton testId={`${testId}-pending-skeleton`} />
    </section>
  );
}

/** 钉钉外:公司网络里提示在钉钉中打开或改用账号登录;外网模式下换成外网状态页「请在钉钉中打开」(不给账号登录)。 */
export function DingTalkH5OutsideView({ part, testId, headingLevel, text, href }: ViewProps & { text: DingTalkH5Labels; href: string }) {
  const publicZone = usePublicZone();
  if (publicZone) return <PublicZoneState kind="open-in-dingtalk" size="section" headingLevel={headingLevel} testId={`${testId}-outside`} />;
  return (
    <section className={COLUMN} data-part={part} data-test-id={`${testId}-outside`}>
      <Heading level={headingLevel}>{text.title}</Heading>
      <InlineNotice tone="info" message={text.notInDingTalk} />
      <Button href={href} variant="primary" size="lg" className="w-full" testId={`${testId}-outside-account`}>
        {text.useAccount}
      </Button>
    </section>
  );
}
