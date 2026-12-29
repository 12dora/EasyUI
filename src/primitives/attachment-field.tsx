"use client";

import { useRef, useState, type Ref } from "react";
import { readErrorInfo } from "../errors/error-info";
import type { UiLocale } from "../label-locale";
import { useMotion, type MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { ATTACHMENT_FIELD_LABEL_CATALOG } from "./attachment-field-labels";
import { useNativeFilePicker } from "./use-native-file-picker";
import { Button } from "./button";
import { useRemovalFocus } from "./attachment-field-focus";
import { AttachmentList } from "./attachment-field-parts";
import {
  DEFAULT_ATTACHMENT_MAX_BYTES,
  DEFAULT_ATTACHMENT_MAX_COUNT,
  formatAttachmentSize,
  selectAttachments,
  type AttachmentRejection,
} from "./attachment-field-utils";
import { AttachmentClipIcon } from "./attachment-icons";
import { useAttachmentDrop } from "./use-attachment-drop";
import { useAttachmentPaste } from "./use-attachment-paste";
import { useAttachmentUploads } from "./use-attachment-uploads";
import { partId } from "./test-id";

export { ATTACHMENT_FIELD_LABEL_CATALOG } from "./attachment-field-labels";
export interface AttachmentItem {
  id: string;
  name: string;
  size: number;
  mime: string;
  url?: string;
  /** 已保存、服务端仍在处理(视频转码、转存网盘等):显示「处理中」,不给下载链接。处理完由宿主更新为 false / 省略。 */
  processing?: boolean;
}

export interface AttachmentFieldLabels {
  add: string;
  remove: string;
  /** 取消上传中 / 处理中的文件。 */
  cancel: string;
  retry: string;
  /** 进度未知时的状态文字;有进度时显示百分比。 */
  uploading: string;
  /** 字节已传完、等服务端返回,或已保存的附件仍在服务端处理。 */
  processing: string;
  failed: string;
  tooLarge(maxText: string): string;
  tooMany(max: number): string;
  typeNotAllowed: string;
  /** 选中了 0 字节的文件。 */
  emptyFile: string;
  /** 只读且没有附件时的空值行。 */
  noAttachments: string;
}

/** 进度只读 `ratio`(0–1),`uploadMultipart` / `uploadChunked` 的 `onProgress` 回调参数可直接传入。 */
export interface AttachmentUploadProgress {
  ratio: number;
}

export interface AttachmentUploadContext {
  /** 用户取消、移除、`ownerKey` 切换或卸载时中止;转给 `uploadMultipart({ signal })`。中止后的结果与错误一律丢弃。 */
  signal: AbortSignal;
  /**
   * 上报字节进度;行内显示百分比与进度条。到 1 而 Promise 未落定时显示「处理中」
   * (服务端转码、转存网盘)。宿主在上传后还要轮询处理结果时,先报 `{ ratio: 1 }` 再等。
   */
  onProgress(progress: AttachmentUploadProgress): void;
}

export type AttachmentFieldSize = "md" | "lg";

export interface AttachmentFieldProps {
  items: readonly AttachmentItem[];
  onChange(next: AttachmentItem[]): void;
  /**
   * 宿主发请求,resolve 已保存的附件;多个文件并行上传。`context.signal` / `context.onProgress`
   * 直接转给 `@easy-enterprise/ui/upload` 的 `uploadMultipart` / `uploadChunked`。
   */
  onUpload(file: File, context: AttachmentUploadContext): Promise<AttachmentItem>;
  /** input accept attr; also validated by extension/mime. */
  accept?: string;
  /** Default 20 MB. */
  maxBytes?: number;
  /** Default 10. 已保存 + 上传中 + 失败待重试的行都占名额(失败行可重试回来)。 */
  maxCount?: number;
  /** 只读:列表 + 下载链接,不能增删;没有附件时显示空值行「无附件」。 */
  disabled?: boolean;
  /** 给「添加附件」按钮(字段的控件,`<label htmlFor>` 的目标);只读时给根节点。 */
  id?: string;
  /** `md`(缺省)紧凑的添加钮;`lg` 大号整宽添加钮(手机 / 钉钉 H5)。 */
  size?: AttachmentFieldSize;
  /**
   * 上传失败(`onUpload` reject)时行内显示的原因;返回 undefined / 空串用文案目录的「上传失败」。
   * 缺省按 `readErrorInfo` 取服务端文案(detail / message,框架通用英文与网络错误不算)。
   */
  uploadErrorMessage?(error: unknown): string | undefined;
  /**
   * 进行中的上传数在 0 与 >0 之间切换时回调(卸载时若仍在上传补发 false)。
   * 宿主据此在上传完成前禁用保存/提交,避免迟到的结果漏存。
   */
  onBusyChange?(busy: boolean): void;
  /**
   * 附件归属对象的标识(如记录 id / 日期)。同一实例切换到另一对象时传入新值,
   * 旧对象的在途上传被中止(`signal`),迟到的结果不会挂到新对象上。也可以直接按对象给组件设 `key`。
   */
  ownerKey?: string;
  /**
   * 字段(或其内的添加钮等控件)获得焦点时,Ctrl / ⌘+V 粘贴剪贴板里的文件(如截图),
   * 走与拖拽相同的校验与上传。缺省 true;`paste={false}` 关闭。纯文本粘贴不受影响。
   */
  paste?: boolean;
  /** 缺省取 `ATTACHMENT_FIELD_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<AttachmentFieldLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 进度条过渡与不确定进度的脉动;缺省跟随 `MotionPolicy`,系统减弱动效时静止。 */
  motion?: MotionProp;
  className?: string;
  /**
   * 根 `${testId}`(不给则整组不写 test id)。子部件:`-list`、`-item`(`-item-status` / `-item-remove`)、
   * `-pending`(`-pending-status` / `-pending-progress` / `-pending-cancel` / `-pending-retry` / `-pending-remove`)、
   * `-add`、`-input`、`-error`;只读且无附件时根节点是空值行(`data-empty="true"`)。
   */
  testId?: string;
}

function rejectionText(rejection: AttachmentRejection, labels: AttachmentFieldLabels, maxBytes: number, maxCount: number): string {
  if (rejection === "tooMany") return labels.tooMany(maxCount);
  if (rejection === "tooLarge") return labels.tooLarge(formatAttachmentSize(maxBytes));
  return rejection === "emptyFile" ? labels.emptyFile : labels.typeNotAllowed;
}

/** 缺省失败原因:服务端写给用户的文案;认不出时 undefined(显示「上传失败」)。 */
function defaultUploadErrorMessage(error: unknown): string | undefined {
  return readErrorInfo(error).message ?? undefined;
}

const DROP_OVER_CLASS = "rounded-md outline-2 outline-dashed outline-offset-2 outline-[rgb(var(--amber))]/60 bg-[rgb(var(--amber-soft))]/40";

interface ResolvedLimits {
  accept?: string;
  maxBytes: number;
  maxCount: number;
}

function resolveLimits({ accept, maxBytes, maxCount }: AttachmentFieldProps): ResolvedLimits {
  return { accept, maxBytes: maxBytes ?? DEFAULT_ATTACHMENT_MAX_BYTES, maxCount: maxCount ?? DEFAULT_ATTACHMENT_MAX_COUNT };
}

/** 文案已按目录补齐的 props。 */
type ResolvedProps = Omit<AttachmentFieldProps, "labels"> & { labels: AttachmentFieldLabels };

/** 状态与动作:预检 → 并行上传;错误在下一次操作时清除。 */
function useAttachmentField(props: ResolvedProps) {
  const { items, onChange, onUpload, labels } = props;
  const editable = !props.disabled;
  const limits = resolveLimits(props);
  const motion = useMotion("state", props.motion);
  const [error, setError] = useState<string | null>(null);
  const describe = props.uploadErrorMessage ?? defaultUploadErrorMessage;
  const uploads = useAttachmentUploads({
    items,
    onChange,
    onUpload,
    ownerKey: props.ownerKey,
    onBusyChange: props.onBusyChange,
    describeError: (cause) => describe(cause)?.trim() || null,
  });

  const addFiles = (files: File[]) => {
    if (!files.length) return;
    // 失败行也占名额:它可以重试回来,不占的话重试会突破 maxCount;超出名额时收下前 N 个、其余报错
    const selection = selectAttachments(files, { ...limits, occupied: items.length + uploads.pending.length });
    setError(selection.rejection ? rejectionText(selection.rejection, labels, limits.maxBytes, limits.maxCount) : null);
    uploads.upload(selection.accepted);
  };
  const drop = useAttachmentDrop(editable, addFiles);
  const paste = useAttachmentPaste(editable && props.paste !== false, addFiles);
  const clearThen = <T,>(action: (arg: T) => void) => (arg: T) => {
    setError(null);
    action(arg);
  };
  return {
    editable,
    accept: limits.accept,
    error: editable ? error : null,
    pending: editable ? uploads.pending : [],
    motion,
    drop,
    paste,
    addFiles,
    clearError: () => setError(null),
    removeItem: clearThen(uploads.removeItem),
    dismissPending: clearThen(uploads.dismissPending),
    retryPending: clearThen(uploads.retry),
  };
}

interface AddButtonProps {
  label: string;
  id?: string;
  size?: AttachmentFieldSize;
  accept?: string;
  onOpen(): void;
  onFiles(files: File[]): void;
  buttonRef?: Ref<HTMLButtonElement>;
  testId?: string;
}

function AttachmentAddButton({ label, id, size = "md", accept, onOpen, onFiles, buttonRef, testId }: AddButtonProps) {
  const picker = useNativeFilePicker({ accept, multiple: true, onPicked: onFiles });
  const open = () => {
    onOpen();
    picker.open();
  };
  return (
    <div>
      <Button
        ref={buttonRef}
        id={id}
        type="button"
        variant="outline"
        size={size === "lg" ? "lg" : "sm"}
        className={size === "lg" ? "w-full gap-1.5" : "gap-1.5"}
        onClick={open}
        testId={partId(testId, "add")}
      >
        <AttachmentClipIcon className="shrink-0" />
        {label}
      </Button>
      <input {...picker.inputProps} data-test-id={partId(testId, "input")} />
    </div>
  );
}

/** 只读且没有附件:空值行,不是什么都不画(表单里字段标签下不留空白)。 */
function AttachmentEmpty({ id, text, className, testId }: { id?: string; text: string; className: string; testId?: string }) {
  return (
    <p id={id} className={`text-body text-ink-faint ${className}`.trim()} data-test-id={testId} data-empty="true">
      {text}
    </p>
  );
}

function AttachmentError({ text, testId }: { text: string | null; testId?: string }) {
  if (!text) return null;
  return <p role="alert" className="text-caption text-[rgb(var(--signal-ink))]" data-test-id={partId(testId, "error")}>{text}</p>;
}

/**
 * 附件字段:紧凑文件列表 + 「添加附件」按钮(多选)+ 拖拽 / 粘贴添加。
 * 选择文件时先按 accept / maxBytes / maxCount 预检,合规的文件并行交给宿主 `onUpload`;
 * 行内显示百分比进度(宿主经 `context.onProgress` 上报)、处理中、失败;上传中可取消,失败可重试或移除。
 * 校验错误显示在列表下方,下一次操作时自动清除;上传失败的原因显示在该行(`uploadErrorMessage`)。
 * 一次选的文件超过剩余名额时收下前 N 个、其余报「最多 N 个附件」。只读且无附件时显示空值行「无附件」。
 */
export function AttachmentField(rawProps: AttachmentFieldProps) {
  const labels = useDefaultLabels(ATTACHMENT_FIELD_LABEL_CATALOG, rawProps.labels, rawProps.locale);
  const props: ResolvedProps = { ...rawProps, labels };
  const { items, className = "", testId } = props;
  const field = useAttachmentField(props);
  const addRef = useRef<HTMLButtonElement>(null);
  const removing = useRemovalFocus(addRef);
  if (!field.editable && !items.length) return <AttachmentEmpty id={props.id} text={labels.noAttachments} className={className} testId={testId} />;
  return (
    <div
      id={field.editable ? undefined : props.id}
      className={`flex flex-col gap-1.5 ${field.drop.over ? DROP_OVER_CLASS : ""} ${className}`}
      data-test-id={testId}
      data-drag-over={field.drop.over || undefined}
      {...field.drop.handlers}
      {...field.paste}
    >
      <AttachmentList
        items={items}
        pending={field.pending}
        labels={labels}
        motion={field.motion}
        onRemoveItem={field.editable ? field.removeItem : undefined}
        onRetryPending={field.retryPending}
        onDismissPending={field.dismissPending}
        onRemoving={removing}
        testId={testId}
      />
      {field.editable ? (
        <AttachmentAddButton
          label={labels.add}
          id={props.id}
          size={props.size}
          accept={field.accept}
          onOpen={field.clearError}
          onFiles={field.addFiles}
          buttonRef={addRef}
          testId={testId}
        />
      ) : null}
      <AttachmentError text={field.error} testId={testId} />
    </div>
  );
}
