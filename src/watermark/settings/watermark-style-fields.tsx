"use client";

/**
 * 「样式」组(明水印开着才出现):深浅 / 字号 / 密度三条 antd 滑块(`FieldSlider`),范围取 `WATERMARK_VISIBLE_LIMITS`。
 *
 * 密度是间距的反向:界面上向右 = 更密 = `visibleGap` 更小。滑块值是档位(1 = 最稀),两端刻度只标「稀」「密」,
 * 不带数字框;拖动时的提示气泡与读屏文字报实际间距(「间距 120px」)。
 * 深浅 / 字号数字框里输入的小数一律取整后才进草稿(服务端只收整数)。
 */
import { FieldSlider } from "../../antd/field-adapter-slider";
import { Button } from "../../primitives/button";
import { Field } from "../../primitives/field";
import { DEFAULT_WATERMARK_SETTINGS, WATERMARK_VISIBLE_LIMITS, type WatermarkSettings } from "../types";
import type { WatermarkSettingsLabels } from "./watermark-settings-labels";

const GAP = WATERMARK_VISIBLE_LIMITS.gap;

/** 密度档位数(间距每一步一档)。 */
export const DENSITY_LEVELS = Math.round((GAP.max - GAP.min) / GAP.step) + 1;

/** 间距(px)→ 密度档位(1 = 最稀,`DENSITY_LEVELS` = 最密);越界先夹进范围。 */
export function densityFromGap(gap: number): number {
  const clamped = Math.min(GAP.max, Math.max(GAP.min, gap));
  return Math.round((GAP.max - clamped) / GAP.step) + 1;
}

/** 密度档位 → 间距(px)。 */
export function gapFromDensity(level: number): number {
  return GAP.max - (level - 1) * GAP.step;
}

/** 三项样式的缺省值(「恢复默认样式」只改草稿)。 */
export const DEFAULT_VISIBLE_STYLE: Pick<WatermarkSettings, "visibleOpacity" | "visibleFontSize" | "visibleGap"> = {
  visibleOpacity: DEFAULT_WATERMARK_SETTINGS.visibleOpacity,
  visibleFontSize: DEFAULT_WATERMARK_SETTINGS.visibleFontSize,
  visibleGap: DEFAULT_WATERMARK_SETTINGS.visibleGap,
};

function isDefaultStyle(draft: WatermarkSettings): boolean {
  return (
    draft.visibleOpacity === DEFAULT_VISIBLE_STYLE.visibleOpacity &&
    draft.visibleFontSize === DEFAULT_VISIBLE_STYLE.visibleFontSize &&
    draft.visibleGap === DEFAULT_VISIBLE_STYLE.visibleGap
  );
}

export interface WatermarkStyleFieldsProps {
  labels: WatermarkSettingsLabels;
  draft: WatermarkSettings;
  disabled: boolean;
  onEdit: (patch: Partial<WatermarkSettings>) => void;
  testId: string;
}

export function WatermarkStyleFields({ labels, draft, disabled, onEdit, testId }: WatermarkStyleFieldsProps) {
  const { opacity, fontSize } = WATERMARK_VISIBLE_LIMITS;
  return (
    <div className="space-y-2" data-test-id={`${testId}-style`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-body text-ink">{labels.style}</p>
        <Button variant="ghost" size="xs" disabled={disabled || isDefaultStyle(draft)} onClick={() => onEdit(DEFAULT_VISIBLE_STYLE)} testId={`${testId}-reset-style`}>
          {labels.resetStyle}
        </Button>
      </div>
      <Field label={labels.opacity} labelPlacement="start">
        <FieldSlider
          min={opacity.min}
          max={opacity.max}
          step={opacity.step}
          unit="%"
          withInput
          disabled={disabled}
          value={draft.visibleOpacity}
          onChange={(next) => onEdit({ visibleOpacity: next })}
          testId={`${testId}-opacity`}
        />
      </Field>
      <Field label={labels.fontSize} labelPlacement="start">
        <FieldSlider
          min={fontSize.min}
          max={fontSize.max}
          step={fontSize.step}
          unit="px"
          withInput
          disabled={disabled}
          value={draft.visibleFontSize}
          onChange={(next) => onEdit({ visibleFontSize: next })}
          testId={`${testId}-font-size`}
        />
      </Field>
      <Field label={labels.density} labelPlacement="start">
        <FieldSlider
          min={1}
          max={DENSITY_LEVELS}
          step={1}
          marks={{ 1: labels.densitySparse, [DENSITY_LEVELS]: labels.densityDense }}
          formatter={(level) => labels.densityValue.replace("{gap}", String(gapFromDensity(level)))}
          disabled={disabled}
          value={densityFromGap(draft.visibleGap)}
          onChange={(level) => onEdit({ visibleGap: gapFromDensity(level) })}
          testId={`${testId}-density`}
        />
      </Field>
    </div>
  );
}
