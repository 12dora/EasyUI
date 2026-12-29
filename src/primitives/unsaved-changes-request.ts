"use client";

/**
 * 未保存守卫的内部状态:脏来源登记表、待决确认的状态机、`beforeunload` 监听。
 * 只给 `unsaved-changes.tsx` 用,不对外导出。
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { noteLeaveConfirm } from "./leave-confirm-signal";
import type { LeaveTask, UnsavedChangesSaveAction } from "./unsaved-changes-dialog";

/** 一个脏来源登记时带的离开选项(`useUnsavedChanges` 的 `options`,除 `id` 外)。 */
export interface LeaveSourceOptions {
  /** 本页的「保存并离开」:resolve `false` 或抛错 = 失败,留在本页。 */
  save?: LeaveTask;
  /** 第三动作的按钮文案(「发布并离开」);缺省 `labels.saveAndLeave`。 */
  saveLabel?: ReactNode;
  /** 缺省 `true`;`false` 时确认框不给「放弃」(只能提交或留下)。 */
  discard?: boolean;
  /** 本页的确认框标题(「方案尚未发布」);缺省 `labels.title` / `labels.titleWithSave`。 */
  title?: ReactNode;
  /** 本页的确认框说明;缺省 `labels.description`。 */
  description?: ReactNode;
}

/** 登记表:来源 id → 该来源最新的选项(ref,渲染期不写)。 */
export type LeaveSources = Map<string, { readonly current: LeaveSourceOptions }>;

/** 确认框该给的动作与本页文案(`LeaveConfirmRequest` 的 `saveAction` / `discard` / `title` / `description`)。 */
export interface LeaveChoices {
  saveAction?: UnsavedChangesSaveAction;
  discard: boolean;
  title?: ReactNode;
  description?: ReactNode;
}

const NO_CHOICES: LeaveChoices = { discard: true };

/**
 * 此刻确认框该给哪些动作:所有脏来源都登记了 `save` 才有第三动作;任一来源 `discard: false` 就不给丢弃。
 * 按钮文案 / 标题 / 说明:按登记顺序取第一个给了值的来源。
 */
export function leaveChoices(sources: LeaveSources): LeaveChoices {
  const list = [...sources.values()].map((ref) => ref.current);
  const discard = list.every((options) => options.discard !== false);
  const title = list.find((options) => options.title != null)?.title;
  const description = list.find((options) => options.description != null)?.description;
  const copy = { discard, title, description };
  if (list.length === 0 || !list.every((options) => options.save)) return copy;
  const label = list.find((options) => options.saveLabel != null)?.saveLabel;
  return { ...copy, saveAction: { label, run: () => runSaves(sources) } };
}

/** 按登记顺序逐个保存(点击那一刻的登记表);任一失败就停,留在本页。 */
async function runSaves(sources: LeaveSources): Promise<boolean> {
  for (const options of [...sources.values()].map((ref) => ref.current)) {
    if (!options.save) return false;
    if ((await options.save()) === false) return false;
  }
  return true;
}

/**
 * 只要还有脏来源就挂一个 `beforeunload`(关标签页 / 刷新 / 外链跳转的最后一道拦截),
 * 全部干净时摘掉 —— 挂着不摘会让浏览器在没有草稿时也弹原生确认框。
 * 监听器由 Provider 独占安装,所以页面上永远只有一个,不随脏来源数量增长。
 * `releasedRef` 为真(用户刚在确认框里选了离开,随后的整页跳转)时不再弹原生框,免得问两遍。
 */
export function useBeforeUnloadGuard(active: boolean, releasedRef: { readonly current: boolean }): void {
  useEffect(() => {
    if (!active) return;
    const handler = (event: BeforeUnloadEvent) => {
      if (releasedRef.current) return;
      // 现代浏览器认 preventDefault,老浏览器认 returnValue;两个都给才是全覆盖。
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [active, releasedRef]);
}

/**
 * 待决确认的状态机:`confirmLeave` 排队等待者,`stay` / `leave` / `leaveAfter` 结算。
 * 结算一次就作数 —— 对话框在退场动画期间仍然挂在 DOM 上,没有这道闸的话
 * 「先点留下、退场途中再点丢弃」或者对丢弃按钮双击,都会把 onLeaveConfirmed 再打一遍。
 * 等待者为空 == 已经结算过;`leaveAfter` 的任务进行中只认任务自己的结果。
 * `leaveAfter` 一开始就收起确认框(`open` 假、`busy` 真):保存 / 发布若要弹自己的对话框(选项、冲突),
 * 它是屏上唯一的一层,Esc 也归它;这期间 `stay` / `leave` 不结算,等待者等任务的结果。
 * `releasedRef`:最近一次结算是「离开」(下一次 `confirmLeave` 或新登记时复位),供 `beforeunload` 放行。
 */
export function useLeaveRequest(
  sources: LeaveSources,
  releasedRef: { current: boolean },
  onLeaveConfirmed: (() => void) | undefined,
) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // 打开那一刻的动作快照:保存成功后来源注销,退场动画期间按钮与标题不跟着跳。
  const [choices, setChoices] = useState<LeaveChoices>(NO_CHOICES);
  const waitersRef = useRef<Array<(leave: boolean) => void>>([]);
  const runningRef = useRef(false);
  const onLeaveConfirmedRef = useRef(onLeaveConfirmed);

  useEffect(() => {
    onLeaveConfirmedRef.current = onLeaveConfirmed;
  }, [onLeaveConfirmed]);

  // 读 `sources.size` 而不是渲染快照:同一个 tick 里刚登记完就问的调用方拿到的必须是此刻的真相。
  // `leaveAfter` 的任务进行中(确认框已收起,页面可能正开着自己的对话框):新的询问一律 resolve `false`,
  // 不重开确认框 —— 否则锁住的确认框会盖在页面对话框上;也不排队 —— 进行中的那次离开自己负责跳转,
  // 再跟着它一起「离开」会两路导航抢历史(后退守卫补完后退 + 链接跳转)。后退守卫据此回到守卫记录。
  // 每次询问都登记到旁路信号:页签 / 分段切换据此在「留下」时不先画成选中。
  const confirmLeave = useCallback(() => {
    if (runningRef.current) return noteLeaveConfirm(Promise.resolve(false));
    releasedRef.current = false;
    if (sources.size === 0) return noteLeaveConfirm(Promise.resolve(true));
    setChoices(leaveChoices(sources));
    setOpen(true);
    return noteLeaveConfirm(
      new Promise<boolean>((resolve) => {
        waitersRef.current.push(resolve);
      }),
    );
  }, [sources, releasedRef]);

  const settle = useCallback((leave: boolean) => {
    const waiters = waitersRef.current;
    if (waiters.length === 0) return;
    waitersRef.current = [];
    releasedRef.current = leave;
    setOpen(false);
    for (const resolve of waiters) resolve(leave);
    if (leave) onLeaveConfirmedRef.current?.();
  }, [releasedRef]);

  const stay = useCallback(() => {
    if (!runningRef.current) settle(false);
  }, [settle]);
  const leave = useCallback(() => {
    if (!runningRef.current) settle(true);
  }, [settle]);

  const leaveAfter = useCallback(
    async (task: LeaveTask) => {
      if (runningRef.current || waitersRef.current.length === 0) return false;
      runningRef.current = true;
      setBusy(true);
      setOpen(false);
      let ok = false;
      try {
        ok = (await task()) !== false;
      } catch {
        // 失败的提示由任务自己给(toast / 表单错误);守卫只负责把用户留在本页。
        ok = false;
      }
      runningRef.current = false;
      setBusy(false);
      settle(ok);
      return ok;
    },
    [settle],
  );

  // Provider 卸载时把还悬着的确认按「留下」结算(不触发 onLeaveConfirmed):
  // 否则调用方那句 `await confirmLeave()` 会永远挂着,宿主的导航再也走不下去,
  // 而且不会有任何报错提示。
  useEffect(() => {
    const waiters = waitersRef;
    return () => {
      const pending = waiters.current;
      waiters.current = [];
      for (const resolve of pending) resolve(false);
    };
  }, []);

  return { open, busy, choices, confirmLeave, stay, leave, leaveAfter };
}
