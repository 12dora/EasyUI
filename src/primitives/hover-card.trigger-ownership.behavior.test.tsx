// @vitest-environment happy-dom
/**
 * 用户风险:HoverCard 撤销补充属性时删掉宿主后来接管的 role / tabindex(读屏角色、Tab 序列丢失,且 React 不会自动补回);
 * 或者首次判定「不补」后再也不判,宿主把触发点改成可 Tab 后没有 button 角色,却带着 aria-expanded 与 Enter 处理。
 */
import { act, useState, type Ref } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { HoverCard } from "./hover-card";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

interface Case {
  interactive?: boolean;
  content?: string;
  role?: string;
  tabIndex?: number;
}

function card({ interactive = true, content = "名单", role, tabIndex }: Case) {
  return (
    <HoverCard interactive={interactive} content={content}>
      <span role={role} tabIndex={tabIndex} data-test-id="text">
        40 人
      </span>
    </HoverCard>
  );
}

async function render(first: Case): Promise<HTMLElement> {
  view = await mount(card(first));
  return byTestId(view.host, "text");
}

describe("HoverCard 触发点属性归属:宿主后来接管", () => {
  it("宿主改写 role 的同时关掉 interactive:宿主的 role 保留", async () => {
    const text = await render({ tabIndex: 0 });
    expect(text.getAttribute("role")).toBe("button");
    await view!.rerender(card({ tabIndex: 0, role: "link", interactive: false }));
    expect(text.getAttribute("role")).toBe("link");
  });

  it("宿主接管为同值 role=button 后内容变空:不删", async () => {
    const text = await render({ tabIndex: 0 });
    await view!.rerender(card({ tabIndex: 0, role: "button" }));
    await view!.rerender(card({ tabIndex: 0, role: "button", content: "" }));
    expect(text.getAttribute("role")).toBe("button");
  });

  it("宿主接管为同值 tabIndex=0 后内容变空:tabindex 保留,库补的 role 撤掉", async () => {
    const text = await render({});
    expect(text.getAttribute("tabindex")).toBe("0");
    expect(text.getAttribute("role")).toBe("button");
    await view!.rerender(card({ tabIndex: 0 }));
    await view!.rerender(card({ tabIndex: 0, content: "" }));
    expect(text.getAttribute("tabindex")).toBe("0");
    expect(text.hasAttribute("role")).toBe(false);
  });

  it("宿主改写 tabIndex 的同时清空内容:宿主的 tabindex 保留", async () => {
    const text = await render({});
    await view!.rerender(card({ tabIndex: 2, content: "" }));
    expect(text.getAttribute("tabindex")).toBe("2");
  });

  it("宿主接管后卸载:宿主的属性不被清理函数删掉", async () => {
    const text = await render({});
    await view!.rerender(card({ tabIndex: 0, role: "button" }));
    await view!.rerender(<span />);
    expect(text.getAttribute("tabindex")).toBe("0");
    expect(text.getAttribute("role")).toBe("button");
  });
});

describe("HoverCard 触发点属性:每次提交重新判定", () => {
  it("宿主 tabIndex -1 → 0:补上 role=button;再回 -1 撤掉", async () => {
    const text = await render({ tabIndex: -1 });
    expect(text.hasAttribute("role")).toBe(false);
    await view!.rerender(card({ tabIndex: 0 }));
    expect(text.getAttribute("role")).toBe("button");
    await view!.rerender(card({ tabIndex: -1 }));
    expect(text.hasAttribute("role")).toBe(false);
    expect(text.getAttribute("tabindex")).toBe("-1");
  });

  it("宿主删掉自己的 role:库补 role=button", async () => {
    const text = await render({ tabIndex: 0, role: "link" });
    expect(text.getAttribute("role")).toBe("link");
    await view!.rerender(card({ tabIndex: 0 }));
    expect(text.getAttribute("role")).toBe("button");
  });

  it("宿主删掉自己的 tabIndex:库补 tabindex=0", async () => {
    const text = await render({ tabIndex: -1 });
    await view!.rerender(card({}));
    expect(text.getAttribute("tabindex")).toBe("0");
    expect(text.getAttribute("role")).toBe("button");
  });
});

let takeOver: (() => void) | null = null;

/** 自己重渲染(HoverCard 不重新提交)时写上 role / tabIndex 的触发点组件。 */
function SelfTakingChip({ ref }: { ref?: Ref<HTMLSpanElement> }) {
  const [taken, setTaken] = useState(false);
  takeOver = () => setTaken(true);
  return (
    <span ref={ref} role={taken ? "button" : undefined} tabIndex={taken ? 0 : undefined} data-test-id="text">
      40 人
    </span>
  );
}

describe("HoverCard 触发点属性:提交之间交还", () => {
  it("子组件自己写上两项(HoverCard 不重渲染):观察器立即断开,之后内容变空也不删", async () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    const node = (content: string) => (
      <HoverCard interactive content={content}>
        <SelfTakingChip />
      </HoverCard>
    );
    view = await mount(node("名单"));
    const text = byTestId(view.host, "text");
    expect(text.getAttribute("tabindex")).toBe("0");
    expect(text.getAttribute("role")).toBe("button");
    expect(disconnect).not.toHaveBeenCalled();
    await act(async () => takeOver!());
    expect(disconnect).toHaveBeenCalledTimes(1);
    await view.rerender(node(""));
    expect(text.getAttribute("tabindex")).toBe("0");
    expect(text.getAttribute("role")).toBe("button");
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
