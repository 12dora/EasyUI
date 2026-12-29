// @vitest-environment happy-dom
/**
 * 用户风险:侧栏收起状态记错档(宽屏收起后窄屏也跟着收起)、存储不可用时整页报错、
 * 拖窄窗口后侧栏不跟着切档,或者在输入框里敲 Ctrl+\ 把侧栏收掉 —— 都是「侧栏自己乱动」。
 * 这里钉死:两档默认值、只写当前档、存储异常被吞掉、媒体查询切档、快捷键的触发与放行
 * (含模态弹层 / inert 子树里放过)、提示文本。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import {
  SIDEBAR_NARROW_QUERY,
  SIDEBAR_RAIL_WIDTH,
  SIDEBAR_STORAGE_KEY,
  sidebarShortcutHint,
  useSidebarShortcut,
  useSidebarState,
  type SidebarState,
} from "./sidebar-state";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Api = ReturnType<typeof useSidebarState>;

let latest: Api | null = null;
let renders = 0;
let view: MountedView | null = null;

function Probe() {
  latest = useSidebarState();
  renders += 1;
  return <div data-test-id="probe" />;
}

function state(): SidebarState {
  if (latest === null) throw new Error("Probe not mounted");
  return { hydrated: latest.hydrated, mode: latest.mode, collapsed: latest.collapsed };
}

// ---- matchMedia 桩:可控的 narrow 媒体查询 ----
let narrow = false;
const mediaListeners = new Set<() => void>();
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

function installMatchMedia(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      get matches() {
        return query === SIDEBAR_NARROW_QUERY ? narrow : false;
      },
      media: query,
      onchange: null,
      addListener: (fn: () => void) => mediaListeners.add(fn),
      removeListener: (fn: () => void) => mediaListeners.delete(fn),
      addEventListener: (_type: string, fn: () => void) => mediaListeners.add(fn),
      removeEventListener: (_type: string, fn: () => void) => mediaListeners.delete(fn),
      dispatchEvent: () => false,
    }),
  });
}

async function setNarrow(next: boolean): Promise<void> {
  narrow = next;
  await act(async () => {
    for (const fn of [...mediaListeners]) fn();
  });
}

// ---- localStorage 桩 ----
let store = new Map<string, string>();
let storageBroken = false;
const originalStorage = Object.getOwnPropertyDescriptor(window, "localStorage");

function installStorage(): void {
  const fake = {
    getItem: (key: string) => {
      if (storageBroken) throw new Error("SecurityError");
      return store.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      if (storageBroken) throw new Error("QuotaExceededError");
      store.set(key, value);
    },
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
  };
  Object.defineProperty(window, "localStorage", { configurable: true, value: fake });
}

function stored(): Record<string, boolean> {
  return JSON.parse(store.get(SIDEBAR_STORAGE_KEY) ?? "{}") as Record<string, boolean>;
}

beforeEach(() => {
  narrow = false;
  storageBroken = false;
  store = new Map();
  mediaListeners.clear();
  installMatchMedia();
  installStorage();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  latest = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
  if (originalStorage) Object.defineProperty(window, "localStorage", originalStorage);
  else delete (window as unknown as { localStorage?: unknown }).localStorage;
});

describe("useSidebarState", () => {
  it("窄轨宽 64px", () => {
    expect(SIDEBAR_RAIL_WIDTH).toBe(64);
  });

  it("宽屏默认展开、窄屏默认收起,订阅后 hydrated", async () => {
    view = await mount(<Probe />);
    expect(state()).toEqual({ hydrated: true, mode: "wide", collapsed: false });
    await view.unmount();

    narrow = true;
    view = await mount(<Probe />);
    expect(state()).toEqual({ hydrated: true, mode: "narrow", collapsed: true });
  });

  it("toggle 只写当前档,另一档保持默认", async () => {
    view = await mount(<Probe />);
    await act(async () => latest?.toggle());
    expect(state().collapsed).toBe(true);
    expect(stored()).toEqual({ wide: true });

    await setNarrow(true);
    expect(state()).toEqual({ hydrated: true, mode: "narrow", collapsed: true });
    await act(async () => latest?.setCollapsed(false));
    expect(stored()).toEqual({ wide: true, narrow: false });

    await setNarrow(false);
    expect(state()).toEqual({ hydrated: true, mode: "wide", collapsed: true });
  });

  it("读取已存的值;损坏的 JSON 退回默认", async () => {
    store.set(SIDEBAR_STORAGE_KEY, JSON.stringify({ wide: true }));
    view = await mount(<Probe />);
    expect(state().collapsed).toBe(true);
    await view.unmount();

    store.set(SIDEBAR_STORAGE_KEY, "{not json");
    view = await mount(<Probe />);
    expect(state().collapsed).toBe(false);
  });

  it("存储读写抛错时不报错,切换仍在本次会话生效", async () => {
    storageBroken = true;
    view = await mount(<Probe />);
    expect(state()).toEqual({ hydrated: true, mode: "wide", collapsed: false });
    await act(async () => latest?.toggle());
    expect(state().collapsed).toBe(true);
    await act(async () => latest?.toggle());
    expect(state().collapsed).toBe(false);
  });

  it("其他标签页改了存储(storage 事件)会重读", async () => {
    view = await mount(<Probe />);
    store.set(SIDEBAR_STORAGE_KEY, JSON.stringify({ wide: true }));
    await act(async () => {
      window.dispatchEvent(new StorageEvent("storage", { key: SIDEBAR_STORAGE_KEY }));
    });
    expect(state().collapsed).toBe(true);
  });

  it("状态不变时快照引用稳定,不触发重渲染", async () => {
    view = await mount(<Probe />);
    const first = latest;
    const before = renders;
    await setNarrow(false);
    await act(async () => latest?.setCollapsed(false));
    expect(renders).toBe(before);
    expect(latest?.toggle).toBe(first?.toggle);
  });
});

function ShortcutProbe({ onToggle, enabled }: { onToggle: () => void; enabled?: boolean }) {
  useSidebarShortcut(onToggle, enabled);
  return (
    <div>
      <input data-test-id="field" />
      <div data-test-id="rich" contentEditable suppressContentEditableWarning />
      <button type="button" data-test-id="plain">
        x
      </button>
      {/* 隐藏的 aria-modal(像 antd 关掉后留下的 Modal):只拦目标在其内的事件,不拦全页 */}
      <div role="dialog" aria-modal="true" style={{ display: "none" }}>
        <button type="button" data-test-id="in-modal">
          y
        </button>
      </div>
      <div inert>
        <span data-test-id="in-inert">z</span>
      </div>
    </div>
  );
}

function press(target: Element, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, code: "Backslash", key: "\\", ...init });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

function el(testId: string): HTMLElement {
  const found = view?.host.querySelector(`[data-test-id='${testId}']`);
  if (!(found instanceof HTMLElement)) throw new Error(`missing ${testId}`);
  return found;
}

describe("useSidebarShortcut", () => {
  it("Ctrl+\\ 与 ⌘\\ 触发并 preventDefault", async () => {
    const onToggle = vi.fn();
    view = await mount(<ShortcutProbe onToggle={onToggle} />);
    const event = press(el("plain"), { ctrlKey: true });
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
    press(document.body, { metaKey: true });
    expect(onToggle).toHaveBeenCalledTimes(2);
  });

  it("输入框、可编辑区域、带 Alt/Shift、无修饰键都放过", async () => {
    const onToggle = vi.fn();
    view = await mount(<ShortcutProbe onToggle={onToggle} />);
    press(el("field"), { ctrlKey: true });
    press(el("rich"), { ctrlKey: true });
    press(el("plain"), { ctrlKey: true, altKey: true });
    press(el("plain"), { ctrlKey: true, shiftKey: true });
    press(el("plain"), {});
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("输入法组合中或已被处理的事件放过;enabled=false 不监听", async () => {
    const onToggle = vi.fn();
    view = await mount(<ShortcutProbe onToggle={onToggle} />);
    press(el("plain"), { ctrlKey: true, isComposing: true });
    const handled = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, code: "Backslash", ctrlKey: true });
    handled.preventDefault();
    act(() => {
      el("plain").dispatchEvent(handled);
    });
    expect(onToggle).not.toHaveBeenCalled();
    await view.unmount();

    view = await mount(<ShortcutProbe onToggle={onToggle} enabled={false} />);
    press(el("plain"), { ctrlKey: true });
    expect(onToggle).not.toHaveBeenCalled();
  });
});

describe("useSidebarShortcut 模态 / inert", () => {
  it("目标在 aria-modal 弹层或 inert 子树里时放过,不 preventDefault", async () => {
    const onToggle = vi.fn();
    view = await mount(<ShortcutProbe onToggle={onToggle} />);
    const modal = press(el("in-modal"), { ctrlKey: true });
    const inert = press(el("in-inert"), { ctrlKey: true });
    expect(onToggle).not.toHaveBeenCalled();
    expect(modal.defaultPrevented).toBe(false);
    expect(inert.defaultPrevented).toBe(false);
    // 弹层外照常
    press(el("plain"), { ctrlKey: true });
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("页面上有可见的 aria-modal 弹层时,弹层外的按键也放过;弹层隐藏后恢复", async () => {
    const onToggle = vi.fn();
    view = await mount(<ShortcutProbe onToggle={onToggle} />);
    const modal = document.createElement("div");
    modal.setAttribute("aria-modal", "true");
    let visible = true;
    // happy-dom 不做布局,可见性由桩控制
    Object.defineProperty(modal, "checkVisibility", { configurable: true, value: () => visible });
    document.body.appendChild(modal);
    try {
      const blocked = press(el("plain"), { ctrlKey: true });
      expect(onToggle).not.toHaveBeenCalled();
      expect(blocked.defaultPrevented).toBe(false);
      visible = false;
      press(el("plain"), { ctrlKey: true });
      expect(onToggle).toHaveBeenCalledTimes(1);
    } finally {
      modal.remove();
    }
  });
});

describe("sidebarShortcutHint", () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(navigator, "platform");
  const originalUAData = Object.getOwnPropertyDescriptor(navigator, "userAgentData");

  afterEach(() => {
    for (const [name, desc] of [
      ["platform", originalPlatform],
      ["userAgentData", originalUAData],
    ] as const) {
      if (desc) Object.defineProperty(navigator, name, desc);
      else delete (navigator as unknown as Record<string, unknown>)[name];
    }
  });

  function setPlatform(platform: string, uaPlatform?: string): void {
    Object.defineProperty(navigator, "platform", { configurable: true, value: platform });
    Object.defineProperty(navigator, "userAgentData", {
      configurable: true,
      value: uaPlatform === undefined ? undefined : { platform: uaPlatform },
    });
  }

  it("Apple 平台显示 ⌘\\,其他显示 Ctrl+\\", () => {
    setPlatform("MacIntel");
    expect(sidebarShortcutHint()).toBe("⌘\\");
    setPlatform("Win32");
    expect(sidebarShortcutHint()).toBe("Ctrl+\\");
    setPlatform("Linux x86_64", "macOS");
    expect(sidebarShortcutHint()).toBe("⌘\\");
    setPlatform("iPhone");
    expect(sidebarShortcutHint()).toBe("⌘\\");
  });
});
