"use client";

/**
 * 单文件选择字段:值是 `File | null`,接入 `FormField` / `Field`(必填、服务端回填的错误都走表单字段)。
 *
 *   <FormField name="file" label="文件" rules={[{ required: true }]}>
 *     <FieldFilePicker accept=".xlsx" maxBytes={10 * 1024 * 1024} />
 *   </FormField>
 *
 * - 底层是 `useNativeFilePicker`(视觉隐藏但仍在布局里的原生文件框,钉钉 / iOS WebView 也能唤起)+ 库的 `Button`;
 *   选中后显示文件名与大小,按钮改为「重新选择」。`clearable` 时多一个「清除」,清空后值为 `null`。
 * - `accept`(与 `<input accept>` 同语法:`.pdf` / `application/pdf` / `image/*`)与 `maxBytes` 在选择时就校验,
 *   0 字节文件也拒绝:不合规的文件不会写进表单,原值保留。原因经 `FormFieldEntityContext`(form-field-entity.ts)写成**字段的错误**
 *   (红框 + 字段下方错误文字,`aria-describedby` 由 `FormField` 关联,与必填 / 服务端报错同一处);文案按当前语言渲染,
 *   切换语言后随之更新。下一次合规选择即清除(不依赖 `validateTrigger`),`resetFields` / 重新校验也会清掉。
 *   不在 `FormField` 里(裸用)时没有字段可挂,原因就地显示在按钮下方(`role="alert"`),同样在下一次合规选择后清除。
 * - 尺寸:`size` / Field 的 `size`(`ControlSize`;`2xs` 与 `sm` 同按钮)统一映射到全部按钮(选择 / 移除)的 `sm` / `md` / `lg`。
 * - 点「移除」后焦点回到选择按钮。
 * - 禁用:自身 `disabled` 优先,否则跟随 antd `Form disabled`。文案走 `labels` + `locale`(`pick` 即按钮文字)。
 * - 焦点句柄:`form.focusField` / `scrollToField({ focus: true })` 聚焦到选择按钮。
 */

import { useEffect, useId, useRef, useState, type Ref } from "react";

import type { ControlSize } from "../control-size";
import type { UiLocale } from "../label-locale";
import { formatAttachmentSize, selectAttachments, type AttachmentRejection } from "../primitives/attachment-field-utils";
import { Button, type ButtonSize } from "../primitives/button";
import { partId } from "../primitives/test-id";
import { useNativeFilePicker } from "../primitives/use-native-file-picker";
import { useDefaultLabels } from "../use-default-labels";
import { withFormFieldDefaultSpan } from "./form-field-traits";
import { useAntdFieldProps } from "./field-adapters";
import { useFormDisabled } from "./form-disabled";
import { FIELD_FILE_PICKER_LABEL_CATALOG, type FieldFilePickerLabels } from "./field-adapters-check-labels";
import { useFormFieldEntity } from "./form-field-entity";
import { FocusHandleScope, type FieldFocusHandle } from "./field-focus-handle";

export interface FieldFilePickerProps {
  /** 落到选择按钮(`FormField` 注入;点标签聚焦、校验失败滚动定位)。 */
  readonly id?: string;
  readonly "aria-describedby"?: string;
  /** 缺省跟随 Field / `ControlSizeProvider`。 */
  readonly size?: ControlSize;
  /** 已选文件;`FormField` 注入。 */
  readonly value?: File | null;
  /** `FormField` 注入;清除时为 `null`。 */
  readonly onChange?: (file: File | null) => void;
  /** 与 `<input accept>` 同语法;选择时也按它校验。 */
  readonly accept?: string;
  /** 单个文件的字节上限;不给不限制。 */
  readonly maxBytes?: number;
  /** 已选后显示「移除」。缺省 false。 */
  readonly clearable?: boolean;
  readonly disabled?: boolean;
  readonly labels?: Partial<FieldFilePickerLabels>;
  /** 文案语言,缺省跟随 UiLocaleProvider。 */
  readonly locale?: UiLocale;
  readonly className?: string;
  /** 选择按钮为 `data-test-id`;文件框为 `${testId}-input`,文件名 `${testId}-name`,移除 `${testId}-clear`。 */
  readonly testId?: string;
  /** 焦点句柄。 */
  readonly ref?: Ref<FieldFocusHandle>;
}

/** Field 尺寸 → 按钮尺寸(选择与移除按钮共用,缺省 / middle = control)。 */
const BUTTON_SIZE: Record<string, ButtonSize> = { small: "sm", middle: "md", large: "lg" };

/** 字段出错(含拒绝原因)时选择按钮的红框,与 Input 的 aria-invalid 约定一致。 */
const INVALID_BUTTON_CLASS = "aria-[invalid=true]:border-[rgb(var(--signal))]";

/** 选择一个文件:返回合规文件,或第一条拒绝原因。 */
function judge(file: File, accept: string | undefined, maxBytes: number | undefined): File | AttachmentRejection {
  const { accepted, rejection } = selectAttachments([file], { accept, maxBytes: maxBytes ?? Number.POSITIVE_INFINITY, maxCount: 1, occupied: 0 });
  return accepted[0] ?? rejection ?? "typeNotAllowed";
}

/** 拒绝原因 → 文案。 */
function rejectionText(reason: AttachmentRejection, text: FieldFilePickerLabels, maxBytes: number | undefined): string {
  if (reason === "tooLarge") return text.tooLarge(formatAttachmentSize(maxBytes ?? 0));
  if (reason === "emptyFile") return text.emptyFile;
  return text.typeNotAllowed;
}

/**
 * 拒绝原因:有 `FormFieldEntityContext` 时写成字段错误(字符串,错误汇总也按文字列出),否则就地显示。
 * `reason` 存原因而不是文案:语言切换后按当前 labels 重写;字段错误被外部清掉(resetFields / 重新校验)时同步丢弃原因,
 * 不会在之后别的错误出现时把旧原因写回去。
 */
function useFileRejection(text: FieldFilePickerLabels, maxBytes: number | undefined) {
  const entity = useFormFieldEntity();
  const [reason, setReason] = useState<AttachmentRejection | null>(null);
  const written = useRef<string | null>(null);
  const message = reason ? rejectionText(reason, text, maxBytes) : null;
  const first = entity?.errors[0];
  useEffect(() => {
    if (!message || !entity || first === message) return;
    // 字段上还是自己上次写的那条 = 只是语言变了,换成新文案;别的错误占了位置(重新校验)/ 被清空(重置)= 原因作废。
    if (first !== undefined && first === written.current) {
      written.current = message;
      entity.setErrors([message]);
    } else setReason(null);
  }, [message, entity, first]);
  return {
    /** 裸用时就地显示的文案。 */
    localMessage: entity ? null : message,
    reject(next: AttachmentRejection) {
      const nextMessage = rejectionText(next, text, maxBytes);
      written.current = nextMessage;
      setReason(next);
      entity?.setErrors([nextMessage]);
    },
    clear() {
      if (!reason) return;
      written.current = null;
      setReason(null);
      entity?.setErrors([]);
    },
  };
}

/** 原生文件框 + 选择时的校验:合规写进表单(并清掉拒绝原因),不合规保留原值并交给 `onRejected`。 */
function useFilePick({ accept, maxBytes, disabled, onChange, onRejected, onAccepted, onCleared }: {
  accept: string | undefined;
  maxBytes: number | undefined;
  disabled: boolean;
  onChange: ((file: File | null) => void) | undefined;
  onRejected: (reason: AttachmentRejection) => void;
  onAccepted: () => void;
  /** 点「移除」之后(焦点要回到选择按钮)。 */
  onCleared: () => void;
}) {
  const picker = useNativeFilePicker({
    accept,
    disabled,
    onPicked: ([picked]) => {
      if (!picked) return;
      const result = judge(picked, accept, maxBytes);
      if (typeof result === "string") {
        onRejected(result);
        return;
      }
      onAccepted();
      onChange?.(result);
    },
  });
  const clear = () => {
    onChange?.(null);
    onCleared();
  };
  return { picker, clear };
}

/** 选择按钮的尺寸与 aria 属性:裸用时的就地拒绝原因并入 `aria-describedby`,并让按钮 `aria-invalid`。 */
function pickerAria(wired: ReturnType<typeof useAntdFieldProps>, localMessage: string | null, localId: string) {
  const localErrorId = localMessage ? `${localId}-rejection` : undefined;
  return {
    buttonSize: BUTTON_SIZE[wired.size ?? ""] ?? "md",
    localErrorId,
    describedBy: [wired["aria-describedby"], localErrorId].filter(Boolean).join(" ") || undefined,
    invalid: wired["aria-invalid"] ?? (localErrorId ? true : undefined),
  };
}

/** 裸用(不在 FormField 里)时就地显示的拒绝原因。 */
function LocalRejection({ id, message, testId }: { id: string | undefined; message: string | null; testId: string | undefined }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-caption text-signal-ink" data-test-id={partId(testId, "rejection")}>
      {message}
    </p>
  );
}

export const FieldFilePicker = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldFilePicker({ value, onChange, accept, maxBytes, clearable = false, disabled, labels, locale, className = "", testId, ref, ...own }: FieldFilePickerProps) {
  const text = useDefaultLabels(FIELD_FILE_PICKER_LABEL_CATALOG, labels, locale);
  const resolvedDisabled = useFormDisabled(disabled) ?? false;
  const wired = useAntdFieldProps(own);
  const pickButton = useRef<HTMLButtonElement>(null);
  const localId = useId().replace(/[^\w-]/g, "");
  const rejection = useFileRejection(text, maxBytes);
  const { picker, clear } = useFilePick({
    accept,
    maxBytes,
    disabled: resolvedDisabled,
    onChange,
    onRejected: rejection.reject,
    onAccepted: rejection.clear,
    onCleared: () => pickButton.current?.focus(),
  });
  const { buttonSize, localErrorId, describedBy, invalid } = pickerAria(wired, rejection.localMessage, localId);
  return (
    <FocusHandleScope handle={ref}>
      <div className={`relative flex min-w-0 flex-col gap-1 ${className}`.trim()} data-part="file-picker">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            ref={pickButton}
            id={own.id ?? wired.id}
            variant="outline"
            size={buttonSize}
            className={INVALID_BUTTON_CLASS}
            disabled={resolvedDisabled}
            onClick={picker.open}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            aria-required={wired["aria-required"]}
            testId={testId}
          >
            {value ? text.repick : text.pick}
          </Button>
          <SelectedFile file={value} clearable={clearable} disabled={resolvedDisabled} clearLabel={text.clear} size={buttonSize} onClear={clear} testId={testId} />
          {/* 文件框放在按钮之后:焦点句柄取 DOM 里第一个可聚焦项,要落在按钮上。 */}
          <input {...picker.inputProps} data-test-id={partId(testId, "input")} />
        </div>
        <LocalRejection id={localErrorId} message={rejection.localMessage} testId={testId} />
      </div>
    </FocusHandleScope>
  );
}, "full");

/** 已选文件:文件名 + 大小,可选「移除」。 */
function SelectedFile({ file, clearable, disabled, clearLabel, size, onClear, testId }: {
  file: File | null | undefined;
  clearable: boolean;
  disabled: boolean;
  clearLabel: string;
  size: ButtonSize;
  onClear: () => void;
  testId: string | undefined;
}) {
  if (!file) return null;
  return (
    <>
      <span className="min-w-0 truncate text-body text-ink" title={file.name} data-test-id={partId(testId, "name")}>
        {file.name}
        <span className="ml-2 text-caption text-ink-soft">{formatAttachmentSize(file.size)}</span>
      </span>
      {clearable ? (
        <Button variant="ghost" size={size} disabled={disabled} onClick={onClear} testId={partId(testId, "clear")}>
          {clearLabel}
        </Button>
      ) : null}
    </>
  );
}
