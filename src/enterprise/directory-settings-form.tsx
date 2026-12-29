"use client";

import type { ReactNode } from "react";
import { Badge, type BadgeTone } from "../primitives/badge";
import { Button } from "../primitives/button";
import { Field, Input, Select } from "../primitives/field";
import { UrlInput } from "../primitives/url-input";
import { FormGrid } from "../primitives/form-grid";
import { GatedBody } from "../primitives/gated-body";
import { InlineNotice } from "../primitives/inline-notice";
import { Section } from "../primitives/section";
import { STATUS_TEXT_CLASS } from "../primitives/status-text";
import { Switch } from "../primitives/switch";
import { formatEnterpriseTimestamp, type EnterpriseTimestampFormatter } from "./format-timestamp";
import { EnterpriseSecretField } from "./shared-settings";
import type { EnterpriseWriteOnlySecret } from "./integration-configuration-forms";

/** How the app authenticates against the EasyAuth directory capability. */
export type EnterpriseDirectoryAuthMode = "static_app_token" | "oauth_client_credentials";

/**
 * Outcome of one directory read + projection run.
 *
 * `authoritative` (== complete && !stale) is the only state in which "absent
 * from the snapshot" was allowed to deactivate a local user, so the UI must
 * say — in plain words — whether the last run was allowed to write at all.
 */
export type EnterpriseDirectorySyncStatus =
  | "completed"
  | "not_authoritative"
  | "drift"
  | "failed"
  | "not_configured";

export interface EnterpriseDirectorySyncResult {
  status: EnterpriseDirectorySyncStatus;
  at?: string;
  authoritative: boolean;
  complete: boolean;
  stale: boolean;
  upstreamTotal: number;
  created: number;
  updated: number;
  deactivated: number;
  /** Directory people without an upstream login id — projected, but unable to sign in. */
  unmapped: number;
  summary: string;
  errorDetail?: string | null;
}

export interface EnterpriseDirectorySettingsValue {
  enabled: boolean;
  baseUrl: string;
  appKey: string;
  hasCredential: boolean;
  authMode: EnterpriseDirectoryAuthMode;
  syncIntervalMinutes: number;
  lastSync?: EnterpriseDirectorySyncResult | null;
}

export interface EnterpriseDirectorySettingsLabels {
  title: string;
  description: string;
  save: string;
  enabled: string;
  baseUrl: string;
  appKey: string;
  credential: string;
  credentialHint: string;
  configured: string;
  notConfigured: string;
  clearSecret: string;
  authMode: string;
  authModes: Record<EnterpriseDirectoryAuthMode, string>;
  /** 字段名,不带单位(单位走 `syncIntervalUnit`,放在字段下方的提示里)。 */
  syncInterval: string;
  /** 同步间隔的单位说明(「单位:分钟」)。 */
  syncIntervalUnit: string;
  connectionTest: string;
  syncNow: string;
  operationSucceeded: string;
  operationFailed: string;
  lastSyncTitle: string;
  lastSyncNever: string;
  lastSyncAt: string;
  statusLabels: Record<EnterpriseDirectorySyncStatus, string>;
  /** Plain-words explanation of what the status means for the local user list. */
  statusExplanations: Record<EnterpriseDirectorySyncStatus, string>;
  /** Only ever shown for a completed + authoritative run: people really were deactivated. */
  trustAuthoritative: string;
  trustNotAuthoritative: string;
  /** Run did not finish (failed / drift): the local list was left untouched. */
  trustUnchanged: string;
  trustNotConfigured: string;
  incomplete: string;
  stale: string;
  counts: {
    upstreamTotal: string;
    created: string;
    updated: string;
    deactivated: string;
    unmapped: string;
  };
  unmappedHint: string;
  errorDetail: string;
  notAvailable: string;
}

/**
 * What this run did to the local user list.
 *
 * The deactivation sentence is gated on status AND `authoritative`: a failed or
 * drifted run can still carry `authoritative: true` from the snapshot metadata,
 * and claiming departures were applied there would be a lie about real people.
 */
function trustLine(labels: EnterpriseDirectorySettingsLabels, lastSync: EnterpriseDirectorySyncResult): string {
  if (lastSync.status === "not_configured") return labels.trustNotConfigured;
  if (lastSync.status === "failed" || lastSync.status === "drift") return labels.trustUnchanged;
  if (lastSync.status === "completed" && lastSync.authoritative) return labels.trustAuthoritative;
  return labels.trustNotAuthoritative;
}

/** 与 `STATUS_KIND` 同一规则:正常 / 未启用(completed、not_configured)是纯文字,需要处理的(非权威、漂移、失败)才是徽标。 */
const STATUS_TONE: Record<EnterpriseDirectorySyncStatus, BadgeTone | "none"> = {
  completed: "none",
  not_authoritative: "info",
  drift: "info",
  failed: "danger",
  not_configured: "none",
};

export interface EnterpriseDirectorySettingsFormProps {
  labels: EnterpriseDirectorySettingsLabels;
  value: EnterpriseDirectorySettingsValue;
  credential: EnterpriseWriteOnlySecret;
  disabled?: boolean;
  saving?: boolean;
  testing?: boolean;
  syncing?: boolean;
  operationResult?: { ok: boolean; message: string } | null;
  locale: string;
  formatTimestamp?: EnterpriseTimestampFormatter;
  timeZone?: string;
  onChange: (patch: Partial<EnterpriseDirectorySettingsValue>) => void;
  onCredentialChange: (next: EnterpriseWriteOnlySecret) => void;
  onSave: () => void | Promise<void>;
  onTest?: () => void | Promise<void>;
  onSync?: () => void | Promise<void>;
  /**
   * Retry handed in by the panel only while the last load failed and this card is
   * still showing the previously loaded value. Never a permanent control.
   */
  retryAction?: ReactNode;
  /**
   * 卡片测试标识;子部件为 `${testId}-save` / `-sync-now` / `-enabled` / `-settings-form` / `-credential` /
   * `-last-sync…` 等。缺省 `directory`。
   */
  testId?: string;
}

/**
 * EasyAuth directory (user source of truth) settings.
 *
 * The credential is write-only exactly like every other enterprise secret:
 * an empty box keeps the stored value, the clear checkbox sends an explicit
 * empty string. Nothing here is ever echoed back from the server.
 */
export function EnterpriseDirectorySettingsForm({
  labels,
  value,
  credential,
  disabled,
  saving,
  testing,
  syncing,
  operationResult,
  locale,
  formatTimestamp,
  timeZone,
  onChange,
  onCredentialChange,
  onSave,
  onTest,
  onSync,
  retryAction,
  testId = "directory",
}: EnterpriseDirectorySettingsFormProps) {
  return (
    <Section
      title={labels.title}
      description={labels.description}
      flush
      testId={testId}
      actions={
        <>
          {/* Retry first: reading the settings back comes before testing or saving them.
              Outside the `!disabled` gate, so a view-only account can recover too. */}
          {retryAction}
          {!disabled ? (
            <>
              {onTest ? (
                <Button variant="outline" size="sm" busy={testing} onClick={() => void onTest()} testId={`${testId}-connection-test`}>
                  {labels.connectionTest}
                </Button>
              ) : null}
              {onSync ? (
                <Button variant="outline" size="sm" busy={syncing} onClick={() => void onSync()} testId={`${testId}-sync-now`}>
                  {labels.syncNow}
                </Button>
              ) : null}
              <Button variant="primary" size="sm" busy={saving} onClick={() => void onSave()} testId={`${testId}-save`}>
                {labels.save}
              </Button>
            </>
          ) : null}
          {/* Block-level master switch. It lives outside GatedBody so the block can be
              switched back on once it is off, and is only disabled when the viewer cannot
              manage the settings. The card title is its visible name, hence aria-label only. */}
          <Switch
            checked={value.enabled}
            disabled={disabled}
            aria-label={labels.enabled}
            onChange={(next) => onChange({ enabled: next })}
            data-test-id={`${testId}-enabled`}
          />
        </>
      }
    >
      <div className="ui-stack" data-test-id={`${testId}-settings-form`}>
        {/* Feedback for the header actions, so it stays outside the gate: switching the
            block off and saving that is a supported flow, and its result must stay
            readable and in the accessibility tree while the body is inert. */}
        {operationResult ? (
          <InlineNotice
            tone={operationResult.ok ? "success" : "error"}
            message={operationResult.message}
            testId={`${testId}-operation-result`}
          />
        ) : null}
        <GatedBody off={!value.enabled} className="ui-stack">
          <DirectoryFields
            labels={labels}
            value={value}
            credential={credential}
            disabled={disabled}
            onChange={onChange}
            onCredentialChange={onCredentialChange}
            testId={testId}
          />
          <EnterpriseDirectorySyncStatusBlock
            labels={labels}
            lastSync={value.lastSync}
            locale={locale}
            formatTimestamp={formatTimestamp}
            timeZone={timeZone}
            testId={`${testId}-last-sync`}
          />
        </GatedBody>
      </div>
    </Section>
  );
}

/** The connection fields. Each field keeps its own `disabled` (the caller's read-only rule). */
function DirectoryFields({
  labels,
  value,
  credential,
  disabled,
  onChange,
  onCredentialChange,
  testId,
}: Pick<
  EnterpriseDirectorySettingsFormProps,
  "labels" | "value" | "credential" | "disabled" | "onChange" | "onCredentialChange"
> & { testId: string }) {
  return (
    <FormGrid>
      <Field label={labels.baseUrl} htmlFor="enterprise-directory-base-url" span={2}>
        <UrlInput id="enterprise-directory-base-url" value={value.baseUrl ?? ""} disabled={disabled} onChange={(baseUrl) => onChange({ baseUrl })} />
      </Field>
      <Field label={labels.appKey} htmlFor="enterprise-directory-app-key">
        <Input
          id="enterprise-directory-app-key"
          value={value.appKey ?? ""}
          disabled={disabled}
          className="font-mono"
          onChange={(event) => onChange({ appKey: event.target.value })}
        />
      </Field>
      <EnterpriseSecretField
        id="enterprise-directory-credential"
        label={labels.credential}
        keepHint={labels.credentialHint}
        clearLabel={labels.clearSecret}
        configuredHint={value.hasCredential ? labels.configured : labels.notConfigured}
        value={credential.value}
        clear={credential.clear}
        disabled={disabled}
        onChange={(secret) => onCredentialChange({ value: secret, clear: false })}
        onClearChange={(clear) => onCredentialChange({ value: clear ? "" : credential.value, clear })}
        testId={`${testId}-credential`}
      />
      <Field label={labels.authMode} htmlFor="enterprise-directory-auth-mode">
        <Select
          id="enterprise-directory-auth-mode"
          value={value.authMode}
          disabled={disabled}
          onChange={(event) => onChange({ authMode: event.target.value as EnterpriseDirectoryAuthMode })}
        >
          <option value="static_app_token">{labels.authModes.static_app_token}</option>
          <option value="oauth_client_credentials">{labels.authModes.oauth_client_credentials}</option>
        </Select>
      </Field>
      <Field label={labels.syncInterval} hint={labels.syncIntervalUnit} htmlFor="enterprise-directory-interval">
        <Input
          id="enterprise-directory-interval"
          type="number"
          value={String(value.syncIntervalMinutes ?? 0)}
          disabled={disabled}
          className="font-mono"
          onChange={(event) => onChange({ syncIntervalMinutes: Number.parseInt(event.target.value, 10) || 0 })}
        />
      </Field>
    </FormGrid>
  );
}

/** 同步记录与上方连接字段同在一个分区里:发丝线分隔,不另画一层卡面(设置卡里不套卡)。 */
const LAST_SYNC_CLASS = "border-t border-hairline pt-[var(--ui-gap-md,16px)]";

/**
 * Last-run report. Deliberately explains the trust state before the numbers:
 * counts from a non-authoritative run describe what was *read*, not what was
 * written, and a reader who misses that will misread "0 deactivated".
 */
export function EnterpriseDirectorySyncStatusBlock({
  labels,
  lastSync,
  locale,
  formatTimestamp,
  timeZone,
  testId = "directory-last-sync",
}: {
  labels: EnterpriseDirectorySettingsLabels;
  lastSync?: EnterpriseDirectorySyncResult | null;
  locale: string;
  formatTimestamp?: EnterpriseTimestampFormatter;
  timeZone?: string;
  /** 区块测试标识(尚无记录时为 `${testId}-empty`);子部件为 `${testId}-status` / `-count-created` / `-unmapped-hint` 等。缺省 `directory-last-sync`。 */
  testId?: string;
}) {
  if (!lastSync) {
    return (
      <div className={LAST_SYNC_CLASS} data-test-id={`${testId}-empty`}>
        <p className="text-body font-medium text-ink">{labels.lastSyncTitle}</p>
        <p className="mt-1 text-caption text-ink-faint">{labels.lastSyncNever}</p>
      </div>
    );
  }
  const at = lastSync.at
    ? formatEnterpriseTimestamp(lastSync.at, { locale, empty: labels.notAvailable, formatTimestamp, timeZone })
    : labels.notAvailable;
  const syncTone = STATUS_TONE[lastSync.status];
  return (
    <div className={`ui-stack-sm ${LAST_SYNC_CLASS}`} data-test-id={testId}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-body font-medium text-ink">{labels.lastSyncTitle}</p>
        <span data-test-id={`${testId}-status`} data-status={lastSync.status}>
          {syncTone === "none" ? (
            <span className={STATUS_TEXT_CLASS}>{labels.statusLabels[lastSync.status]}</span>
          ) : (
            <Badge tone={syncTone}>{labels.statusLabels[lastSync.status]}</Badge>
          )}
        </span>
      </header>
      <p className="text-caption leading-5 text-ink-soft" data-test-id={`${testId}-explanation`}>
        {labels.statusExplanations[lastSync.status]}
      </p>
      <p className="text-caption leading-5 text-ink-soft" data-test-id={`${testId}-trust`}>
        {trustLine(labels, lastSync)}
      </p>
      {!lastSync.complete ? (
        <p className="text-caption leading-5 text-ink-faint" data-test-id={`${testId}-incomplete`}>{labels.incomplete}</p>
      ) : null}
      {lastSync.stale ? (
        <p className="text-caption leading-5 text-ink-faint" data-test-id={`${testId}-stale`}>{labels.stale}</p>
      ) : null}
      {lastSync.summary ? (
        <p className="text-caption leading-5 text-ink-soft" data-test-id={`${testId}-summary`}>{lastSync.summary}</p>
      ) : null}
      <dl className="grid gap-x-6 gap-y-1 text-caption ws-sm:grid-cols-2">
        <Count label={labels.counts.upstreamTotal} value={lastSync.upstreamTotal} testId={`${testId}-count-upstream-total`} />
        <Count label={labels.counts.created} value={lastSync.created} testId={`${testId}-count-created`} />
        <Count label={labels.counts.updated} value={lastSync.updated} testId={`${testId}-count-updated`} />
        <Count label={labels.counts.deactivated} value={lastSync.deactivated} testId={`${testId}-count-deactivated`} />
        <Count label={labels.counts.unmapped} value={lastSync.unmapped} testId={`${testId}-count-unmapped`} />
        <Count label={labels.lastSyncAt} value={at} testId={`${testId}-at`} />
      </dl>
      <p className="text-caption leading-5 text-ink-faint" data-test-id={`${testId}-unmapped-hint`}>{labels.unmappedHint}</p>
      {lastSync.errorDetail ? (
        <p className="break-all text-caption leading-5 text-[rgb(var(--signal-ink))]" data-test-id={`${testId}-error`}>
          {labels.errorDetail}: {lastSync.errorDetail}
        </p>
      ) : null}
    </div>
  );
}

function Count({ label, value, testId }: { label: ReactNode; value: ReactNode; testId: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-hairline-soft py-1">
      <dt className="text-ink-faint">{label}</dt>
      <dd className="text-right font-mono text-ink" data-test-id={testId}>{value}</dd>
    </div>
  );
}
