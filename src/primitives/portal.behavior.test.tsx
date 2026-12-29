// @vitest-environment happy-dom
/**
 * User risk: 工作区 `.easy-workspace` 是 container 容器,浮层留在里面会被裁剪、fixed 定位跑偏;
 * Portal 必须把浮层搬到 body(或宿主指定容器),服务端渲染不输出内容。
 */
import { act, useRef, useState } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { AnchoredPopover } from "./anchored-popover";
import { Portal, PortalContainerProvider } from "./portal";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("Portal", () => {
  it("默认挂到 document.body,不在调用方容器内", async () => {
    view = await mount(
      <div className="easy-workspace" data-test-id="ws">
        <Portal>
          <span data-test-id="ported">浮层</span>
        </Portal>
      </div>,
    );
    const ported = byTestId(document.body, "ported");
    expect(byTestId(view.host, "ws").contains(ported)).toBe(false);
    expect(ported.parentElement).toBe(document.body);
  });

  it("container 属性优先于 PortalContainerProvider", async () => {
    const fromProvider = document.createElement("div");
    const fromProp = document.createElement("div");
    document.body.append(fromProvider, fromProp);
    view = await mount(
      <PortalContainerProvider container={fromProvider}>
        <Portal>
          <span data-test-id="a">A</span>
        </Portal>
        <Portal container={() => fromProp}>
          <span data-test-id="b">B</span>
        </Portal>
      </PortalContainerProvider>,
    );
    expect(fromProvider.contains(byTestId(document.body, "a"))).toBe(true);
    expect(fromProp.contains(byTestId(document.body, "b"))).toBe(true);
    fromProvider.remove();
    fromProp.remove();
  });

  it("disabled 时原地渲染", async () => {
    view = await mount(
      <Portal disabled>
        <span data-test-id="inline">原地</span>
      </Portal>,
    );
    expect(view.host.contains(byTestId(view.host, "inline"))).toBe(true);
  });

  it("服务端渲染不输出内容", () => {
    const html = renderToString(
      <div>
        <Portal>
          <span>浮层</span>
        </Portal>
      </div>,
    );
    expect(html).toBe("<div></div>");
  });
});

function AnchoredDemo() {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="easy-workspace">
      <button ref={anchorRef} type="button" data-test-id="anchor" onClick={() => setOpen(true)}>
        打开
      </button>
      <AnchoredPopover open={open} anchorRef={anchorRef} onDismiss={() => setOpen(false)} testId="panel">
        <button type="button" data-test-id="inside">
          里面
        </button>
      </AnchoredPopover>
      <span data-test-id="outside">外面</span>
    </div>
  );
}

describe("AnchoredPopover", () => {
  it("portal 到 body、fixed 定位、带进场类与层级", async () => {
    view = await mount(<AnchoredDemo />);
    await click(byTestId(view.host, "anchor"));
    const panel = byTestId(document.body, "panel");
    expect(view.host.contains(panel)).toBe(false);
    expect(panel.style.position).toBe("fixed");
    expect(panel.className).toContain("easy-popover-enter");
    expect(panel.className).toContain("z-[1050]");
    expect(panel.getAttribute("data-part")).toBe("anchored-popover");
    expect(panel.getAttribute("data-placement")).toBe("bottom-start");
  });

  it("点里面不关、点外面关闭;Esc 关闭", async () => {
    view = await mount(<AnchoredDemo />);
    await click(byTestId(view.host, "anchor"));
    await click(byTestId(document.body, "inside"));
    await pointerDown(byTestId(document.body, "inside"));
    expect(document.querySelector("[data-test-id='panel']")).not.toBeNull();

    await pointerDown(byTestId(view.host, "outside"));
    expect(document.querySelector("[data-test-id='panel']")).toBeNull();

    await click(byTestId(view.host, "anchor"));
    await escape(document.body);
    expect(document.querySelector("[data-test-id='panel']")).toBeNull();
  });

  it("浮层内有焦点时关闭,焦点还给锚点", async () => {
    view = await mount(<AnchoredDemo />);
    const anchor = byTestId(view.host, "anchor");
    await click(anchor);
    const inside = byTestId(document.body, "inside");
    inside.focus();
    await escape(inside);
    expect(document.activeElement).toBe(anchor);
  });
});

async function pointerDown(target: Element) {
  await act(async () => {
    target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  });
}

async function escape(target: Element) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}
