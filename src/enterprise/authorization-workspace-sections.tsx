"use client";

/**
 * 业务权限工作区的页面骨架与各块内容:身份认证卡、EasyAuth 状态卡、管理视图的列表区,
 * 以及 inline / toast 两种反馈模式的外框。
 *
 * 从 authorization-workspace.tsx 拆出,类型只以 `import type` 取回,运行时依赖只指向
 * 更下层的 section 模块,没有循环引用。
 */
import type { ReactNode } from "react";
import { DOWNLOAD_RESULT_LABEL_CATALOG } from "../export/download-result-labels";
import { useDefaultLabels } from "../use-default-labels";
import { AsyncStateTransition } from "../primitives/async-state-transition";
import { Button } from "../primitives/button";
import { InfoTooltip } from "../primitives/info-tooltip";
import { InlineNotice } from "../primitives/inline-notice";
import { Section } from "../primitives/section";
import { UrlText } from "../primitives/url-text";
import { DescriptorKeys, downloadManifest } from "./authorization-descriptor-keys";
import { Fact, ManifestSection, SnapshotsSection, type FormatOpts } from "./authorization-detail-sections";
import type { AuthorizationWorkspaceLabels, EnterpriseAuthorizationAdapter, EnterpriseAuthzStatus, EnterpriseIdentityIntegrationSettings } from "./authorization-workspace";
import type { AuthorizationData, AuthorizationIdentity, AuthorizationOperations, AuthorizationSection } from "./authorization-workspace-state";
import { EnterpriseMyGrantsSection, EnterprisePermissionCatalogSection, StateBadge } from "./permission-list-sections";
import { EnterpriseIntegrationFactGrid } from "./shared-settings";
import { EnterpriseAuthorizationWorkspaceSkeleton } from "./surface-helpers";

/** toast 模式下数据缺失时的中性占位。 */
function AuthorizationMissingShell({ labels, testId }: { labels: AuthorizationWorkspaceLabels; testId: string }) {
  return (
    <div data-test-id={`${testId}-load-missing`}>
      <EnterpriseIntegrationFactGrid
        facts={[
          { label: labels.status, value: labels.notAvailable },
          { label: labels.credential, value: labels.notAvailable },
        ]}
      />
    </div>
  );
}

/**
 * Toast mode: one mounted AsyncStateTransition for loading/empty/ready;
 * refresh failure keeps ready content (error is not dataMissing).
 */
export function AuthorizationToastFrame({ labels, loading, firstLoad, dataMissing, onReload, body, testId }: { labels: AuthorizationWorkspaceLabels; loading: boolean; firstLoad: boolean; dataMissing: boolean; onReload: () => void; body: ReactNode; testId: string }) {
  const state = firstLoad ? "loading" : dataMissing ? "empty" : "ready";
  return (
    <div className="space-y-2" data-test-id={testId}>
      <div className="flex justify-end">
        <Button variant="outline" size="sm" busy={loading} onClick={onReload} testId={`${testId}-refresh`}>{labels.refresh}</Button>
      </div>
      <AsyncStateTransition
        state={state}
        minHeight={320}
        testId={`${testId}-async-state`}
        loading={<EnterpriseAuthorizationWorkspaceSkeleton testId={`${testId}-skeleton`} />}
        empty={<AuthorizationMissingShell labels={labels} testId={testId} />}
        ready={body}
      />
    </div>
  );
}

/** Default/inline: loading text + InlineNotice failure path (unchanged for main app / blank host). */
export function AuthorizationInlineFrame({ labels, firstLoad, failed, onReload, body, testId }: { labels: AuthorizationWorkspaceLabels; firstLoad: boolean; failed: boolean; onReload: () => void; body: ReactNode; testId: string }) {
  if (firstLoad) return <p className="text-body text-ink-soft">{labels.loading}</p>;
  // Inline path still treats any load failure as a hard error panel (pre-existing host contract).
  if (failed) return <InlineNotice tone="error" message={labels.loadFailed} actionLabel={labels.refresh} onAction={onReload}/>;
  return (
    <div className="space-y-2" data-test-id={testId}>
      {body}
    </div>
  );
}

export interface AuthorizationWorkspaceBodyProps {
  adapter: EnterpriseAuthorizationAdapter;
  labels: AuthorizationWorkspaceLabels;
  locale: string;
  canManage: boolean;
  section: AuthorizationSection;
  toastMode: boolean;
  formatOpts: FormatOpts;
  data: AuthorizationData;
  ops: AuthorizationOperations;
  testId: string;
}

/** 数据齐了之后的正文;调用方保证当前 section 需要的数据都已到位。 */
export function AuthorizationWorkspaceBody(props: AuthorizationWorkspaceBodyProps) {
  const { labels, section, toastMode, data, ops } = props;
  return (
    <>
      {!toastMode && ops.operationError ? <InlineNotice tone="error" message={ops.operationError} /> : null}
      {section !== "authorization" && data.identity ? (
        <IdentityFactsSection identity={data.identity} labels={labels} restrictedViewer={data.restrictedViewer} />
      ) : null}
      {section !== "identity" && data.status ? (
        <>
          <AuthorizationStatusSection {...props} status={data.status} />
          <AuthorizationListSections {...props} />
        </>
      ) : null}
    </>
  );
}

/** 地址事实值:`UrlText`(放不下省略路径中段,全文在浮层里);空值交给 Fact 的 `empty`。 */
function urlValue(value: string | null | undefined) {
  return value ? <UrlText value={value} /> : undefined;
}

function IdentityFactsSection({ identity, labels, restrictedViewer }: { identity: AuthorizationIdentity; labels: AuthorizationWorkspaceLabels; restrictedViewer: boolean }) {
  const fullIdentity = identity as EnterpriseIdentityIntegrationSettings;
  return (
    <Section title={labels.identityTitle} description={labels.identityDescription}>
      <div className="grid gap-2 ws-sm:grid-cols-2">
        <Fact label={labels.status} value={<StateBadge value={identity.enabled} labels={labels}/>} empty={labels.notAvailable}/>
        {!restrictedViewer ? (
          <>
            <Fact label={labels.issuer} value={urlValue(fullIdentity.issuer)} empty={labels.notAvailable}/>
            <Fact label={labels.clientId} value={fullIdentity.clientId} empty={labels.notAvailable}/>
            <Fact label={labels.redirectUri} value={urlValue(fullIdentity.redirectUri)} empty={labels.notAvailable}/>
          </>
        ) : null}
        <Fact label={labels.clientSecret} value={<StateBadge value={identity.hasClientSecret} labels={labels}/>} empty={labels.notAvailable}/>
      </div>
    </Section>
  );
}

/** EasyAuth 集成状态卡的事实行:受限视图只给业务状态,管理视图给全部连接参数。 */
function authorizationFacts(status: EnterpriseAuthzStatus, labels: AuthorizationWorkspaceLabels, restrictedViewer: boolean, testId: string) {
  const statusFact = { label: labels.status, value: <StateBadge value={status.easyauth.configured} labels={labels}/> };
  const credentialFact = { label: labels.credential, value: <StateBadge value={status.easyauth.hasCredential} labels={labels}/> };
  if (restrictedViewer) return [statusFact, credentialFact];
  return [
    statusFact,
    {
      label: (
        <span className="inline-flex items-center gap-1">
          <span>{labels.endpoint}</span>
          <InfoTooltip label={labels.endpoint} testId={`${testId}-guide-base-url`}>{labels.baseUrlGuide}</InfoTooltip>
        </span>
      ),
      value: status.easyauth.baseUrl ? <UrlText value={status.easyauth.baseUrl} /> : labels.notAvailable,
    },
    { label: labels.appKey, value: status.easyauth.appKey ?? labels.notAvailable },
    credentialFact,
    { label: labels.principalMode, value: status.principal.mode ?? labels.notAvailable },
  ];
}

function AuthorizationStatusSection({ labels, locale, canManage, toastMode, data, ops, status, testId }: AuthorizationWorkspaceBodyProps & { status: EnterpriseAuthzStatus }) {
  const { connection, testing } = ops;
  // 下载不了的提示沿用图片预览下载的那两句。
  const downloadMessages = useDefaultLabels(DOWNLOAD_RESULT_LABEL_CATALOG, undefined, locale);
  return (
    <Section
      title={labels.authorizationTitle}
      description={labels.authorizationDescription}
      actions={canManage ? (
        <>
          <Button variant="outline" size="sm" busy={testing} onClick={() => void ops.test()} testId={`${testId}-connection-test`}>{testing ? labels.testing : labels.connectionTest}</Button>
          <Button variant="outline" size="sm" onClick={() => downloadManifest(data.manifest, labels.manifestFileName, downloadMessages)} testId={`${testId}-manifest-export`}>{labels.manifestExport}</Button>
        </>
      ) : null}
    >
      <div data-test-id={`${testId}-integration-status-card`}>
        <EnterpriseIntegrationFactGrid facts={authorizationFacts(status, labels, data.restrictedViewer, testId)} />
        {!toastMode && connection ? (
          <InlineNotice
            className="mt-3"
            tone={connection.ok ? "success" : "error"}
            message={connection.ok ? `${labels.connectionOk} · ${connection.latencyMs} ms` : labels.connectionFailed}
            testId={`${testId}-connection-test-result`}
          />
        ) : null}
      </div>
    </Section>
  );
}

/** 管理视图专属的列表区;受限视图一块都不渲染。 */
function AuthorizationListSections({ adapter, labels, locale, canManage, formatOpts, data, ops, testId }: AuthorizationWorkspaceBodyProps) {
  if (data.restrictedViewer) return null;
  return (
    <>
      {canManage && adapter.loadDescriptorKeys ? (
        <DescriptorKeys adapter={adapter} labels={labels} items={data.descriptorKeys} onChange={data.setDescriptorKeys} canManage={canManage} testId={`${testId}-descriptor-keys`}/>
      ) : null}
      {adapter.loadMyGrants ? (
        <EnterpriseMyGrantsSection grants={data.grants} catalog={data.catalog} labels={labels} locale={locale} testId={`${testId}-my-grants`}/>
      ) : null}
      <EnterprisePermissionCatalogSection catalog={data.catalog} labels={labels} locale={locale} testId={`${testId}-permission-catalog`}/>
      <SnapshotsSection items={data.snapshots} labels={labels} canManage={canManage} refreshing={ops.refreshing} onRefresh={ops.refresh} onReport={ops.reportRefresh} formatOpts={formatOpts} testId={`${testId}-snapshots`}/>
      {canManage && adapter.loadManifest ? (
        <ManifestSection manifest={data.manifest} labels={labels}/>
      ) : null}
    </>
  );
}
