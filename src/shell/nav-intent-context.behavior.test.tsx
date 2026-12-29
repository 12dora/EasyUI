// @vitest-environment happy-dom
/**
 * 用户风险:宿主每次渲染传新的 `onIntent` / `onPrefetch` 就让整棵侧栏重绘(一屏几十个入口全部重渲染);
 * 或通道换了引用却还在调旧处理函数(意图记到上一次的 setState 上);
 * 带修饰键 / 中键 / `target="_blank"` 的点击也被记成意图,选中标记停在用户没去的入口上;没挂 Provider 时抛错;
 * 一次悬停 + 点击 / 一次点按把 `onPrefetch` 打两三遍(宿主在里面预热数据就是重复请求);
 * 外壳的 `onNavigate` 与链接自己都记意图时,一次点击记两次。
 */
import { act, memo, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { NavIntentProvider, navIntentTarget, useNavIntentChannel, type NavIntentChannel } from "./nav-intent-context";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

/** 记下每次渲染拿到的通道:memo 子树只有通道变了才会重渲染。 */
const seen: NavIntentChannel[] = [];
const Probe = memo(function Probe() {
  const channel = useNavIntentChannel();
  seen.push(channel);
  const orders = navIntentTarget(channel, "/app/orders");
  const report = navIntentTarget(channel, "/files/report", "_blank");
  return (
    <ul>
      <li data-test-id="item">
        <a href="/app/orders" data-test-id="link" {...orders.prefetchHandlers} onClick={orders.onLinkClick}>
          订单
        </a>
      </li>
      <li>
        <a href="/files/report" target="_blank" data-test-id="blank" {...report.prefetchHandlers} onClick={report.onLinkClick}>
          报表
        </a>
      </li>
      {/* 宿主包一层拦截点击(未保存提示):先 preventDefault 再交给链接。 */}
      <li onClickCapture={(event) => event.preventDefault()}>
        <a href="/app/orders" data-test-id="guarded" onClick={orders.onLinkClick}>
          订单(拦截)
        </a>
      </li>
    </ul>
  );
});

function click(element: HTMLElement, init: MouseEventInit = {}): void {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init }));
}

/** 拦下 happy-dom 的真实导航(冒泡到 document 再拦,不影响捕获阶段的判断)。 */
async function withSwallowedClicks(run: () => Promise<void>): Promise<void> {
  const swallow = (event: Event) => event.preventDefault();
  document.addEventListener("click", swallow);
  try {
    await run();
  } finally {
    document.removeEventListener("click", swallow);
  }
}

describe("NavIntentProvider", () => {
  it("处理函数每次渲染都换新:通道引用不变,导航子树不重绘,调用的是最新的处理函数", async () => {
    seen.length = 0;
    const calls: string[] = [];
    let bump: () => void = () => undefined;
    function Host({ children }: { children: ReactNode }) {
      const [round, setRound] = useState(0);
      bump = () => setRound((value) => value + 1);
      return (
        <NavIntentProvider onIntent={(href) => calls.push(`intent${round}:${href}`)} onPrefetch={(href) => calls.push(`prefetch${round}:${href}`)}>
          {children}
        </NavIntentProvider>
      );
    }
    view = await mount(
      <Host>
        <Probe />
      </Host>,
    );
    await act(async () => bump());
    await act(async () => bump());
    expect(seen).toHaveLength(1);
    await withSwallowedClicks(async () => {
      await act(async () => {
        byTestId(view!.host, "link").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
        click(byTestId(view!.host, "link"));
      });
    });
    expect(calls).toEqual(["prefetch2:/app/orders", "intent2:/app/orders"]);
  });

  it.each([
    ["⌘", { metaKey: true }],
    ["Ctrl", { ctrlKey: true }],
    ["Shift", { shiftKey: true }],
    ["Alt", { altKey: true }],
    ["中键", { button: 1 }],
  ])("%s 点击不记意图", async (_name, init) => {
    const onIntent = vi.fn();
    view = await mount(
      <NavIntentProvider onIntent={onIntent}>
        <Probe />
      </NavIntentProvider>,
    );
    await withSwallowedClicks(async () => {
      await act(async () => click(byTestId(view!.host, "link"), init));
    });
    expect(onIntent).not.toHaveBeenCalled();
  });

  it("target=_blank 的链接点击不记意图;聚焦仍预取", async () => {
    const onIntent = vi.fn();
    const onPrefetch = vi.fn();
    view = await mount(
      <NavIntentProvider onIntent={onIntent} onPrefetch={onPrefetch}>
        <Probe />
      </NavIntentProvider>,
    );
    const blank = byTestId(view.host, "blank");
    await withSwallowedClicks(async () => {
      await act(async () => {
        blank.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
        click(blank);
      });
    });
    expect(onPrefetch).toHaveBeenCalledWith("/files/report");
    expect(onIntent).not.toHaveBeenCalled();
  });

  it("宿主先拦下(preventDefault)的点击不记意图", async () => {
    const onIntent = vi.fn();
    view = await mount(
      <NavIntentProvider onIntent={onIntent}>
        <Probe />
      </NavIntentProvider>,
    );
    await act(async () => click(byTestId(view!.host, "guarded")));
    expect(onIntent).not.toHaveBeenCalled();
  });

  it("没挂 Provider:通道什么也不做,不抛", async () => {
    seen.length = 0;
    view = await mount(<Probe />);
    await withSwallowedClicks(async () => {
      await act(async () => click(byTestId(view!.host, "link")));
    });
    expect(() => seen.at(-1)?.prefetch("/a", "pointer")).not.toThrow();
  });
});

function pointer(target: Element, type: "pointerover" | "pointerout", pointerType: string): void {
  // React 的 onPointerEnter / onPointerLeave 由冒泡的 pointerover / pointerout 合成。
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, relatedTarget: null }));
}

function focus(target: Element, type: "focusin" | "focusout"): void {
  target.dispatchEvent(new FocusEvent(type, { bubbles: true }));
}

describe("预取去重:同一 href 一次接触只预取一次", () => {
  async function mountProbe(onPrefetch: (href: string) => void) {
    view = await mount(
      <NavIntentProvider onPrefetch={onPrefetch}>
        <Probe />
      </NavIntentProvider>,
    );
    return byTestId(view.host, "link");
  }

  it("鼠标移入后点击(移入 + 聚焦)只预取一次;移开、失焦后再移入重新预取", async () => {
    const onPrefetch = vi.fn();
    const link = await mountProbe(onPrefetch);
    await act(async () => {
      pointer(link, "pointerover", "mouse");
      focus(link, "focusin");
    });
    expect(onPrefetch).toHaveBeenCalledTimes(1);
    // 只移开、焦点还在:同一次接触,回来不再预取。
    await act(async () => {
      pointer(link, "pointerout", "mouse");
      pointer(link, "pointerover", "mouse");
    });
    expect(onPrefetch).toHaveBeenCalledTimes(1);
    await act(async () => {
      pointer(link, "pointerout", "mouse");
      focus(link, "focusout");
      pointer(link, "pointerover", "mouse");
    });
    expect(onPrefetch).toHaveBeenCalledTimes(2);
  });

  it("触摸点按(pointerenter → 抬手 pointerleave → 聚焦)只预取一次", async () => {
    const onPrefetch = vi.fn();
    const link = await mountProbe(onPrefetch);
    await act(async () => {
      pointer(link, "pointerover", "touch");
      pointer(link, "pointerout", "touch");
      focus(link, "focusin");
    });
    expect(onPrefetch).toHaveBeenCalledTimes(1);
    expect(onPrefetch).toHaveBeenCalledWith("/app/orders");
  });

  it("换到另一个链接就是新的接触", async () => {
    const onPrefetch = vi.fn();
    const link = await mountProbe(onPrefetch);
    await act(async () => {
      focus(link, "focusin");
      focus(byTestId(view!.host, "blank"), "focusin");
      focus(link, "focusin");
    });
    expect(onPrefetch.mock.calls.map(([href]) => href)).toEqual(["/app/orders", "/files/report", "/app/orders"]);
  });

  it("没给 onPrefetch:走链接自己的 fallback,同样去重", async () => {
    const fallback = vi.fn();
    function Own() {
      const target = navIntentTarget(useNavIntentChannel(), "/app/own", undefined, fallback);
      return (
        <a href="/app/own" data-test-id="own" {...target.prefetchHandlers}>
          自己
        </a>
      );
    }
    view = await mount(
      <NavIntentProvider onIntent={() => undefined}>
        <Own />
      </NavIntentProvider>,
    );
    const own = byTestId(view.host, "own");
    await act(async () => {
      pointer(own, "pointerover", "mouse");
      focus(own, "focusin");
    });
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith("/app/own");
  });
});

describe("同一次点击只记一次意图", () => {
  it("外壳的 onNavigate 与链接自己都调 onLinkClick:记一次", async () => {
    const onIntent = vi.fn();
    function Twice() {
      const channel = useNavIntentChannel();
      const shell = navIntentTarget(channel, "/app/orders");
      const link = navIntentTarget(channel, "/app/orders");
      return (
        <a
          href="/app/orders"
          data-test-id="twice"
          onClick={(event) => {
            shell.onLinkClick(event);
            link.onLinkClick(event);
          }}
        >
          订单
        </a>
      );
    }
    view = await mount(
      <NavIntentProvider onIntent={onIntent}>
        <Twice />
      </NavIntentProvider>,
    );
    await withSwallowedClicks(async () => {
      await act(async () => click(byTestId(view!.host, "twice")));
      await act(async () => click(byTestId(view!.host, "twice")));
    });
    // 两次点击各记一次。
    expect(onIntent).toHaveBeenCalledTimes(2);
  });
});
