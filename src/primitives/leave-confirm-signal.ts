/**
 * 「离开确认」的旁路信号,两条:
 * - 未保存守卫每次 `confirmLeave()` 都在这里登记那次询问的结果 Promise:选择型控件(页签、分段切换)
 *   在调用宿主回调期间看有没有发起离开确认,有就等结果;
 * - 站内链接守卫截下一次链接点击时,把这次点击的总结果(依次询问各个脏的 Provider,任一「留下」即为 false)
 *   按原生点击事件登记:链接页签读它处理的那一次点击,只认自己的点击,不借用别的在途询问(后退、程序化的保存并离开)。
 * 两种情况都是「离开」才把所选项画成待定选中,「留下」什么都不变;没有守卫的宿主不受影响。
 * 纯模块状态,不依赖 React;只在浏览器事件回调里读写(服务端不会走到)。
 */

import { isPlainNavClick, type NavClickEvent } from "../router/plain-nav-click";

let latest: Promise<boolean> | null = null;

/** 守卫侧:登记一次离开确认(原样返回,便于直接 `return noteLeaveConfirm(promise)`)。 */
export function noteLeaveConfirm(confirmation: Promise<boolean>): Promise<boolean> {
  latest = confirmation;
  return confirmation;
}

/**
 * 控件侧:同步执行 `run`,返回它执行期间发起的离开确认(没有时为 null)以及 `run` 的返回值。
 * 宿主惯用 `void confirmLeave().then(…)` 或 `async` 回调开头 `await confirmLeave()`,询问都在同步段里发起。
 */
export function leaveConfirmDuring<R>(run: () => R): { result: R; confirmation: Promise<boolean> | null } {
  const before = latest;
  const result = run();
  return { result, confirmation: latest !== before ? latest : null };
}

/** 原生点击事件 → 链接守卫对这次点击的总结果。事件对象随点击结束被回收,不用清理。 */
const linkDecisions = new WeakMap<object, Promise<boolean>>();

/** 链接守卫侧:登记它截下的这次点击的总结果(所有被问到的 Provider 依次确认后的结论)。 */
export function noteLinkDecision(event: Event, decision: Promise<boolean>): void {
  linkDecisions.set(event, decision);
}

/** 链接守卫侧:新一次派发开始时丢掉这个事件对象上还没被读走的结果。 */
export function forgetLinkDecision(event: Event): void {
  linkDecisions.delete(event);
}

/** 一次选择该不该先画成选中:`true` 立即;`false` 不画;`Promise` 等它 resolve `true` 才画。 */
export type ClickSelection = boolean | Promise<boolean>;

/**
 * 一次链接点击该不该先画成选中:普通点击 `true`;Ctrl / ⌘ / Shift / Alt / 非左键 / 新窗口 / 被别人拦下 `false`;
 * 被站内链接守卫截下的普通点击给守卫的总结果(「离开」才画)。
 * React 的合成事件经 `nativeEvent` 找原生事件;直接给 DOM 事件也可以。
 */
export function linkClickSelection(event: NavClickEvent, target?: string): ClickSelection {
  const native = (event as { nativeEvent?: object }).nativeEvent ?? event;
  // 读走即删:一次登记只给处理这次派发的那一个控件用。
  const decision = linkDecisions.get(native);
  linkDecisions.delete(native);
  // 守卫只截下普通点击;这里再按「未被拦下时是否普通点击」复核一遍,修饰键点击永远不借守卫的结果。
  if (decision && isPlainNavClick({ ...pickModifiers(event), defaultPrevented: false }, target)) return decision;
  return isPlainNavClick(event, target);
}

function pickModifiers(event: NavClickEvent): Omit<NavClickEvent, "defaultPrevented"> {
  const { button, metaKey, ctrlKey, shiftKey, altKey } = event;
  return { button, metaKey, ctrlKey, shiftKey, altKey };
}
