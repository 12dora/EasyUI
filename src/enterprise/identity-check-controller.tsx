"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  buildIdentityCheckMessage,
  parseSilentIdentityResult,
  readIdentityCheckMessage,
  IDENTITY_CHECK_DISABLED_KIND,
  IDENTITY_CHECK_TIMEOUT_KIND,
  type IdentityCheckOutcome,
} from "./identity-check";

/** 隐藏 iframe 的 data-test-id;宿主不要依赖它,只给测试用。 */
export const IDENTITY_CHECK_FRAME_TEST_ID = "enterprise-identity-check-frame";
/** 复查被中止(宿主卸载 / 关闭复查)时的 kind。 */
export const IDENTITY_CHECK_ABORTED_KIND = "aborted";

export interface EnterpriseOidcSilentCompleteLabels {
  /** 用户直接打开 `/login/oidc-silent`(不在 iframe 里)时的一行说明。 */
  standalone: string;
  /** 返回链接文案;宿主给了 renderBackLink 才渲染。 */
  back?: string;
}

/**
 * 宿主页 `/login/oidc-silent` 的客户端组件:解析 hash → 有父窗口就同源 postMessage → 抹掉 hash。
 *
 * 被直接(顶层)打开时不做任何跳转,只渲染一行说明 + 可选返回链接 —— 否则会和授权端点互相
 * 重定向成死循环。
 */
export function EnterpriseOidcSilentCompleteController({ labels, renderBackLink, testId = "oidc-silent-page" }: { labels: EnterpriseOidcSilentCompleteLabels; renderBackLink?: (label: string) => ReactNode; /** 页面测试标识;说明行为 `${testId}-standalone`。缺省 `oidc-silent-page`。 */ testId?: string }) {
  const [standalone, setStandalone] = useState(false);
  const handled = useRef(false);
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const result = parseSilentIdentityResult(window.location.hash);
    const framed = window.parent !== window;
    if (framed) window.parent.postMessage(buildIdentityCheckMessage(result), window.location.origin);
    // token 绝不能留在地址栏(历史、Referer、崩溃报告都会带走它),所以两种情形都先抹 hash。
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setStandalone(!framed);
  }, []);
  if (!standalone) return <span data-test-id={testId} hidden aria-hidden="true" />;
  return (
    <main className="flex min-h-[40dvh] items-center justify-center px-4 py-16" data-test-id={testId}>
      <div className="w-full max-w-sm text-center">
        <p className="text-body leading-5 text-ink-soft" data-test-id={`${testId}-standalone`}>{labels.standalone}</p>
        {renderBackLink && labels.back ? <div className="mt-4">{renderBackLink(labels.back)}</div> : null}
      </div>
    </main>
  );
}

function appendCheckFrame(src: string): HTMLIFrameElement {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.setAttribute("tabindex", "-1");
  frame.setAttribute("data-test-id", IDENTITY_CHECK_FRAME_TEST_ID);
  // 零尺寸而非 display:none —— 后者在部分浏览器里不保证发起导航。
  frame.style.cssText = "position:absolute;left:-10000px;top:0;width:0;height:0;border:0;";
  frame.src = src;
  document.body.appendChild(frame);
  return frame;
}

/** 在飞的静默复查:登出时要能一次掐光(见 abortEnterpriseIdentityChecks)。 */
const activeIdentityChecks = new Set<() => void>();
/** 登出闩:登出后不再起新的静默复查,直到新会话开始(见 resetEnterpriseIdentityCheckAbort)。 */
let identityChecksAborted = false;
/**
 * hook 最近一次看到的非空账号。放在模块级而不是实例里,且不被空账号覆盖:登出的 revoke 窗口里
 * hook 可能卸载重挂、身份可能短暂为空再回到原账号,这些都不是新会话,闩必须保持。
 */
let lastSessionAccountId: string | null = null;
/** 会话代次:登出时同步递增。复查起跑时记下代次,结论回来时代次已变就按 `aborted` 结算,不交出 token。 */
let sessionGeneration = 0;
const ABORTED_OUTCOME: IdentityCheckOutcome = { outcome: "error", kind: IDENTITY_CHECK_ABORTED_KIND };

/**
 * 中止当前所有在飞的静默复查,并闩住后续的复查。
 *
 * 登出必须先调它:一次在飞的复查会在本地会话被清掉之后回来,把新 token 写回宿主 —— 于是
 * 「刚退出就又登录着」。结论按 `aborted` 结算,iframe 立即摘掉。
 *
 * 光掐在飞的那一次不够:登出还要等 `revoke()`(最多 3 s),这期间任何一个请求 401,宿主的 401 拦截器都
 * 会起一次**新的**复查,它不在刚才遍历过的集合里,照样能在清会话之后写回新 token。所以这把
 * 闩一直保持到新会话开始 —— 也不能指望宿主卸载 hook:登出常常是 `router.replace`,布局根本
 * 不卸载。新会话由 `useEnterpriseIdentityCheck` 看到换成另一个账号时自动解闩(启用状态翻转、账号短暂为空都不算);
 * 同一账号重新登录由宿主在登录成功后调 `resetEnterpriseIdentityCheckAbort()`。
 *
 * 已拿到结论、还没交给宿主的那一次也作废:会话代次同步递增,旧代次的结论一律按 `aborted` 结算。
 */
export function abortEnterpriseIdentityChecks(): void {
  identityChecksAborted = true;
  sessionGeneration += 1;
  for (const abort of [...activeIdentityChecks]) abort();
}

/**
 * 新会话(新凭据)开始时解开登出闩。`useEnterpriseIdentityCheck` 看到换成另一个账号时自动调用;
 * 不整页刷新、以同一账号再次登录的宿主(以及自管会话的宿主)在登录成功后显式调。
 */
export function resetEnterpriseIdentityCheckAbort(): void {
  identityChecksAborted = false;
}

/**
 * 记下 hook 看到的账号;从一个已知账号换成另一个非空账号才算新会话。空账号(登出中、身份尚未解析)
 * 不改记录;此前没记下过账号时,第一个出现的账号只记录、不解闩(可能是重挂的外壳在登出途中解析回原账号)。
 */
function noteSessionAccount(accountId: string | null): void {
  if (accountId === null) return;
  const previous = lastSessionAccountId;
  lastSessionAccountId = accountId;
  if (previous !== null && previous !== accountId) resetEnterpriseIdentityCheckAbort();
}

/** 结论回来时会话代次已变(期间登出过):按 `aborted` 结算。 */
function currentOrAborted(outcome: IdentityCheckOutcome, generation: number): IdentityCheckOutcome {
  return generation === sessionGeneration ? outcome : { ...ABORTED_OUTCOME };
}

/**
 * 挂一个隐藏 iframe 跑一次静默复查,拿到同源 message 或超时后把它摘掉。
 *
 * 只认 `event.origin === window.location.origin` 且 type 完全匹配的消息:跨源消息、同源但
 * 类型不对的消息一概忽略(继续等),避免第三方页面伪造出一次「已登出」。
 */
export function runSilentIdentityCheck({ silentAuthorizeUrl, timeoutMs, signal }: { silentAuthorizeUrl: string; timeoutMs: number; signal?: AbortSignal }): Promise<IdentityCheckOutcome> {
  // 登出闩上之后连 iframe 都不挂:挂了就有机会在会话清掉之后带回一个新 token。
  if (identityChecksAborted) return Promise.resolve<IdentityCheckOutcome>({ ...ABORTED_OUTCOME });
  const generation = sessionGeneration;
  return new Promise((resolve) => {
    const frame = appendCheckFrame(silentAuthorizeUrl);
    let timer = 0;
    const finish = (outcome: IdentityCheckOutcome) => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      signal?.removeEventListener("abort", onAbort);
      activeIdentityChecks.delete(onAbort);
      frame.remove();
      resolve(currentOrAborted(outcome, generation));
    };
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const outcome = readIdentityCheckMessage(event.data);
      if (outcome) finish(outcome);
    }
    function onAbort() {
      finish({ outcome: "error", kind: IDENTITY_CHECK_ABORTED_KIND });
    }
    timer = window.setTimeout(() => finish({ outcome: "error", kind: IDENTITY_CHECK_TIMEOUT_KIND }), timeoutMs);
    window.addEventListener("message", onMessage);
    signal?.addEventListener("abort", onAbort);
    activeIdentityChecks.add(onAbort);
    if (signal?.aborted) onAbort();
  });
}

export interface EnterpriseIdentityCheckOptions {
  /** 只有经 Authentik 建立的会话才复查;本地口令 / 本地管理员会话传 false。 */
  enabled: boolean;
  /** 绝对 URL:`apiUrl(status.silentAuthorizePath)`(即 `{apiBase}/auth/oidc/authorize?silent=1`)。 */
  silentAuthorizeUrl: string;
  /** 当前登录用户的本地账号 id。换成另一个非空账号即视为新会话,解开登出闩(见 abortEnterpriseIdentityChecks)。 */
  currentAccountId?: string | null;
  /** 单次复查的超时,缺省 15 s;到点按 `{ outcome: "error", kind: "timeout" }` 结算。 */
  timeoutMs?: number;
}

export interface EnterpriseIdentityCheckHandle {
  /** 按需复查:宿主拿到 401 时先跑它,再决定续 token、换人还是确认已登出。 */
  runCheck(): Promise<IdentityCheckOutcome>;
}

/**
 * 静默身份复查钩子。放在宿主的当前用户 Provider 里,一个应用只挂一次。
 *
 * 只按需复查:启用 / 挂载 / 切回前台都不挂 iframe —— 会话结束(登出、管理员吊销、过期)由后端的
 * 反向通道登出通知应用,下一次请求自然 401。宿主在 401 时调 `runCheck()`,结论原样交回,不替
 * 宿主做决定:`authenticated` 由宿主比对 accountId 决定换 token 还是换人刷新;`logged_out` 由宿主
 * 清会话跳登录页。并发的 `runCheck()` 合并到同一个 iframe。
 */
export function useEnterpriseIdentityCheck(options: EnterpriseIdentityCheckOptions): EnterpriseIdentityCheckHandle {
  const { enabled, silentAuthorizeUrl, currentAccountId = null, timeoutMs = 15_000 } = options;
  const runnerRef = useRef<(() => Promise<IdentityCheckOutcome>) | null>(null);
  useEffect(() => {
    // 只有换成另一个账号才算新会话、解开登出闩。不能看 enabled 或空账号:登出的 revoke 窗口里宿主的
    // enabled 可能 false→true、hook 可能重挂、身份可能短暂为空再回到原账号,这些都不是新凭据。
    noteSessionAccount(currentAccountId);
    if (!enabled) return undefined;
    const aborter = new AbortController();
    let inFlight: Promise<IdentityCheckOutcome> | null = null;
    // 任意时刻最多一次复查在飞:并发调用拿到同一个 Promise、共用同一个 iframe。
    const run = (): Promise<IdentityCheckOutcome> => {
      if (inFlight) return inFlight;
      const pending = runSilentIdentityCheck({ silentAuthorizeUrl, timeoutMs, signal: aborter.signal }).finally(() => {
        if (inFlight === pending) inFlight = null;
      });
      inFlight = pending;
      return pending;
    };
    runnerRef.current = run;
    return () => {
      // 卸载 / 停用 / 换账号:在飞的那一次按 aborted 结算,iframe 立即摘掉。
      aborter.abort();
      if (runnerRef.current === run) runnerRef.current = null;
    };
  }, [currentAccountId, enabled, silentAuthorizeUrl, timeoutMs]);
  const runCheck = useCallback((): Promise<IdentityCheckOutcome> => {
    const run = runnerRef.current;
    // 没启用就如实回一个 disabled,宿主照旧走它原来的 401 处理,不假装「一切正常」。
    if (!run) return Promise.resolve<IdentityCheckOutcome>({ outcome: "error", kind: IDENTITY_CHECK_DISABLED_KIND });
    // 结论交回调用方前还隔着微任务:期间登出过就按 aborted 交回,调用方拿不到 token
    const generation = sessionGeneration;
    return run().then((outcome) => currentOrAborted(outcome, generation));
  }, []);
  return useMemo(() => ({ runCheck }), [runCheck]);
}
