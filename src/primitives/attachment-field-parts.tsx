"use client";

import { useLayoutEffect, useRef, type MouseEvent, type Ref } from "react";
import type { MotionSpec } from "../motion-policy";
import { usePublicZone } from "../public-zone/context";
import type { AttachmentFieldLabels, AttachmentItem } from "./attachment-field";
import { AttachmentFileIcon, AttachmentRemoveIcon, AttachmentRetryIcon } from "./attachment-icons";
import { formatAttachmentSize } from "./attachment-field-utils";
import { partId } from "./test-id";

/**
 * 本地待定行;tempId 只在组件内有效。`percent` 为 null 表示进度未知(宿主没报或尚未开始)。
 * `reason` 是失败原因(`uploadErrorMessage` 的结果),null 时显示通用的「上传失败」。
 */
export interface PendingAttachment {
  tempId: string;
  file: File;
  status: "uploading" | "processing" | "failed";
  percent: number | null;
  reason: string | null;
}

const ROW_CLASS = "flex min-h-8 items-center gap-2 rounded-md border border-hairline bg-paper px-2.5 py-1.5";
const ICON_BUTTON_CLASS =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-ink-faint " +
  "hover:bg-ink/[0.04] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "focus-visible:outline-[rgb(var(--amber))]/50";
const NAME_CLASS = "min-w-0 flex-1 truncate text-body text-ink";
const META_CLASS = "shrink-0 text-caption text-ink-faint tabular-nums";
/** 失败原因可能较长(服务端文案):最多占半行,超出截断,全文在 title。 */
const REASON_CLASS = "min-w-0 max-w-1/2 truncate text-caption";

interface IconButtonProps {
  label: string;
  name: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  testId?: string;
  icon: "remove" | "retry";
  ref?: Ref<HTMLButtonElement>;
}

function RowButton({ label, name, onClick, testId, icon, ref }: IconButtonProps) {
  return (
    <button ref={ref} type="button" className={ICON_BUTTON_CLASS} aria-label={`${label} ${name}`} title={label} onClick={onClick} data-test-id={testId}>
      {icon === "retry" ? <AttachmentRetryIcon /> : <AttachmentRemoveIcon />}
    </button>
  );
}

/** 有地址时是下载链接;外网模式(`PublicZoneProvider zone="public"`)只显示文件名。 */
function FileName({ name, url }: { name: string; url?: string }) {
  const downloadHidden = usePublicZone();
  if (!url || downloadHidden) return <span className={NAME_CLASS} title={name}>{name}</span>;
  return (
    <a href={url} download={name} title={name} className={`${NAME_CLASS} hover:underline`}>
      {name}
    </a>
  );
}

interface ItemRowProps {
  item: AttachmentItem;
  labels: AttachmentFieldLabels;
  onRemove?: (event: MouseEvent<HTMLButtonElement>) => void;
  testId?: string;
}

/** 已保存的附件;`processing` 时服务端仍在处理(如转码),不给下载链接。 */
export function AttachmentItemRow({ item, labels, onRemove, testId }: ItemRowProps) {
  const processing = item.processing === true;
  return (
    <li className={ROW_CLASS} data-test-id={testId} data-status={processing ? "processing" : undefined}>
      <AttachmentFileIcon className="shrink-0 text-ink-faint" />
      <FileName name={item.name} url={processing ? undefined : item.url} />
      <span className={META_CLASS} data-test-id={partId(testId, "status")}>
        {processing ? labels.processing : formatAttachmentSize(item.size)}
      </span>
      {onRemove ? <RowButton icon="remove" label={labels.remove} name={item.name} onClick={onRemove} testId={partId(testId, "remove")} /> : null}
    </li>
  );
}

function statusText(pending: PendingAttachment, labels: AttachmentFieldLabels): string {
  if (pending.status === "failed") return pending.reason ?? labels.failed;
  if (pending.status === "processing") return labels.processing;
  return pending.percent === null ? labels.uploading : `${pending.percent}%`;
}

interface ProgressBarProps {
  pending: PendingAttachment;
  label: string;
  motion: MotionSpec | null;
  testId?: string;
}

/** 进度条的读屏名称:状态 + 文件名;百分比已在 `aria-valuenow` 里,不重复。 */
function progressLabel(pending: PendingAttachment, labels: AttachmentFieldLabels): string {
  return `${pending.status === "processing" ? labels.processing : labels.uploading} ${pending.file.name}`;
}

/** 行底细进度条:有百分比时确定进度(scaleX),否则不确定进度(动效关闭时静止的三分之一段)。 */
function ProgressBar({ pending, label, motion, testId }: ProgressBarProps) {
  const determinate = pending.status === "uploading" && pending.percent !== null;
  const transition = motion ? `transform ${motion.duration}s linear` : "none";
  return (
    <span
      className="absolute inset-x-0 bottom-0 h-0.5 bg-ink/10"
      role="progressbar"
      aria-label={label}
      aria-valuemin={determinate ? 0 : undefined}
      aria-valuemax={determinate ? 100 : undefined}
      aria-valuenow={determinate ? (pending.percent ?? 0) : undefined}
      data-test-id={partId(testId, "progress")}
    >
      {determinate ? (
        <span className="block h-full w-full origin-left bg-action" style={{ transform: `scaleX(${(pending.percent ?? 0) / 100})`, transition }} />
      ) : (
        <span className={`block h-full w-1/3 bg-action ${motion ? "animate-pulse" : ""}`} />
      )}
    </span>
  );
}

interface PendingRowProps {
  pending: PendingAttachment;
  labels: AttachmentFieldLabels;
  motion: MotionSpec | null;
  onRetry: () => void;
  onDismiss: (event: MouseEvent<HTMLButtonElement>) => void;
  testId?: string;
}

/**
 * 重试会卸掉「重试」按钮:焦点在它上面时,行回到上传中后移到同一位置的「取消上传」(失败时的「移除」与它是同一个按钮)。
 */
function useRetryFocus(failed: boolean, onRetry: () => void) {
  const dismissRef = useRef<HTMLButtonElement>(null);
  const retried = useRef(false);
  useLayoutEffect(() => {
    if (failed || !retried.current) return;
    retried.current = false;
    dismissRef.current?.focus();
  }, [failed]);
  const retry = (event: MouseEvent<HTMLButtonElement>) => {
    retried.current = event.currentTarget === document.activeElement;
    onRetry();
  };
  return { dismissRef, retry };
}

/** 状态文字:百分比 / 上传中 / 处理中 / 失败原因(有原因时可截断,全文在 title)。 */
function PendingStatus({ pending, labels, tone, testId }: { pending: PendingAttachment; labels: AttachmentFieldLabels; tone: string; testId?: string }) {
  const text = statusText(pending, labels);
  const reason = pending.status === "failed" && pending.reason !== null;
  return (
    <span className={`${reason ? REASON_CLASS : META_CLASS} ${tone}`} title={reason ? text : undefined} data-test-id={testId}>
      {text}
    </span>
  );
}

/** 上传中 / 处理中可取消;失败可重试或移除。 */
export function AttachmentPendingRow({ pending, labels, motion, onRetry, onDismiss, testId }: PendingRowProps) {
  const failed = pending.status === "failed";
  const { name } = pending.file;
  const { dismissRef, retry } = useRetryFocus(failed, onRetry);
  const tone = failed ? "text-[rgb(var(--signal-ink))]" : "text-ink-faint";
  return (
    <li className={`${ROW_CLASS} relative overflow-hidden`} data-test-id={testId} data-status={pending.status} aria-busy={!failed || undefined}>
      <AttachmentFileIcon className={`shrink-0 ${tone}`} />
      <span className={NAME_CLASS} title={name}>{name}</span>
      <PendingStatus pending={pending} labels={labels} tone={tone} testId={partId(testId, "status")} />
      {failed ? <RowButton icon="retry" label={labels.retry} name={name} onClick={retry} testId={partId(testId, "retry")} /> : null}
      <RowButton
        ref={dismissRef}
        icon="remove"
        label={failed ? labels.remove : labels.cancel}
        name={name}
        onClick={onDismiss}
        testId={partId(testId, failed ? "remove" : "cancel")}
      />
      {failed ? null : <ProgressBar pending={pending} label={progressLabel(pending, labels)} motion={motion} testId={testId} />}
    </li>
  );
}

interface ListProps {
  items: readonly AttachmentItem[];
  pending: readonly PendingAttachment[];
  labels: AttachmentFieldLabels;
  motion: MotionSpec | null;
  /** 省略时(只读)不显示移除按钮。 */
  onRemoveItem?: (id: string) => void;
  onRetryPending(tempId: string): void;
  onDismissPending(tempId: string): void;
  /** 点击移除 / 取消时先交出被点的按钮(焦点接管见 `useRemovalFocus`)。 */
  onRemoving?: (trigger: HTMLElement) => void;
  testId?: string;
}

export function AttachmentList({ items, pending, labels, motion, onRemoveItem, onRetryPending, onDismissPending, onRemoving, testId }: ListProps) {
  if (!items.length && !pending.length) return null;
  const removing = (action: () => void) => (event: MouseEvent<HTMLButtonElement>) => {
    onRemoving?.(event.currentTarget);
    action();
  };
  return (
    <ul className="flex flex-col gap-1" data-test-id={partId(testId, "list")}>
      {items.map((item) => (
        <AttachmentItemRow key={item.id} item={item} labels={labels} onRemove={onRemoveItem ? removing(() => onRemoveItem(item.id)) : undefined} testId={partId(testId, "item")} />
      ))}
      {pending.map((row) => (
        <AttachmentPendingRow
          key={row.tempId}
          pending={row}
          labels={labels}
          motion={motion}
          onRetry={() => onRetryPending(row.tempId)}
          onDismiss={removing(() => onDismissPending(row.tempId))}
          testId={partId(testId, "pending")}
        />
      ))}
    </ul>
  );
}
