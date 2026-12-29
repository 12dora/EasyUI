import { act } from "react";

// 挂载 / 排空 / 清理与公共入口 `@easy-enterprise/ui/testing` 是同一份实现(src/testing-mount.tsx);这里只保留旧导出名。
export { cleanup, flush, mount, type MountedView } from "../testing-mount";

/**
 * 在 act 内真实等待 `ms` 毫秒(`window.setTimeout`):假时钟下会挂住,且每次都白耗墙钟时间。
 * 只留给确实要等真实定时器的旧用例;新用例用 `flush()`(只排空微任务),要推进定时器就用假时钟。
 */
export async function settle(ms = 10): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, ms));
  });
}

export async function click(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

export async function input(element: HTMLInputElement, value: string): Promise<void> {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(element, value);
  await act(async () => {
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Sets a controlled input/textarea value through the native setter React listens to. */
export async function fill(element: HTMLInputElement | HTMLTextAreaElement, value: string): Promise<void> {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  setter?.call(element, value);
  await act(async () => {
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Dispatches the `change` event React uses for file inputs, checkboxes and selects. */
export async function change(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

export function byTestId(host: ParentNode, testId: string): HTMLElement {
  const element = host.querySelector(`[data-test-id='${testId}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-test-id='${testId}']`);
  return element;
}

interface FakeMediaList {
  matches: boolean;
  media: string;
  listeners: Set<() => void>;
}

const fakeLists = new Set<FakeMediaList>();

function reducedMotionMatches(query: string, matches: boolean): boolean {
  return matches && query.includes("prefers-reduced-motion");
}

/**
 * 让 `prefers-reduced-motion` 命中(或不命中)。已被订阅的 MediaQueryList 同步更新并派发 change(真实浏览器里
 * 媒体查询是活的,订阅方不会重新调用 `matchMedia`);之后新建的查询按新值返回。
 */
export function installReducedMotion(matches = true): void {
  for (const list of fakeLists) if (list.listeners.size === 0) fakeLists.delete(list);
  const changed = Array.from(fakeLists).filter((list) => list.matches !== reducedMotionMatches(list.media, matches));
  for (const list of changed) list.matches = reducedMotionMatches(list.media, matches);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => {
      const list: FakeMediaList = { matches: reducedMotionMatches(query, matches), media: query, listeners: new Set() };
      fakeLists.add(list);
      return {
        get matches() {
          return list.matches;
        },
        media: query,
        onchange: null,
        addListener: (listener: () => void) => list.listeners.add(listener),
        removeListener: (listener: () => void) => list.listeners.delete(listener),
        addEventListener: (_type: string, listener: () => void) => list.listeners.add(listener),
        removeEventListener: (_type: string, listener: () => void) => list.listeners.delete(listener),
        dispatchEvent: () => false,
      };
    },
  });
  if (changed.length === 0) return;
  act(() => {
    for (const list of changed) for (const listener of Array.from(list.listeners)) listener();
  });
}
