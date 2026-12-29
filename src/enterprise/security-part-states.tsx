"use client";

/*
 * 安全设置第二因素按需分包的占位与失败态(首屏静态引入,不带 `qrcode` / 动效):
 * - 占位与成品首帧同形:标题行、说明、按权限出现的操作按钮都留出同样的位置(尚不可用的按钮隐形占位),揭示时版面不跳;
 *   占位里看得见的按钮(toast 模式加载中的「重试」)不进 Tab 顺序:它点了也没用,揭示时就换掉;
 * - 失败态:分包取不到时明确提示,给「重试」(新建一次 import)与「刷新页面」(部署后旧分包已不存在时)。
 * 通行密钥区块的外框 `PasskeysFrame` 与 toast 模式的「重试」`PasskeysRefreshButton` 由成品与占位共用。
 */
import type { ReactNode } from "react";
import type { BilingualLabels } from "../label-locale";
import { Button } from "../primitives/button";
import { EnterpriseSecurityMethodRow } from "./shared-settings";
import type { EnterpriseSecurityOperationsLabels } from "./security-workspace";
import type { PasskeyOperationsProps } from "./security-passkeys";
import type { TotpOperationsProps } from "./security-totp";

type Labels = EnterpriseSecurityOperationsLabels;

/** 分包失败态文案:`EnterpriseSecurityOperationsLabels` 里这两键可选,没给时取这里(见 `EnterpriseAccountSecuritySurface`)。 */
export interface SecurityPartLabels {
  partLoadFailed: string;
  reloadPage: string;
}

export const SECURITY_PART_LABEL_CATALOG: BilingualLabels<SecurityPartLabels> = {
  name: "enterprise-security-part",
  "zh-CN": { partLoadFailed: "加载失败", reloadPage: "刷新页面" },
  en: { partLoadFailed: "Failed to load", reloadPage: "Reload page" },
};

/** 通行密钥区块外框:标题 + 说明 + 右侧操作,下接正文。 */
export function PasskeysFrame({ labels, testId, titleTestId, busy, actions, children }: { labels: Pick<Labels, "passkeysTitle" | "passkeysDescription">; testId: string; titleTestId?: string; busy?: boolean; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="py-4" data-test-id={testId} aria-busy={busy ? true : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-body text-ink" data-test-id={titleTestId}>{labels.passkeysTitle}</p>
          <p className="mt-0.5 text-caption text-ink-faint">{labels.passkeysDescription}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
      {children}
    </div>
  );
}

/** 隐形占位:与成品同一个按钮,只占位置,不可见、不可聚焦。 */
function Reserved({ children }: { children: ReactNode }) {
  return <span className="invisible" aria-hidden="true" inert>{children}</span>;
}

/** 占位里看得见的按钮:尺寸照旧,但不进 Tab 顺序、不可操作(揭示时被成品换掉)。 */
function Inert({ children }: { children: ReactNode }) {
  return <span className="inline-flex" inert>{children}</span>;
}

/**
 * 通行密钥 toast 模式的「重试」:宽度恒按「加载中」(带转圈)时的宽度留出,占位、成品首帧(取数尚未开始)、
 * 取数在途与空闲都同宽,标题行不会因转圈出现 / 消失而换行。`placeholder` 时不进 Tab 顺序。
 */
export function PasskeysRefreshButton({ label, busy, onClick, testId, placeholder }: { label: string; busy: boolean; onClick?: () => void; testId?: string; placeholder?: boolean }) {
  return (
    <span className="inline-grid" inert={placeholder || undefined} data-part="passkeys-refresh">
      <span className="invisible col-start-1 row-start-1 inline-flex" aria-hidden="true" inert>
        <Button variant="ghost" busy tabIndex={-1}>{label}</Button>
      </span>
      <Button variant="ghost" className="col-start-1 row-start-1" busy={busy} onClick={onClick} tabIndex={placeholder ? -1 : undefined} testId={testId}>{label}</Button>
    </span>
  );
}

/** 身份验证器一行在成品首帧的操作区:toast 模式为加载中的「重试」,inline 为「加载中」,不读状态时为「启用」。 */
function totpPendingAction({ labels, canLoadStatus, canCreate, feedbackMode }: TotpOperationsProps): ReactNode {
  if (feedbackMode === "toast" && canLoadStatus) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Inert><Button variant="ghost" busy tabIndex={-1}>{labels.retry}</Button></Inert>
      </div>
    );
  }
  if (canLoadStatus) return <span className="text-caption text-ink-soft">{labels.loading}</span>;
  return canCreate ? <Reserved><Button variant="ghost">{labels.enable}</Button></Reserved> : null;
}

/** 身份验证器一行的占位:与成品首帧同形(说明、操作区按模式与权限)。 */
export function TotpPlaceholder(props: TotpOperationsProps) {
  const { labels, canLoadStatus, testId } = props;
  return (
    <div data-test-id={`${testId}-pending`} aria-busy="true">
      <EnterpriseSecurityMethodRow title={labels.authenticator} description={canLoadStatus ? undefined : labels.authenticatorHint} action={totpPendingAction(props)} />
    </div>
  );
}

/** 通行密钥区块的占位:与成品首帧同形(toast 模式的「重试」、可添加时的「添加」位置、列表「加载中」)。 */
export function PasskeysPlaceholder({ labels, canRegister, feedbackMode, testId }: PasskeyOperationsProps) {
  const actions = (
    <>
      {feedbackMode === "toast" ? <PasskeysRefreshButton label={labels.retry} busy placeholder /> : null}
      {canRegister ? <Reserved><Button variant="ghost">{labels.addPasskey}</Button></Reserved> : null}
    </>
  );
  return (
    <PasskeysFrame labels={labels} testId={`${testId}-pending`} busy actions={actions}>
      <div className="mt-3">
        <p className="text-body text-ink-soft">{labels.loading}</p>
      </div>
    </PasskeysFrame>
  );
}

function reloadPage() {
  window.location.reload();
}

/** 失败态的两个动作:重试(新建一次 import)、刷新页面。 */
function FailureActions({ labels, onRetry, testId }: { labels: Labels; onRetry: () => void; testId: string }) {
  return (
    <>
      <Button variant="ghost" onClick={onRetry} testId={`${testId}-part-retry`}>{labels.retry}</Button>
      <Button variant="ghost" onClick={reloadPage} testId={`${testId}-part-reload`}>{labels.reloadPage}</Button>
    </>
  );
}

function FailureMessage({ labels }: { labels: Labels }) {
  return <span className="text-[rgb(var(--signal-ink))]" role="alert">{labels.partLoadFailed}</span>;
}

/** 身份验证器分包取不到:同一行里提示失败并给出重试 / 刷新。 */
export function TotpLoadFailure({ labels, testId, onRetry }: TotpOperationsProps & { onRetry: () => void }) {
  return (
    <EnterpriseSecurityMethodRow
      testId={`${testId}-part-failed`}
      title={labels.authenticator}
      description={<FailureMessage labels={labels} />}
      action={<div className="flex flex-wrap items-center gap-2"><FailureActions labels={labels} onRetry={onRetry} testId={testId} /></div>}
    />
  );
}

/** 通行密钥分包取不到:区块外框不变,正文换成失败提示,右侧给出重试 / 刷新。 */
export function PasskeysLoadFailure({ labels, testId, onRetry }: PasskeyOperationsProps & { onRetry: () => void }) {
  return (
    <PasskeysFrame labels={labels} testId={`${testId}-part-failed`} actions={<FailureActions labels={labels} onRetry={onRetry} testId={testId} />}>
      <div className="mt-3">
        <p className="text-body"><FailureMessage labels={labels} /></p>
      </div>
    </PasskeysFrame>
  );
}
