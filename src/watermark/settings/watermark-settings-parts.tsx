"use client";

/** 「水印」设置卡片的正文部件:开关行、显示范围、内容勾选 + 自定义文字、保存条、加载中 / 加载失败。 */
import { FieldSegmented } from "../../antd/field-adapter-segmented";
import type { UiLocale } from "../../label-locale";
import { Button } from "../../primitives/button";
import { Checkbox } from "../../primitives/checkbox";
import { Field, Input } from "../../primitives/field";
import { SaveBar } from "../../primitives/save-bar";
import { Skeleton } from "../../primitives/skeleton";
import { Switch } from "../../primitives/switch";
import type { WatermarkSettings, WatermarkVisibleScope } from "../types";
import type { WatermarkSettingsController } from "./watermark-settings-controller";
import type { WatermarkSettingsLabels } from "./watermark-settings-labels";

const INCLUDE_KEYS = [
  ["includeAccount", "include-account"],
  ["includeEmployeeTail", "include-employee-tail"],
  ["includeDatetime", "include-datetime"],
] as const;

type IncludeKey = (typeof INCLUDE_KEYS)[number][0];

function includePatch(key: IncludeKey, checked: boolean): Partial<WatermarkSettings> {
  const patch: Partial<WatermarkSettings> = {};
  patch[key] = checked;
  return patch;
}

export function SwitchRow({ label, hint, checked, disabled, testId, onChange }: { label: string; hint: string; checked: boolean; disabled: boolean; testId: string; onChange: (next: boolean) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div className="min-w-0">
        <p className="text-body text-ink">{label}</p>
        <p className="text-caption text-ink-soft">{hint}</p>
      </div>
      <Switch checked={checked} disabled={disabled} aria-label={label} onChange={onChange} testId={testId} />
    </div>
  );
}

/** 明水印的「显示范围」:全部 / 仅外网(明水印开着才出现;预览不看它)。 */
export function VisibleScopeField({ labels, draft, disabled, onEdit, testId }: { labels: WatermarkSettingsLabels; draft: WatermarkSettings; disabled: boolean; onEdit: (patch: Partial<WatermarkSettings>) => void; testId: string }) {
  return (
    <Field label={labels.visibleScope} labelPlacement="start">
      <FieldSegmented<WatermarkVisibleScope>
        aria-label={labels.visibleScope}
        value={draft.visibleScope}
        options={[
          { value: "all", label: labels.visibleScopeAll },
          { value: "public", label: labels.visibleScopePublic },
        ]}
        disabled={disabled}
        onChange={(visibleScope) => onEdit({ visibleScope })}
        testId={`${testId}-visible-scope`}
      />
    </Field>
  );
}

function customTextError(labels: WatermarkSettingsLabels, controller: WatermarkSettingsController): string | undefined {
  if (controller.tooLong) return labels.customTextTooLong;
  return controller.invalidChars ? labels.customTextInvalidChars : undefined;
}

export function ContentFields({ labels, draft, controller, testId }: { labels: WatermarkSettingsLabels; draft: WatermarkSettings; controller: WatermarkSettingsController; testId: string }) {
  const disabled = controller.saving;
  return (
    <div className="space-y-3">
      <div>
        <p className="text-body text-ink">{labels.content}</p>
        <p className="text-caption text-ink-soft">{labels.contentHint}</p>
        <div className="mt-1 flex flex-wrap gap-x-5">
          {INCLUDE_KEYS.map(([key, part]) => (
            <Checkbox
              key={key}
              label={labels[key]}
              checked={draft[key]}
              disabled={disabled}
              onChange={(event) => controller.edit(includePatch(key, event.target.checked))}
              testId={`${testId}-${part}`}
            />
          ))}
        </div>
      </div>
      <Field label={labels.customText} htmlFor={`${testId}-custom-text`} error={customTextError(labels, controller)}>
        <Input
          id={`${testId}-custom-text`}
          value={draft.customText}
          placeholder={labels.customTextPlaceholder}
          disabled={disabled}
          onChange={(event) => controller.edit({ customText: event.target.value })}
          testId={`${testId}-custom-text`}
        />
      </Field>
    </div>
  );
}

const SAVE_ERROR_LABEL = { "envelope-key": "envelopeKeyRequired", invalid: "saveInvalid", failed: "saveFailed" } as const;

function changedFieldCount(value: WatermarkSettings, draft: WatermarkSettings): number {
  return (Object.keys(value) as (keyof WatermarkSettings)[]).filter((key) => value[key] !== draft[key]).length;
}

function settingsSaveError(labels: WatermarkSettingsLabels, controller: WatermarkSettingsController): string | undefined {
  if (controller.tooLong) return labels.customTextTooLong;
  if (controller.invalidChars) return labels.customTextInvalidChars;
  return controller.saveError ? labels[SAVE_ERROR_LABEL[controller.saveError]] : undefined;
}

/** 把卡片控制器接到库 `SaveBar`:有改动才出现,放弃回到已存值。 */
export function SettingsSaveBar({ labels, controller, locale, testId }: { labels: WatermarkSettingsLabels; controller: WatermarkSettingsController; locale?: UiLocale; testId: string }) {
  const { value, draft } = controller;
  if (!value || !draft) return null;
  return (
    <SaveBar
      placement="card"
      dirtyCount={changedFieldCount(value, draft)}
      onSave={() => void controller.save()}
      onDiscard={controller.discard}
      busy={controller.saving}
      error={settingsSaveError(labels, controller)}
      locale={locale}
      testId={testId}
    />
  );
}

/** 加载中:有名字的状态区(骨架用库里的 `Skeleton`)。 */
export function LoadingBody({ label, testId }: { label: string; testId: string }) {
  return (
    <div role="status" aria-label={label} aria-busy="true" data-test-id={testId}>
      <Skeleton lines={3} />
    </div>
  );
}

export function LoadFailedBody({ labels, onRetry, testId }: { labels: WatermarkSettingsLabels; onRetry: () => void; testId: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-caption text-ink-soft" data-test-id={`${testId}-load-failed`}>
      <span>{labels.loadFailed}</span>
      <Button variant="ghost" size="sm" onClick={onRetry} testId={`${testId}-retry`}>
        {labels.retry}
      </Button>
    </div>
  );
}
