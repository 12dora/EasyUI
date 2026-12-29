"use client";

import type { UiLocale } from "../label-locale";
import { useId, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { useDefaultLabels } from "../use-default-labels";
import { DialogFormActions } from "./action-row";
import { CONFIRM_ACTION_LABEL_CATALOG } from "./confirm-action-labels";
import { CONFIRM_IMPACT_PENDING, ConfirmImpactLoadFailure, ConfirmImpactLoading, resolveBlockedReason, type ConfirmImpact, type ConfirmImpactState } from "./confirm-impact";
import { Dialog } from "./dialog";
import { Input } from "./field";
import { FieldControlProvider } from "./field-context";
import { isImeKeyEvent } from "./ime";
import type { ConfirmImpactSectionProps } from "./confirm-impact-section";
import { lazyPart } from "./lazy-part";

// 影响面评估(取数 + 正文)按需加载:只有传了 `load` 的确认框才拉取。
// 加载中停在「评估中」占位,评估状态保持 pending;分包加载失败渲染与取数失败同一的失败提示与重试,
// 确认按钮在两种状态下都被阻断(宁可不能确认,不可盲目确认)。
const ConfirmImpactSection = lazyPart<ConfirmImpactSectionProps<unknown>>(() => import("./confirm-impact-section").then((m) => m.default), {
  fallback: (props) => <ConfirmImpactLoading label={props.labels.loading} testId={props.testId} />,
  failure: (props, retry) => <ConfirmImpactLoadFailure labels={props.labels} onState={props.onState} retry={retry} testId={props.testId} />,
});

/** 与 Dialog.size 同一套尺寸。 */
export { CONFIRM_IMPACT_GROUP_LIMIT, type ConfirmImpact, type ConfirmImpactCount, type ConfirmImpactGroup, type ConfirmImpactLink } from "./confirm-impact";

export type ConfirmActionSize = NonNullable<ComponentProps<typeof Dialog>["size"]>;

export { ConfirmFacts, ConfirmLines, type ConfirmFactsProps, type ConfirmLinesColumn, type ConfirmLinesProps } from "./confirm-preview";

export interface ConfirmActionLabels {
  confirm: string;
  cancel: string;
  close?: string;
  /** 有 `load` 时:评估中的提示与确认按钮阻断原因。 */
  impactLoading: string;
  impactFailed: string;
  impactRetry: string;
  /** 折叠条数「+N」的读屏文案,`{count}` 替换为条数。 */
  impactMore: string;
  /** `preview` 滚动区的读屏名(缺省「确认内容」)。 */
  preview?: string;
  /** `ConfirmLines` 合计行首列(缺省「合计」)。 */
  linesTotal?: string;
}

/** 输入确认:用户必须键入 `expected`(去首尾空格后全等)才放行确认按钮。 */
export interface ConfirmActionText {
  expected: string;
  label: ReactNode;
  placeholder?: string;
  mismatchReason: string;
}

export interface ConfirmActionProps<T = ConfirmImpact> {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /**
   * 结构化摘要(写入外部系统前「要写什么」):放在说明之后、后果之前的独立滚动区(`data-part="confirm-preview"`),
   * 内容多时只滚这一块,说明、后果与按钮始终可见。用 `ConfirmFacts`(要素网格)+ `ConfirmLines`(明细表,含合计行)组装。
   * 给了 `preview` 而没写 `size` 时对话框为 `"lg"`。确认按钮写动作本身(`labels.confirm`,如「写入 ERP」)。
   */
  preview?: ReactNode;
  /** 后果摘要,逐条列出。 */
  consequences?: readonly ReactNode[];
  /** 缺省取 `CONFIRM_ACTION_LABEL_CATALOG`,逐键覆盖(具体动作建议覆盖 `confirm`,如「删除」)。 */
  labels?: Partial<ConfirmActionLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 默认 "danger"。 */
  tone?: "danger" | "primary";
  /** 返回 promise 时确认中保持 busy;resolve 后关闭,reject 后留在原处并交给 onError。 */
  onConfirm: () => void | Promise<unknown>;
  /** onConfirm 失败时的出口(宿主一般传 toastError);不传则经 `reportError`(或微任务 throw)交给全局错误采集,对话框保持打开。 */
  onError?: (error: unknown) => void;
  confirmText?: ConfirmActionText;
  /** 外部阻断原因(如服务端不允许),优先于 confirmText 的不匹配原因。 */
  blockedReason?: string;
  /** 异步影响面:打开时调用(每次打开都重新评估);加载中 / 失败 / impact.blocked 一律阻断确认。 */
  load?: (signal: AbortSignal) => Promise<T>;
  /** 把 load 的结果映射成 ConfirmImpact;不传时 load 须直接返回 ConfirmImpact。 */
  present?: (data: T) => ConfirmImpact;
  /** 默认 true;`false` = 必须确认的提示:无 ×,Esc 与遮罩不关闭,只能点取消 / 确认离开。 */
  dismissible?: boolean;
  /** 与 Dialog.size 同一套("sm" | "md" | "lg" | "xl"),默认 "sm";有 `preview` 时默认 "lg"。 */
  size?: ConfirmActionSize;
  /** 底栏左侧附加内容(如逐条处理的「上一条 / 下一条」),与 FormSlideOver `footerStart` 同位。 */
  footerStart?: ReactNode;
  /**
   * 落在确认正文根节点(`data-part="confirm-action"`);动作行 `${testId}-actions`,确认 / 取消按钮 `-actions-submit` / `-actions-cancel`;摘要区 `-preview`。
   * 影响面:`-impact` / `-impact-loading` / `-impact-error` / `-impact-blocked` / `-impact-counts` /
   * `-impact-count-${id}` / `-impact-group-${id}` / `-impact-group-${id}-more` / `-impact-link-${id}` / `-impact-warning`。
   */
  testId?: string;
  /** 追加到对话框面板(role=dialog)。 */
  className?: string;
  /** 合并到对话框面板 style。 */
  style?: CSSProperties;
}

/** 底栏:有 `start` 时左侧放宿主内容、动作行靠右;没有时保持 `contents`(结构同以前)。 */
function ConfirmFooter({ start, children }: { start?: ReactNode; children: ReactNode }) {
  if (!start) return <div className="contents" data-part="confirm-actions">{children}</div>;
  return (
    <div className="flex w-full flex-wrap items-center gap-2" data-part="confirm-actions">
      <div className="mr-auto min-w-0">{start}</div>
      {children}
    </div>
  );
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";
}

// 每次重新打开都清空已键入的确认文本:上一次的匹配不能延续到下一次危险操作。
function useResettingText(open: boolean) {
  const [text, setText] = useState("");
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) setText("");
  }
  return [text, setText] as const;
}

/**
 * 宿主没传 onError 时不能吞掉失败:异步重新抛出,让全局错误采集(window error / Sentry 等)看得到。
 * 优先 `reportError`(只上报不打断当前调用栈),旧环境退回微任务里 throw。
 */
function resurfaceError(error: unknown) {
  const report = (globalThis as { reportError?: (e: unknown) => void }).reportError;
  if (typeof report === "function") {
    report(error);
    return;
  }
  queueMicrotask(() => {
    throw error;
  });
}

type RunnerOptions = Pick<ConfirmActionProps, "onConfirm" | "onClose" | "onError">;

function useConfirmRunner(props: RunnerOptions) {
  const [busy, setBusy] = useState(false);
  const fail = (error: unknown) => (props.onError ? props.onError(error) : resurfaceError(error));
  const run = () => {
    if (busy) return;
    let result: unknown;
    try {
      result = props.onConfirm();
    } catch (error) {
      fail(error);
      return;
    }
    if (!isPromiseLike(result)) {
      props.onClose();
      return;
    }
    setBusy(true);
    Promise.resolve(result).then(
      () => {
        setBusy(false);
        props.onClose();
      },
      (error: unknown) => {
        setBusy(false);
        fail(error);
      },
    );
  };
  return { busy, run };
}

/** 影响面状态:每次重新打开都回到「评估中」,上一次的评估结果不能放行下一次确认。 */
function useImpactState(open: boolean) {
  const [state, setState] = useState<ConfirmImpactState>(CONFIRM_IMPACT_PENDING);
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    setState(CONFIRM_IMPACT_PENDING);
  }
  return [state, setState] as const;
}

function Consequences({ items }: { items: readonly ReactNode[] }) {
  return (
    <ul className="space-y-1 text-body text-ink" data-part="confirm-consequences">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2" data-part="confirm-consequence">
          <span aria-hidden className="select-none text-ink-faint">
            –
          </span>
          <span className="min-w-0 flex-1">{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** 没写 `size` 时:有摘要 `lg`,否则 `sm`。 */
function confirmSizeOf(size: ConfirmActionSize | undefined, preview: ReactNode): ConfirmActionSize {
  if (size) return size;
  return preview ? "lg" : "sm";
}

/** 摘要滚动区:可聚焦(键盘能滚)、有读屏名;高度封顶,超出只滚这一块。 */
function ConfirmPreview({ label, testId, children }: { label: string | undefined; testId?: string; children: ReactNode }) {
  return (
    <section
      role="region"
      aria-label={label}
      tabIndex={0}
      data-part="confirm-preview"
      data-test-id={testId ? `${testId}-preview` : undefined}
      className="ui-stack max-h-[min(50dvh,28rem)] min-w-0 overflow-y-auto rounded-[var(--radius-control)] border border-hairline p-3 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))]"
    >
      {children}
    </section>
  );
}

interface ConfirmBodyProps extends Pick<ConfirmActionProps, "description" | "consequences" | "confirmText" | "testId"> {
  preview?: ReactNode;
  previewLabel: string | undefined;
  impact?: ReactNode;
  typed: string;
  onTyped: (value: string) => void;
  busy: boolean;
  inputId: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onInputKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

function ConfirmBody({ description, preview, previewLabel, consequences, impact, confirmText, typed, onTyped, busy, inputId, inputRef, onInputKeyDown, testId }: ConfirmBodyProps) {
  return (
    <div className="space-y-3" data-part="confirm-action" data-test-id={testId}>
      {description ? (
        <div className="text-body text-ink-soft" data-part="confirm-description">
          {description}
        </div>
      ) : null}
      {preview ? (
        <ConfirmPreview label={previewLabel} testId={testId}>
          {preview}
        </ConfirmPreview>
      ) : null}
      {consequences && consequences.length > 0 ? <Consequences items={consequences} /> : null}
      {impact}
      {confirmText ? (
        <div className="flex flex-col gap-[var(--ui-field-gap,8px)]" data-part="confirm-text">
          <label htmlFor={inputId} className="text-body text-ink-soft">
            {confirmText.label}
          </label>
          {/* 自带标签的确认输入框:不接管外层 Field 的连线。 */}
          <FieldControlProvider value={null}>
            <Input
              ref={inputRef}
              id={inputId}
              value={typed}
              placeholder={confirmText.placeholder}
              autoComplete="off"
              spellCheck={false}
              readOnly={busy}
              aria-busy={busy || undefined}
              onChange={(event) => onTyped(event.target.value)}
              onKeyDown={onInputKeyDown}
              data-part="confirm-text-input"
            />
          </FieldControlProvider>
        </div>
      ) : null}
    </div>
  );
}

export function ConfirmAction<T = ConfirmImpact>(props: ConfirmActionProps<T>) {
  const { open, onClose, title, description, preview, consequences, tone = "danger", confirmText, testId } = props;
  const size = confirmSizeOf(props.size, preview);
  const labels = useDefaultLabels(CONFIRM_ACTION_LABEL_CATALOG, props.labels, props.locale);
  const [typed, setTyped] = useResettingText(open);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const { busy, run } = useConfirmRunner({ onConfirm: props.onConfirm, onClose, onError: props.onError });
  const matches = !confirmText || typed.trim() === confirmText.expected.trim();
  const [impactState, setImpactState] = useImpactState(open);
  const blockedReason = resolveBlockedReason({
    external: props.blockedReason,
    state: impactState,
    hasLoad: Boolean(props.load),
    loadingLabel: labels.impactLoading,
    failedLabel: labels.impactFailed,
    mismatch: matches ? undefined : confirmText?.mismatchReason,
  });
  const impact = props.load ? (
    <ConfirmImpactSection
      open={open}
      load={props.load}
      present={props.present as ((data: unknown) => ConfirmImpact) | undefined}
      labels={{ loading: labels.impactLoading, failed: labels.impactFailed, retry: labels.impactRetry, more: labels.impactMore }}
      onState={setImpactState}
      testId={testId}
    />
  ) : null;

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" || isImeKeyEvent(event)) return;
    event.preventDefault();
    if (!blockedReason) run();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size={size}
      labels={{ close: labels.close }}
      busy={busy}
      dismissible={props.dismissible}
      initialFocusRef={confirmText ? inputRef : cancelRef}
      className={props.className}
      style={props.style}
      testId={testId ? `${testId}-dialog` : undefined}
      footer={
        <ConfirmFooter start={props.footerStart}>
          <DialogFormActions
            cancelLabel={labels.cancel}
            submitLabel={labels.confirm}
            onCancel={onClose}
            onSubmit={run}
            busy={busy}
            blockedReason={blockedReason}
            submitVariant={tone}
            testId={testId ? `${testId}-actions` : undefined}
            cancelButtonRef={cancelRef}
          />
        </ConfirmFooter>
      }
    >
      <ConfirmBody
        description={description}
        preview={preview}
        previewLabel={labels.preview}
        consequences={consequences}
        impact={impact}
        confirmText={confirmText}
        typed={typed}
        onTyped={setTyped}
        busy={busy}
        inputId={inputId}
        inputRef={inputRef}
        onInputKeyDown={onInputKeyDown}
        testId={testId}
      />
    </Dialog>
  );
}
