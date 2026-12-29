"use client";

import { useId, useRef, useState, type DragEvent, type KeyboardEvent, type RefObject } from "react";
import { isActivationKey } from "../primitives/activation-key";
import { Button } from "../primitives/button";
import { Field } from "../primitives/field";
import { InfoTooltip } from "../primitives/info-tooltip";
import { useNativeFilePicker } from "../primitives/use-native-file-picker";
import type { UiLocale } from "../label-locale";
import type { CropOutput } from "../upload/crop-to-blob";
import { ImageCropDialog } from "../upload/image-crop-dialog";
import type { ImageCropLabels } from "../upload/image-crop-labels";
import type { EnterpriseGeneralSettingsLabels } from "./general-settings-surface";

/** Mirrors the backend limit: decoded logo bytes must stay at or below 128 KiB. */
export const ENTERPRISE_LOGO_MAX_BYTES = 128 * 1024;
const ALLOWED_LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/** 「动作：对象」式可访问名;中文文案用全角冒号,其余用 ": "。 */
export function joinAccessibleLabel(action: string, target: string): string {
  return /[\u3400-\u9fff]/.test(`${action}${target}`) ? `${action}：${target}` : `${action}: ${target}`;
}

function readDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("logo-read-failed"));
    reader.readAsDataURL(file);
  });
}

/** 裁剪输出:方形缺省(也可切到原图比例放横版标志),边长 ≤ 512,字节不超过后端上限。 */
export const ENTERPRISE_LOGO_CROP_OUTPUT: CropOutput = { mime: "image/webp", maxBytes: ENTERPRISE_LOGO_MAX_BYTES, maxWidth: 512 };
const LOGO_CROP_ASPECTS = ["1:1", "free"] as const;

export interface EnterpriseGeneralLogoControlProps {
  labels: EnterpriseGeneralSettingsLabels;
  logoDataUrl: string | null;
  /** The host's own logo, previewed while no custom one is stored. */
  defaultLogoSrc: string | null;
  disabled: boolean;
  onChange: (next: string | null) => void;
  /** Reported up so Save can wait for the file to finish being read. */
  onReadPendingChange: (pending: boolean) => void;
  /** 裁剪对话框文案覆盖;缺省取 `IMAGE_CROP_LABEL_CATALOG`(按 `locale`)。 */
  cropLabels?: Partial<ImageCropLabels>;
  locale?: UiLocale;
  /** 字段测试标识;子部件为 `${testId}-tile` / `-preview` / `-input` / `-remove` / `-info` / `-crop`(裁剪对话框)。缺省 `general-logo`。 */
  testId?: string;
}

/**
 * 选图 → 裁剪 → 读成 data URL。读文件是异步的:每次读取都带着发起时的代数,选新文件 / 恢复默认会让代数 +1,
 * 旧代数的结果直接丢弃,避免已被替换或清掉的 Logo 回魂。
 * 从选中文件起到裁剪结果读完都算 pending(Save 等它);取消裁剪即交还。
 */
function useLogoFileReader({ labels, onChange, onReadPendingChange }: Pick<EnterpriseGeneralLogoControlProps, "labels" | "onChange" | "onReadPendingChange">) {
  const [error, setError] = useState<string | null>(null);
  /** 待裁剪的原图;关闭时保留 file,退场动效期间图片不消失。 */
  const [cropping, setCropping] = useState<{ file: File | null; open: boolean }>({ file: null, open: false });
  const closeCrop = () => setCropping((current) => ({ ...current, open: false }));
  const readGeneration = useRef(0);
  /** 打开裁剪时的代数:取消时只在代数未变(没有提交 / 新选择)时交还 pending。 */
  const cropGeneration = useRef(-1);
  function abandonPendingRead(): number {
    readGeneration.current += 1;
    onReadPendingChange(false);
    return readGeneration.current;
  }
  function accept(file: File | null) {
    // 没拿到文件(如拖进来的是文字)不算新选择,不能打断正在进行的读取。
    if (!file) return;
    abandonPendingRead();
    if (!ALLOWED_LOGO_TYPES.has(file.type)) return setError(labels.logoInvalid);
    // 原图大小不设限:裁剪输出按后端上限压缩
    setError(null);
    cropGeneration.current = readGeneration.current;
    onReadPendingChange(true);
    setCropping({ file, open: true });
  }
  /** 取消裁剪(对话框在 onCropped 之后也会调 onClose:那时代数已变,不动 pending)。 */
  function cancelCrop() {
    closeCrop();
    if (cropGeneration.current === readGeneration.current) abandonPendingRead();
  }
  /** 裁剪完成:对话框立即关闭,读取在后台进行,Save 等它读完。 */
  async function commit(blob: Blob) {
    closeCrop();
    const request = abandonPendingRead();
    if (blob.size > ENTERPRISE_LOGO_MAX_BYTES) return setError(labels.logoTooLarge);
    onReadPendingChange(true);
    try {
      const dataUrl = await readDataUrl(blob);
      if (request !== readGeneration.current) return;
      onChange(dataUrl);
      setError(null);
    } catch {
      if (request !== readGeneration.current) return;
      setError(labels.logoInvalid);
    } finally {
      // 只有最新一次读取持有 pending 标记;被放弃的那次已经在代数 +1 时交出去了。
      if (request === readGeneration.current) onReadPendingChange(false);
    }
  }
  function reset() {
    setError(null);
    abandonPendingRead();
    onChange(null);
  }
  return { error, cropping, accept, commit, cancelCrop, reset };
}

/** 隐藏的原生文件框 + 打开选择器 + 校验/读取;拖放与选择共用同一条校验路径。 */
function useLogoFilePicker(props: EnterpriseGeneralLogoControlProps) {
  const tileRef = useRef<HTMLDivElement | null>(null);
  const { error, cropping, accept, commit, cancelCrop, reset } = useLogoFileReader(props);
  const native = useNativeFilePicker({
    accept: "image/png,image/jpeg,image/webp",
    disabled: props.disabled,
    // 文件框是 Field label 的 htmlFor 目标、错误 id 也借它生成:留在无障碍树里(tabIndex -1 不进 Tab 序),
    // 不加 aria-hidden,避免「aria-hidden 元素可聚焦」违规。
    ariaHidden: false,
    onPicked: (files) => accept(files[0] ?? null),
  });
  const inputRef = native.inputProps.ref;
  // file input 只在选择变化时触发 change;拿到 File 后立刻清空,
  // 「恢复默认后再选同一个文件」和「被拒后重试」才能生效。
  function clearNativeSelection() {
    if (inputRef.current) inputRef.current.value = "";
  }
  function resetToDefault() {
    clearNativeSelection();
    reset();
    // 「恢复默认」按钮随即卸载,焦点挪到预览块,避免掉回 <body>。
    requestAnimationFrame(() => tileRef.current?.focus());
  }
  return { inputProps: native.inputProps, tileRef, error, cropping, accept, commit, cancelCrop, openPicker: native.open, resetToDefault };
}

interface LogoPreviewTileProps {
  previewSrc: string | null;
  custom: boolean;
  actionLabel: string;
  accessibleLabel: string;
  describedBy?: string;
  disabled: boolean;
  onOpen: () => void;
  onFile: (file: File | null) => void;
  tileRef: RefObject<HTMLDivElement | null>;
  testId: string;
}

/** 预览块:点击 / Enter / Space 打开选择器,支持拖放,悬停显示「上传 / 更换」。 */
function LogoPreviewTile({ previewSrc, custom, actionLabel, accessibleLabel, describedBy, disabled, onOpen, onFile, tileRef, testId }: LogoPreviewTileProps) {
  const [dragging, setDragging] = useState(false);
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!isActivationKey(event.key)) return;
    event.preventDefault();
    onOpen();
  }
  // 禁用时不 preventDefault:浏览器保持「不可放置」,drop 也不会触发。
  function onDragOver(event: DragEvent<HTMLDivElement>) {
    if (disabled) return;
    event.preventDefault();
    setDragging(true);
  }
  // 拖过子元素(预览图、遮罩)也会触发 dragleave;仍在块内就忽略,避免边框闪烁。
  function onDragLeave(event: DragEvent<HTMLDivElement>) {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setDragging(false);
  }
  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (!disabled) onFile(event.dataTransfer?.files?.[0] ?? null);
  }
  const border = dragging ? "border-ink/40" : "border-hairline";
  const state = disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-ink/25";
  return (
    <div
      ref={tileRef}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={accessibleLabel}
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onOpen}
      onKeyDown={onKeyDown}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`group relative flex h-18 w-50 max-w-full shrink-0 items-center justify-center overflow-hidden rounded-md border bg-paper-deep p-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45 ${border} ${state}`}
      data-test-id={`${testId}-tile`}
      data-dragging={dragging ? "true" : undefined}
    >
      {previewSrc ? (
        <img
          src={previewSrc}
          alt=""
          aria-hidden="true"
          className="max-h-full max-w-full object-contain"
          data-test-id={`${testId}-preview`}
          data-logo-source={custom ? "custom" : "default"}
        />
      ) : null}
      {disabled ? null : (
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center bg-black/55 text-caption font-medium text-white opacity-0 transition-opacity group-hover:opacity-100"
        >
          {actionLabel}
        </span>
      )}
    </div>
  );
}

/** 仅在使用自定义 Logo 时出现的「恢复默认」;上传 / 更换直接点击或拖放到预览块。 */
function LogoResetButton({
  label,
  "aria-label": ariaLabel,
  disabled,
  onReset,
  testId,
}: {
  label: string;
  "aria-label": string;
  disabled: boolean;
  onReset: () => void;
  testId: string;
}) {
  return (
    <Button variant="ghost" size="sm" disabled={disabled} onClick={onReset} aria-label={ariaLabel} testId={testId}>
      {label}
    </Button>
  );
}

/** 预览块上的操作文案(有自定义 = 更换,否则 = 上传)与「恢复默认」的读屏文案;缺省回退到上传 / 移除文案。 */
function logoActionLabels(labels: EnterpriseGeneralSettingsLabels, custom: boolean): { uploadLabel: string; resetLabel: string } {
  const uploadLabel = custom ? labels.logoReplace ?? labels.logoUpload : labels.logoUploadAction ?? labels.logoUpload;
  return { uploadLabel, resetLabel: labels.resetToDefault ?? labels.logoRemove };
}

/**
 * Logo 控件:固定高度的预览块(点击 / 回车 / 拖放即选图,先裁剪再写入,悬停显示操作)+(仅自定义时)「恢复默认」。
 * 原生文件框隐藏,格式说明放在标签旁的提示气泡里。
 */
export function EnterpriseGeneralLogoControl(props: EnterpriseGeneralLogoControlProps) {
  const { labels, logoDataUrl, defaultLogoSrc, disabled, testId = "general-logo" } = props;
  const picker = useLogoFilePicker(props);
  // Field 以 htmlFor 生成错误节点 id(`${htmlFor}-error`),这里借文件框的 id 把错误挂到预览块上。
  const inputId = useId();
  const errorId = picker.error ? `${inputId}-error` : undefined;
  const hintId = `${inputId}-hint`;
  // 预览始终是当前生效的 Logo:有自定义就显示自定义,否则显示宿主默认。
  const custom = logoDataUrl ? logoDataUrl : null;
  const { uploadLabel, resetLabel } = logoActionLabels(labels, Boolean(custom));
  const info = <InfoTooltip label={labels.logo} descriptionId={hintId} align="start" testId={`${testId}-info`}>{labels.logoHint}</InfoTooltip>;
  return (
    <Field label={labels.logo} info={info} error={picker.error} htmlFor={inputId} testId={testId}>
      <div className="flex flex-wrap items-center gap-3">
        <LogoPreviewTile
          previewSrc={custom ?? defaultLogoSrc}
          custom={Boolean(custom)}
          actionLabel={uploadLabel}
          accessibleLabel={joinAccessibleLabel(labels.logo, uploadLabel)}
          describedBy={errorId ? `${hintId} ${errorId}` : hintId}
          disabled={disabled}
          onOpen={picker.openPicker}
          onFile={picker.accept}
          tileRef={picker.tileRef}
          testId={testId}
        />
        <input
          {...picker.inputProps}
          id={inputId}
          aria-label={labels.logoUpload}
          data-test-id={`${testId}-input`}
        />
        {custom ? (
          <LogoResetButton
            label={labels.logoRemove}
            aria-label={joinAccessibleLabel(resetLabel, "Logo")}
            disabled={disabled}
            onReset={picker.resetToDefault}
            testId={`${testId}-remove`}
          />
        ) : null}
      </div>
      <ImageCropDialog
        open={picker.cropping.open}
        image={picker.cropping.file}
        aspect={LOGO_CROP_ASPECTS}
        output={ENTERPRISE_LOGO_CROP_OUTPUT}
        onCropped={(blob) => void picker.commit(blob)}
        onClose={picker.cancelCrop}
        labels={props.cropLabels}
        locale={props.locale}
        testId={`${testId}-crop`}
      />
    </Field>
  );
}
