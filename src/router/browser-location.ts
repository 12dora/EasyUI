/**
 * 没有宿主 `useLocation` 时的地址栏来源:直接订阅 `window.location`。
 *
 * 宿主路由(Next、React Router …)客户端跳转只调 `history.pushState / replaceState`,不触发
 * `popstate`;所以首次订阅时给这两个方法各包一层(全局只包一次,按键名幂等,库被打包多份也不重复),
 * 调用后发 `easy-ui:locationchange`。通知放进微任务:宿主可能在 React 提交阶段改地址栏,
 * 同步通知会在提交中途触发更新。
 *
 * 纯 DOM 模块,不含 React;服务端不会调用(useSyncExternalStore 在服务端只取服务端快照)。
 */

export const LOCATION_EVENT = "easy-ui:locationchange";

/** 挂在 `window.history` 上的幂等标记;多份 EasyUI 共用同一个键。 */
const PATCHED_FLAG = "__easyUiHistoryPatched";

export function notifyLocation(): void {
  window.dispatchEvent(new Event(LOCATION_EVENT));
}

type HistoryWriter = History["pushState"];

function wrapWriter(original: HistoryWriter): HistoryWriter {
  return function patchedHistoryWriter(this: History, ...args: Parameters<HistoryWriter>) {
    original.apply(this, args);
    queueMicrotask(notifyLocation);
  };
}

/** 给 `pushState / replaceState` 加通知;重复调用无副作用。 */
export function patchHistoryOnce(): void {
  const history = window.history;
  const flags = history as unknown as Record<string, unknown>;
  if (flags[PATCHED_FLAG]) return;
  flags[PATCHED_FLAG] = true;
  history.pushState = wrapWriter(history.pushState);
  history.replaceState = wrapWriter(history.replaceState);
}

export function subscribeBrowserLocation(onChange: () => void): () => void {
  patchHistoryOnce();
  window.addEventListener("popstate", onChange);
  window.addEventListener(LOCATION_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(LOCATION_EVENT, onChange);
  };
}

export const readBrowserPathname = (): string => window.location.pathname;
export const readBrowserSearch = (): string => window.location.search;
