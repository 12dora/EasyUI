"use client";

import { FieldSelect } from "../antd/field-adapter-select";
import { FieldSwitch } from "../antd/field-adapters-choice";
import { Form, type FormInstance } from "../antd/form-store";
import { FormField } from "../antd/form-field";
import { DensityTable } from "../table/density-table";
import type { AiSettingsLabels } from "./ai-settings-labels";
import type { AiModelOption, AiTaskSettings } from "./ai-settings-types";
import { effortsOf, type SettingsValues } from "./settings-form";

export interface SettingsTasksProps {
  form: FormInstance<SettingsValues>;
  tasks: readonly AiTaskSettings[];
  models: readonly AiModelOption[];
  labels: AiSettingsLabels;
  testId: string;
}

/** 每个识别任务的开关与模型;不选模型 = 用默认模型。 */
export function SettingsTasks({ form, tasks, models, labels, testId }: SettingsTasksProps) {
  const rows = tasks.map((task, index) => ({ ...task, index }));
  return (
    <DensityTable
      density="compact"
      pagination={false}
      rowKey="key"
      dataSource={rows}
      columns={[
        { key: "name", title: labels.task, dataIndex: "name" },
        {
          key: "enabled",
          title: labels.taskEnabled,
          width: 72,
          render: (_: unknown, { index, key }: { index: number; key: string }) => (
            <FormField name={["tasks", index, "enabled"]} label={labels.taskEnabled} labelPlacement="hidden">
              <FieldSwitch testId={`${testId}-${key}-enabled`} />
            </FormField>
          ),
        },
        {
          key: "model",
          title: labels.model,
          width: 200,
          render: (_: unknown, { index, key }: { index: number; key: string }) => (
            <FormField name={["tasks", index, "model"]} label={labels.model} labelPlacement="hidden">
              <ModelSelect
                models={models}
                allowClear
                placeholder={labels.followDefault}
                onPicked={() => form.setFieldValue(["tasks", index, "effort"], undefined)}
                testId={`${testId}-${key}-model`}
              />
            </FormField>
          ),
        },
        {
          key: "effort",
          title: labels.effort,
          width: 120,
          render: (_: unknown, { index, key }: { index: number; key: string }) => <TaskEffort form={form} index={index} models={models} labels={labels} testId={`${testId}-${key}-effort`} />,
        },
      ]}
      testId={testId}
    />
  );
}

interface ModelSelectProps {
  models: readonly AiModelOption[];
  allowClear?: boolean;
  placeholder?: string;
  /** 换了模型:原来的推理强度未必可用。 */
  onPicked: () => void;
  testId: string;
  /** 由 `FormField` 注入。 */
  value?: string;
  onChange?: (value: string | undefined) => void;
}

export function ModelSelect({ models, onPicked, value, onChange, ...rest }: ModelSelectProps) {
  return (
    <FieldSelect
      {...rest}
      value={value || undefined}
      onChange={(next: string | undefined) => {
        onChange?.(next);
        onPicked();
      }}
      options={models.map((model) => ({ value: model.id, label: model.name }))}
      valueLabel={value}
    />
  );
}

function TaskEffort({ form, index, models, labels, testId }: { form: FormInstance<SettingsValues>; index: number; models: readonly AiModelOption[]; labels: AiSettingsLabels; testId: string }) {
  const model = Form.useWatch(["tasks", index, "model"], form) as string | undefined;
  return (
    <FormField name={["tasks", index, "effort"]} label={labels.effort} labelPlacement="hidden">
      <EffortSelect efforts={effortsOf(models, model)} labels={labels} testId={testId} />
    </FormField>
  );
}

interface EffortSelectProps {
  efforts: readonly string[];
  labels: AiSettingsLabels;
  testId: string;
  value?: string;
  onChange?: (value: string | undefined) => void;
}

/** 模型不支持推理强度时不可选。 */
export function EffortSelect({ efforts, labels, value, onChange, testId }: EffortSelectProps) {
  return (
    <FieldSelect
      value={value || undefined}
      onChange={(next: string | undefined) => onChange?.(next)}
      options={efforts.map((effort) => ({ value: effort, label: labels.efforts[effort] ?? effort }))}
      disabled={efforts.length === 0}
      allowClear
      placeholder={labels.followDefault}
      testId={testId}
    />
  );
}
