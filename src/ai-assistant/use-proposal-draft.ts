"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

import type { AiAssistantLabels } from "./ai-labels";
import { cellPath, changedPaths, dropIssuesAt, matchIssues, mergeIssues, missingIssues, payloadOf, restoreRowPaths, withCell, type ExcludedRows } from "./ai-model";
import { editedKeys, isReloadField, newDraft, onSource, shownValues, tableEdits, withChecked, withEdit, withSelectedRows, type Draft } from "./draft-model";
import type { AiApplyResult, AiCellValue, AiIssue, AiProposal, AiProposalActions, AiTarget, AiValue, AiValues } from "./types";

/** 停止输入多久后请宿主检查一次(ms)。 */
export const CHECK_DELAY_MS = 600;

type Busy = "apply" | "dismiss" | null;
/** 本次操作的结果:宿主刷新 `proposal` 之前先按它显示。 */
type Outcome = { state: "applied"; target?: AiTarget } | { state: "dismissed" };

/** 有字段的值被更新:`updated` 为字段名;`review` = 确认时才发现,尚未写入,请本人核对。 */
interface UpdateNotice {
  updated: readonly string[];
  review: boolean;
}

/** 整页保存的未提交修改(登记内容 id → 修改):换看另一封邮件再回来不丢。卡片单独使用时没有。 */
export const DraftStoreContext = createContext<Map<string, Draft> | null>(null);

const NO_ISSUES: readonly AiIssue[] = [];

export interface ProposalDraft {
  state: AiProposal["state"];
  target: AiTarget | undefined;
  fields: AiProposal["fields"];
  values: AiValues;
  excluded: ExcludedRows;
  /** 各字段没有本人修改时的值。 */
  originals: AiValues;
  changed: ReadonlySet<string>;
  issues: readonly AiIssue[];
  errorCount: number;
  busy: Busy;
  failure: string | null;
  notice: UpdateNotice | null;
  setValue: (key: string, value: AiValue) => void;
  setCell: (key: string, row: number, column: string, value: AiCellValue) => void;
  setSelectedRows: (key: string, rows: readonly number[]) => void;
  apply: () => Promise<void>;
  dismiss: () => Promise<void>;
}

type Refusal = Extract<AiApplyResult, { ok: false }>;
type Checker = AiProposalActions["onCheck"];

interface Checked {
  issues: readonly AiIssue[];
  /** 画面上的值因这次检查变了的字段。 */
  updated: readonly string[];
  /** 有保留下来的内容须请本人核对。 */
  review: boolean;
}

interface CheckInput {
  id: string;
  onCheck: Checker;
  /** 当前底稿(总是最新一份,不等重渲染)。 */
  latest: { readonly current: Draft };
  fields: AiProposal["fields"];
  put: (draft: Draft) => void;
}

/** 宿主检查:停止输入后(或立即)跑一次;`flush` 立即跑完还没跑的那次。后发的作废先发的。 */
function useCheck({ id, onCheck, latest, fields, put }: CheckInput) {
  const [result, setResult] = useState<{ issues: readonly AiIssue[]; fields?: AiProposal["fields"] } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef<AbortController | null>(null);
  const stale = useRef(false);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    request.current?.abort();
  };
  useEffect(() => cancel, []);

  const run = async (): Promise<Checked> => {
    cancel();
    if (!onCheck) return { issues: [], updated: [], review: false };
    const controller = new AbortController();
    request.current = controller;
    stale.current = true;
    const draft = latest.current;
    const values = shownValues(draft);
    const seen = result?.fields ?? fields;
    const answer = await onCheck(id, payloadOf(values, draft.excluded), editedKeys(draft), controller.signal, tableEdits(seen, draft));
    const issues = restoreRowPaths(answer.issues, values, draft.excluded);
    const accepted = withChecked(seen, draft, answer);
    const checked = { issues, updated: accepted.updated.map((field) => field.label), review: accepted.review };
    if (controller.signal.aborted) return checked;
    stale.current = false;
    if (accepted.draft !== draft) put(accepted.draft);
    setResult((current) => ({ issues, fields: answer.fields ?? current?.fields }));
    return checked;
  };
  const schedule = (delay: number, done: (checked: Checked) => void) => {
    if (!onCheck) return;
    cancel();
    stale.current = true;
    // 后台检查失败不打扰:确认前还会再查一次,那时才报。被后一次检查或修改作废的不通知。
    const start = () => {
      const pending = run();
      const own = request.current;
      void pending.then((checked) => own?.signal.aborted || done(checked)).catch(() => undefined);
    };
    if (delay === 0) start();
    else timer.current = setTimeout(start, delay);
  };
  return { result, setResult, schedule, cancel, run, isStale: () => stale.current, flush: async () => (stale.current ? run() : null) };
}

/** 同一时刻只有一个写入 / 忽略,重复点击不再发;抛错只给通用提示,不露技术信息。 */
function useAction(failedText: string) {
  const [busy, setBusy] = useState<Busy>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const inFlight = useRef(false);
  const act = async (kind: Exclude<Busy, null>, work: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    setFailure(null);
    try {
      await work();
    } catch {
      setFailure(failedText);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };
  return { busy, failure, setFailure, inFlight, act };
}

interface IssueInput {
  proposal: AiProposal;
  fields: AiProposal["fields"];
  values: AiValues;
  excluded: ExcludedRows;
  server: readonly AiIssue[];
  labels: AiAssistantLabels;
}

/** 屏幕上的全部问题:宿主检查 + 本地缺项 + 候选未选。 */
function useIssues({ proposal, fields, values, excluded, server, labels }: IssueInput): readonly AiIssue[] {
  return useMemo(() => {
    const missing = missingIssues(fields, values, excluded, labels);
    const known = new Set(missing.map((issue) => issue.field));
    const unmatched = matchIssues(proposal.matches ?? [], values, labels).filter((issue) => !known.has(issue.field));
    return mergeIssues(server, [...missing, ...unmatched], excluded);
  }, [fields, values, excluded, labels, proposal.matches, server]);
}

/** 宿主给的状态优先;它还是「待处理」时按本次操作的结果显示。 */
function currentState(proposal: AiProposal, outcome: Outcome | null): Pick<ProposalDraft, "state" | "target"> {
  if (proposal.state !== "pending" || !outcome) return { state: proposal.state, target: proposal.target };
  return { state: outcome.state, target: outcome.state === "applied" ? (outcome.target ?? proposal.target) : undefined };
}

/** 底稿与它的最新值:检查与写入跨过等待后读 `latest`,不读渲染时的旧值。 */
function useStoredDraft({ id, values, fields }: AiProposal) {
  const store = useContext(DraftStoreContext);
  const [stored, setDraft] = useState<Draft>(() => store?.get(id) ?? newDraft(values));
  const draft = useMemo(() => onSource(fields, stored, values), [fields, stored, values]);
  const latest = useRef(draft);
  latest.current = draft;
  const put = (next: Draft) => {
    latest.current = next;
    setDraft(next);
    store?.set(id, next);
  };
  return { draft, latest, put, restored: store?.has(id) ?? false, discard: () => store?.delete(id) };
}

/**
 * 一张卡片的编辑过程(底稿规则见 draft-model.ts),问题 = 宿主检查 + 本地缺项。
 * 宿主刷新 `proposal` 时没改过的跟着更新,旧的检查结果作废,留有本人修改的重新检查。
 */
export function useProposalDraft(proposal: AiProposal, actions: AiProposalActions, labels: AiAssistantLabels): ProposalDraft {
  const { draft, latest, put, restored, discard } = useStoredDraft(proposal);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [notice, setNotice] = useState<UpdateNotice | null>(null);
  const { busy, failure, setFailure, inFlight, act } = useAction(labels.applyFailed);

  const values = useMemo<AiValues>(() => shownValues(draft), [draft]);
  const check = useCheck({ id: proposal.id, onCheck: actions.onCheck, latest, fields: proposal.fields, put });
  const fields = check.result?.fields ?? proposal.fields;
  const serverIssues = check.result?.issues ?? proposal.issues ?? NO_ISSUES;
  const issues = useIssues({ proposal, fields, values, excluded: draft.excluded, server: serverIssues, labels });

  const noteUpdated = ({ updated, review }: Checked) => {
    if (updated.length > 0 || review) setNotice({ updated, review });
  };
  // 恢复的修改还没有对应的检查结果:补查一次。
  const mounted = useRef<string | null>(null);
  const data = useMemo(() => JSON.stringify([proposal.values, proposal.fields, proposal.issues]), [proposal.values, proposal.fields, proposal.issues]);
  useEffect(() => {
    const refreshed = mounted.current !== null && mounted.current !== data;
    const first = mounted.current === null;
    mounted.current = data;
    if (refreshed) {
      check.cancel();
      check.setResult(null);
    }
    if ((refreshed && editedKeys(latest.current).length > 0) || (first && restored)) check.schedule(refreshed ? 0 : CHECK_DELAY_MS, noteUpdated);
    // 只看宿主给的内容,不看引用。
  }, [data]);

  /** 提交进行中不接受修改:写入的必须是屏幕上看到的内容。 */
  const change = (next: Draft, key: string, touched: readonly string[]) => {
    if (inFlight.current) return;
    put(next);
    setFailure(null);
    setNotice(null);
    // 没有宿主检查时,旧的服务端问题无从复核:一改就全部放下,由下次写入给结论。
    check.setResult({ issues: actions.onCheck ? dropIssuesAt(serverIssues, touched) : [], fields: check.result?.fields });
    check.schedule(isReloadField(fields, key) ? 0 : CHECK_DELAY_MS, noteUpdated);
  };

  const settle = (next: Outcome) => {
    check.cancel();
    discard();
    setOutcome(next);
  };
  const refused = async ({ changed, message, issues: found }: Refusal, atRows: (issues: readonly AiIssue[]) => readonly AiIssue[]) => {
    if (changed) return setNotice({ updated: (await check.run()).updated, review: true });
    if (found) check.setResult({ issues: atRows(found), fields: check.result?.fields });
    if (message || !found?.length) setFailure(message ?? labels.applyFailed);
  };
  const apply = () =>
    act("apply", async () => {
      setNotice(null);
      const seen = await check.flush();
      // 检查换了值:这些值本人还没看过,这次不写入。
      if (seen && (seen.updated.length > 0 || seen.review)) return setNotice({ updated: seen.updated, review: true });
      if (seen?.issues.some((issue) => issue.level === "error")) return;
      // 检查途中宿主刷新了内容:同样先核对。
      if (check.isStale()) return setNotice({ updated: [], review: true });
      const current = latest.current;
      const sent = shownValues(current);
      const result = await actions.onApply(proposal.id, payloadOf(sent, current.excluded), editedKeys(current), tableEdits(fields, current));
      if (result.ok) settle({ state: "applied", target: result.target });
      else await refused(result, (issues) => restoreRowPaths(issues, sent, current.excluded));
    });
  const dismiss = () =>
    act("dismiss", async () => {
      await actions.onDismiss(proposal.id);
      settle({ state: "dismissed" });
    });

  return {
    ...currentState(proposal, outcome),
    fields,
    values,
    excluded: draft.excluded,
    originals: draft.base,
    changed: useMemo(() => changedPaths(fields, draft.base, values), [fields, draft.base, values]),
    issues,
    errorCount: issues.filter((issue) => issue.level === "error").length,
    busy,
    failure,
    notice,
    setValue: (key, value) => change(withEdit(fields, latest.current, key, value), key, [key]),
    setCell: (key, row, column, value) => change(withEdit(fields, latest.current, key, withCell(shownValues(latest.current)[key], row, column, value)), key, [key, `${key}.${row}`, cellPath(key, row, column)]),
    setSelectedRows: (key, rows) => change(withSelectedRows(fields, latest.current, key, rows), key, [key]),
    apply,
    dismiss,
  };
}
