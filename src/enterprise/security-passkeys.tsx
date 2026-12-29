"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from "react";
import { AnimatePresence, motion } from "motion/react";
import "../motion-abort";
import { MOTION } from "../motion";
import { useMotion } from "../motion-policy";
import { toast } from "../toast";
import { Button } from "../primitives/button";
import { Dialog } from "../primitives/dialog";
import { Field, Input } from "../primitives/field";
import { InlineNotice } from "../primitives/inline-notice";
import { PasskeysFrame, PasskeysRefreshButton } from "./security-part-states";
import { isUserCancellation } from "./user-cancel";
import { isWebAuthnAvailable, isWebAuthnCancelled, parseCreationOptions, serializeCredential } from "./webauthn";
import type { EnterprisePasskeyItem, EnterpriseSecurityAdapter, EnterpriseSecurityOperationsLabels } from "./security-workspace";

/*
 * 安全设置 · 通行密钥(passkey)卡片:列表读取、注册(WebAuthn)、删除。
 * 由 security-workspace.tsx 的 renderTwoFactor 经按需分包(lazyPart)挂载;本文件不进公共导出,也不得被首屏模块静态引入。
 */

type FeedbackMode = "inline" | "toast";
type Labels = EnterpriseSecurityOperationsLabels;

interface AddState { open: boolean; busy: boolean; name: string; notice: string }
const CLOSED_ADD: AddState = { open: false, busy: false, name: "", notice: "" };

interface PasskeyList {
  items: readonly EnterprisePasskeyItem[] | null;
  failed: boolean;
  /** 取数在途(首次加载、重试、刷新)。 */
  loading: boolean;
  refresh: () => Promise<void>;
  /** DELETE 成功后立即本地移除,并让在途 / 陈旧的 GET 不能把这一行带回来。 */
  applyRemoval: (removedId: string) => void;
}

/** 本次加载结果里去掉已删除的行;不再出现在服务端结果里的删除记录随即清掉。 */
function visibleAfterRemovals(loaded: readonly EnterprisePasskeyItem[], removedIds: Set<string>): readonly EnterprisePasskeyItem[] {
  const visible = loaded.filter((item) => !removedIds.has(item.id));
  const loadedIds = new Set(loaded.map((item) => item.id));
  for (const removedId of removedIds) {
    if (!loadedIds.has(removedId)) removedIds.delete(removedId);
  }
  return visible;
}

function usePasskeyList(adapter: EnterpriseSecurityAdapter, loadFailed: string, toastMode: boolean): PasskeyList {
  const [items, setItems] = useState<readonly EnterprisePasskeyItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  // 这一趟取数在途:驱动重试 / 刷新按钮的 busy。
  const [loading, setLoading] = useState(false);
  const loadRequestSequence = useRef(0);
  const removedIds = useRef(new Set<string>());
  const refresh = useCallback(async () => {
    const request = (loadRequestSequence.current += 1);
    if (!adapter.loadPasskeys) {
      setItems([]);
      setFailed(false);
      return;
    }
    setLoading(true);
    try {
      const loaded = await adapter.loadPasskeys();
      if (request !== loadRequestSequence.current) return;
      setItems(visibleAfterRemovals(loaded, removedIds.current));
      setFailed(false);
    } catch {
      if (request !== loadRequestSequence.current) return;
      // Retain the last successful list. An initial miss remains null/unknown.
      setFailed(true);
      if (toastMode) toast.error(loadFailed);
    } finally {
      if (request === loadRequestSequence.current) setLoading(false);
    }
  }, [adapter, loadFailed, toastMode]);
  useEffect(() => { void refresh(); }, [refresh]);
  const applyRemoval = useCallback((removedId: string) => {
    // DELETE is authoritative. Apply it before revalidation so a
    // rejected, overlapping, or replica-stale GET cannot retain the row.
    loadRequestSequence.current += 1;
    // 在途 GET 已作废,它的 finally 不会再复位,这里一并复位。
    setLoading(false);
    removedIds.current.add(removedId);
    setItems((current) => current?.filter((item) => item.id !== removedId) ?? current);
  }, []);
  return { items, failed, loading, refresh, applyRemoval };
}

interface RegistrationApi {
  begin: () => Promise<{ options: unknown; stateToken: string }>;
  complete: (stateToken: string, credential: unknown, name: string) => Promise<void>;
}

/** 可注册时返回绑定在 adapter 上的注册方法;浏览器不支持或宿主没给方法时返回 null。 */
function registrationApi(adapter: EnterpriseSecurityAdapter, supported: boolean): RegistrationApi | null {
  const begin = adapter.beginPasskeyRegistration;
  const complete = adapter.completePasskeyRegistration;
  if (!supported || !begin || !complete) return null;
  return {
    begin: () => begin.call(adapter),
    complete: (stateToken, credential, name) => complete.call(adapter, stateToken, credential, name),
  };
}

/** 一次完整注册:begin → navigator.credentials.create → complete。 */
async function runRegistration(api: RegistrationApi, name: string): Promise<void> {
  const begin = await api.begin();
  const credential = await navigator.credentials.create({ publicKey: parseCreationOptions(begin.options) });
  if (!credential) throw new DOMException("credential creation returned null", "NotAllowedError");
  await api.complete(begin.stateToken, serializeCredential(credential as PublicKeyCredential), name);
}

interface AddDeps { adapter: EnterpriseSecurityAdapter; labels: Labels; toastMode: boolean; supported: boolean; refresh: () => Promise<void> }

function usePasskeyAdd({ adapter, labels, toastMode, supported, refresh }: AddDeps) {
  const [add, setAdd] = useState<AddState>(CLOSED_ADD);
  /** 校验类提示:toast 模式弹 warning,inline 模式写进对话框内的提示。 */
  const warn = (message: string) => {
    if (toastMode) toast.warning(message);
    else setAdd((state) => ({ ...state, notice: message }));
  };
  const fail = (error: unknown) => {
    // 取消「确认身份」(AbortError)是用户动作:只撤 busy,对话框留着可重试 / 关闭,不提示。
    if (isUserCancellation(error)) { setAdd((state) => ({ ...state, busy: false })); return; }
    const message = isWebAuthnCancelled(error) ? labels.cancel : labels.passkeyOperationFailed;
    if (toastMode) { toast.error(message); setAdd((state) => ({ ...state, busy: false })); }
    else setAdd((state) => ({ ...state, busy: false, notice: message }));
  };
  async function register() {
    const name = add.name.trim();
    if (!name) return warn(labels.missingFields);
    const api = registrationApi(adapter, supported);
    if (!api) return warn(labels.passkeyUnsupported);
    setAdd((state) => ({ ...state, busy: true, notice: "" }));
    try {
      await runRegistration(api, name);
      toast.success(labels.passkeyAdded);
      setAdd(CLOSED_ADD);
      await refresh();
    } catch (error) {
      fail(error);
    }
  }
  return { add, setAdd, register };
}

interface RemoveDeps { adapter: EnterpriseSecurityAdapter; labels: Labels; list: PasskeyList }

function usePasskeyRemove({ adapter, labels, list }: RemoveDeps) {
  const [remove, setRemove] = useState<EnterprisePasskeyItem | null>(null);
  const [removing, setRemoving] = useState(false);
  async function removeItem() {
    if (!remove || !adapter.deletePasskey) return;
    setRemoving(true);
    try {
      const removedId = remove.id;
      await adapter.deletePasskey(removedId);
      list.applyRemoval(removedId);
      toast.success(labels.passkeyDeleted);
      setRemove(null);
      await list.refresh();
    } catch (error) {
      if (!isUserCancellation(error)) toast.error(labels.passkeyOperationFailed);
    } finally {
      setRemoving(false);
    }
  }
  return { remove, setRemove, removing, removeItem };
}

/** 列表下方的状态行:inline 失败面板 / toast 首次失败占位 / 加载中 / 空。 */
function PasskeyListStatus({ list, toastMode, labels, testId }: { list: PasskeyList; toastMode: boolean; labels: Labels; testId: string }) {
  const { items, failed } = list;
  if (failed && !toastMode) {
    return (
      <div className="flex items-center gap-2" data-test-id={`${testId}-load-failed`}>
        <p className="text-body text-[rgb(var(--signal-ink))]">{labels.passkeysLoadFailed}</p>
        <Button variant="ghost" busy={list.loading} onClick={() => void list.refresh()} testId={`${testId}-retry`}>{labels.retry}</Button>
      </div>
    );
  }
  if (items === null) {
    return failed
      ? <p className="text-body text-ink-faint" data-test-id={`${testId}-load-missing`}>—</p>
      : <p className="text-body text-ink-soft">{labels.loading}</p>;
  }
  return items.length === 0 ? <p className="py-2.5 text-body text-ink-soft" data-test-id={`${testId}-empty`}>{labels.passkeysEmpty}</p> : null;
}

interface ListBodyProps { list: PasskeyList; toastMode: boolean; canDelete: boolean; labels: Labels; testId: string; onDelete: (item: EnterprisePasskeyItem) => void }

// This owner stays mounted across loading, failure, empty, and list
// states. Toast refresh failures keep known rows; inline hosts retain their
// existing failure panel while row exits now stay inside one owner.
function PasskeyListBody({ list, toastMode, canDelete, labels, testId, onDelete }: ListBodyProps) {
  // 跟随 MotionPolicy(级别 none)与系统减少动态;motion/react 的 useReducedMotion 只读一次系统设置、不认档位。
  const reduceMotion = useMotion("state") === null;
  const inlineFailed = list.failed && !toastMode;
  const visibleItems = inlineFailed ? [] : (list.items ?? []);
  return (
    <div className="mt-3" data-test-id={`${testId}-list-region`}>
      <ul className={list.items === null || inlineFailed ? "" : "divide-y divide-hairline border-t border-hairline"} data-test-id={`${testId}-list`}>
        <AnimatePresence initial={false}>
          {visibleItems.map((item) => (
            <motion.li
              key={item.id}
              layout={!reduceMotion}
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
              transition={reduceMotion ? { duration: 0 } : { duration: MOTION.list.duration, ease: MOTION.list.ease }}
              className="flex items-center justify-between gap-2 py-2.5"
              data-test-id={`${testId}-row-${item.id}`}
            >
              <span className="text-body">{item.name?.trim() || labels.passkeyUnnamed}</span>
              {canDelete ? (
                <Button variant="ghost-danger" size="sm" onClick={() => onDelete(item)} testId={`${testId}-delete-btn-${item.id}`}>
                  {labels.deletePasskey}
                </Button>
              ) : null}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <PasskeyListStatus list={list} toastMode={toastMode} labels={labels} testId={testId} />
    </div>
  );
}

function PasskeyAddDialog({ add, setAdd, onConfirm, toastMode, labels, testId }: { add: AddState; setAdd: Dispatch<SetStateAction<AddState>>; onConfirm: () => void; toastMode: boolean; labels: Labels; testId: string }) {
  const close = () => setAdd(CLOSED_ADD);
  return <Dialog open={add.open} onClose={() => add.busy ? undefined : close()} title={labels.addPasskey} labels={{ close: labels.close }} size="sm" busy={add.busy} footer={<><Button variant="ghost" aria-disabled={add.busy || undefined} onClick={close}>{labels.cancel}</Button><Button variant="primary" busy={add.busy} onClick={onConfirm} testId={`${testId}-add-confirm`}>{labels.confirmAddPasskey}</Button></>}><div className="ui-stack-sm" data-test-id={`${testId}-add-dialog`}><p className="text-caption text-ink-soft">{labels.addPasskeyHint}</p><Field label={labels.passkeyName}><Input value={add.name} onChange={(event) => setAdd((state) => ({ ...state, name: event.target.value }))} placeholder={labels.passkeyNamePlaceholder} data-test-id={`${testId}-name-input`} /></Field>{!toastMode && add.notice ? <InlineNotice tone="error" message={add.notice} testId={`${testId}-add-notice`} /> : null}</div></Dialog>;
}

function PasskeyDeleteDialog({ remove, removing, onCancel, onConfirm, labels, testId }: { remove: EnterprisePasskeyItem | null; removing: boolean; onCancel: () => void; onConfirm: () => void; labels: Labels; testId: string }) {
  return <Dialog open={Boolean(remove)} onClose={() => removing ? undefined : onCancel()} title={labels.deletePasskey} labels={{ close: labels.close }} size="sm" busy={removing} footer={<><Button variant="ghost" aria-disabled={removing || undefined} onClick={onCancel}>{labels.cancel}</Button><Button variant="danger" busy={removing} onClick={onConfirm} testId={`${testId}-delete-confirm`}>{labels.confirmDeletePasskey}</Button></>}><p data-test-id={`${testId}-delete-dialog`}>{remove?.name || labels.passkeyUnnamed}</p></Dialog>;
}

export interface PasskeyOperationsProps {
  adapter: EnterpriseSecurityAdapter;
  labels: Labels;
  canRegister: boolean;
  canDelete: boolean;
  feedbackMode?: FeedbackMode;
  /** 区块根节点测试标识;子部件为 `${testId}-<part>`。 */
  testId: string;
}

const noSubscription = () => () => undefined;
const serverUnavailable = () => false;

/** 浏览器是否支持通行密钥;服务端与水合首帧按不支持算,水合后再取真值(服务端渲染的标记与水合一致)。 */
function useWebAuthnAvailable(): boolean {
  return useSyncExternalStore(noSubscription, isWebAuthnAvailable, serverUnavailable);
}

export function PasskeyOperations({ adapter, labels, canRegister, canDelete, feedbackMode = "inline", testId }: PasskeyOperationsProps) {
  const toastMode = feedbackMode === "toast";
  const list = usePasskeyList(adapter, labels.passkeysLoadFailed, toastMode);
  const supported = useWebAuthnAvailable() && Boolean(adapter.beginPasskeyRegistration && adapter.completePasskeyRegistration);
  const { add, setAdd, register } = usePasskeyAdd({ adapter, labels, toastMode, supported, refresh: list.refresh });
  const { remove, setRemove, removing, removeItem } = usePasskeyRemove({ adapter, labels, list });
  return (
    <PasskeysFrame
      labels={labels}
      testId={testId}
      titleTestId={`${testId}-title`}
      actions={
        <>
          {/* Toast mode: permanent refresh next to add; never show empty-as-success after failure. */}
          {toastMode ? (
            <PasskeysRefreshButton label={labels.retry} busy={list.loading} onClick={() => void list.refresh()} testId={`${testId}-refresh`} />
          ) : null}
          {canRegister ? (
            <Button variant="ghost" disabled={!supported} onClick={() => setAdd({ open: true, busy: false, name: "", notice: "" })} testId={`${testId}-add-btn`}>
              {labels.addPasskey}
            </Button>
          ) : null}
        </>
      }
    >
      <PasskeyListBody list={list} toastMode={toastMode} canDelete={canDelete} labels={labels} testId={testId} onDelete={setRemove} />
      <PasskeyAddDialog add={add} setAdd={setAdd} onConfirm={() => void register()} toastMode={toastMode} labels={labels} testId={testId} />
      <PasskeyDeleteDialog remove={remove} removing={removing} onCancel={() => setRemove(null)} onConfirm={() => void removeItem()} labels={labels} testId={testId} />
    </PasskeysFrame>
  );
}
