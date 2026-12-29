"use client";

import { Field, FormGrid, Input } from "@easy-enterprise/ui";
import { EnterpriseAccessSettingsSurface } from "@easy-enterprise/ui/enterprise/authorization";
import {
  EnterpriseDependencyCard,
  EnterpriseDirectorySyncStatusBlock,
  EnterpriseIntegrationFactGrid,
  EnterpriseSecretField,
  type EnterpriseAccessSettingsPermissions,
  type EnterpriseDirectorySyncResult,
} from "@easy-enterprise/ui/enterprise";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { createAccessAdapter, SYNC_COMPLETED, SYNC_FAILED } from "./enterprise-adapters";
import { CATALOG, DIRECTORY_LABELS } from "./enterprise-fixtures";
import { IntegrationFormsDemos } from "./enterprise-integrations-parts";

/*
 * 登录与权限:整页设置(工作账号登录 + 用户目录 + 权限服务)、三张集成表单,
 * 以及它们共用的积木:同步结果块、两列字段栅格、事实表、依赖卡与只写密钥框。
 */

const MANAGER: EnterpriseAccessSettingsPermissions = { viewIdentity: true, manageIdentity: true, viewAuthorization: true, manageAuthorization: true };
const VIEWER: EnterpriseAccessSettingsPermissions = { viewIdentity: true, manageIdentity: false, viewAuthorization: true, manageAuthorization: false };
const NONE: EnterpriseAccessSettingsPermissions = { viewIdentity: false, manageIdentity: false, viewAuthorization: false, manageAuthorization: false };

function AccessSettingsDemo() {
  const [manager] = useState(() => createAccessAdapter());
  const [viewer] = useState(() => createAccessAdapter());
  const [failing] = useState(() => createAccessAdapter({ failLoad: true }));
  return (
    <Demo title="登录与权限" description="两个页签按权限出现;管理员可编辑并测试连接,只读成员只看状态。">
      <div className="flex flex-col gap-8">
        <Variant label="管理员">
          <EnterpriseAccessSettingsSurface adapter={manager} labels={CATALOG.access} permissions={MANAGER} locale="zh-CN" timeZone="Asia/Shanghai" />
        </Variant>
        <StateGrid columns={2}>
          <Variant label="只读成员 · 权限页签">
            <EnterpriseAccessSettingsSurface adapter={viewer} labels={CATALOG.access} permissions={VIEWER} locale="zh-CN" preferredTab="permissions" />
          </Variant>
          <Variant label="加载失败 · toast 模式">
            <EnterpriseAccessSettingsSurface adapter={failing} labels={CATALOG.access} permissions={MANAGER} locale="zh-CN" feedbackMode="toast" />
          </Variant>
          <Variant label="无权限 · 内联">
            <EnterpriseAccessSettingsSurface adapter={viewer} labels={CATALOG.access} permissions={NONE} locale="zh-CN" />
          </Variant>
          <Variant label="无权限 · toast 模式">
            <EnterpriseAccessSettingsSurface adapter={viewer} labels={CATALOG.access} permissions={NONE} locale="zh-CN" feedbackMode="toast" />
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

const SYNC_SAMPLES: ReadonlyArray<{ label: string; value: EnterpriseDirectorySyncResult | null }> = [
  { label: "已完成", value: SYNC_COMPLETED },
  { label: "数据不完整", value: { ...SYNC_COMPLETED, status: "not_authoritative", authoritative: false, complete: false, deactivated: 0, summary: "目录分页未取完" } },
  { label: "目录已变更", value: { ...SYNC_COMPLETED, status: "drift", authoritative: false, stale: true, deactivated: 0, summary: "读取期间目录变更" } },
  { label: "失败", value: SYNC_FAILED },
  { label: "未配置", value: { ...SYNC_FAILED, status: "not_configured", errorDetail: null, summary: "未配置" } },
  { label: "尚未同步", value: null },
];

function SyncStatusDemo() {
  return (
    <Demo title="同步结果" description="先交代是否写入、是否停用人员,再列计数;失败时附错误详情。">
      <StateGrid columns={3}>
        {SYNC_SAMPLES.map((sample) => (
          <Variant key={sample.label} label={sample.label}>
            <EnterpriseDirectorySyncStatusBlock labels={DIRECTORY_LABELS} lastSync={sample.value} locale="zh-CN" timeZone="Asia/Shanghai" />
          </Variant>
        ))}
      </StateGrid>
    </Demo>
  );
}

function SecretFieldDemo() {
  const [value, setValue] = useState("");
  const [clear, setClear] = useState(false);
  const labels = CATALOG.access.configuration;
  return (
    <Demo title="只写密钥框" description="已保存的凭据不回显;留空保留,勾选清除后输入框禁用。">
      <StateGrid columns={3}>
        <Variant label="已配置">
          <EnterpriseSecretField id="demo-secret" label={labels.clientSecret} keepHint={labels.authorityHint} clearLabel={labels.clearSecret} configuredHint={labels.configured} value={value} clear={clear} onChange={setValue} onClearChange={setClear} />
        </Variant>
        <Variant label="未配置">
          <EnterpriseSecretField id="demo-secret-empty" label={labels.credential} clearLabel={labels.clearSecret} configuredHint={labels.notConfigured} value="" clear={false} onChange={() => undefined} onClearChange={() => undefined} />
        </Variant>
        <Variant label="禁用">
          <EnterpriseSecretField id="demo-secret-disabled" label={labels.webhookSecret} keepHint={labels.webhookSecretHint} clearLabel={labels.clearSecret} configuredHint={labels.configured} value="" clear={false} disabled onChange={() => undefined} onClearChange={() => undefined} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function BuildingBlocksDemo() {
  const labels = CATALOG.access.configuration;
  return (
    <Demo title="积木" description="两列字段栅格(窄工作区自动单列)、事实表与依赖服务卡。">
      <div className="flex flex-col gap-6">
        <Variant label="字段栅格">
          <FormGrid>
            <Field label={labels.baseUrl} htmlFor="demo-base-url">
              <Input id="demo-base-url" defaultValue="https://auth.example.com" />
            </Field>
            <Field label={labels.appKey} htmlFor="demo-app-key">
              <Input id="demo-app-key" defaultValue="example-app" />
            </Field>
            <Field label={labels.permissionRequestUrl} htmlFor="demo-request-url" span="full">
              <Input id="demo-request-url" defaultValue="https://auth.example.com/apply?app=example-app" />
            </Field>
          </FormGrid>
        </Variant>
        <Variant label="事实表">
          <EnterpriseIntegrationFactGrid
            facts={[
              { label: CATALOG.access.authorization.endpoint, value: "https://auth.example.com" },
              { label: CATALOG.access.authorization.appKey, value: "example-app" },
              { label: CATALOG.access.authorization.credential, value: CATALOG.access.authorization.configured },
              { label: CATALOG.access.authorization.redirectUri, value: "https://app-a.example.com/auth/oidc/callback/very/long/path/that/should/wrap/inside/the/cell" },
            ]}
          />
        </Variant>
        <StateGrid columns={3}>
          <Variant label="正常">
            <EnterpriseDependencyCard name={CATALOG.upstream.dependencyNames.database} statusLabel={CATALOG.upstream.status.healthy} statusTone="none" checkedLabel="检查于 2 分钟前" summary={CATALOG.upstream.summaries.healthy} />
          </Variant>
          <Variant label="警告">
            <EnterpriseDependencyCard name={CATALOG.upstream.dependencyNames.authentik} statusLabel={CATALOG.upstream.status.warning} statusTone="warning" checkedLabel="检查于 5 分钟前" checkedTitle="2026-10-17 10:25" summary={CATALOG.upstream.summaries.warning} />
          </Variant>
          <Variant label="异常 · 带错误">
            <EnterpriseDependencyCard name={CATALOG.upstream.dependencyNames.dingtalk_notify} statusLabel={CATALOG.upstream.status.unhealthy} statusTone="danger" checkedLabel={CATALOG.upstream.checkedAtNever} error="POST https://notify.example.com/v1/send 返回 502 Bad Gateway" />
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

export default function EnterpriseIntegrationsPage() {
  return (
    <div data-gallery-page="enterprise-integrations" className="flex flex-col gap-8">
      <AccessSettingsDemo />
      <IntegrationFormsDemos />
      <SyncStatusDemo />
      <SecretFieldDemo />
      <BuildingBlocksDemo />
    </div>
  );
}
