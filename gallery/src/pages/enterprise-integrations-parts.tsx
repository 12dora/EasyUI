"use client";

import {
  EnterpriseDirectorySettingsForm,
  EnterpriseEasyAuthConfigurationForm,
  EnterpriseOidcConfigurationForm,
  type EnterpriseDirectorySettingsValue,
  type EnterpriseEasyAuthConfigurationValue,
  type EnterpriseOidcConfigurationValue,
  type EnterpriseWriteOnlySecret,
} from "@easy-enterprise/ui/enterprise";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { DIRECTORY_VALUE, EASYAUTH_VALUE, OIDC_VALUE, SYNC_COMPLETED } from "./enterprise-adapters";
import { CATALOG, delay, DIRECTORY_LABELS } from "./enterprise-fixtures";

/*
 * 三张集成配置表单的受控演示:工作账号登录(OIDC)、权限服务(EasyAuth)、用户目录同步。
 * 保存 / 自动发现 / 测试连接 / 同步都走约 300ms 的假延时。
 */

const LABELS = CATALOG.access.configuration;
const EMPTY_SECRET: EnterpriseWriteOnlySecret = { value: "", clear: false };

type Busy = "save" | "discover" | "test" | "sync" | null;

/** 把一次假操作包成「在途 → 结果」:返回当前在途动作与结果条。 */
function useFakeOperation() {
  const [busy, setBusy] = useState<Busy>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  async function run(kind: Exclude<Busy, null>, message: string = LABELS.operationSucceeded) {
    setBusy(kind);
    setResult(null);
    await delay(null);
    setBusy(null);
    setResult({ ok: true, message });
  }
  return { busy, result, run };
}

function OidcFormDemo() {
  const [value, setValue] = useState<EnterpriseOidcConfigurationValue>(OIDC_VALUE);
  const [secret, setSecret] = useState<EnterpriseWriteOnlySecret>(EMPTY_SECRET);
  const { busy, result, run } = useFakeOperation();
  return (
    <Demo title="工作账号登录配置" description="密钥只写不回显:留空保留、勾选清除;协议端点收在「高级」里。">
      <StateGrid columns={2}>
        <Variant label="可编辑">
          <EnterpriseOidcConfigurationForm
            labels={LABELS}
            value={value}
            clientSecret={secret}
            saving={busy === "save"}
            discovering={busy === "discover"}
            testing={busy === "test"}
            operationResult={result}
            onChange={(patch) => setValue((current) => ({ ...current, ...patch }))}
            onClientSecretChange={setSecret}
            onSave={() => run("save", LABELS.saved)}
            onDiscover={() => run("discover")}
            onTest={() => run("test", "连接正常 · 63 ms")}
          />
        </Variant>
        <Variant label="只读 · 隐藏高级项">
          <EnterpriseOidcConfigurationForm
            labels={LABELS}
            value={{ ...OIDC_VALUE, enabled: false, hasClientSecret: false }}
            clientSecret={EMPTY_SECRET}
            disabled
            hideAdvancedWhenDisabled
            onChange={() => undefined}
            onClientSecretChange={() => undefined}
            onSave={() => undefined}
          />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function EasyAuthFormDemo() {
  const [value, setValue] = useState<EnterpriseEasyAuthConfigurationValue>(EASYAUTH_VALUE);
  const [credential, setCredential] = useState<EnterpriseWriteOnlySecret>(EMPTY_SECRET);
  const [webhook, setWebhook] = useState<EnterpriseWriteOnlySecret>(EMPTY_SECRET);
  const { busy, run } = useFakeOperation();
  return (
    <Demo title="权限服务配置" description="应用凭据与 Webhook 密钥同为只写;连接项可由宿主单独锁定。">
      <StateGrid columns={2}>
        <Variant label="可编辑">
          <EnterpriseEasyAuthConfigurationForm
            labels={LABELS}
            value={value}
            credential={credential}
            webhookSecret={webhook}
            saving={busy === "save"}
            onChange={(patch) => setValue((current) => ({ ...current, ...patch }))}
            onCredentialChange={setCredential}
            onWebhookSecretChange={setWebhook}
            onSave={() => run("save")}
          />
        </Variant>
        <Variant label="连接项锁定">
          <EnterpriseEasyAuthConfigurationForm
            labels={LABELS}
            value={value}
            credential={EMPTY_SECRET}
            webhookSecret={EMPTY_SECRET}
            connectionDisabled
            onChange={(patch) => setValue((current) => ({ ...current, ...patch }))}
            onCredentialChange={() => undefined}
            onWebhookSecretChange={() => undefined}
            onSave={() => run("save")}
          />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function DirectoryFormDemo() {
  const [value, setValue] = useState<EnterpriseDirectorySettingsValue>(DIRECTORY_VALUE);
  const [credential, setCredential] = useState<EnterpriseWriteOnlySecret>(EMPTY_SECRET);
  const { busy, result, run } = useFakeOperation();
  async function sync() {
    await run("sync", SYNC_COMPLETED.summary);
    setValue((current) => ({ ...current, lastSync: { ...SYNC_COMPLETED, at: new Date().toISOString() } }));
  }
  return (
    <Demo title="用户目录同步" description="先说明本次同步是否写入、是否停用了人员,再给计数。">
      <StateGrid columns={2}>
        <Variant label="已启用">
          <EnterpriseDirectorySettingsForm
            labels={DIRECTORY_LABELS}
            value={value}
            credential={credential}
            saving={busy === "save"}
            testing={busy === "test"}
            syncing={busy === "sync"}
            operationResult={result}
            locale="zh-CN"
            timeZone="Asia/Shanghai"
            onChange={(patch) => setValue((current) => ({ ...current, ...patch }))}
            onCredentialChange={setCredential}
            onSave={() => run("save")}
            onTest={() => run("test", "目录服务连接正常 · 88 ms")}
            onSync={sync}
          />
        </Variant>
        <Variant label="只读 · 未同步过">
          <EnterpriseDirectorySettingsForm
            labels={DIRECTORY_LABELS}
            value={{ ...DIRECTORY_VALUE, enabled: false, hasCredential: false, authMode: "oauth_client_credentials", lastSync: null }}
            credential={EMPTY_SECRET}
            disabled
            locale="zh-CN"
            onChange={() => undefined}
            onCredentialChange={() => undefined}
            onSave={() => undefined}
          />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export function IntegrationFormsDemos() {
  return (
    <>
      <OidcFormDemo />
      <EasyAuthFormDemo />
      <DirectoryFormDemo />
    </>
  );
}
