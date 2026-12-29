"use client";

/**
 * 未保存改动守卫 —— 把「离开前先问一句」收口成一套与框架无关的原语。
 *
 * 谁脏由组件自己说(`useUnsavedChanges`),问不问、怎么问由 Provider 统一决定。
 * Provider 自己守住四条出口:关页 / 刷新(`beforeunload`)、浏览器 / WebView 后退(`historyGuard`)、
 * 站内链接点击(`linkGuard`,确认后经宿主路由跳转并记导航意图)、以及宿主代码里的跳转 / 关弹窗
 * —— 这一条宿主 `await confirmLeave()`(切换语言、`router.push`、关闭承载表单的弹窗)。
 * 这里没有任何 `next/…` 依赖:路由走 `EasyRouterProvider`(或 `navigate` 属性)。
 *
 * 安全默认:Esc、遮罩、右上角关闭一律等于「留下」。用户想丢掉草稿必须显式点那个红字按钮。
 * 第三动作「保存并离开 / 发布并离开」由页面在登记时给(`useUnsavedChanges(dirty, { save, saveLabel })`),
 * 挂在外壳上的同一个 Provider 在该页脏时显示它;`discard: false` 去掉「放弃」(只能提交或留下);
 * `title` / `description` 换掉该页确认框的标题与说明。点第三动作后确认框随即收起,保存可以弹自己的对话框。
 * 完全自己的界面:`renderConfirm`,用 `request.stay` / `leave` / `leaveAfter` 结算。
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { UiLocale } from "../label-locale";
import { useEasyRouter, type NavigateOptions } from "../router/router";
import { useNavIntentChannel } from "../shell/nav-intent-context";
import { useDefaultLabels } from "../use-default-labels";
import { UnsavedChangesDialog, type LeaveConfirmRequest } from "./unsaved-changes-dialog";
import { abandonGuardEntry, useHistoryLeaveGuard } from "./unsaved-changes-history";
import { UNSAVED_CHANGES_LABEL_CATALOG, type UnsavedChangesLabels } from "./unsaved-changes-labels";
import { useLinkLeaveGuard, type LinkLeaveFilter } from "./unsaved-changes-links";
import {
  useBeforeUnloadGuard,
  useLeaveRequest,
  type LeaveSourceOptions,
  type LeaveSources,
} from "./unsaved-changes-request";

// 默认文案住在纯数据的 `unsaved-changes-labels.ts`(服务端也可 import),这里按原名再导出。
export {
  DEFAULT_UNSAVED_CHANGES_LABELS,
  DEFAULT_UNSAVED_CHANGES_LABELS_ZH,
  UNSAVED_CHANGES_LABEL_CATALOG,
  type UnsavedChangesLabels,
} from "./unsaved-changes-labels";
export {
  UnsavedChangesDialog,
  type LeaveConfirmRequest,
  type LeaveTask,
  type UnsavedChangesDialogProps,
  type UnsavedChangesSaveAction,
} from "./unsaved-changes-dialog";
export type { LinkLeaveFilter } from "./unsaved-changes-links";

/** `useLeaveConfirmation()` 的返回值:宿主包代码跳转 / 关闭按钮时要的两样东西。 */
export interface LeaveConfirmation {
  /** 当前是否存在任何已登记的脏来源。 */
  hasUnsavedChanges: boolean;
  /**
   * 没有脏来源时立即 resolve `true`(不弹窗);否则弹出确认框,
   * 用户选「离开」/ 第三动作成功 resolve `true`,选「留下」/ Esc / 遮罩 / 第三动作失败 resolve `false`。
   * 并发调用共用同一个对话框,一次选择把所有等待者一起 resolve。
   */
  confirmLeave: () => Promise<boolean>;
}

/** Context 值 = 对外的确认能力 + 供 `useUnsavedChanges` 用的登记入口。 */
export interface UnsavedChangesContextValue extends LeaveConfirmation {
  register: (id: string, options: { readonly current: LeaveSourceOptions }) => void;
  unregister: (id: string) => void;
}

export interface UnsavedChangesOptions extends LeaveSourceOptions {
  /** 显式来源 id。不传就用 `useId()`,同一组件的多次挂载互不覆盖。 */
  id?: string;
}

export interface UnsavedChangesProviderProps {
  children: ReactNode;
  /** 已本地化的文案;缺哪项就退回 `locale` 对应的缺省文案。 */
  labels?: Partial<UnsavedChangesLabels>;
  /**
   * 缺省文案的语言(`zh-CN` / `en`)。不给时跟随 `UiLocaleProvider`;两者都没有才以英文为底
   * —— 与 0.7.0 之前一致。
   */
  locale?: UiLocale;
  /** 用户确认离开后触发。注册表**不会**被自动清空 —— 脏来源随页面卸载自然注销。 */
  onLeaveConfirmed?: () => void;
  /**
   * 默认 `true`:有脏来源时拦截浏览器 / WebView 后退(`popstate` + 同址哨兵记录),弹出同一个确认框。
   * 脏时会在历史里多一条同址记录;不需要的宿主(自管路由守卫、无地址栏的内嵌场景)显式 `false`。
   */
  historyGuard?: boolean;
  /**
   * 默认 `true`:有脏来源时拦截站内链接的普通点击(同源、路径或查询串变化;修饰键 / 中键 / `target="_blank"` /
   * `download` / 已被 `preventDefault()` / 只改 `#锚点` 的点击放行),确认离开后记导航意图(`NavIntentProvider`)
   * 并经 `navigate` 跳转。给函数时它再决定「这次算不算离开」(如 `?tab=` 切换不算);`false` 关闭。
   */
  linkGuard?: boolean | LinkLeaveFilter;
  /**
   * 确认离开后的站内跳转。缺省 `EasyRouterProvider` 的 `navigate`(没挂时 `window.location.assign / replace`,整页加载)。
   * 站内链接被拦下时 `href` 是那个链接解析后的绝对地址(同源,浏览器本会打开的地址,含 `basePath` 等前缀),
   * `options` 是它的 `replace` / `scroll`(没给时省略):自己实现时照它选 replace / push、滚不滚。
   */
  navigate?: (href: string, options?: NavigateOptions) => void;
  /**
   * 确认界面的渲染。缺省 `<UnsavedChangesDialog request={request} />`:留下 / 放弃,加上页面登记的第三动作。
   * 要完全自己的界面:用 `request.stay` / `leave` / `leaveAfter` 结算,`request.saveAction` / `discard` 是此刻该给的动作。
   * 浏览器后退、站内链接弹出的也是它。
   */
  renderConfirm?: (request: LeaveConfirmRequest) => ReactNode;
  /** 确认框的 testId;子部件 `-stay` / `-leave` / `-save` / `-description`。 */
  testId?: string;
}

const UnsavedChangesContext = createContext<UnsavedChangesContextValue | null>(null);

function useUnsavedChangesContext(): UnsavedChangesContextValue {
  const value = useContext(UnsavedChangesContext);
  if (!value) {
    throw new Error("useUnsavedChanges / useLeaveConfirmation must be used inside <UnsavedChangesProvider>.");
  }
  return value;
}

function renderDefaultConfirm(request: LeaveConfirmRequest): ReactNode {
  return <UnsavedChangesDialog request={request} />;
}

/** 登记表 + 脏来源计数。注册表存在 state 初始化里而不是 ref:拿到的是同一个稳定实例,又不必在渲染期写 ref。 */
function useLeaveSources(releasedRef: { current: boolean }) {
  const [sources] = useState<LeaveSources>(() => new Map());
  const [dirtyCount, setDirtyCount] = useState(0);
  const register = useCallback(
    (id: string, options: { readonly current: LeaveSourceOptions }) => {
      sources.set(id, options);
      setDirtyCount(sources.size);
      // 新的草稿出现:上一次「已确认离开」作废,`beforeunload` 重新上膛。
      releasedRef.current = false;
    },
    [sources, releasedRef],
  );
  const unregister = useCallback(
    (id: string) => {
      sources.delete(id);
      setDirtyCount(sources.size);
    },
    [sources],
  );
  return { sources, dirtyCount, register, unregister };
}

type LeaveNavigate = (href: string, options?: NavigateOptions) => void;

/**
 * 站内链接确认离开后:放弃后退守卫的清理回退(顺序确定,不与跳转抢历史)、记导航意图、经宿主路由跳转。
 * 跳转交出链接解析后的绝对地址(浏览器本会打开的那个,原样交给宿主路由;没有路由 Provider 时浏览器直接打开它);意图记宿主路由口径的应用内地址(`router.toAppPath`,与链接点击记的口径相同),
 * 卡住兜底用浏览器地址。
 * `options` 是被点链接的 `replace` / `scroll`(没标记时 `undefined`),原样转交。
 */
function useLeaveNavigation(navigate: LeaveNavigate | undefined): (target: URL, options?: NavigateOptions) => void {
  const router = useEasyRouter();
  const channel = useNavIntentChannel();
  const go = navigate ?? router.navigate;
  return useCallback(
    (target: URL, options?: NavigateOptions) => {
      abandonGuardEntry();
      // 意图按宿主路由口径记(外壳拿它与当前路径比较);卡住兜底仍整页打开浏览器地址。
      channel.intent(router.toAppPath(target), target.href);
      go(target.href, options);
    },
    [channel, go, router],
  );
}

export function UnsavedChangesProvider({
  children,
  labels,
  locale,
  onLeaveConfirmed,
  historyGuard = true,
  linkGuard = true,
  navigate,
  renderConfirm = renderDefaultConfirm,
  testId,
}: UnsavedChangesProviderProps) {
  // 历史缺省是英文(其余组件是中文),只在既没给 prop 也没有应用级语言时保留。
  const text = useDefaultLabels(UNSAVED_CHANGES_LABEL_CATALOG, labels, locale, "en");
  const releasedRef = useRef(false);
  const { sources, dirtyCount, register, unregister } = useLeaveSources(releasedRef);
  const { open, busy, choices, confirmLeave, stay, leave, leaveAfter } = useLeaveRequest(sources, releasedRef, onLeaveConfirmed);
  const go = useLeaveNavigation(navigate);
  const dirty = dirtyCount > 0;

  const value = useMemo<UnsavedChangesContextValue>(
    () => ({ hasUnsavedChanges: dirty, confirmLeave, register, unregister }),
    [dirty, confirmLeave, register, unregister],
  );

  useBeforeUnloadGuard(dirty, releasedRef);
  useHistoryLeaveGuard(historyGuard && dirty, confirmLeave);
  useLinkLeaveGuard(linkGuard !== false && dirty, {
    confirmLeave,
    filter: typeof linkGuard === "function" ? linkGuard : undefined,
    go,
  });

  return (
    <UnsavedChangesContext.Provider value={value}>
      {children}
      {renderConfirm({ open, busy, labels: text, testId, stay, leave, leaveAfter, ...choices })}
    </UnsavedChangesContext.Provider>
  );
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** 脏来源登记的共用实现:选项进 ref(每次渲染同步最新的 `save` 闭包),`dirty` 为真时登记。 */
function useSourceRegistration(ctx: UnsavedChangesContextValue | null, dirty: boolean, options?: UnsavedChangesOptions): void {
  const fallbackId = useId();
  const id = options?.id ?? fallbackId;
  const optionsRef = useRef<LeaveSourceOptions>(options ?? {});
  useIsomorphicLayoutEffect(() => {
    optionsRef.current = options ?? {};
  });
  const register = ctx?.register;
  const unregister = ctx?.unregister;
  useEffect(() => {
    if (!dirty || !register || !unregister) return;
    register(id, optionsRef);
    return () => unregister(id);
  }, [dirty, id, register, unregister]);
}

/**
 * 把一个脏来源登记进守卫。`dirty` 为真时登记,转假或组件卸载时注销 ——
 * 表单只管说自己脏没脏,不需要知道谁会来问、怎么问。
 * 页面自己的「保存并离开 / 发布并离开」也在这里给:`{ save, saveLabel }`;`discard: false` 去掉「放弃」;
 * `{ title, description }` 是该页确认框的标题与说明(多个来源时取第一个给了值的)。
 */
export function useUnsavedChanges(dirty: boolean, options?: UnsavedChangesOptions): void {
  useSourceRegistration(useUnsavedChangesContext(), dirty, options);
}

/**
 * 宿主侧的出口:拿到 `confirmLeave` 去包代码里的跳转(切换语言、`router.push`)与弹窗关闭;
 * 站内链接点击 Provider 自己拦(`linkGuard`)。
 * 用法见 `docs/COMPONENTS.md` 的「Unsaved-changes guard」一节。
 */
export function useLeaveConfirmation(): LeaveConfirmation {
  const { hasUnsavedChanges, confirmLeave } = useUnsavedChangesContext();
  return useMemo(() => ({ hasUnsavedChanges, confirmLeave }), [hasUnsavedChanges, confirmLeave]);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function arraysEqual(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, index) => structuralEqual(item, b[index]));
}

function objectsEqual(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  // 并集遍历 + Set:键序不影响结果,缺键读出 `undefined`,于是「缺失」与「显式 undefined」等价
  // —— 表单里 `{ note: undefined }` 和 `{}` 是同一份草稿,不该被当成改动。
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (!structuralEqual(a[key], b[key])) return false;
  }
  return true;
}

/**
 * JSON 安全的深比较:数组按下标、纯对象按键的并集递归,键序无关,
 * 缺失的键与显式 `undefined` 视为相等。
 *
 * 只有数组与**纯对象**走结构比较;`Date`、`Map`、类实例等按引用(`Object.is`)判定 ——
 * 宁可多问一次「要丢弃改动吗」,也不要把两个不同的 `Date` 判成一样而静默吞掉草稿。
 * 需要比较这类值时,先把它们快照成字符串 / 数字。
 */
export function structuralEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return arraysEqual(a, b);
  if (isPlainObject(a) && isPlainObject(b)) return objectsEqual(a, b);
  return false;
}

/**
 * 手动快照式的脏判定:把「进入时的值」与「当前值」交给它,拿回一个布尔量,
 * 通常直接喂给 `useUnsavedChanges`。默认用 `structuralEqual`,也可以传自己的比较器
 * (例如需要忽略某些字段,或值里有 `Date`)。
 */
export function useDirtyState<T>(
  initial: T,
  current: T,
  isEqual: (a: T, b: T) => boolean = structuralEqual,
): boolean {
  return !isEqual(initial, current);
}

/**
 * 宽松版 `useUnsavedChanges`:没有 `<UnsavedChangesProvider>` 时静默不登记,而不是抛错。
 * 给通用表单钩子(如 `useFormGuard`)用 —— 多数宿主没挂 Provider,不能因此让页面崩掉。
 */
export function useOptionalUnsavedChanges(dirty: boolean, options?: UnsavedChangesOptions): void {
  useSourceRegistration(useContext(UnsavedChangesContext), dirty, options);
}
