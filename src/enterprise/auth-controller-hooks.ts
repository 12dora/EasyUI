"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "../toast";
import type { EnterpriseFeedbackMode, EnterpriseLoginAdapter, EnterpriseLoginControllerLabels, EnterpriseOidcStatus } from "./auth-controller";
import type { EnterpriseLoginFeedback } from "./auth-controller-feedback";
import type { EnterpriseCredentialLoginProps, EnterpriseLocalLoginVisibility, EnterpriseSecondFactorMethod } from "./auth-surfaces";

import { isWebAuthnAvailable } from "./webauthn";

type LoginNotice = NonNullable<EnterpriseCredentialLoginProps["notice"]>;

export type EnterpriseOidcState = { phase: "loading" | "ready" | "error"; value: EnterpriseOidcStatus | null };

/**
 * 读取 OIDC 状态并推出本地账号区可见性;`retryOidc` 触发重读。
 * `localOpen`(`expandLocal`):本该收起(`collapsed`)时直接展开,与用户点开收起入口完全相同(表单挂载即聚焦用户名);
 * `hidden`(本地登录未启用)与首次读取中的 `pending` 不受影响。之后改成 false 不收回已展开的表单。
 */
export function useEnterpriseOidcStatus(adapter: EnterpriseLoginAdapter, feedbackMode: EnterpriseFeedbackMode, oidcLoadFailed: string, localOpen = false) {
  const [oidc, setOidc] = useState<EnterpriseOidcState>({ phase: "loading", value: null });
  const [oidcRevision, setOidcRevision] = useState(0);
  // 只有首次读取是 pending;之后重试 / 重读期间沿用上一次结论,已输入的本地表单不被卸载、不被抢焦点。
  const [localLogin, setLocalLogin] = useState<EnterpriseLocalLoginVisibility>("pending");
  const openRef = useRef(localOpen);
  useEffect(() => {
    let active = true;
    setOidc({ phase: "loading", value: null });
    adapter.loadOidcStatus()
      .then((value) => { if (!active) return; setOidc({ phase: "ready", value }); setLocalLogin((current) => keepExpanded(current, localLoginVisibility(value), openRef.current)); })
      .catch(() => {
        if (!active) return;
        setOidc({ phase: "error", value: null });
        setLocalLogin("visible");
        // Toast mode announces OIDC status-load failure once via toast.
        if (feedbackMode === "toast") toast.error(oidcLoadFailed);
      });
    return () => { active = false; };
  }, [adapter, feedbackMode, oidcLoadFailed, oidcRevision]);
  // 状态已读到、之后才要求展开(宿主路由切到应急书签):照样展开一次。
  useEffect(() => {
    openRef.current = localOpen;
    if (localOpen) setLocalLogin((current) => (current === "collapsed" ? "visible" : current));
  }, [localOpen]);
  return { oidc, localLogin, retryOidc: () => setOidcRevision((current) => current + 1), expandLocalLogin: () => setLocalLogin((current) => (current === "collapsed" ? "visible" : current)) };
}

/** 已展开(或读取失败后已显示)的本地表单,重读状态时不收回:已输入的内容不被卸载;要求默认展开时直接展开。 */
function keepExpanded(current: EnterpriseLocalLoginVisibility, next: EnterpriseLocalLoginVisibility, open: boolean): EnterpriseLocalLoginVisibility {
  return next === "collapsed" && (open || current === "visible") ? "visible" : next;
}

/**
 * 已读到状态时的本地账号区可见性:旧后端缺字段按可用处理,只有显式 false 才隐藏;
 * 工作账号按钮真正可用(`isOidcLoginEnabled`:启用且有授权入口)时收起(`collapsed`,只留文字入口),否则本地表单是唯一入口(`visible`)。
 * 首次读取中为 pending(纯工作账号部署不闪现用户名/密码);读取失败为 visible(本地专用部署不能被锁在门外)。
 */
function localLoginVisibility(status: EnterpriseOidcStatus): EnterpriseLocalLoginVisibility {
  if (status.localLoginEnabled === false) return "hidden";
  return isOidcLoginEnabled({ phase: "ready", value: status }) ? "collapsed" : "visible";
}

export function isUnsupportedPasskeyPane(feedbackMode: EnterpriseFeedbackMode, methods: EnterpriseSecondFactorMethod[] | null, activeMethod: EnterpriseSecondFactorMethod): boolean {
  return feedbackMode === "toast"
    && Boolean(methods?.includes("passkey"))
    && activeMethod === "passkey"
    && !isWebAuthnAvailable();
}

/** Announce the false -> true pane transition, not a replacement methods-array identity. */
export function useUnsupportedPasskeyWarning(unsupportedPasskeyPane: boolean, passkeyUnsupported: string) {
  const unsupportedPasskeyPaneWasActive = useRef(false);
  useEffect(() => {
    if (unsupportedPasskeyPane && !unsupportedPasskeyPaneWasActive.current) {
      toast.warning(passkeyUnsupported, { id: "login-passkey-unsupported" });
    }
    unsupportedPasskeyPaneWasActive.current = unsupportedPasskeyPane;
  }, [passkeyUnsupported, unsupportedPasskeyPane]);
}

export interface LoginFormValues {
  username: string;
  password: string;
  totpCode: string;
  methods: EnterpriseSecondFactorMethod[] | null;
  activeMethod: EnterpriseSecondFactorMethod;
}

/** 提交前置校验:返回第一条缺失项的文案,全部就绪时为空串。 */
export function loginBlockedReason({ username, password, totpCode, methods, activeMethod }: LoginFormValues, labels: EnterpriseLoginControllerLabels): string {
  if (!username.trim()) return labels.usernameRequired;
  if (!password) return labels.passwordRequired;
  if (methods && activeMethod === "totp" && !totpCode) return labels.totpRequired;
  return "";
}

/** 表单内提示优先级:本次失败反馈 > OIDC 回调错误 > 成功提示。 */
export function buildLoginNotice(feedback: EnterpriseLoginFeedback | null, oidcNotice: { title: string; message: string } | null, successNotice: string | null | undefined): LoginNotice | undefined {
  if (feedback) return { tone: feedback.tone, message: feedback.message };
  if (oidcNotice) return { tone: "error", title: oidcNotice.title, message: oidcNotice.message };
  if (successNotice) return { tone: "success", message: successNotice };
  return undefined;
}

export function isOidcLoginEnabled(oidc: EnterpriseOidcState): boolean {
  return oidc.phase === "ready" && Boolean(oidc.value?.enabled && oidc.value.authorizePath);
}
