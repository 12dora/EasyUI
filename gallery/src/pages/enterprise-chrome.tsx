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
    <Demo title="品牌位">
      <StateGrid columns={4}>
        <Variant label="名称与副标题">
          <EnterpriseBrandSlot href="#/" title={CATALOG.metadata.title} subtitle="华东事业部" renderLink={renderBrandLink} />
        </Variant>
        <Variant label="带图标">
          <EnterpriseBrandSlot href="#/" title={CATALOG.metadata.title} logoSrc={DEMO_LOGO} renderLink={renderBrandLink} />
        </Variant>
        <Variant label="长名与短名">
          <EnterpriseBrandSlot href="#/" title="华东区域销售运营与渠道管理平台" shortTitle="销售运营" subtitle="2026 财年" renderLink={renderBrandLink} />
        </Variant>
        <Variant label="原生链接">
          <EnterpriseBrandSlot href="#/enterprise-chrome" title={CATALOG.metadata.title} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function FooterDemo() {
  return (
    <Demo title="页脚">
      <div className="flex flex-col gap-4">
        <Variant label="基础页脚">
          <EnterpriseFooter>企业管理平台 · 内部使用</EnterpriseFooter>
        </Variant>
        <Variant label="自定义内容">
          <EnterpriseConfiguredFooter html={FOOTER_HTML} fallback={CATALOG.public.footer} />
        </Variant>
        <Variant label="默认兜底">
          <EnterpriseConfiguredFooter html="" fallback={CATALOG.public.footer} maxWidth={960} />
        </Variant>
        <Variant label="抽屉内无边框">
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
    <Demo title="系统服务">
      <div className="flex flex-col gap-8">
        <EnterpriseUpstreamHealth labels={CATALOG.upstream} integrations={INTEGRATIONS} loading={loading} onRefresh={refresh} />
        <StateGrid columns={2}>
          <Variant label="加载失败">
            <EnterpriseUpstreamHealth labels={CATALOG.upstream} integrations={INTEGRATIONS.slice(0, 2)} error={CATALOG.upstream.loadFailed} onRefresh={refresh} testId="upstream-health-error-demo" />
          </Variant>
          <Variant label="暂无数据">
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
    <Demo title="访问受限页">
      <StateGrid columns={2}>
        <Variant label="应用已停用">
          <EnterpriseAppAccessState state="disabled" identity={IDENTITY} labels={CATALOG.appAccess} onRecheck={recheck} onLogout={logout} recheckOnFocus={false} />
        </Variant>
        <Variant label="凭据失效">
          <EnterpriseAppAccessState state="credential_invalid" identity={LONG_IDENTITY} labels={CATALOG.appAccess} onRecheck={recheck} onLogout={logout} recheckOnFocus={false} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function OnboardingDemo() {
  const recheck = () => delay(undefined);
  return (
    <Demo title="零授权引导">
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
    <Demo title="无权访问">
      <StateGrid columns={3}>
        <Variant label="内联提示">
          <EnterprisePermissionDeniedPage title={CATALOG.navigation.upstream} description={CATALOG.upstream.description} message={CATALOG.upstream.permissionDenied} testId="denied-inline" />
        </Variant>
        <Variant label="浮层提示模式">
          <EnterprisePermissionDeniedPage
            title={CATALOG.navigation.upstream}
            message={CATALOG.common.permissionDenied}
            messageDetail={CATALOG.upstream.permissionDeniedDetail}
            actions={<Button variant="secondary" size="sm">{CATALOG.upstream.permissionDeniedAction}</Button>}
            feedbackMode="toast"
            testId="denied-toast"
          />
        </Variant>
        <Variant label="独立状态块">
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
