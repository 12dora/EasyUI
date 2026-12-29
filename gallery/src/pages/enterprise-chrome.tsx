"use client";

import { Button } from "@easy-enterprise/ui";
import {
  EnterpriseAppAccessState,
  EnterpriseBrandSlot,
  EnterpriseConfiguredFooter,
  EnterpriseFooter,
  EnterprisePermissionDeniedPage,
  EnterprisePermissionDeniedState,
  EnterprisePermissionOnboarding,
  EnterpriseUpstreamHealth,
} from "@easy-enterprise/ui/enterprise";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { AppFrameDemo, PhoneFitTopbarDemo, TopbarActionsDemo } from "./enterprise-chrome-parts";
import { CATALOG, delay, DEMO_LOGO, IDENTITY, INTEGRATIONS, LONG_IDENTITY, renderBrandLink } from "./enterprise-fixtures";

/*
 * 应用外壳与整页状态:品牌位、顶栏操作区、页脚、系统服务、应用停用 / 无权限 / 零授权引导。
 * 注意:品牌位带 Logo 时会把浏览器标签页图标换成同一个 Logo(组件自带行为)。
 */

const FOOTER_HTML = '© {year} 企业管理平台 · <a href="#/help">帮助中心</a> · <a href="mailto:it@example.com">联系 IT</a>';

function BrandSlotDemo() {
  return (
    <Demo title="品牌位" description="Logo 仅作装饰,名称即链接文字;手机上可换短名。">
      <StateGrid columns={4}>
        <Variant label="名称 + 副标题">
          <EnterpriseBrandSlot href="#/" title={CATALOG.metadata.title} subtitle="华东事业部" renderLink={renderBrandLink} />
        </Variant>
        <Variant label="带 Logo">
          <EnterpriseBrandSlot href="#/" title={CATALOG.metadata.title} logoSrc={DEMO_LOGO} renderLink={renderBrandLink} />
        </Variant>
        <Variant label="长名称 + 短名">
          <EnterpriseBrandSlot href="#/" title="华东区域销售运营与渠道管理平台" shortTitle="销售运营" subtitle="2026 财年" renderLink={renderBrandLink} />
        </Variant>
        <Variant label="原生链接(不传 renderLink)">
          <EnterpriseBrandSlot href="#/enterprise-chrome" title={CATALOG.metadata.title} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function FooterDemo() {
  return (
    <Demo title="页脚" description="配置的 HTML 经白名单过滤后渲染,{year} 自动替换;未配置时显示兜底文案。">
      <div className="flex flex-col gap-4">
        <Variant label="EnterpriseFooter">
          <EnterpriseFooter>企业管理平台 · 内部使用</EnterpriseFooter>
        </Variant>
        <Variant label="已配置 HTML">
          <EnterpriseConfiguredFooter html={FOOTER_HTML} fallback={CATALOG.public.footer} />
        </Variant>
        <Variant label="未配置(兜底)">
          <EnterpriseConfiguredFooter html="" fallback={CATALOG.public.footer} maxWidth={960} />
        </Variant>
        <Variant label="bare(手机抽屉内)">
          <EnterpriseConfiguredFooter html={FOOTER_HTML} fallback={CATALOG.public.footer} bare />
        </Variant>
      </div>
    </Demo>
  );
}

function UpstreamHealthDemo() {
  const [loading, setLoading] = useState(false);
  async function refresh() {
    setLoading(true);
    await delay(null);
    setLoading(false);
  }
  return (
    <Demo title="系统服务" description="依赖服务状态卡;刷新时按钮转圈(busy)。">
      <div className="flex flex-col gap-8">
        <EnterpriseUpstreamHealth labels={CATALOG.upstream} integrations={INTEGRATIONS} loading={loading} onRefresh={refresh} />
        <StateGrid columns={2}>
          <Variant label="出错(内联)">
            <EnterpriseUpstreamHealth labels={CATALOG.upstream} integrations={INTEGRATIONS.slice(0, 2)} error={CATALOG.upstream.loadFailed} onRefresh={refresh} testId="upstream-health-error-demo" />
          </Variant>
          <Variant label="空 · 主按钮 · 无刷新权限">
            <EnterpriseUpstreamHealth labels={CATALOG.upstream} integrations={[]} onRefresh={refresh} canRefresh={false} refreshVariant="primary" testId="upstream-health-empty-demo" />
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

function AccessStatesDemo() {
  const recheck = () => delay(undefined);
  const logout = () => undefined;
  return (
    <Demo title="应用停用 / 凭据失效" description="整页替换外壳,只给重试与退出,不提供申请入口。">
      <StateGrid columns={2}>
        <Variant label="应用已停用">
          <EnterpriseAppAccessState state="disabled" identity={IDENTITY} labels={CATALOG.appAccess} onRecheck={recheck} onLogout={logout} recheckOnFocus={false} />
        </Variant>
        <Variant label="接入凭据失效 · 长姓名">
          <EnterpriseAppAccessState state="credential_invalid" identity={LONG_IDENTITY} labels={CATALOG.appAccess} onRecheck={recheck} onLogout={logout} recheckOnFocus={false} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function OnboardingDemo() {
  const recheck = () => delay(undefined);
  return (
    <Demo title="零授权引导" description="已登录但没有任何权限:给出申请入口、重试与退出。">
      <StateGrid columns={2}>
        <Variant label="有申请地址">
          <EnterprisePermissionOnboarding identity={IDENTITY} permissionRequestUrl="https://auth.example.com/apply?app=example-app" labels={CATALOG.permissionOnboarding} onRecheck={recheck} onLogout={() => undefined} recheckOnFocus={false} />
        </Variant>
        <Variant label="无申请地址">
          <EnterprisePermissionOnboarding identity={IDENTITY} permissionRequestUrl={null} labels={CATALOG.permissionOnboarding} onRecheck={recheck} onLogout={() => undefined} recheckOnFocus={false} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function PermissionDeniedDemo() {
  return (
    <Demo title="无权访问" description="页标题保留在门外,路由始终只有一个 H1;内联为提示条,toast 模式为整块空状态。">
      <StateGrid columns={3}>
        <Variant label="页面 · 内联">
          <EnterprisePermissionDeniedPage title={CATALOG.navigation.upstream} description={CATALOG.upstream.description} message={CATALOG.upstream.permissionDenied} testId="denied-inline" />
        </Variant>
        <Variant label="页面 · toast 模式">
          <EnterprisePermissionDeniedPage
            title={CATALOG.navigation.upstream}
            message={CATALOG.common.permissionDenied}
            messageDetail={CATALOG.upstream.permissionDeniedDetail}
            actions={<Button variant="secondary" size="sm">{CATALOG.upstream.permissionDeniedAction}</Button>}
            feedbackMode="toast"
            testId="denied-toast"
          />
        </Variant>
        <Variant label="状态块 · 默认返回链接">
          <EnterprisePermissionDeniedState
            title={CATALOG.common.permissionDenied}
            description={CATALOG.upstream.permissionDeniedDetail}
            defaultActionLabel={CATALOG.upstream.permissionDeniedAction}
            defaultActionHref="#/enterprise-chrome"
            testId="denied-state"
          />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function EnterpriseChromePage() {
  return (
    <div data-gallery-page="enterprise-chrome" className="flex flex-col gap-8">
      <AppFrameDemo />
      <BrandSlotDemo />
      <TopbarActionsDemo />
      <PhoneFitTopbarDemo />
      <FooterDemo />
      <UpstreamHealthDemo />
      <AccessStatesDemo />
      <OnboardingDemo />
      <PermissionDeniedDemo />
    </div>
  );
}
