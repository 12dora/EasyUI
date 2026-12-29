// @vitest-environment happy-dom
/**
 * 用户风险:远程验证(滑块、验证码)画面上,拖动时远端收不到按住的键(滑块不跟手)、滚轮把整页滚走、右键弹出浏览器菜单、
 * 显示框缩放后点击位置对不上;状态浮层上的「重连」被当成点击发给远端。钉住 RemoteScreen 的转发口径。
 */
import { act } from "react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { RemoteScreen, type RemoteKeyInput, type RemotePointerInput, type RemoteScreenProps, type RemoteWheelInput } from "./remote-screen";
import { isRemoteTypingKey, remotePointFrom } from "./remote-screen-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const VIEWPORT = { width: 1440, height: 900 };

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

function screenOf(testId = "rs"): HTMLElement {
  const element = view?.host.querySelector<HTMLElement>(`[data-test-id='${testId}-screen']`);
  if (!element) throw new Error("missing screen");
  // 显示框 720×450(视口一半):坐标应放大一倍。
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({ left: 100, top: 50, width: 720, height: 450, right: 820, bottom: 500, x: 100, y: 50, toJSON: () => ({}) } as DOMRect);
  return element;
}

async function pointer(element: HTMLElement, type: string, init: PointerEventInit) {
  await act(async () => {
    element.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", ...init }));
  });
}

async function key(element: HTMLElement, type: "keydown" | "keyup", init: KeyboardEventInit) {
  const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init });
  await act(async () => {
    element.dispatchEvent(event);
  });
  return event;
}

function render(props: Partial<RemoteScreenProps> = {}) {
  return <RemoteScreen frame="data:image/png;base64,AAAA" viewport={VIEWPORT} label="网关浏览器画面" moveIntervalMs={0} testId="rs" {...props} />;
}

describe("remotePointFrom", () => {
  it("按显示框与视口的比例换算并夹在视口内;显示框为 0 时返回 null", () => {
    const rect = { left: 0, top: 0, width: 720, height: 450 };
    expect(remotePointFrom(rect, 360, 225, VIEWPORT)).toEqual({ x: 720, y: 450 });
    expect(remotePointFrom(rect, 9999, -20, VIEWPORT)).toEqual({ x: 1439, y: 0 });
    expect(remotePointFrom({ ...rect, width: 0 }, 1, 1, VIEWPORT)).toBeNull();
    expect(remotePointFrom(rect, Number.NaN, 1, VIEWPORT)).toBeNull();
  });

  it("缺省键盘判定:组合键、Tab、输入法组字留给页面", () => {
    const base = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };
    expect(isRemoteTypingKey({ ...base, key: "a" })).toBe(true);
    expect(isRemoteTypingKey({ ...base, key: "Tab" })).toBe(false);
    expect(isRemoteTypingKey({ ...base, key: "c", ctrlKey: true })).toBe(false);
    expect(isRemoteTypingKey({ ...base, key: "a", isComposing: true })).toBe(false);
    // 229 不在这里判:按下与抬起成对转发。
    const safariEnter = { ...base, key: "Enter", isComposing: false, keyCode: 229 };
    expect(isRemoteTypingKey(safariEnter)).toBe(true);
  });
});

describe("RemoteScreen", () => {
  it("画面:application 角色、读屏名、可聚焦,图片按帧地址显示", async () => {
    view = await mount(render());
    const screen = screenOf();
    expect(screen.getAttribute("role")).toBe("application");
    expect(screen.getAttribute("aria-label")).toBe("网关浏览器画面");
    expect(screen.tabIndex).toBe(0);
    expect(view.host.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAAA");
  });

  it("按下 / 拖动 / 抬起:坐标换算到远端视口,拖动时带按住的键", async () => {
    const events: RemotePointerInput[] = [];
    view = await mount(render({ onPointer: (input) => events.push(input) }));
    const screen = screenOf();
    await pointer(screen, "pointerdown", { clientX: 460, clientY: 275, button: 0, buttons: 1 });
    await pointer(screen, "pointermove", { clientX: 470, clientY: 275, button: -1, buttons: 1 });
    await pointer(screen, "pointerup", { clientX: 470, clientY: 275, button: 0, buttons: 0 });
    await pointer(screen, "pointermove", { clientX: 480, clientY: 275, button: -1, buttons: 0 });
    expect(events.map((e) => [e.kind, e.point.x, e.point.y, e.button])).toEqual([
      ["down", 720, 450, 0],
      ["move", 740, 450, 0],
      ["up", 740, 450, 0],
      ["move", 760, 450, null],
    ]);
    expect(document.activeElement).toBe(screen);
  });

  it("指针被系统取消时补发抬起(远端不会卡在拖动中)", async () => {
    const events: RemotePointerInput[] = [];
    view = await mount(render({ onPointer: (input) => events.push(input) }));
    const screen = screenOf();
    await pointer(screen, "pointerdown", { clientX: 460, clientY: 275, button: 2, buttons: 2 });
    await pointer(screen, "pointercancel", { clientX: 460, clientY: 275 });
    expect(events.map((e) => [e.kind, e.button])).toEqual([["down", 2], ["up", 2]]);
  });

  it("移动按 moveIntervalMs 节流;按下 / 抬起不节流", async () => {
    const events: RemotePointerInput[] = [];
    view = await mount(render({ moveIntervalMs: 33, onPointer: (input) => events.push(input) }));
    const screen = screenOf();
    vi.spyOn(performance, "now").mockReturnValue(1000);
    await pointer(screen, "pointermove", { clientX: 200, clientY: 100 });
    await pointer(screen, "pointermove", { clientX: 210, clientY: 100 });
    await pointer(screen, "pointerdown", { clientX: 210, clientY: 100, button: 0, buttons: 1 });
    expect(events.map((e) => e.kind)).toEqual(["move", "down"]);
  });

  it("滚轮:非被动监听拦住页面滚动,转发增量与坐标", async () => {
    const wheels: RemoteWheelInput[] = [];
    view = await mount(render({ onWheel: (input) => wheels.push(input) }));
    const screen = screenOf();
    const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: 460, clientY: 275, deltaY: 120 });
    // happy-dom 的 WheelEvent 不读 MouseEventInit(clientX / clientY 恒为 undefined),这里按浏览器行为补上。
    Object.defineProperty(event, "clientX", { value: 460 });
    Object.defineProperty(event, "clientY", { value: 275 });
    await act(async () => {
      screen.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(wheels).toEqual([expect.objectContaining({ point: { x: 720, y: 450 }, deltaX: 0, deltaY: 120, modifiers: { alt: false, ctrl: false, meta: false, shift: false } })]);
  });

  it("右键菜单不弹", async () => {
    view = await mount(render());
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    await act(async () => {
      screenOf().dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
  });

  it("键盘:普通按键转发(按下带 text)并拦住默认行为;组合键与 Tab 留给页面", async () => {
    const keys: RemoteKeyInput[] = [];
    view = await mount(render({ onKey: (input) => keys.push(input) }));
    const screen = screenOf();
    const typed = await key(screen, "keydown", { key: "a", code: "KeyA" });
    await key(screen, "keyup", { key: "a", code: "KeyA" });
    const tab = await key(screen, "keydown", { key: "Tab", code: "Tab" });
    const copy = await key(screen, "keydown", { key: "c", code: "KeyC", ctrlKey: true });
    expect(typed.defaultPrevented).toBe(true);
    expect(tab.defaultPrevented).toBe(false);
    expect(copy.defaultPrevented).toBe(false);
    expect(keys.map((k) => [k.kind, k.key, k.text])).toEqual([["down", "a", "a"], ["up", "a", undefined]]);
  });

  it("disabled:只看不操作,不转发任何输入", async () => {
    const onPointer = vi.fn();
    const onKey = vi.fn();
    view = await mount(render({ disabled: true, onPointer, onKey }));
    const screen = screenOf();
    await pointer(screen, "pointerdown", { clientX: 460, clientY: 275, button: 0, buttons: 1 });
    await key(screen, "keydown", { key: "a", code: "KeyA" });
    expect(onPointer).not.toHaveBeenCalled();
    expect(onKey).not.toHaveBeenCalled();
    expect(screen.getAttribute("aria-disabled")).toBe("true");
  });

  it("状态浮层盖在画面上,浮层里的点击不转发;无帧无浮层时显示等待提示", async () => {
    const onPointer = vi.fn();
    view = await mount(render({ frame: null, onPointer, overlay: <button type="button" data-test-id="reconnect">重新连接</button> }));
    const reconnect = view.host.querySelector<HTMLElement>("[data-test-id='reconnect']")!;
    await pointer(reconnect, "pointerdown", { clientX: 460, clientY: 275, button: 0, buttons: 1 });
    expect(onPointer).not.toHaveBeenCalled();
    expect(view.host.querySelector("[data-test-id='rs-overlay']")?.getAttribute("aria-live")).toBe("polite");
    await view.rerender(render({ frame: null }));
    expect(view.host.textContent).toContain("等待画面…");
    expect(view.host.querySelector("img")).toBeNull();
  });

  it("Blob 帧:建对象地址显示,换帧 / 卸载时释放", async () => {
    const created: string[] = [];
    const revoke = vi.fn();
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    Object.defineProperty(URL, "createObjectURL", { configurable: true, writable: true, value: () => `blob:frame-${created.push("x")}` });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, writable: true, value: revoke });
    onTestFinished(() => {
      Object.defineProperty(URL, "createObjectURL", { configurable: true, writable: true, value: original.create });
      Object.defineProperty(URL, "revokeObjectURL", { configurable: true, writable: true, value: original.revoke });
    });
    view = await mount(render({ frame: new Blob(["a"], { type: "image/jpeg" }) }));
    expect(view.host.querySelector("img")?.getAttribute("src")).toBe("blob:frame-1");
    await view.rerender(render({ frame: new Blob(["b"], { type: "image/jpeg" }) }));
    expect(view.host.querySelector("img")?.getAttribute("src")).toBe("blob:frame-2");
    expect(revoke).toHaveBeenCalledWith("blob:frame-1");
    await view.unmount();
    view = null;
    expect(revoke).toHaveBeenCalledWith("blob:frame-2");
  });
});
