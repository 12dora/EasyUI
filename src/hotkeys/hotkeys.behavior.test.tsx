// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";

import { Modal } from "antd";

import { Dialog } from "../primitives/dialog";
import { bindsEscape, formatHotkey, HotkeyProvider, useHotkey, type UseHotkeyOptions } from "./index";

function Probe({ keys, onFire, options }: { keys: string; onFire: () => void; options?: UseHotkeyOptions }) {
  useHotkey(keys, onFire, options);
  return <input data-test-id="field" />;
}

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
async function render(node: Parameters<typeof mount>[0]) {
  view = await mount(node);
  return view;
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-test-id='${id}']`);

async function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) {
  const code = key.length === 1 ? `Key${key.toUpperCase()}` : key;
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, code, bubbles: true, cancelable: true, ...init }));
    target.dispatchEvent(new KeyboardEvent("keyup", { key, code, bubbles: true, cancelable: true, ...init }));
  });
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useHotkey", () => {
  it("触发处理函数", async () => {
    const onFire = vi.fn();
    await render(<Probe keys="k" onFire={onFire} />);
    await press("k");
    expect(onFire).toHaveBeenCalledTimes(1);
  });

  it("重渲染换了处理函数:触发最新的一个,且不重新绑定监听", async () => {
    const first = vi.fn();
    const second = vi.fn();
    await render(<Probe keys="k" onFire={first} />);
    const add = vi.spyOn(document, "addEventListener");
    await view!.rerender(<Probe keys="k" onFire={second} />);
    expect(add).not.toHaveBeenCalled();
    await press("k");
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("作用域从 global 换成 page:对话框打开时由触发变为挂起", async () => {
    const onFire = vi.fn();
    const tree = (scope: string) => (
      <>
        <Probe keys="k" onFire={onFire} options={{ scope }} />
        <Dialog open onClose={() => undefined} title="T" />
      </>
    );
    await render(tree("global"));
    await act(async () => undefined);
    await press("k");
    expect(onFire).toHaveBeenCalledTimes(1);
    await view!.rerender(tree("page"));
    await act(async () => undefined);
    await press("k");
    expect(onFire).toHaveBeenCalledTimes(1);
  });

  it("绑 Esc 在开发环境抛错", () => {
    expect(() => Probe({ keys: "shift+esc", onFire: () => undefined })).toThrow(/Esc/);
    expect(bindsEscape("mod+s, Escape")).toBe(true);
  });

  it("输入法组字中忽略", async () => {
    const onFire = vi.fn();
    await render(<Probe keys="k" onFire={onFire} />);
    await press("k", { isComposing: true });
    expect(onFire).not.toHaveBeenCalled();
  });

  it("输入框里默认忽略,enableOnFormTags 时触发", async () => {
    const onFire = vi.fn();
    const { rerender } = await render(<Probe keys="k" onFire={onFire} />);
    const field = q("field")!;
    field.focus();
    await press("k", {}, field);
    expect(onFire).not.toHaveBeenCalled();
    await rerender(<Probe keys="k" onFire={onFire} options={{ enableOnFormTags: true }} />);
    await press("k", {}, field);
    expect(onFire).toHaveBeenCalledTimes(1);
  });

});

describe("useHotkey 作用域与环境", () => {
  it("对话框打开时挂起 page 作用域,global 照常", async () => {
    const page = vi.fn();
    const global = vi.fn();
    await render(
      <>
        <Probe keys="k" onFire={page} />
        <Probe keys="j" onFire={global} options={{ scope: "global" }} />
        <Dialog open onClose={() => undefined} title="T" />
      </>,
    );
    await act(async () => undefined);
    await press("k");
    await press("j");
    expect(page).not.toHaveBeenCalled();
    expect(global).toHaveBeenCalledTimes(1);
  });

  it("自定义作用域在对话框打开时同样挂起", async () => {
    const onFire = vi.fn();
    await render(
      <>
        <Probe keys="n" onFire={onFire} options={{ scope: "table" }} />
        <Dialog open onClose={() => undefined} title="T" />
      </>,
    );
    await act(async () => undefined);
    await press("n");
    expect(onFire).not.toHaveBeenCalled();
  });

  it("非模态浮层不挂起;antd Modal 关闭后(面板仍留在 DOM)恢复", async () => {
    const onFire = vi.fn();
    const tree = (open: boolean) => (
      <>
        <Probe keys="k" onFire={onFire} />
        <div role="tooltip">提示</div>
        <Modal open={open} title="M" transitionName="" maskTransitionName="" />
      </>
    );
    await render(tree(true));
    await act(async () => undefined);
    await press("k");
    expect(onFire).not.toHaveBeenCalled();
    await view!.rerender(tree(false));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(document.querySelector('[aria-modal="true"]')).not.toBeNull();
    await press("k");
    expect(onFire).toHaveBeenCalledTimes(1);
  });

  it("触屏专用设备关闭", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(pointer: coarse)",
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
    }));
    const onFire = vi.fn();
    await render(<Probe keys="k" onFire={onFire} />);
    await press("k");
    expect(onFire).not.toHaveBeenCalled();
  });

  it("钉钉内关闭", async () => {
    vi.stubGlobal("navigator", { ...navigator, userAgent: "Mozilla/5.0 DingTalk/7.0.0" });
    const onFire = vi.fn();
    await render(<Probe keys="k" onFire={onFire} />);
    await press("k");
    expect(onFire).not.toHaveBeenCalled();
  });
});

describe("「?」与其它组合混排", () => {
  it("mod+s, ? :普通 S 不触发,Ctrl+S 与非美式 ? 触发", async () => {
    vi.spyOn(navigator, "platform", "get").mockReturnValue("Win32");
    const onFire = vi.fn();
    await render(<Probe keys="mod+s, ?" onFire={onFire} />);
    await press("s");
    expect(onFire).not.toHaveBeenCalled();
    await press("s", { ctrlKey: true });
    expect(onFire).toHaveBeenCalledTimes(1);
    await press("?", { shiftKey: true, code: "Minus" });
    expect(onFire).toHaveBeenCalledTimes(2);
    await press("?", { shiftKey: true, ctrlKey: true, code: "Minus" });
    expect(onFire).toHaveBeenCalledTimes(2);
  });

  it("ctrl+? 要求 Ctrl:无修饰的 ? 不触发", async () => {
    const onFire = vi.fn();
    await render(<Probe keys="ctrl+?" onFire={onFire} />);
    await press("?", { shiftKey: true, code: "Slash" });
    expect(onFire).not.toHaveBeenCalled();
    await press("?", { shiftKey: true, ctrlKey: true, code: "Slash" });
    expect(onFire).toHaveBeenCalledTimes(1);
  });
});

describe("formatHotkey", () => {
  it("mod 按平台显示", () => {
    expect(formatHotkey("mod+s", "MacIntel")).toEqual([["⌘", "S"]]);
    expect(formatHotkey("mod+shift+k, g", "Win32")).toEqual([["Ctrl", "Shift", "K"], ["G"]]);
    expect(formatHotkey("shift+/")).toEqual([["?"]]);
  });
});

describe("HotkeyProvider", () => {
  it("「?」打开帮助对话框,按作用域分组列出", async () => {
    await render(
      <HotkeyProvider testId="hk" scopeLabels={{ table: "表格" }}>
        <Probe keys="mod+s" onFire={() => undefined} options={{ description: "保存" }} />
        <Probe keys="n" onFire={() => undefined} options={{ description: "新建行", scope: "table" }} />
      </HotkeyProvider>,
    );
    // 德语布局:? = Shift+ß,code 是 Minus —— 按字符匹配照样打开。
    await press("?", { shiftKey: true, code: "Minus" });
    await act(async () => undefined);
    expect(q("hk-dialog")).not.toBeNull();
    expect(q("hk-group-page")!.textContent).toContain("保存");
    expect(q("hk-group-table")!.textContent).toContain("表格");
    expect(q("hk-group-global")!.textContent).toContain("显示快捷键");
    expect(q("hk-item-mod-s")!.textContent).toContain("保存");
    expect(q("hk-item-question")).not.toBeNull();
  });

  it("同键不同作用域、净化后相同的按键:帮助行 testId 互不重复", async () => {
    await render(
      <HotkeyProvider testId="hk">
        <Probe keys="n" onFire={() => undefined} options={{ description: "新建" }} />
        <Probe keys="n" onFire={() => undefined} options={{ description: "新建行", scope: "table" }} />
        <Probe keys="mod+s" onFire={() => undefined} options={{ description: "保存" }} />
        <Probe keys="mod-s" onFire={() => undefined} options={{ description: "另存" }} />
      </HotkeyProvider>,
    );
    await press("?", { shiftKey: true, code: "Slash" });
    await act(async () => undefined);
    const ids = Array.from(document.body.querySelectorAll("[data-test-id^='hk-item-']")).map((node) => node.getAttribute("data-test-id"));
    expect(ids.length).toBe(5);
    expect(new Set(ids).size).toBe(ids.length);
    expect(q("hk-item-n-table")!.textContent).toContain("新建行");
  });
});
