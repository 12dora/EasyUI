"use client";

import { SegmentedToggle } from "@easy-enterprise/ui";
import { EnterpriseShellGate, type EnterpriseShellIdentityState, type EnterpriseShellSessionIdentity } from "@easy-enterprise/ui/enterprise";
import { toast } from "@easy-enterprise/ui/toast";
import { useState } from "react";

import { Demo } from "../demo";
import { delay } from "./enterprise-fixtures";

/*
 * 身份门:切换会话状态,看 `EnterpriseShellGate` 画哪一页;放行后才挂载业务内容。
 */

interface GateDemoIdentity extends EnterpriseShellSessionIdentity {
  name: string;
  email: string;
  avatarUrl: string | null;
  appAccessState: string;
  isLocalSuperadmin: boolean;
  canWork: boolean;
}

type GateScenario = "unavailable" | "pending" | "appDisabled" | "credential" | "password" | "onboarding" | "ready";

const SCENARIOS: { value: GateScenario; label: string }[] = [
  { value: "unavailable", label: "不可达" },
  { value: "pending", label: "加载中" },
  { value: "appDisabled", label: "应用停用" },
  { value: "credential", label: "凭据失效" },
  { value: "password", label: "强制改密" },
  { value: "onboarding", label: "零授权" },
  { value: "ready", label: "放行" },
];

const BASE: GateDemoIdentity = {
  accountId: "demo",
  mustChangePassword: false,
  permissionRequestUrl: "https://example.com/apply",
  tableDensity: "compact",
  rowSpacing: "compact",
  name: "王小明",
  email: "alice@example.com",
  avatarUrl: null,
  appAccessState: "active",
  isLocalSuperadmin: false,
  canWork: true,
};

const SCENARIO_IDENTITY: Record<Exclude<GateScenario, "unavailable" | "pending">, Partial<GateDemoIdentity>> = {
  appDisabled: { appAccessState: "disabled" },
  credential: { appAccessState: "credential_invalid" },
  password: { mustChangePassword: true },
  onboarding: { canWork: false },
  ready: {},
};

function sessionFor(scenario: GateScenario): EnterpriseShellIdentityState<GateDemoIdentity> {
  const refreshIdentity = () => delay(undefined);
  if (scenario === "unavailable") return { identity: null, permissionUrlPending: false, refreshIdentity, unavailable: { cause: null, retry: refreshIdentity } };
  if (scenario === "pending") return { identity: null, permissionUrlPending: true, refreshIdentity, unavailable: null };
  return { identity: { ...BASE, ...SCENARIO_IDENTITY[scenario] }, permissionUrlPending: false, refreshIdentity, unavailable: null };
}

export function ShellGateDemo() {
  const [scenario, setScenario] = useState<GateScenario>("ready");
  return (
    <Demo title="身份门" description="按会话状态选整页：不可达、加载中、应用停用、强制改密、零授权，其余放行；每道判定可单独关闭。">
      <div className="flex flex-col gap-4">
        <SegmentedToggle value={scenario} options={SCENARIOS} onChange={setScenario} aria-label="会话状态" />
        <div className="min-h-[320px] border border-hairline" data-test-id="gallery-shell-gate">
          <EnterpriseShellGate
            session={sessionFor(scenario)}
            locale="zh-CN"
            hasBusinessAccess={(identity) => identity.canWork}
            recheckOnFocus={false}
            onSignOut={() => toast.info("返回登录")}
            onLogout={() => toast.info("退出登录")}
            renderPasswordChange={(identity) => <p className="p-6 text-body text-ink">{`${identity.name}：强制改密页（宿主公开壳）`}</p>}
          >
            {(identity) => <p className="p-6 text-body text-ink">{`${identity.name}：业务内容已挂载`}</p>}
          </EnterpriseShellGate>
        </div>
      </div>
    </Demo>
  );
}
