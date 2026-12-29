"use client";

import { useEffect, useMemo, useState } from "react";

import { FieldInput } from "../antd/field-adapter-input";
import { FieldInputNumber } from "../antd/field-adapter-number";
import { UrlField } from "../antd/field-adapter-url";
import { FieldSwitch } from "../antd/field-adapters-choice";
import { FormField } from "../antd/form-field";
import { Form, type FormInstance } from "../antd/form-store";
import { Button } from "../primitives/button";
import { Card } from "../primitives/card";
import { CardBody } from "../primitives/card-body";
import { CodeBlock } from "../primitives/code-block";
import { Field } from "../primitives/field";
import { FormGrid } from "../primitives/form-grid";
import { InlineNotice } from "../primitives/inline-notice";
import { PageHeader } from "../primitives/page-header";
import { SaveBar } from "../primitives/save-bar";
import { SettingsGroup } from "../templates/settings-group";
import { SettingsPageTemplate } from "../templates/settings-page-template";
import { useDefaultLabels } from "../use-default-labels";
import { AI_SETTINGS_LABEL_CATALOG, type AiSettingsLabels } from "./ai-settings-labels";
import type { AiSettingsSurfaceProps, AiTestResult } from "./ai-settings-types";
import { dirtyCount, draftOf, effortsOf, formValuesOf, type SettingsValues } from "./settings-form";
import { EffortSelect, ModelSelect, SettingsTasks } from "./settings-tasks";
import { SettingsUsage } from "./settings-usage";

/** 宿主的 `settings` 内容变了(保存后、别处改过)才重填表单;只是换了对象引用不动正在编辑的内容。 */
function useSettingsForm(settings: AiSettingsSurfaceProps["settings"]) {
  const [form] = Form.useForm<SettingsValues>();
  const [dirty, setDirty] = useState(0);
  const signature = JSON.stringify(settings);
  const initial = useMemo(() => formValuesOf(JSON.parse(signature) as typeof settings), [signature]);
  useEffect(() => {
    form.setFieldsValue(initial);
    setDirty(0);
  }, [form, initial]);
  const read = (): SettingsValues => ({ ...initial, ...(form.getFieldsValue(true) as Partial<SettingsValues>) });
  return {
    form,
    initial,
    dirty,
    read,
    recount: () => setDirty(dirtyCount(initial, read())),
    reset: () => {
      form.resetFields();
      form.setFieldsValue(initial);
      setDirty(0);
    },
  };
}

/** 智能识别的管理设置:连接、模型、各任务、限制、保留与用量。令牌只写不读。 */
export function AiSettingsSurface({ title, settings, models, onSave, onTest, usage, canEdit = true, headerTabs, labels: labelsProp, locale, testId = "ai-settings" }: AiSettingsSurfaceProps) {
  const labels = useDefaultLabels(AI_SETTINGS_LABEL_CATALOG, labelsProp, locale);
  const { form, initial, dirty, read, recount, reset } = useSettingsForm(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const save = async () => {
    const valid = await form.validateFields().then(
      () => true,
      () => false,
    );
    if (!valid || saving) return;
    setSaving(true);
    setError(undefined);
    try {
      await onSave(draftOf(read()));
      form.setFieldValue("token", "");
      recount();
    } catch {
      setError(labels.saveFailed);
    } finally {
      setSaving(false);
    }
  };
  const discard = () => {
    setError(undefined);
    reset();
  };
  const group = { form, labels, testId };
  return (
    <Form form={form} name="ai-settings" initialValues={initial} onValuesChange={recount} disabled={!canEdit}>
      <SettingsPageTemplate
        header={<PageHeader title={title ?? labels.title} tabs={headerTabs} />}
        footer={canEdit ? <SaveBar dirtyCount={dirty} onSave={() => void save()} onDiscard={discard} busy={saving} error={error} locale={locale} testId={`${testId}-save`} /> : undefined}
        testId={testId}
      >
        <SettingsGroup title={labels.connection}>
          <ConnectionCard {...group} tokenSaved={settings.tokenSaved} publicKey={settings.publicKey} onTest={onTest} dirty={dirty > 0} />
        </SettingsGroup>
        <SettingsGroup title={labels.defaults}>
          <DefaultsCard {...group} models={models} />
        </SettingsGroup>
        {settings.tasks.length > 0 ? (
          <SettingsGroup title={labels.tasks} description={labels.tasksHint}>
            <Card flush>
              <CardBody flush>
                <SettingsTasks form={form} tasks={settings.tasks} models={models} labels={labels} testId={`${testId}-tasks`} />
              </CardBody>
            </Card>
          </SettingsGroup>
        ) : null}
        <SettingsGroup title={labels.limits}>
          <LimitsCard {...group} />
        </SettingsGroup>
        {usage ? (
          <SettingsGroup title={labels.usage} description={labels.usageRange(usage.days)}>
            <Card flush>
              <CardBody flush>
                <SettingsUsage usage={usage} labels={labels} testId={`${testId}-usage`} />
              </CardBody>
            </Card>
          </SettingsGroup>
        ) : null}
      </SettingsPageTemplate>
    </Form>
  );
}

interface GroupProps {
  form: FormInstance<SettingsValues>;
  labels: AiSettingsLabels;
  testId: string;
}

const HTTPS = /^https:\/\/[^\s/]+/i;

/** 与内核一致:启用时连接与默认模型才必填;未启用时可先保存连接,取到模型后再选。 */
function useRequired(form: FormInstance<SettingsValues>) {
  return { required: Form.useWatch("enabled", form) === true };
}

function ConnectionCard({ form, labels, testId, tokenSaved, publicKey, onTest, dirty }: GroupProps & { tokenSaved: boolean; publicKey?: string; onTest?: () => Promise<AiTestResult>; dirty: boolean }) {
  const needed = useRequired(form);
  return (
    <Card>
      <CardBody>
        <FormGrid>
          <FormField name="enabled" label={labels.enabled} span="full">
            <FieldSwitch testId={`${testId}-enabled`} />
          </FormField>
          <FormField name="baseUrl" label={labels.baseUrl} span="full" rules={[needed, { pattern: HTTPS, message: labels.baseUrlInvalid }]}>
            <UrlField testId={`${testId}-base-url`} />
          </FormField>
          <FormField name="appId" label={labels.appId} rules={[needed]}>
            <FieldInput testId={`${testId}-app-id`} />
          </FormField>
          <FormField name="token" label={labels.token} rules={tokenSaved ? [] : [needed]}>
            <FieldInput.Password autoComplete="new-password" placeholder={tokenSaved ? labels.tokenSaved : undefined} data-test-id={`${testId}-token`} />
          </FormField>
          {publicKey ? (
            <Field label={labels.publicKey} span="full">
              <CodeBlock code={publicKey} label={labels.publicKey} copy testId={`${testId}-public-key`} />
            </Field>
          ) : null}
        </FormGrid>
        {onTest ? <ConnectionTest onTest={onTest} blocked={dirty ? labels.testHint : undefined} labels={labels} testId={`${testId}-test`} /> : null}
      </CardBody>
    </Card>
  );
}

/** 测试用的是已保存的连接:有未保存的修改时先不让测,免得结果对不上屏幕上的内容。 */
function ConnectionTest({ onTest, blocked, labels, testId }: { onTest: () => Promise<AiTestResult>; blocked: string | undefined; labels: AiSettingsLabels; testId: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AiTestResult | null>(null);
  const run = async () => {
    setBusy(true);
    setResult(null);
    setResult(await onTest().catch((): AiTestResult => ({ ok: false })));
    setBusy(false);
  };
  return (
    <div className="mt-[var(--ui-gap-lg,16px)] flex min-w-0 flex-col items-start gap-2">
      <Button variant="outline" onClick={() => void run()} busy={busy} blockedReason={blocked} testId={testId}>
        {labels.test}
      </Button>
      {result ? <InlineNotice tone={result.ok ? "success" : "error"} message={result.message ?? (result.ok ? labels.testOk : labels.testFailed)} testId={`${testId}-result`} /> : null}
    </div>
  );
}

function DefaultsCard({ form, models, labels, testId }: GroupProps & { models: AiSettingsSurfaceProps["models"] }) {
  const model = Form.useWatch("model", form) as string | undefined;
  const needed = useRequired(form);
  return (
    <Card>
      <CardBody>
        <FormGrid>
          <FormField name="model" label={labels.model} help={models.length === 0 ? labels.modelsEmpty : undefined} rules={[needed]}>
            <ModelSelect models={models} onPicked={() => form.setFieldValue("effort", undefined)} testId={`${testId}-model`} />
          </FormField>
          <FormField name="effort" label={labels.effort}>
            <EffortSelect efforts={effortsOf(models, model)} labels={labels} testId={`${testId}-effort`} />
          </FormField>
          <NumberField name="maxOutputTokens" label={labels.maxOutputTokens} unit="Token" min={256} testId={testId} />
          <NumberField name="timeoutSeconds" label={labels.timeout} unit={labels.seconds} min={10} testId={testId} />
        </FormGrid>
      </CardBody>
    </Card>
  );
}

function LimitsCard({ labels, testId }: GroupProps) {
  return (
    <Card>
      <CardBody>
        <FormGrid>
          <NumberField name="dailyRunsPerPerson" label={labels.dailyRuns} unit={labels.timesUnit} min={1} testId={testId} />
          <NumberField name="concurrentPerPerson" label={labels.concurrentPerson} unit={labels.itemsUnit} min={1} testId={testId} />
          <NumberField name="concurrentTotal" label={labels.concurrentTotal} unit={labels.itemsUnit} min={1} testId={testId} />
          <NumberField name="dailyTokens" label={labels.dailyTokens} unit="Token" min={1} testId={testId} />
          <NumberField name="retentionDays" label={labels.retention} help={labels.retentionHelp} unit={labels.daysUnit} min={1} max={180} testId={testId} />
        </FormGrid>
      </CardBody>
    </Card>
  );
}

interface NumberFieldProps {
  name: Extract<keyof SettingsValues, string>;
  label: string;
  help?: string;
  unit: string;
  min: number;
  max?: number;
  testId: string;
}

function NumberField({ name, label, help, unit, min, max, testId }: NumberFieldProps) {
  return (
    <FormField name={name} label={label} help={help} rules={[{ required: true }]}>
      <FieldInputNumber kind="quantity" unit={unit} min={min} max={max} precision={0} testId={`${testId}-${name}`} />
    </FormField>
  );
}
