/**
 * 把「最后一个参数收 `{ signal }` 的请求函数」适配成 `useAsyncData` 要的加载函数 `(signal) => Promise<T>`。
 *
 * 宿主的请求层多半是 `api(...args, init?: RequestInit)`;直接把它传给 `useAsyncData` 时,hook 传进来的
 * `signal` 会落到第一个参数上被忽略(取消失效,写后重取还可能并入写前的在途 GET)。包一层即可:
 * `useAsyncData(withSignal(loadNotifications), canView, { key })`。
 * `init` 只保证带 `signal`,宿主的 `RequestInit` 形参可以直接接收。
 * 门禁 `easy-ui/require-loader-signal` 把这两个名字视为已透传 `signal`。纯函数,不依赖 React。
 */

/** `(init) => Promise<T>` → `(signal) => Promise<T>`,`init` 恒为 `{ signal }`。 */
export function withSignal<T>(fn: (init: { signal: AbortSignal }) => Promise<T>): (signal: AbortSignal) => Promise<T> {
  return (signal) => fn({ signal });
}

/** `(...args, init) => Promise<T>` → `(signal) => Promise<T>`:`args` 在创建时固定,`init` 恒为 `{ signal }`。 */
export function withSignalArgs<A extends unknown[], T>(
  fn: (...args: [...A, { signal: AbortSignal }]) => Promise<T>,
  ...args: A
): (signal: AbortSignal) => Promise<T> {
  return (signal) => fn(...args, { signal });
}
