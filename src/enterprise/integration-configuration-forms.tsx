"use client";

import { useState, type ReactNode } from "react";
import { Button } from "../primitives/button";
import { ControlText } from "../primitives/control-text";
import { Field, Input } from "../primitives/field";
import { FormGrid, FormSection } from "../primitives/form-grid";
import { GatedBody } from "../primitives/gated-body";
import { InlineNotice } from "../primitives/inline-notice";
import { Section } from "../primitives/section";
import { Switch } from "../primitives/switch";
import { UrlInput } from "../primitives/url-input";
import { UrlText } from "../primitives/url-text";
import { OIDC_REQUIRED_SCOPE, OIDC_SCOPE_TOKENS, parseOidcScopes, serializeOidcScopes, type OidcScopeToken } from "./access-settings/helpers";
import { EnterpriseSecretField } from "./shared-settings";

export interface EnterpriseOidcConfigurationValue {
  enabled: boolean;
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
  userinfoEndpoint: string;
  clientId: string;
  hasClientSecret: boolean;
  scopes: string;
  redirectBaseUrl: string;
  redirectUri: string;
  frontendBaseUrl: string;
  serverBaseUrl: string;
}

export interface EnterpriseEasyAuthConfigurationValue {
  baseUrl: string;
  appKey: string;
  hasCredential: boolean;
  /** Whether the host already stores a webhook secret. The secret itself is never sent back. */
  hasWebhookSecret: boolean;
  permissionRequestUrl: string;
}

export interface EnterpriseIntegrationConfigurationLabels {
  save: string;
  enabled: string;
  configured: string;
  notConfigured: string;
  clearSecret: string;
  authorityHint: string;
  oidcTitle: string;
  oidcDescription: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  scopes: string;
  /** 授权范围开关组下的一行说明。手工拼 labels 的宿主可以不给,给了才显示。 */
  scopesHint?: string;
  /** 四个固定授权范围各自的说明,按令牌取用。缺了就只印令牌本身,不至于崩。 */
  scopeOptions?: { openid: string; profile: string; email: string; dingtalk: string };
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
  userinfoEndpoint: string;
  redirectBaseUrl: string;
  redirectUri?: string;
  frontendBaseUrl: string;
  serverBaseUrl: string;
  easyAuthTitle: string;
  easyAuthDescription: string;
  baseUrl: string;
  appKey: string;
  credential: string;
  webhookSecret: string;
  webhookSecretHint: string;
  permissionRequestUrl: string;
  discover: string;
  connectionTest: string;
  advancedTitle: string;
  advancedDescription: string;
  operationSucceeded: string;
  operationFailed: string;
  guides?: Partial<Record<"issuer" | "clientId" | "clientSecret", string>>;
}

export interface EnterpriseWriteOnlySecret { value: string; clear: boolean; }

interface OidcFormProps {
  labels: EnterpriseIntegrationConfigurationLabels;
  value: EnterpriseOidcConfigurationValue;
  clientSecret: EnterpriseWriteOnlySecret;
  disabled?: boolean;
  saving?: boolean;
  discovering?: boolean;
  testing?: boolean;
  operationResult?: { ok: boolean; message: string } | null;
  onChange: (patch: Partial<EnterpriseOidcConfigurationValue>) => void;
  onClientSecretChange: (next: EnterpriseWriteOnlySecret) => void;
  onSave: () => void | Promise<void>;
  onDiscover?: () => void | Promise<void>;
  onTest?: () => void | Promise<void>;
  /** Hide protocol endpoints from disabled/view-only forms; omitted shows all fields. */
  hideAdvancedWhenDisabled?: boolean;
  /**
   * 只在「上一次加载失败了、但卡里还留着上次读到的值」时由面板传进来的重试按钮。
   * 它和测试连接、保存同处标题行——不是常驻控件,读成功时这里是空的。
   */
  retryAction?: ReactNode;
  /**
   * 表单测试标识;子部件为 `${testId}-issuer` / `-client-id` / `-save` / `-enabled` / `-scope-openid` /
   * `-advanced-toggle` 等。缺省 `identity-integration-section`。
   */
  testId?: string;
}

/** 子部件拿到的 props:`testId` 已解析出缺省值。 */
type OidcPartProps = OidcFormProps & { testId: string };

export function EnterpriseOidcConfigurationForm(formProps: OidcFormProps) {
  const props: OidcPartProps = { ...formProps, testId: formProps.testId ?? "identity-integration-section" };
  const { labels, value, disabled, testId } = props;
  const [advancedOpen, setAdvancedOpen] = useState(false);
  return (
    <div className="space-y-2" data-test-id={testId}>
      <Section
        title={labels.oidcTitle}
        description={labels.oidcDescription}
        actions={<OidcCardActions {...props} />}
      >
        <div className="ui-stack">
          {/* 标题行动作的反馈留在闸门之外:关掉这张卡再保存是正常流程,正文变灰之后
              这条结果仍要读得到、也仍在无障碍树里。 */}
          {props.operationResult ? <InlineNotice tone={props.operationResult.ok ? "success" : "error"} message={props.operationResult.message} testId={`${testId}-connection-test-result`} /> : null}
          <GatedBody off={!value.enabled} className="ui-stack">
            <OidcIssuerField {...props} />
            <OidcPrimaryFields {...props} />
          </GatedBody>
        </div>
      </Section>
      {!disabled || !props.hideAdvancedWhenDisabled ? (
        <OidcAdvancedSection labels={labels} value={value} disabled={disabled} open={advancedOpen} onToggle={() => setAdvancedOpen((open) => !open)} onChange={props.onChange} testId={testId} />
      ) : null}
    </div>
  );
}

/** 签发者地址;「自动发现」按钮(只在可编辑且宿主给了 onDiscover 时出现)排在地址框下方一行,不与地址同排。 */
function OidcIssuerField({ labels, value, disabled, discovering, onChange, onDiscover, testId }: OidcPartProps) {
  const discover = !disabled && onDiscover ? <Button variant="outline" busy={discovering} onClick={() => void onDiscover?.()} testId={`${testId}-discover`}>{labels.discover}</Button> : null;
  return (
    <Field label={labels.issuer} help={labels.guides?.issuer} htmlFor="enterprise-oidc-issuer" span={2} testId={`${testId}-issuer`}>
      <UrlInput id="enterprise-oidc-issuer" value={value.issuer} disabled={disabled} onChange={(issuer) => onChange({ issuer })} actions={discover} />
    </Field>
  );
}

/** 闸门内的常用字段:客户端凭据、授权范围、回调地址,以及只读的完整回调 URI。 */
function OidcPrimaryFields({ labels, value, disabled, clientSecret, onChange, onClientSecretChange, testId }: OidcPartProps) {
  return (
    <>
      <FormGrid>
        <TextField id="enterprise-oidc-client-id" label={labels.clientId} help={labels.guides?.clientId} testId={`${testId}-client-id`} value={value.clientId} disabled={disabled} onChange={(clientId) => onChange({ clientId })} />
        <EnterpriseSecretField id="enterprise-oidc-client-secret" label={labels.clientSecret} help={labels.guides?.clientSecret} testId={`${testId}-client-secret`} keepHint={labels.authorityHint} clearLabel={labels.clearSecret} configuredHint={value.hasClientSecret ? labels.configured : labels.notConfigured} value={clientSecret.value} clear={clientSecret.clear} disabled={disabled} onChange={(secret) => onClientSecretChange({ value: secret, clear: false })} onClearChange={(clear) => onClientSecretChange({ value: clear ? "" : clientSecret.value, clear })} />
        <OidcScopeField labels={labels} value={value.scopes} disabled={disabled} onChange={(scopes) => onChange({ scopes })} testId={testId} />
        <UrlTextField id="enterprise-oidc-redirect-base" label={labels.redirectBaseUrl} value={value.redirectBaseUrl} disabled={disabled} onChange={(redirectBaseUrl) => onChange({ redirectBaseUrl })} />
        <UrlTextField id="enterprise-oidc-frontend-base" label={labels.frontendBaseUrl} value={value.frontendBaseUrl} disabled={disabled} onChange={(frontendBaseUrl) => onChange({ frontendBaseUrl })} />
      </FormGrid>
      {labels.redirectUri ? <Field label={labels.redirectUri}><ControlText testId={`${testId}-redirect-uri`}>{value.redirectUri ? <UrlText value={value.redirectUri} copyable testId={`${testId}-redirect-uri-value`} /> : "—"}</ControlText></Field> : null}
    </>
  );
}

/**
 * 高级设置:协议端点默认收起,用可折叠 FormSection(标题行即披露按钮);展开状态由表单持有,卡片隐藏再出现时保持原样。
 * 披露按钮 `${testId}-advanced-toggle`,折叠区 `${testId}-advanced-body`。
 */
function OidcAdvancedSection({ labels, value, disabled, open, onToggle, onChange, testId }: { labels: EnterpriseIntegrationConfigurationLabels; value: EnterpriseOidcConfigurationValue; disabled?: boolean; open: boolean; onToggle: () => void; onChange: OidcFormProps["onChange"]; testId: string }) {
  return (
    <FormSection collapsible open={open} onOpenChange={onToggle} title={labels.advancedTitle} description={labels.advancedDescription} testId={`${testId}-advanced`}>
      <UrlTextField id="enterprise-oidc-authorization-endpoint" label={labels.authorizationEndpoint} value={value.authorizationEndpoint} disabled={disabled} onChange={(authorizationEndpoint) => onChange({ authorizationEndpoint })} />
      <UrlTextField id="enterprise-oidc-token-endpoint" label={labels.tokenEndpoint} value={value.tokenEndpoint} disabled={disabled} onChange={(tokenEndpoint) => onChange({ tokenEndpoint })} />
      <UrlTextField id="enterprise-oidc-jwks-uri" label={labels.jwksUri} value={value.jwksUri} disabled={disabled} onChange={(jwksUri) => onChange({ jwksUri })} />
      <UrlTextField id="enterprise-oidc-userinfo-endpoint" label={labels.userinfoEndpoint} value={value.userinfoEndpoint} disabled={disabled} onChange={(userinfoEndpoint) => onChange({ userinfoEndpoint })} />
      <UrlTextField id="enterprise-oidc-server-base" label={labels.serverBaseUrl} value={value.serverBaseUrl} disabled={disabled} onChange={(serverBaseUrl) => onChange({ serverBaseUrl })} />
    </FormSection>
  );
}

interface EasyAuthFormProps {
  labels: EnterpriseIntegrationConfigurationLabels;
  value: EnterpriseEasyAuthConfigurationValue;
  credential: EnterpriseWriteOnlySecret;
  /** Write-only webhook secret, shaped exactly like `credential`. */
  webhookSecret: EnterpriseWriteOnlySecret;
  disabled?: boolean;
  connectionDisabled?: boolean;
  saving?: boolean;
  onChange: (patch: Partial<EnterpriseEasyAuthConfigurationValue>) => void;
  onCredentialChange: (next: EnterpriseWriteOnlySecret) => void;
  onWebhookSecretChange: (next: EnterpriseWriteOnlySecret) => void;
  onSave: () => void | Promise<void>;
  /** 卡片测试标识;子部件为 `${testId}-save` / `-credential` / `-webhook-secret`。缺省 `enterprise-easyauth`。 */
  testId?: string;
}

export function EnterpriseEasyAuthConfigurationForm({ labels, value, credential, webhookSecret, disabled, connectionDisabled, saving, onChange, onCredentialChange, onWebhookSecretChange, onSave, testId = "enterprise-easyauth" }: EasyAuthFormProps) {
  const connectionReadOnly = disabled || connectionDisabled;
  return (
    <Section
      title={labels.easyAuthTitle}
      description={labels.easyAuthDescription}
      testId={testId}
      actions={!disabled ? <Button variant="primary" size="sm" busy={saving} onClick={() => void onSave()} testId={`${testId}-save`}>{labels.save}</Button> : null}
    >
      <FormGrid>
        <UrlTextField id="enterprise-easyauth-base-url" label={labels.baseUrl} value={value.baseUrl} disabled={connectionReadOnly} onChange={(baseUrl) => onChange({ baseUrl })}/>
        <TextField id="enterprise-easyauth-app-key" label={labels.appKey} value={value.appKey} disabled={connectionReadOnly} onChange={(appKey) => onChange({ appKey })}/>
        <EnterpriseSecretField id="enterprise-easyauth-credential" label={labels.credential} keepHint={labels.authorityHint} clearLabel={labels.clearSecret} configuredHint={value.hasCredential ? labels.configured : labels.notConfigured} value={credential.value} clear={credential.clear} disabled={connectionReadOnly} onChange={(secret) => onCredentialChange({ value: secret, clear: false })} onClearChange={(clear) => onCredentialChange({ value: clear ? "" : credential.value, clear })} testId={`${testId}-credential`}/>
        <EnterpriseSecretField id="enterprise-easyauth-webhook-secret" label={labels.webhookSecret} keepHint={labels.webhookSecretHint} clearLabel={labels.clearSecret} configuredHint={value.hasWebhookSecret ? labels.configured : labels.notConfigured} value={webhookSecret.value} clear={webhookSecret.clear} disabled={connectionReadOnly} onChange={(secret) => onWebhookSecretChange({ value: secret, clear: false })} onClearChange={(clear) => onWebhookSecretChange({ value: clear ? "" : webhookSecret.value, clear })} testId={`${testId}-webhook-secret`}/>
        <UrlTextField id="enterprise-easyauth-request-url" label={labels.permissionRequestUrl} value={value.permissionRequestUrl} disabled={disabled} onChange={(permissionRequestUrl) => onChange({ permissionRequestUrl })}/>
      </FormGrid>
    </Section>
  );
}

/**
 * 卡片标题行右端:总开关 + 连接测试 + 保存。
 *
 * 开关和保存都刻意留在 `GatedBody` 之外——关掉之后开关自己仍可操作(否则这张卡再也
 * 开不回来),而「关掉」这个状态本身也要存得下去。开关只在没有管理权限时置灰。
 */
function OidcCardActions({ labels, value, disabled, saving, testing, retryAction, onChange, onSave, onTest, testId }: OidcPartProps) {
  return (
    <>
      {/* 重试排在最前:它是「先把设置读回来」,读回来之前测试和保存都没意义。
          它刻意留在 `!disabled` 之外,只能看不能改的账号同样要能把设置读回来。 */}
      {retryAction}
      {!disabled && onTest ? <Button variant="outline" size="sm" busy={testing} onClick={() => void onTest()} testId={`${testId}-connection-test`}>{labels.connectionTest}</Button> : null}
      {!disabled ? <Button variant="primary" size="sm" busy={saving} onClick={() => void onSave()} testId={`${testId}-save`}>{labels.save}</Button> : null}
      {/* 开关摆在最右端,与同一页的「用户目录」卡片对齐。 */}
      <Switch checked={value.enabled} disabled={disabled} aria-label={labels.enabled} onChange={(enabled) => onChange({ enabled })} testId={`${testId}-enabled`} />
    </>
  );
}

/**
 * 授权范围:固定四项,不开放自定义,所以用开关组而不是自由文本框——用户不必知道令牌
 * 怎么拼,也不会把一个拼错的范围存进去。openid 是 OIDC 的硬性要求,常开且不可改。
 *
 * 四个开关排成一行(窄屏自动折行),不再竖着堆四行,栅格里这张卡看起来才不空。
 * 开关组没有单一可关联的控件,`Field` 的 `<label>` 挂不上去,因此另给一层
 * `role="group"` + `aria-label` 让读屏念出组名。整组占整行(`span="full"`)。
 * 每一项都是「文字在左、开关在右」(`labelPlacement="start"`):先读是什么,再看开没开。
 */
function OidcScopeField({ labels, value, disabled, onChange, testId }: { labels: EnterpriseIntegrationConfigurationLabels; value: string; disabled?: boolean; onChange: (value: string) => void; testId: string }) {
  const selected = parseOidcScopes(value);
  const toggle = (token: OidcScopeToken, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(token);
    else next.delete(token);
    onChange(serializeOidcScopes(next));
  };
  return (
    <Field label={labels.scopes} hint={labels.scopesHint} span="full">
      <div role="group" aria-label={labels.scopes} className="flex flex-wrap items-center gap-[var(--ui-gap-md,16px)]" data-test-id={`${testId}-scopes`}>
        {OIDC_SCOPE_TOKENS.map((token) => (
          <Switch
            key={token}
            checked={token === OIDC_REQUIRED_SCOPE || selected.has(token)}
            disabled={disabled || token === OIDC_REQUIRED_SCOPE}
            onChange={(checked) => toggle(token, checked)}
            data-test-id={`${testId}-scope-${token}`}
            label={<ScopeSwitchLabel token={token} description={labels.scopeOptions?.[token]} />}
            labelPlacement="start"
          />
        ))}
      </div>
    </Field>
  );
}

/** 一枚开关的说明:令牌用等宽印出来(它要照抄进登录服务),下面跟一句人话。 */
function ScopeSwitchLabel({ token, description }: { token: string; description?: string }) {
  if (!description) return <span className="font-mono text-caption">{token}</span>;
  return (
    <span className="flex flex-col leading-tight">
      <span className="font-mono text-caption">{token}</span>
      <span className="text-caption text-ink-soft">{description}</span>
    </span>
  );
}

/** 地址:`UrlInput`(未聚焦显示来源 + 路径、中段省略,聚焦编辑原串);跨 2 列(两个地址可同排)。 */
function UrlTextField({ id, label, help, testId, value, disabled, onChange }: { id: string; label: ReactNode; help?: ReactNode; testId?: string; value: string; disabled?: boolean; onChange: (value: string) => void }) {
  return <Field label={label} help={help} htmlFor={id} testId={testId} span={2}><UrlInput id={id} value={value ?? ""} disabled={disabled} onChange={onChange}/></Field>;
}

/** 标识(等宽字体的长串):跨 2 列。 */
function TextField({ id, label, help, testId, value, disabled, type = "text", onChange }: { id: string; label: ReactNode; help?: ReactNode; testId?: string; value: string; disabled?: boolean; type?: string; onChange: (value: string) => void }) {
  return <Field label={label} help={help} htmlFor={id} testId={testId} span={2}><Input id={id} type={type} value={value ?? ""} disabled={disabled} className="font-mono" onChange={(event) => onChange(event.target.value)}/></Field>;
}
