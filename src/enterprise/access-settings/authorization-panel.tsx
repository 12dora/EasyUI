"use client";

import type { ReactNode } from "react";
import { AsyncStateTransition } from "../../primitives/async-state-transition";
import { Button } from "../../primitives/button";
import { InlineNotice } from "../../primitives/inline-notice";
import { EnterpriseAuthorizationWorkspace } from "../authorization-workspace";
import type { EnterpriseTimestampFormatter } from "../format-timestamp";
import {
  EnterpriseEasyAuthConfigurationForm,
  type EnterpriseEasyAuthConfigurationValue,
} from "../integration-configuration-forms";
import { EnterpriseSettingsFormSkeleton } from "../surface-helpers";
import type {
  EnterpriseAccessSettingsAdapter,
  EnterpriseAccessSettingsLabels,
  EnterpriseSettingsFeedbackMode,
} from "./types";
import { useEasyAuthSettings, type EasyAuthSettings } from "./use-easyauth-settings";

interface EasyAuthRenderContext {
  adapter: EnterpriseAccessSettingsAdapter;
  labels: EnterpriseAccessSettingsLabels["configuration"];
  easyAuth: EasyAuthSettings;
  canManage: boolean;
  testId: string;
}

/** Permissions pane: the EasyAuth connection form above the authorization workspace. */
export function AuthorizationPanel({
  adapter,
  labels,
  locale,
  canManage,
  feedbackMode,
  formatTimestamp,
  timeZone,
  testId,
}: {
  adapter: EnterpriseAccessSettingsAdapter;
  labels: EnterpriseAccessSettingsLabels;
  locale: string;
  canManage: boolean;
  feedbackMode: EnterpriseSettingsFeedbackMode;
  formatTimestamp?: EnterpriseTimestampFormatter;
  timeZone?: string;
  /** 面板测试标识;EasyAuth 区为 `${testId}-easyauth…`,授权工作区为 `${testId}-workspace…`。 */
  testId: string;
}) {
  const toastMode = feedbackMode === "toast";
  const easyAuth = useEasyAuthSettings({ adapter, labels: labels.configuration, feedbackMode, canManage });
  const { notice } = easyAuth;
  const context: EasyAuthRenderContext = { adapter, labels: labels.configuration, easyAuth, canManage, testId: `${testId}-easyauth` };

  return (
    <div className="space-y-2" data-test-id={testId}>
      {!toastMode && notice ? <InlineNotice tone={notice.ok ? "success" : "error"} message={notice.message} testId={`${testId}-notice`} /> : null}
      {canManage ? (
        <EasyAuthConfigurationBlock
          context={context}
          toastMode={toastMode}
          retryLabel={labels.configuration.retry ?? labels.authorization.refresh}
        />
      ) : null}
      <EnterpriseAuthorizationWorkspace
        key={easyAuth.revision}
        adapter={adapter}
        labels={labels.authorization}
        locale={locale}
        canManage={canManage}
        section="authorization"
        feedbackMode={feedbackMode}
        formatTimestamp={formatTimestamp}
        timeZone={timeZone}
        testId={`${testId}-workspace`}
      />
    </div>
  );
}

/** Shape-matched skeleton for the EasyAuth form; AsyncStateTransition stays mounted. */
function EasyAuthConfigurationBlock({
  context,
  toastMode,
  retryLabel,
}: {
  context: EasyAuthRenderContext;
  toastMode: boolean;
  retryLabel: string;
}) {
  const { easyAuth, testId } = context;
  if (!toastMode) return renderInlineConfiguration(context);

  const { loading, value } = easyAuth;
  const configState = loading && !value ? "loading" : !value ? "empty" : "ready";
  const missing = (
    <div data-test-id={`${testId}-missing`}>
      <p className="text-body text-ink-faint">—</p>
    </div>
  );
  return (
    <div className="ui-stack-sm" data-test-id={`${testId}-block`}>
      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          busy={loading}
          testId={`${testId}-retry`}
          onClick={easyAuth.reload}
        >
          {retryLabel}
        </Button>
      </div>
      <AsyncStateTransition
        state={configState}
        minHeight={180}
        testId={`${testId}-async`}
        loading={<EnterpriseSettingsFormSkeleton testId={`${testId}-skeleton`} rows={3} />}
        empty={missing}
        ready={value ? renderForm(context) : null}
      />
    </div>
  );
}

/** Default/inline: a loading line, then the form. A failed load leaves the slot empty. */
function renderInlineConfiguration(context: EasyAuthRenderContext): ReactNode {
  const { labels, easyAuth, testId } = context;
  if (easyAuth.loading) return <p className="text-body text-ink-soft" data-test-id={`${testId}-loading`}>{labels.loading}</p>;
  if (!easyAuth.value) return null;
  return renderForm(context);
}

/** The one EasyAuth form; inline and toast mode render it with identical props. */
function renderForm({ adapter, labels, easyAuth, canManage, testId }: EasyAuthRenderContext): ReactNode {
  return (
    <EnterpriseEasyAuthConfigurationForm
      testId={testId}
      labels={labels}
      value={easyAuth.value as EnterpriseEasyAuthConfigurationValue}
      credential={easyAuth.credential}
      webhookSecret={easyAuth.webhookSecret}
      disabled={!canManage}
      connectionDisabled={!adapter.easyAuthConnectionEditable}
      saving={easyAuth.saving}
      onChange={easyAuth.patchValue}
      onCredentialChange={easyAuth.setCredential}
      onWebhookSecretChange={easyAuth.setWebhookSecret}
      onSave={easyAuth.save}
    />
  );
}
