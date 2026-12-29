"use client";

/**
 * 「水印」设置卡片 `WatermarkSettingsCard`(入口 `@easy-enterprise/ui/watermark/settings`,依赖 antd)。
 * 宿主在「外观」页经 `EnterpriseAppearanceSettingsSurface` 的 `watermark` 插槽挂上(只给管理员)。
 *
 * - 标题行右侧「还原」(adapter 有 `resolve` 才出现):打开「水印还原」对话框,还原工具按需分包。
 * - 左栏:明水印 / 隐水印开关;明水印开着时出现「显示范围」(全部 / 仅外网)与「样式」组(深浅 / 字号 / 密度);内容勾选与一行自定义文字。
 * - 右栏:预览 = 生产 `EasyWatermark` 只开明水印;预览框让出站点明水印(框内只有草稿的水印),所见即所得。
 *   站点隐水印肉眼不可见,仍盖在预览上。
 * - 编辑只改草稿;有改动时底部库 `SaveBar`(N 项改动 · 放弃 · 保存)整份写回;失败原地提示。
 */
import { useState } from "react";

import type { UiLocale } from "../../label-locale";
import { Button } from "../../primitives/button";
import { FormSection } from "../../primitives/form-grid";
import { useDefaultLabels } from "../../use-default-labels";
import type { WatermarkAdapter } from "../adapter";
import type { WatermarkIdentity } from "../types";
import { WatermarkRestoreDialog } from "./watermark-restore-dialog";
import { useWatermarkSettingsController, type WatermarkSettingsController } from "./watermark-settings-controller";
import { WATERMARK_SETTINGS_LABEL_CATALOG, type WatermarkSettingsLabels } from "./watermark-settings-labels";
import { ContentFields, LoadFailedBody, LoadingBody, SettingsSaveBar, SwitchRow, VisibleScopeField } from "./watermark-settings-parts";
import { WatermarkSettingsPreview } from "./watermark-settings-preview";
import { WatermarkStyleFields } from "./watermark-style-fields";

export interface WatermarkSettingsCardProps {
  /** 水印数据口(`createPlatformWatermarkAdapter` 或宿主自建);卡片用 `loadSettings` / `saveSettings`,有 `resolve` 时出现「还原」。 */
  adapter: WatermarkAdapter;
  /** 预览用的身份(通常是当前管理员);不给时用文案里的示例身份。 */
  previewIdentity?: WatermarkIdentity;
  labels?: Partial<WatermarkSettingsLabels>;
  locale?: UiLocale;
  /**
   * 卡片 `data-test-id`,缺省 `watermark-settings`;部件 `-visible` / `-invisible`(开关)/ `-visible-scope`(显示范围,分段切换)/ `-style`(`-opacity` /
   * `-font-size` / `-density` / `-reset-style`)/ `-include-account` / `-include-employee-tail` / `-include-datetime` /
   * `-custom-text` / `-preview`(`-preview-mark`)/ `-save` / `-discard` / `-error` / `-loading` / `-load-failed` / `-retry` /
   * `-restore`(按钮)/ `-restore-dialog`(`-loading` / `-decoder`)。
   */
  testId?: string;
}

/** 还原口:按 adapter 调用(宿主的 adapter 可以是类实例,方法不能脱离 this)。 */
function restoreResolver(adapter: WatermarkAdapter): WatermarkAdapter["resolve"] {
  const { resolve } = adapter;
  return resolve ? (digits) => resolve.call(adapter, digits) : undefined;
}

function sampleIdentity(labels: WatermarkSettingsLabels): WatermarkIdentity {
  return { name: labels.sampleName, username: labels.sampleAccount, employeeNumber: labels.sampleEmployeeNumber };
}

interface BodyProps {
  labels: WatermarkSettingsLabels;
  controller: WatermarkSettingsController;
  identity: WatermarkIdentity;
  locale?: UiLocale;
  testId: string;
}

function CardContent({ labels, controller, identity, locale, testId }: BodyProps) {
  const { draft } = controller;
  if (controller.loadFailed) return <LoadFailedBody labels={labels} onRetry={() => void controller.reload()} testId={testId} />;
  if (!draft) return <LoadingBody label={labels.loading} testId={`${testId}-loading`} />;
  const disabled = controller.saving;
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-4">
          <SwitchRow label={labels.visible} hint={labels.visibleHint} checked={draft.visibleEnabled} disabled={disabled} testId={`${testId}-visible`} onChange={(next) => controller.edit({ visibleEnabled: next })} />
          {draft.visibleEnabled ? <VisibleScopeField labels={labels} draft={draft} disabled={disabled} onEdit={controller.edit} testId={testId} /> : null}
          {draft.visibleEnabled ? <WatermarkStyleFields labels={labels} draft={draft} disabled={disabled} onEdit={controller.edit} testId={testId} /> : null}
          <SwitchRow label={labels.invisible} hint={labels.invisibleHint} checked={draft.invisibleEnabled} disabled={disabled} testId={`${testId}-invisible`} onChange={(next) => controller.edit({ invisibleEnabled: next })} />
          <ContentFields labels={labels} draft={draft} controller={controller} testId={testId} />
        </div>
        <WatermarkSettingsPreview labels={labels} draft={draft} identity={identity} testId={testId} />
      </div>
      <SettingsSaveBar labels={labels} controller={controller} locale={locale} testId={testId} />
    </>
  );
}

export function WatermarkSettingsCard({ adapter, previewIdentity, labels: labelsProp, locale, testId = "watermark-settings" }: WatermarkSettingsCardProps) {
  const labels = useDefaultLabels(WATERMARK_SETTINGS_LABEL_CATALOG, labelsProp, locale);
  const controller = useWatermarkSettingsController(adapter, labels.saved);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const resolve = restoreResolver(adapter);
  const restoreButton = resolve ? (
    <Button variant="secondary" size="sm" onClick={() => setRestoreOpen(true)} testId={`${testId}-restore`}>
      {labels.restore}
    </Button>
  ) : null;
  return (
    <>
      <FormSection surface="card" title={labels.title} description={labels.description} actions={restoreButton} testId={testId}>
        <CardContent labels={labels} controller={controller} identity={previewIdentity ?? sampleIdentity(labels)} locale={locale} testId={testId} />
      </FormSection>
      {resolve ? (
        <WatermarkRestoreDialog
          open={restoreOpen}
          onClose={() => setRestoreOpen(false)}
          resolve={resolve}
          title={labels.restoreTitle}
          loadingLabel={labels.restoreLoading}
          locale={locale}
          testId={`${testId}-restore-dialog`}
        />
      ) : null}
    </>
  );
}
