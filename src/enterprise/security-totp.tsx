"use client";

import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type Dispatch, type KeyboardEvent, type ReactNode, type SetStateAction } from "react";
import QRCode from "qrcode";
import { toast } from "../toast";
import { errorMessageOf } from "../errors/error-message";
import { Button } from "../primitives/button";
import { Dialog } from "../primitives/dialog";
import { Field, Input } from "../primitives/field";
import { EnterpriseSecurityMethodRow } from "./shared-settings";
import { isUserCancellation } from "./user-cancel";
import type { EnterpriseSecurityAdapter, EnterpriseSecurityOperationsLabels } from "./security-workspace";

/*
 * 安全设置 · 身份验证器(TOTP)一行:状态读取、启用(扫码 + 六位码)、停用(密码 + 六位码)。
 * 由 security-workspace.tsx 的 renderTwoFactor 经按需分包(lazyPart)挂载;本文件不进公共导出,也不得被首屏模块静态引入。
 */

type FeedbackMode = "inline" | "toast";
type Labels = EnterpriseSecurityOperationsLabels;

interface EnableState { open: boolean; busy: boolean; secret: string; uri: string; qr: string; code: string }
interface DisableState { open: boolean; busy: boolean; password: string; code: string }

const CLOSED_ENABLE: EnableState = { open: false, busy: false, secret: "", uri: "", qr: "", code: "" };
const CLOSED_DISABLE: DisableState = { open: false, busy: false, password: "", code: "" };

interface TotpStatus {
  enabled: boolean;
  statusKnown: boolean;
  loading: boolean;
  failed: boolean;
  refresh: () => Promise<void>;
  /** 启用 / 停用成功后直接记下新状态(随后再 refresh 校准)。 */
  markStatus: (enabled: boolean) => void;
}

/** 读取启用状态;toast 模式下失败弹 toast,inline 模式交给行内错误态。 */
function useTotpStatus(adapter: EnterpriseSecurityAdapter, canLoadStatus: boolean, statusFailed: string, toastMode: boolean): TotpStatus {
  const [enabled, setEnabled] = useState(false); const [statusKnown, setStatusKnown] = useState(false); const [loading, setLoading] = useState(canLoadStatus); const [failed, setFailed] = useState(false);
  const refresh = useCallback(async () => {
    if (!canLoadStatus) { setLoading(false); return; }
    setLoading(true); setFailed(false);
    try { setEnabled((await adapter.loadTotpStatus()).enabled); setStatusKnown(true); }
    catch { setFailed(true); if (toastMode) toast.error(statusFailed); }
    finally { setLoading(false); }
  }, [adapter, canLoadStatus, statusFailed, toastMode]);
  useEffect(() => { void refresh(); }, [refresh]);
  const markStatus = useCallback((next: boolean) => { setEnabled(next); setStatusKnown(true); }, []);
  return { enabled, statusKnown, loading, failed, refresh, markStatus };
}

interface TotpFlowDeps { adapter: EnterpriseSecurityAdapter; labels: Labels; status: TotpStatus }

/** 启用流程:取密钥生成二维码 → 输入六位码确认。 */
function useTotpEnable({ adapter, labels, status }: TotpFlowDeps) {
  const [enable, setEnable] = useState<EnableState>(CLOSED_ENABLE);
  // 取消「确认身份」(AbortError)是用户动作:只撤 busy,不弹错误 toast。
  const fail = (cause: unknown) => { if (!isUserCancellation(cause)) toast.error(errorMessageOf(cause, { fallback: labels.authenticatorOperationFailed })); setEnable((state) => ({ ...state, busy: false })); };
  async function begin() {
    setEnable((state) => ({ ...state, busy: true }));
    try {
      const value = await adapter.beginTotp();
      const qr = await QRCode.toDataURL(value.otpauthUri, { errorCorrectionLevel: "M", margin: 2, width: 200 });
      setEnable({ open: true, busy: false, secret: value.secret, uri: value.otpauthUri, qr, code: "" });
    } catch (cause) { fail(cause); }
  }
  async function confirm() {
    const code = digits(enable.code);
    if (code.length !== 6) { toast.warning(labels.missingFields); return; }
    setEnable((state) => ({ ...state, busy: true }));
    try { await adapter.confirmTotp(code); toast.success(labels.enabledSuccess); status.markStatus(true); setEnable(CLOSED_ENABLE); await status.refresh(); }
    catch (cause) { fail(cause); }
  }
  return { enable, setEnable, begin, confirm };
}

/** 停用流程:当前密码 + 六位码。 */
function useTotpDisable({ adapter, labels, status }: TotpFlowDeps) {
  const [disable, setDisable] = useState<DisableState>(CLOSED_DISABLE);
  async function confirmDisable() {
    const code = digits(disable.code);
    if (!disable.password || code.length !== 6) { toast.warning(labels.missingFields); return; }
    setDisable((state) => ({ ...state, busy: true }));
    try { await adapter.disableTotp(disable.password, code); toast.success(labels.disabledSuccess); status.markStatus(false); setDisable(CLOSED_DISABLE); await status.refresh(); }
    catch (cause) { if (!isUserCancellation(cause)) toast.error(errorMessageOf(cause, { fallback: labels.authenticatorOperationFailed })); setDisable((state) => ({ ...state, busy: false })); }
  }
  return { disable, setDisable, confirmDisable };
}

interface DescriptionInput { toastMode: boolean; canLoadStatus: boolean; status: TotpStatus; labels: Labels; testId: string }

function knownTotpDescription(enabled: boolean, labels: Labels, testId: string): ReactNode {
  return enabled
    ? <span data-test-id={`${testId}-enabled-label`}>{labels.enabled}</span>
    : <span data-test-id={`${testId}-disabled-label`}>{labels.authenticatorHint}</span>;
}

/** toast 模式:只有首次没取到才算未知;后续刷新失败保留上次状态。 */
function toastTotpDescription({ status, labels, testId }: DescriptionInput): ReactNode {
  if (status.statusKnown) return knownTotpDescription(status.enabled, labels, testId);
  if (status.loading) return null;
  return <span className="text-ink-faint" data-test-id={`${testId}-status-missing`}>—</span>;
}

/** inline / 缺省模式:加载中留空,失败换成错误态。 */
function inlineTotpDescription({ status, labels, testId }: DescriptionInput): ReactNode {
  if (status.loading) return null;
  if (status.failed) return <span className="text-[rgb(var(--signal-ink))]" data-test-id={`${testId}-status-error`}>{labels.loading}</span>;
  return knownTotpDescription(status.enabled, labels, testId);
}

// Toast mode: only an initial miss is unknown. Refreshes retain the
// last observed status and action while the toast reports a rejected request.
// Default/inline hosts keep their existing loading/error replacement branch.
function totpDescription(input: DescriptionInput): ReactNode {
  return input.toastMode && input.canLoadStatus ? toastTotpDescription(input) : inlineTotpDescription(input);
}

interface PrimaryActionInput {
  enabled: boolean;
  canCreate: boolean;
  canDisable: boolean;
  enableBusy: boolean;
  labels: Labels;
  testId: string;
  onDisable: () => void;
  onEnable: () => void;
}

/** 已知状态下的主操作:已启用 → 停用;未启用 → 启用;无权限则不画。 */
function TotpPrimaryAction({ enabled, canCreate, canDisable, enableBusy, labels, testId, onDisable, onEnable }: PrimaryActionInput) {
  if (enabled) return canDisable ? <Button variant="ghost" testId={`${testId}-disable-btn`} onClick={onDisable}>{labels.disable}</Button> : null;
  return canCreate ? <Button variant="ghost" busy={enableBusy} testId={`${testId}-enable-btn`} onClick={onEnable}>{labels.enable}</Button> : null;
}

interface ActionInput { toastMode: boolean; canLoadStatus: boolean; status: TotpStatus; labels: Labels; primary: ReactNode; testId: string }

function totpAction({ toastMode, canLoadStatus, status, labels, primary, testId }: ActionInput): ReactNode {
  if (toastMode && canLoadStatus) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" testId={`${testId}-status-retry`} busy={status.loading} onClick={() => void status.refresh()}>{labels.retry}</Button>
        {status.statusKnown ? primary : null}
      </div>
    );
  }
  if (status.loading) return <span className="text-caption text-ink-soft">{labels.loading}</span>;
  if (status.failed) return <Button variant="ghost" testId={`${testId}-status-retry`} onClick={() => void status.refresh()}>{labels.retry}</Button>;
  return primary;
}

function TotpEnableDialog({ enable, setEnable, onConfirm, labels, testId }: { enable: EnableState; setEnable: Dispatch<SetStateAction<EnableState>>; onConfirm: () => void; labels: Labels; testId: string }) {
  const close = () => setEnable((state) => ({ ...state, open: false }));
  return <Dialog open={enable.open} onClose={() => enable.busy ? undefined : close()} title={labels.enable} labels={{ close: labels.close }} size="md" footer={<><Button variant="ghost" disabled={enable.busy} onClick={close}>{labels.cancel}</Button><Button variant="primary" busy={enable.busy} onClick={onConfirm} testId={`${testId}-enable-confirm`}>{labels.confirmEnable}</Button></>}><div className="flex flex-col items-center gap-[var(--ui-gap-md,16px)]" data-test-id={`${testId}-enable-dialog`}><p className="text-caption text-ink-soft">{labels.scanQr}</p>{enable.qr ? <img src={enable.qr} alt={labels.qrAlt} width={200} height={200} className="rounded border border-hairline bg-paper p-2" data-test-id={`${testId}-qr`} /> : null}<div className="w-full"><p className="mb-1 text-caption text-ink-faint">{labels.manualEntry}</p><code className="block w-full select-all break-all rounded bg-paper-deep px-3 py-2 font-mono text-caption" data-test-id={`${testId}-secret`}>{enable.secret}</code></div><Field label={labels.currentCode} htmlFor="enable-code" required><TotpCodeInput id="enable-code" value={enable.code} onChange={(code) => setEnable((state) => ({ ...state, code }))} disabled={enable.busy} baseTestId={`${testId}-enable-code`} digitLabel={labels.totpDigit} /></Field></div></Dialog>;
}

function TotpDisableDialog({ disable, setDisable, onConfirm, labels, testId }: { disable: DisableState; setDisable: Dispatch<SetStateAction<DisableState>>; onConfirm: () => void; labels: Labels; testId: string }) {
  const close = () => setDisable((state) => ({ ...state, open: false }));
  return <Dialog open={disable.open} onClose={() => disable.busy ? undefined : close()} title={labels.disable} labels={{ close: labels.close }} size="sm" footer={<><Button variant="ghost" disabled={disable.busy} onClick={close}>{labels.cancel}</Button><Button variant="primary" busy={disable.busy} onClick={onConfirm} testId={`${testId}-disable-confirm`}>{labels.confirmDisable}</Button></>}><div className="flex flex-col gap-[var(--ui-gap-sm,12px)]" data-test-id={`${testId}-disable-dialog`}><Field label={labels.currentPassword} htmlFor="disable-password" required><Input id="disable-password" type="password" value={disable.password} onChange={(event) => setDisable((state) => ({ ...state, password: event.target.value }))} data-test-id={`${testId}-disable-password`} /></Field><Field label={labels.currentCode} htmlFor="disable-code" required><TotpCodeInput id="disable-code" value={disable.code} onChange={(code) => setDisable((state) => ({ ...state, code }))} disabled={disable.busy} baseTestId={`${testId}-disable-code`} digitLabel={labels.totpDigit} /></Field></div></Dialog>;
}

export interface TotpOperationsProps {
  adapter: EnterpriseSecurityAdapter;
  labels: Labels;
  canLoadStatus: boolean;
  canCreate: boolean;
  canDisable: boolean;
  feedbackMode?: FeedbackMode;
  /** 行根节点测试标识;子部件为 `${testId}-<part>`。 */
  testId: string;
}

export function TotpOperations({ adapter, labels, canLoadStatus, canCreate, canDisable, feedbackMode = "inline", testId }: TotpOperationsProps) {
  const toastMode = feedbackMode === "toast";
  const status = useTotpStatus(adapter, canLoadStatus, labels.statusFailed, toastMode);
  const { enable, setEnable, begin, confirm } = useTotpEnable({ adapter, labels, status });
  const { disable, setDisable, confirmDisable } = useTotpDisable({ adapter, labels, status });
  const primary = (
    <TotpPrimaryAction
      enabled={status.enabled}
      canCreate={canCreate}
      canDisable={canDisable}
      enableBusy={enable.busy && !enable.open}
      labels={labels}
      testId={testId}
      onDisable={() => setDisable((state) => ({ ...state, open: true }))}
      onEnable={() => void begin()}
    />
  );
  const description = totpDescription({ toastMode, canLoadStatus, status, labels, testId });
  const action = totpAction({ toastMode, canLoadStatus, status, labels, primary, testId });
  return (
    <EnterpriseSecurityMethodRow testId={testId} title={labels.authenticator} description={description} action={action}>
      <TotpEnableDialog enable={enable} setEnable={setEnable} onConfirm={() => void confirm()} labels={labels} testId={testId} />
      <TotpDisableDialog disable={disable} setDisable={setDisable} onConfirm={() => void confirmDisable()} labels={labels} testId={testId} />
    </EnterpriseSecurityMethodRow>
  );
}

const CODE_LENGTH = 6;
function TotpCodeInput({ id, value, onChange, baseTestId, digitLabel, disabled }: { id: string; value: string; onChange: (value: string) => void; baseTestId: string; digitLabel: (position: number) => string; disabled?: boolean }) { const refs = useRef<Array<HTMLInputElement | null>>([]); const slots = normalizeSlots(value); function focus(index: number) { refs.current[Math.max(0, Math.min(CODE_LENGTH - 1, index))]?.focus(); } function apply(index: number, raw: string) { const incoming = digits(raw).slice(0, CODE_LENGTH - index); const next = slots.map((slot) => slot === " " ? "" : slot); if (!incoming) next[index] = ""; else for (let offset = 0; offset < incoming.length; offset += 1) next[index + offset] = incoming[offset]; onChange(next.map((slot) => slot || " ").join("")); if (incoming) focus(index + incoming.length); } function key(index: number, event: KeyboardEvent<HTMLInputElement>) { if (event.key !== "Backspace" || slots[index] !== " " || index === 0) return; event.preventDefault(); const next = slots.map((slot) => slot === " " ? "" : slot); next[index - 1] = ""; onChange(next.map((slot) => slot || " ").join("")); focus(index - 1); } function paste(index: number, event: ClipboardEvent<HTMLInputElement>) { event.preventDefault(); apply(index, event.clipboardData.getData("text")); } return <div className="grid grid-cols-6 gap-2" data-test-id={baseTestId}>{slots.map((slot, index) => <input key={index} ref={(node) => { refs.current[index] = node; }} id={index === 0 ? id : undefined} type="text" inputMode="numeric" maxLength={CODE_LENGTH} value={slot === " " ? "" : slot} disabled={disabled} aria-label={digitLabel(index + 1)} data-test-id={`${baseTestId}-digit-${index}`} onChange={(event) => apply(index, event.target.value)} onKeyDown={(event) => key(index, event)} onPaste={(event) => paste(index, event)} className="h-11 w-full rounded border border-ink/15 bg-paper-soft text-center font-mono text-section-title focus:border-[rgb(var(--amber))] focus:outline-none disabled:opacity-50" />)}</div>; }
function digits(value: string) { return value.replace(/\D/g, "").slice(0, CODE_LENGTH); }
function normalizeSlots(value: string) { return value.padEnd(CODE_LENGTH, " ").slice(0, CODE_LENGTH).split("").map((character) => /\d/.test(character) ? character : " "); }
