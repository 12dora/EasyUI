"use client";

import { Button, SegmentedToggle } from "@easy-enterprise/ui";
import {
  EnterpriseBrandSlot,
  EnterpriseChangePasswordForm,
  EnterpriseConfiguredFooter,
  EnterpriseCredentialLoginSurface,
  EnterpriseLoginSurfaceSkeleton,
  EnterprisePasswordRecoverySurface,
  EnterprisePublicShell,
  SignedOutSurface,
  type EnterpriseCredentialLoginProps,
  type EnterpriseSecondFactorMethod,
} from "@easy-enterprise/ui/enterprise";
import { toast } from "@easy-enterprise/ui/toast";
import { useState, type FormEvent } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { CATALOG, delay, renderBrandLink, renderLink, ShellFrame } from "./enterprise-fixtures";

/*
 * 登录与公开页:账号密码 / 工作账号 / 二次验证登录卡、骨架、已退出页、公开页外壳、
 * 修改密码表单与强制改密页。全部受控于本页的 useState,提交走假延时。
 */

type LoginScenario = "password" | "collapsed" | "emergency" | "oidc-loading" | "oidc-error" | "oidc-off" | "oidc-only" | "none" | "second-factor" | "error";

const SCENARIOS: ReadonlyArray<{ value: LoginScenario; label: string }> = [
  { value: "password", label: "默认" },
  { value: "collapsed", label: "本地账号收起" },
  { value: "emergency", label: "应急登录收起" },
  { value: "oidc-loading", label: "工作账号检查中" },
  { value: "oidc-error", label: "工作账号出错" },
  { value: "oidc-off", label: "工作账号未启用" },
  { value: "oidc-only", label: "仅工作账号" },
  { value: "none", label: "无可用登录方式" },
  { value: "second-factor", label: "二次验证" },
  { value: "error", label: "登录失败" },
];

// localLogin 与 EnterpriseLoginController 一致:检查中只占位,后端 localLoginEnabled=false 时隐藏本地区。
type ScenarioProps = Pick<EnterpriseCredentialLoginProps, "oidcEnabled" | "oidcState" | "secondFactorMethods" | "notice" | "localLogin" | "localLoginEmergency" | "localLoginHint">;

const SCENARIO_BASE: ScenarioProps = { oidcEnabled: true, oidcState: "ready", secondFactorMethods: null, notice: undefined, localLogin: "visible" };

const SCENARIO_OVERRIDES: Partial<Record<LoginScenario, Partial<ScenarioProps>>> = {
  collapsed: { localLogin: "collapsed" },
  emergency: { localLogin: "collapsed", localLoginEmergency: true },
  "oidc-loading": { oidcState: "loading", localLogin: "pending" },
  "oidc-only": { localLogin: "hidden" },
  none: { oidcEnabled: false, localLogin: "hidden" },
  "oidc-error": { oidcState: "error" },
  "oidc-off": { oidcEnabled: false },
  "second-factor": { secondFactorMethods: ["totp", "passkey"] },
  error: { notice: { tone: "error", message: CATALOG.login.invalidCredentials }, localLoginHint: CATALOG.login.localLoginWorkAccountHint?.replace("{oidcLogin}", CATALOG.login.oidcLogin) },
};

function scenarioProps(scenario: LoginScenario): ScenarioProps {
  return { ...SCENARIO_BASE, ...SCENARIO_OVERRIDES[scenario] };
}

function LoginDemo() {
  const [scenario, setScenario] = useState<LoginScenario>("password");
  const [username, setUsername] = useState("wangxm");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [method, setMethod] = useState<EnterpriseSecondFactorMethod>("totp");
  const [loading, setLoading] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    await delay(null);
    setLoading(false);
  }
  async function passkey() {
    setPasskeyBusy(true);
    await delay(null, 800);
    setPasskeyBusy(false);
  }

  return (
    <Demo title="登录卡" description="账号密码、工作账号入口与二次验证共用一张卡;后端关闭本地登录时只留工作账号入口。切换查看各状态。">
      <div className="flex flex-col gap-4">
        <SegmentedToggle value={scenario} options={SCENARIOS} onChange={setScenario} aria-label="登录状态" />
        <EnterpriseCredentialLoginSurface
          key={scenario}
          labels={CATALOG.login}
          username={username}
          password={password}
          totpCode={totpCode}
          busy={loading}
          activeMethod={method}
          passkeyBusy={passkeyBusy}
          passkeySupported
          {...scenarioProps(scenario)}
          onUsernameChange={setUsername}
          onPasswordChange={setPassword}
          onTotpCodeChange={setTotpCode}
          onMethodChange={setMethod}
          onOidcLogin={() => setScenario("oidc-loading")}
          onOidcRetry={() => setScenario("password")}
          onPasskeyLogin={passkey}
          onSubmit={submit}
        />
      </div>
    </Demo>
  );
}

function PublicShellDemo() {
  const [showFooter, setShowFooter] = useState(true);
  const topbar = (
    <div className="flex h-14 shrink-0 items-center border-b border-hairline bg-paper px-4">
      <EnterpriseBrandSlot href="#/" title={CATALOG.metadata.title} renderLink={renderBrandLink} />
    </div>
  );
  return (
    <Demo title="公开页外壳 · 已退出" description="登录、已退出与回调页的统一骨架:顶栏 + 可滚动内容 + 页脚(可由「外观」开关关闭)。">
      <div className="flex flex-col gap-3">
        <div>
          <Button variant="outline" size="sm" onClick={() => setShowFooter((value) => !value)}>
            {showFooter ? "隐藏页脚" : "显示页脚"}
          </Button>
        </div>
        <ShellFrame>
          <EnterprisePublicShell topbar={topbar} showFooter={showFooter} footer={<EnterpriseConfiguredFooter fallback={CATALOG.public.footer} />}>
            <SignedOutSurface
              eyebrow={CATALOG.public.loginEyebrow}
              title={CATALOG.public.loggedOutTitle}
              description={CATALOG.public.loggedOutDescription}
              actionHref="#/login"
              actionLabel={CATALOG.public.loginAgain}
              renderLink={renderLink}
            />
          </EnterprisePublicShell>
        </ShellFrame>
      </div>
    </Demo>
  );
}

/** 当前密码填 0000 模拟服务端拒绝;新密码少于 8 位或两次不一致走前端校验。 */
function changePassword(currentPassword: string): Promise<void> {
  return currentPassword === "0000" ? Promise.reject(new Error("rejected")) : delay(undefined);
}

function passwordChanged() {
  toast.success(CATALOG.security.password.success);
}

function ChangePasswordDemo() {
  return (
    <Demo title="修改密码" description="当前密码填 0000 可模拟失败;新密码少于 8 位或不一致触发校验。">
      <StateGrid columns={2}>
        <Variant label="内联反馈(默认)">
          <EnterpriseChangePasswordForm labels={CATALOG.security.password} onSubmit={changePassword} onSuccess={passwordChanged} />
        </Variant>
        <Variant label="toast 反馈">
          <EnterpriseChangePasswordForm labels={CATALOG.security.password} onSubmit={changePassword} onSuccess={passwordChanged} feedbackMode="toast" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function RecoveryDemo() {
  const form = <EnterpriseChangePasswordForm labels={CATALOG.security.password} onSubmit={changePassword} onSuccess={passwordChanged} />;
  return (
    <Demo title="改密页" description="首次登录强制改密为居中整页;设置里的改密为普通设置页。">
      <StateGrid columns={3}>
        <Variant label="强制改密 · 内联提示">
          <EnterprisePasswordRecoverySurface title={CATALOG.security.page.passwordTitle} forced forcedNotice="首次登录须修改初始密码。">
            {form}
          </EnterprisePasswordRecoverySurface>
        </Variant>
        <Variant label="强制改密 · toast">
          <EnterprisePasswordRecoverySurface title={CATALOG.security.page.passwordTitle} forced forcedNotice="首次登录须修改初始密码。" feedbackMode="toast">
            {form}
          </EnterprisePasswordRecoverySurface>
        </Variant>
        <Variant label="设置页">
          <EnterprisePasswordRecoverySurface
            title={CATALOG.security.page.passwordTitle}
            forced={false}
            forcedNotice=""
            backAction={<Button variant="ghost" size="sm">{CATALOG.navigation.backToSecurity}</Button>}
          >
            {form}
          </EnterprisePasswordRecoverySurface>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function EnterpriseAuthPage() {
  return (
    <div data-gallery-page="enterprise-auth" className="flex flex-col gap-8">
      <LoginDemo />
      <Demo title="登录卡骨架" description="首帧等待工作账号状态时占位,高度与登录卡一致。">
        <EnterpriseLoginSurfaceSkeleton />
      </Demo>
      <PublicShellDemo />
      <ChangePasswordDemo />
      <RecoveryDemo />
    </div>
  );
}
