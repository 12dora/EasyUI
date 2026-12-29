"use client";

import { SegmentedToggle, useRowSpacing } from "@easy-enterprise/ui";
import { AccountPreferenceProvider, EnterpriseOidcCompletePage, EnterprisePasswordPage, EnterpriseShellUnavailable, type EnterpriseAccountPreferences } from "@easy-enterprise/ui/enterprise";
import { EasyRouterProvider, type EasyRouter } from "@easy-enterprise/ui/router";
import { useTableDensity } from "@easy-enterprise/ui/table";
import { toast } from "@easy-enterprise/ui/toast";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { delay, failAfter } from "./enterprise-fixtures";
import { ShellGateDemo } from "./enterprise-session-parts";

/*
 * 外壳会话:账户偏好的乐观写回(可切换成失败看回滚)、工作账号回调页(陈列站地址没有令牌,
 * 显示「缺令牌」态)、改密页的设置态与强制态、冷启动连不上服务器的整页、身份门的各状态。跳转一律拦成 toast,不离开陈列站。
 */

const ROUTER: EasyRouter = { navigate: (href) => toast.info(`跳转到 ${href}`) };

const DENSITY_OPTIONS = [
  { value: "compact" as const, label: "紧凑" },
  { value: "comfortable" as const, label: "宽松" },
];

const ROW_SPACING_OPTIONS = [
  { value: "compact" as const, label: "紧凑" },
  { value: "cozy" as const, label: "适中" },
  { value: "comfortable" as const, label: "宽松" },
];

function PreferenceProbe() {
  const { density, setDensity, saving } = useTableDensity();
  const { rowSpacing, setRowSpacing } = useRowSpacing();
  return (
    <div className="flex flex-col gap-3 text-body">
      <div className="flex items-center gap-3">
        <span className="w-16 text-ink-soft">表格</span>
        <SegmentedToggle value={density} options={DENSITY_OPTIONS} onChange={(next) => void setDensity(next)} aria-label="表格行高" />
        {saving ? <span className="text-ink-soft">正在保存</span> : null}
      </div>
      <div className="flex items-center gap-3">
        <span className="w-16 text-ink-soft">行距</span>
        <SegmentedToggle value={rowSpacing} options={ROW_SPACING_OPTIONS} onChange={(next) => void setRowSpacing(next)} aria-label="行距" />
      </div>
    </div>
  );
}

function PreferenceDemo() {
  const [identity, setIdentity] = useState<{ accountId: string } & EnterpriseAccountPreferences>({ accountId: "demo", tableDensity: "compact", rowSpacing: "compact" });
  const [failing, setFailing] = useState(false);
  return (
    <Demo title="账户偏好" description="点下去立刻换档;写回失败回滚到身份里的值并提示。">
      <div className="flex flex-col gap-4">
        <SegmentedToggle
          value={failing ? "fail" : "ok"}
          options={[{ value: "ok", label: "写回成功" }, { value: "fail", label: "写回失败" }]}
          onChange={(next) => setFailing(next === "fail")}
          aria-label="写回结果"
        />
        <AccountPreferenceProvider
          identity={identity}
          locale="zh-CN"
          save={(patch) => (failing ? failAfter("offline") : delay({ ...identity, ...patch }).then((next) => { setIdentity(next); return next; }))}
        >
          <PreferenceProbe />
        </AccountPreferenceProvider>
      </div>
    </Demo>
  );
}

function changePassword(currentPassword: string): Promise<void> {
  return currentPassword === "0000" ? Promise.reject(new Error("rejected")) : delay(undefined);
}

export default function EnterpriseSessionPage() {
  return (
    <EasyRouterProvider router={ROUTER}>
      <div data-gallery-page="enterprise-session" className="flex flex-col gap-8">
        <PreferenceDemo />
        <Demo title="工作账号回调页" description="回调地址缺令牌时的落点;返回按钮经宿主路由。">
          <EnterpriseOidcCompletePage locale="zh-CN" persistToken={() => undefined} />
        </Demo>
        <Demo title="冷启动连不上服务器" description="还没有身份、认证服务又连不上:凭据保留、不跳登录页;主动作重试(在途转圈),次要动作「返回登录」给永久性失败一条出路。">
          <StateGrid columns={2}>
            <Variant label="中文">
              <EnterpriseShellUnavailable locale="zh-CN" onRetry={() => delay(undefined)} onSignOut={() => toast.info("返回登录")} />
            </Variant>
            <Variant label="English">
              <EnterpriseShellUnavailable locale="en" onRetry={() => delay(undefined)} onSignOut={() => toast.info("Back to sign-in")} />
            </Variant>
          </StateGrid>
        </Demo>
        <ShellGateDemo />
        <Demo title="改密页" description="当前密码填 0000 可模拟失败;成功后结束会话并回登录页。">
          <StateGrid columns={2}>
            <Variant label="设置页">
              <EnterprisePasswordPage locale="zh-CN" forced={false} onSubmit={changePassword} clearLocalSession={() => undefined} />
            </Variant>
            <Variant label="强制改密">
              <EnterprisePasswordPage locale="zh-CN" forced onSubmit={changePassword} clearLocalSession={() => undefined} />
            </Variant>
          </StateGrid>
        </Demo>
      </div>
    </EasyRouterProvider>
  );
}
