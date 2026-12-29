"use client";

import { useState, type FormEvent } from "react";
import { Button } from "../primitives/button";
import { Card } from "../primitives/card-root";
import { EmptyState } from "../primitives/empty-state";
import { Field, Input } from "../primitives/field";
import { InlineNotice } from "../primitives/inline-notice";
import { renderRouterLink } from "../router";
import { toast } from "../toast";
import { localLoginLinkCopy } from "./login-local-copy";
import { isUserCancellation } from "./user-cancel";
import type { EnterpriseLinkRenderer } from "./models";

export type EnterpriseSecondFactorMethod = "totp" | "passkey";

export interface EnterpriseCredentialLoginLabels {
  title: string; username: string; password: string; login: string; loggingIn: string;
  oidcLogin: string; oidcDivider: string; oidcDisabledReason: string;
  oidcLoading: string; oidcLoadFailed: string; oidcRetry: string;
  secondFactorTitle: string; secondFactorSubtitle: string; secondFactorSubtitleTotp: string; secondFactorSubtitlePasskey: string;
  methodTotp: string; methodPasskey: string; totpCode: string; verifyAndLogin: string;
  passkeyHint: string; passkeyVerify: string; passkeyVerifying: string; passkeyUnsupported: string;
  /** 工作账号与本地登录均未启用时的整卡提示。 */
  unavailableTitle: string; unavailableDescription: string;
  /**
   * 本地账号区收起时,工作账号按钮下的文字入口。缺省回落内置文案(语言按 `oidcLogin` 推断,见 `login-local-copy.ts`)。
   * `localLoginEmergencyLink` 同时是应急模式下展开后的分隔线文案。
   */
  localLoginLink?: string; localLoginEmergencyLink?: string;
  /** 本地登录失败(凭据错误)且工作账号可用时,错误提示里的一行指引模板,`{oidcLogin}` 换成工作账号按钮文案;缺省用内置文案。 */
  localLoginWorkAccountHint?: string;
}

export interface EnterpriseCredentialLoginProps {
  labels: EnterpriseCredentialLoginLabels;
  username: string; password: string; totpCode: string; oidcEnabled: boolean; oidcState: "loading" | "ready" | "error";
  /** 用户名密码 / TOTP 提交在途(提交按钮转圈、不可重入)。 */
  busy: boolean; blockedReason?: string;
  secondFactorMethods: readonly EnterpriseSecondFactorMethod[] | null; activeMethod: EnterpriseSecondFactorMethod;
  passkeyBusy: boolean; passkeySupported: boolean;
  /** 登录反馈的唯一 inline 出口。Passkey 失败也走这里 —— 曾经额外渲染一份同文 passkeyError, 读屏会播报两遍。 */
  notice?: { tone: "error" | "warning" | "info" | "success"; title?: string; message: string };
  /** Default uses inline OIDC status error; toast mode uses neutral retry only. */
  feedbackMode?: "auto" | "toast";
  /** 本地账号区可见性;缺省 `visible` 保持旧版标记。`EnterpriseLoginController` 按 OIDC 状态里的 `localLoginEnabled` 自动传入。 */
  localLogin?: EnterpriseLocalLoginVisibility;
  /** 后端声明本地登录只是管理员应急入口(OIDC 状态 `localLoginEmergency`);影响收起入口与分隔线文案。缺省 false。 */
  localLoginEmergency?: boolean;
  /** 本地登录失败后给出的指引(如「工作账号请点…」),渲染在错误提示下方;`EnterpriseLoginController` 按失败情况传入。 */
  localLoginHint?: string;
  /** 用户点开收起的本地账号区时调用;`collapsed` 的展开状态也在表面内保留,宿主可不传。 */
  onLocalLoginExpand?: () => void;
  onUsernameChange: (value: string) => void; onPasswordChange: (value: string) => void; onTotpCodeChange: (value: string) => void;
  onMethodChange: (method: EnterpriseSecondFactorMethod) => void; onOidcLogin: () => void;
  onOidcRetry: () => void;
  onPasskeyLogin: () => void | Promise<void>; onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  /** 整页测试标识;子部件为 `${testId}-form` / `${testId}-username` / `${testId}-submit` / `${testId}-oidc-button` 等。缺省 `enterprise-login-page`。 */
  testId?: string;
}

/** 子部件拿到的 props:`testId` 已解析出缺省值。 */
type LoginPartProps = EnterpriseCredentialLoginProps & { testId: string };

/**
 * 本地账号区(分隔线 + 用户名/密码 + 二次验证/Passkey)的可见性:
 * - `visible` 默认,与旧版标记一致;
 * - `pending` 登录方式尚未读到:只画占位骨架,不画真实输入框,避免纯工作账号部署闪现用户名/密码;
 * - `hidden`  后端声明本地登录未启用(`localLoginEnabled: false`);
 * - `collapsed` 工作账号可用:不画本地表单,只在工作账号按钮下留一个低强调文字入口,点开后切到 `visible` 并聚焦用户名(不跨刷新记忆)。
 * `hidden` 且工作账号也未启用时,整张卡换成「暂无可用的登录方式」。
 */
export type EnterpriseLocalLoginVisibility = "visible" | "pending" | "hidden" | "collapsed";

/** `collapsed` 点开后在表面内切到 `visible`;其余取传入值,缺省 `visible`。 */
function effectiveLocalLogin(value: EnterpriseLocalLoginVisibility | undefined, expanded: boolean): EnterpriseLocalLoginVisibility {
  if (value === "collapsed" && expanded) return "visible";
  return value ?? "visible";
}

/** Exact shared credential/OIDC/second-factor/passkey surface used by both hosts. */
export function EnterpriseCredentialLoginSurface(surfaceProps: EnterpriseCredentialLoginProps) {
  const props: LoginPartProps = { ...surfaceProps, testId: surfaceProps.testId ?? "enterprise-login-page" };
  const { labels, testId } = props;
  const [expanded, setExpanded] = useState(false);
  const localLogin = effectiveLocalLogin(props.localLogin, expanded);
  const expand = () => { setExpanded(true); props.onLocalLoginExpand?.(); };
  const unavailable = localLogin === "hidden" && props.oidcState === "ready" && !props.oidcEnabled;
  return (
    <div className="flex min-h-[80dvh] items-center justify-center px-4 py-16" data-test-id={testId}>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-page-title font-semibold tracking-tight text-ink">{labels.title}</h1>
        </div>
        <LoginNotice notice={props.notice} hint={props.localLoginHint} testId={testId} />
        {/* 卡片正文包一层:登录入口与表单之间的间距由它们自己给,不叠卡片的子项间距。 */}
        <Card size="lg">
          <div>
            {unavailable ? (
              <EmptyState kind="prerequisite" size="compact" title={labels.unavailableTitle} description={labels.unavailableDescription} testId={`${testId}-unavailable`} />
            ) : (
              <>
                <OidcEntry {...props} localLogin={localLogin} onLocalLoginExpand={expand} />
                <LocalLoginArea {...props} localLogin={localLogin} />
              </>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

/** 登录反馈;本地登录指引行放在同一个 alert 区域内,随错误一起被读屏播报。 */
function LoginNotice({ notice, hint, testId }: { notice: EnterpriseCredentialLoginProps["notice"]; hint?: string; testId: string }) {
  if (!notice) return null;
  const message = hint ? (
    <>
      {notice.message}
      <span className="mt-1 block" data-test-id={`${testId}-local-hint`}>{hint}</span>
    </>
  ) : notice.message;
  return <InlineNotice tone={notice.tone} title={notice.title} message={message} className="mb-[var(--ui-gap-md,16px)]" />;
}

/** 工作账号按钮下方的本地账号区:只有 `visible` 画表单,`pending` 画占位。 */
function LocalLoginArea(props: LoginPartProps & { localLogin: EnterpriseLocalLoginVisibility }) {
  if (props.localLogin === "visible") return <LocalLoginForm {...props} />;
  if (props.localLogin === "pending") return <LocalLoginPlaceholder testId={props.testId} />;
  return null;
}

/** 收起入口与展开后分隔线的文案;应急模式两处都用应急文案。 */
function localLoginCopy(labels: EnterpriseCredentialLoginLabels, emergency: boolean): { link: string; divider: string } {
  const { link, emergencyDivider } = localLoginLinkCopy(labels, emergency);
  return { link, divider: emergency ? emergencyDivider : labels.oidcDivider };
}

function OidcEntry(props: LoginPartProps & { localLogin: EnterpriseLocalLoginVisibility; onLocalLoginExpand: () => void }) {
  const { labels, localLogin, testId } = props;
  const spaced = localLogin !== "hidden" && localLogin !== "collapsed";
  return (
    <div className={`${spaced ? "mb-[var(--ui-gap-md,16px)] " : ""}flex flex-col gap-[var(--ui-gap-sm,12px)]`} data-test-id={`${testId}-oidc-entry`}>
      <OidcButton {...props} />
      <OidcStatusError {...props} />
      <OidcLocalEntry {...props} copy={localLoginCopy(labels, props.localLoginEmergency === true)} />
    </div>
  );
}

function OidcButton(props: LoginPartProps) {
  const { labels, testId } = props;
  const oidcErrored = props.oidcState === "error";
  const oidcLoading = props.oidcState === "loading";
  // OIDC control keeps neutral always-present copy. On toast-mode load failure
  // the same button retries (click handler), but the label must not become failure-only "Retry".
  return (
    <Button
      type="button"
      variant="primary"
      size="lg"
      className="w-full"
      busy={oidcLoading}
      blockedReason={props.oidcState === "ready" && !props.oidcEnabled ? labels.oidcDisabledReason : ""}
      disabled={props.feedbackMode !== "toast" && oidcErrored}
      onClick={() => {
        if (oidcErrored) props.onOidcRetry();
        else props.onOidcLogin();
      }}
      testId={`${testId}-oidc-button`}
    >
      {oidcLoading ? labels.oidcLoading : labels.oidcLogin}
    </Button>
  );
}

/** Toast mode: no error-only retry row. The OIDC button itself becomes the retry control; default/inline keeps InlineNotice + disabled button. */
function OidcStatusError(props: LoginPartProps) {
  const { labels, testId } = props;
  if (props.oidcState !== "error" || props.feedbackMode === "toast") return null;
  return (
    <InlineNotice
      tone="error"
      message={labels.oidcLoadFailed}
      action={
        <Button type="button" variant="outline" size="sm" onClick={props.onOidcRetry} testId={`${testId}-oidc-retry`}>
          {labels.oidcRetry}
        </Button>
      }
      testId={`${testId}-oidc-status-error`}
    />
  );
}

/** 工作账号按钮下的本地入口:`visible` 分隔线、`collapsed` 文字入口、`pending` 占位分隔线。 */
function OidcLocalEntry(props: LoginPartProps & { localLogin: EnterpriseLocalLoginVisibility; onLocalLoginExpand: () => void; copy: { link: string; divider: string } }) {
  const { localLogin, testId, copy } = props;
  if (localLogin === "visible") {
    return (
      <div className="flex items-center gap-3 text-caption text-ink-faint" aria-hidden="true">
        <span className="h-px flex-1 bg-hairline" />
        <span>{copy.divider}</span>
        <span className="h-px flex-1 bg-hairline" />
      </div>
    );
  }
  if (localLogin === "collapsed") {
    return (
      <button
        type="button"
        aria-expanded={false}
        onClick={props.onLocalLoginExpand}
        className="self-center rounded-[var(--radius-control)] px-1 text-caption text-ink-faint outline-none transition-colors hover:text-ink-soft focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45"
        data-test-id={`${testId}-local-toggle`}
      >
        {copy.link}
      </button>
    );
  }
  if (localLogin === "pending") {
    return (
      <div className="flex h-4.5 items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-hairline" />
        <span className={`${placeholderClass} h-2.5 w-20`} />
        <span className="h-px flex-1 bg-hairline" />
      </div>
    );
  }
  return null;
}

const placeholderClass = "animate-shimmer rounded-[calc(var(--radius-control)+1px)] bg-ink/[0.06]";

/** 登录方式读取中的本地区占位:与真实表单同高,本地登录可用时状态返回不跳版;不含可聚焦控件。 */
function LocalLoginPlaceholder({ testId }: { testId: string }) {
  return (
    <div className="flex flex-col gap-[var(--ui-gap-md,16px)]" aria-hidden="true" data-test-id={`${testId}-local-placeholder`}>
      {/* 与 Field(top)同构:标签行 h-6 + --ui-field-gap + 32px 输入框。 */}
      {[0, 1].map((index) => (
        <div key={index} className="flex flex-col gap-[var(--ui-field-gap,8px)]">
          <div className="flex h-6 items-center"><div className={`${placeholderClass} h-3 w-16`} /></div>
          <div className={`${placeholderClass} h-8 w-full`} />
        </div>
      ))}
      <div className={`${placeholderClass} mt-2 h-10 w-full`} />
    </div>
  );
}

function LocalLoginForm(props: LoginPartProps) {
  const { labels, testId } = props;
  return (
    <form onSubmit={(event) => void props.onSubmit(event)} noValidate className="flex flex-col gap-[var(--ui-gap-md,16px)]" data-test-id={`${testId}-form`}>
      <Field label={labels.username} htmlFor="username" required>
        <Input
          id="username"
          type="text"
          value={props.username}
          onChange={(event) => props.onUsernameChange(event.target.value)}
          required
          autoFocus
          autoComplete="username"
          data-test-id={`${testId}-username`}
        />
      </Field>
      <Field label={labels.password} htmlFor="password" required>
        <Input
          id="password"
          type="password"
          value={props.password}
          onChange={(event) => props.onPasswordChange(event.target.value)}
          required
          autoComplete="current-password"
          data-test-id={`${testId}-password`}
        />
      </Field>
      {props.secondFactorMethods ? (
        <SecondFactorPane {...props} />
      ) : (
        <Button
          type="submit"
          variant={props.oidcEnabled ? "outline" : "primary"}
          size="lg"
          busy={props.busy}
          blockedReason={props.blockedReason}
          className="mt-2 w-full"
          testId={`${testId}-submit`}
        >
          {props.busy ? labels.loggingIn : labels.login}
        </Button>
      )}
    </form>
  );
}

function SecondFactorPane(props: LoginPartProps) {
  const { labels, testId } = props;
  const methods = props.secondFactorMethods ?? [];
  const multi = methods.length > 1;
  const subtitle = multi
    ? labels.secondFactorSubtitle
    : props.activeMethod === "passkey"
      ? labels.secondFactorSubtitlePasskey
      : labels.secondFactorSubtitleTotp;
  const toastMode = props.feedbackMode === "toast";
  return (
    <div className="mt-1 flex flex-col gap-[var(--ui-gap-md,16px)] border-t border-hairline pt-4" data-test-id={`${testId}-need-totp`}>
      <div>
        <h2 className="text-prose leading-6 font-semibold text-ink" data-test-id={`${testId}-second-factor-title`}>
          {labels.secondFactorTitle}
        </h2>
        <p className="mt-1 text-caption text-ink-soft">{subtitle}</p>
      </div>
      {multi ? (
        <div className="grid grid-cols-2 gap-2" role="tablist" aria-label={labels.secondFactorTitle} data-test-id={`${testId}-second-factor-methods`}>
          {methods.map((method) => (
            <button
              key={method}
              type="button"
              role="tab"
              aria-selected={props.activeMethod === method}
              onClick={() => props.onMethodChange(method)}
              className={`h-8 rounded-[var(--radius-control)] border text-body transition-colors ${
                props.activeMethod === method
                  ? "border-action/25 bg-action-soft font-medium text-action-ink"
                  : "border-hairline bg-transparent text-ink-soft hover:text-ink"
              }`}
              data-test-id={`${testId}-second-factor-method-${method}`}
            >
              {method === "totp" ? labels.methodTotp : labels.methodPasskey}
            </button>
          ))}
        </div>
      ) : null}
      {props.activeMethod === "passkey" ? (
        <div className="flex flex-col gap-[var(--ui-gap-sm,12px)]" data-test-id={`${testId}-passkey-pane`}>
          <p className="text-caption leading-5 text-ink-soft">{labels.passkeyHint}</p>
          <Button
            type="button"
            variant="primary"
            size="lg"
            busy={props.passkeyBusy}
            disabled={!props.passkeySupported}
            onClick={() => void props.onPasskeyLogin()}
            className="w-full"
            testId={`${testId}-passkey-submit`}
          >
            {props.passkeyBusy ? labels.passkeyVerifying : labels.passkeyVerify}
          </Button>
          {/* Toast mode drops the red unsupported paragraph; capability stays on the disabled button. */}
          {!props.passkeySupported && !toastMode ? (
            <p className="text-caption text-[rgb(var(--signal-ink))]" data-test-id={`${testId}-passkey-unsupported`}>
              {labels.passkeyUnsupported}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-[var(--ui-gap-md,16px)]" data-test-id={`${testId}-totp-pane`}>
          <Field label={labels.totpCode} htmlFor="totp" required>
            <Input
              id="totp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={props.totpCode}
              onChange={(event) => props.onTotpCodeChange(event.target.value.replace(/\D/g, ""))}
              maxLength={6}
              minLength={6}
              placeholder="000000"
              required
              autoFocus
              className="text-center font-mono text-section-title tracking-[0.5em]"
              data-test-id={`${testId}-totp`}
            />
          </Field>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            busy={props.busy}
            blockedReason={props.blockedReason}
            className="w-full"
            testId={`${testId}-submit`}
          >
            {props.busy ? labels.loggingIn : labels.verifyAndLogin}
          </Button>
        </div>
      )}
    </div>
  );
}

export function SignedOutSurface({ eyebrow, title, description, actionHref, actionLabel, renderLink, testId = "logged-out-page" }: { eyebrow: string; title: string; description: string; actionHref: string; actionLabel: string; /** 缺省 `RouterLink`(EasyRouterProvider)。 */ renderLink?: EnterpriseLinkRenderer; /** 整页测试标识;操作链接为 `${testId}-action`。缺省 `logged-out-page`。 */ testId?: string }) {
  return <div className="flex min-h-[70dvh] items-center justify-center px-4 py-16" data-test-id={testId}><div className="w-full max-w-md text-center"><div className="eyebrow">{eyebrow}</div><h1 className="mt-3 text-page-title font-semibold text-ink">{title}</h1><p className="mt-3 text-body leading-6 text-ink-soft">{description}</p><div className="mt-7 flex justify-center">{(renderLink ?? renderRouterLink)({ href: actionHref, className: "inline-flex h-11 items-center justify-center rounded-[var(--radius-control)] border border-action bg-action px-6 text-body-plus font-medium tracking-wide text-on-action transition-[color,background-color,border-color,opacity,box-shadow,transform,translate] duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] hover:bg-action-hover hover:border-action-hover", children: actionLabel, testId: `${testId}-action` })}</div></div></div>;
}

export interface ChangePasswordLabels { currentPassword: string; newPassword: string; confirmPassword: string; submit: string; submitting: string; tooShort: string; mismatch: string; failed: string; }
export function EnterpriseChangePasswordForm({ labels, onSubmit, onSuccess, feedbackMode = "inline", testId = "change-password-form" }: { labels: ChangePasswordLabels; onSubmit: (currentPassword: string, newPassword: string) => Promise<void>; onSuccess?: () => void; /** `toast` = 操作结果只 toast;字段级校验仍可 aria-invalid。默认 inline 保持主应用。 */ feedbackMode?: "inline" | "toast"; /** 表单测试标识;子部件为 `${testId}-current` / `-new` / `-confirm` / `-submit`。缺省 `change-password-form`。 */ testId?: string }) {
  const [currentPassword, setCurrentPassword] = useState(""); const [newPassword, setNewPassword] = useState(""); const [confirmPassword, setConfirmPassword] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (newPassword.length < 8) {
      if (feedbackMode === "toast") {
        setError(labels.tooShort);
        toast.warning(labels.tooShort);
      }
      else setError(labels.tooShort);
      return;
    }
    if (newPassword !== confirmPassword) {
      if (feedbackMode === "toast") {
        setError(labels.mismatch);
        toast.warning(labels.mismatch);
      }
      else setError(labels.mismatch);
      return;
    }
    setBusy(true); setError(null);
    try {
      await onSubmit(currentPassword, newPassword);
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
      onSuccess?.();
    } catch (cause) {
      // 宿主在 onSubmit 里先弹「确认身份」、用户取消(AbortError):不是失败,静默收尾。
      if (isUserCancellation(cause)) return;
      if (feedbackMode === "toast") {
        setError(labels.failed);
        toast.error(labels.failed);
      }
      else setError(labels.failed);
    } finally { setBusy(false); }
  }
  return <form className="ui-stack" onSubmit={submit} data-test-id={testId}>{error && feedbackMode === "inline" ? <InlineNotice tone="error" message={error}/> : null}<Field label={labels.currentPassword} required><Input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} data-test-id={`${testId}-current`}/></Field><Field label={labels.newPassword} required><Input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} aria-invalid={feedbackMode === "toast" && Boolean(error) || undefined} data-test-id={`${testId}-new`}/></Field><Field label={labels.confirmPassword} required><Input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} aria-invalid={feedbackMode === "toast" && Boolean(error) || undefined} data-test-id={`${testId}-confirm`}/></Field><Button type="submit" variant="primary" className="w-full" busy={busy} testId={`${testId}-submit`}>{busy ? labels.submitting : labels.submit}</Button></form>;
}
