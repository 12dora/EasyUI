// @vitest-environment happy-dom
/**
 * 用户风险:统计卡的数字滚完停在一个「差一点」的中间值、读屏把每一帧都念出来、
 * 或者系统开了「减少动态效果」还在滚。这里钉住:最终 DOM 文本严格等于 `format(value)`,
 * 读屏名称永远是最终值,reduced motion / MotionPolicy none 不滚,首次滚动等元素进入视口(观察器一直不回调的环境直接画终值);
 * 刷新数据默认不再滚(animateUpdates 才滚);服务端渲染水合后不出现「终值 → 0 → 终值」。
 */
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionEntryScope, MotionPolicy } from "../motion-policy";
import { loadMotionRuntime } from "../motion-runtime-loader";
import { AnimatedNumber } from "./animated-number";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
const originalObserver = Object.getOwnPropertyDescriptor(globalThis, "IntersectionObserver");

let view: MountedView | null = null;

function restore(target: object, name: string, descriptor: PropertyDescriptor | undefined) {
  if (descriptor) Object.defineProperty(target, name, descriptor);
  else delete (target as Record<string, unknown>)[name];
}

/** 可手动触发的 IntersectionObserver 替身。 */
class FakeObserver {
  static instances: FakeObserver[] = [];
  disconnected = false;
  targets: Element[] = [];
  constructor(private readonly callback: IntersectionObserverCallback) {
    FakeObserver.instances.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  disconnect() {
    this.disconnected = true;
  }
  unobserve() {}
  /** 模拟「初始回调还在任务队列里」:takeRecords 取走这批记录。 */
  queued: boolean | null = null;
  takeRecords() {
    if (this.queued === null) return [];
    const entries = this.targets.map((target) => ({ target, isIntersecting: this.queued }) as IntersectionObserverEntry);
    this.queued = null;
    return entries;
  }
  fire(isIntersecting: boolean) {
    const entries = this.targets.map((target) => ({ target, isIntersecting }) as IntersectionObserverEntry);
    this.callback(entries, this as unknown as IntersectionObserver);
  }
}

function useObserver(value: unknown) {
  Object.defineProperty(globalThis, "IntersectionObserver", { configurable: true, writable: true, value });
}

function root(): HTMLElement {
  const node = view?.host.querySelector("[role='img']");
  if (!(node instanceof HTMLElement)) throw new Error("缺少 AnimatedNumber 根节点");
  return node;
}

// 补间引擎在异步运行时里:先加载好,本文件的滚动用例才不依赖用例顺序(未加载时的行为见 animated-number.runtime-pending 测试)。
beforeAll(() => loadMotionRuntime());

beforeEach(() => {
  FakeObserver.instances = [];
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  restore(window, "matchMedia", originalMatchMedia);
  restore(globalThis, "IntersectionObserver", originalObserver);
});

describe("AnimatedNumber · reduced motion", () => {
  beforeEach(() => installReducedMotion(true));

  it("直接显示最终值;读屏名称在外层,动画层 aria-hidden", async () => {
    view = await mount(<AnimatedNumber value={1234} testId="kpi" />);
    const node = root();
    expect(node.getAttribute("aria-label")).toBe("1,234");
    expect(node.getAttribute("data-test-id")).toBe("kpi");
    expect(node.className).toContain("tabular-nums");
    const inner = node.querySelector("[aria-hidden='true']");
    expect(inner?.textContent).toBe("1,234");
    expect(node.textContent).toBe("1,234");
  });

  it("使用自定义 format,值变化立即跳到新值", async () => {
    const format = (n: number) => `${(n * 100).toFixed(0)}%`;
    view = await mount(<AnimatedNumber value={0.5} format={format} />);
    expect(root().textContent).toBe("50%");
    await view.rerender(<AnimatedNumber value={0.75} format={format} />);
    expect(root().textContent).toBe("75%");
    expect(root().getAttribute("aria-label")).toBe("75%");
  });

  it("不创建视口观察", async () => {
    useObserver(FakeObserver);
    view = await mount(<AnimatedNumber value={10} />);
    expect(FakeObserver.instances).toHaveLength(0);
  });
});

describe("AnimatedNumber · 正常动效", () => {
  beforeEach(() => installReducedMotion(false));

  it("没有 IntersectionObserver 时首帧即终值:不从 0 滚、不建观察器", async () => {
    useObserver(undefined);
    view = await mount(<AnimatedNumber value={1000} duration={0.05} />);
    expect(root().getAttribute("aria-label")).toBe("1,000");
    expect(root().textContent).toBe("1,000");
    await settle(100);
    expect(root().textContent).toBe("1,000");
  });

  it("刷新数据默认不滚:读屏名称与文本立即是新值", async () => {
    useObserver(undefined);
    view = await mount(<AnimatedNumber value={1000} duration={0.05} />);
    await settle(300);
    await view.rerender(<AnimatedNumber value={2500.5} duration={0.05} />);
    expect(root().getAttribute("aria-label")).toBe("2,500.5");
    expect(root().textContent).toBe("2,500.5");
  });

  it("animateUpdates:值变化也从当前值滚过去,结束停在新值", async () => {
    useObserver(undefined);
    view = await mount(<AnimatedNumber value={1000} duration={0.05} animateUpdates />);
    await settle(300);
    await view.rerender(<AnimatedNumber value={2000} duration={1} animateUpdates />);
    expect(root().getAttribute("aria-label")).toBe("2,000");
    await settle(60);
    expect(root().textContent).not.toBe("2,000");
    await view.rerender(<AnimatedNumber value={2000} duration={0.05} animateUpdates />);
    await settle(300);
    expect(root().textContent).toBe("2,000");
  });

  it("客户端新挂载:可见前停在 0(不先闪终值),可见后才滚动并断开观察", async () => {
    useObserver(FakeObserver);
    view = await mount(<AnimatedNumber value={42} duration={0.05} />);
    expect(root().textContent).toBe("0");
    expect(root().getAttribute("aria-label")).toBe("42");
    const observer = FakeObserver.instances.at(-1);
    expect(observer?.targets[0]).toBe(root());

    await act(async () => observer?.fire(false));
    await settle(150);
    expect(observer?.disconnected).toBe(false);
    expect(root().textContent).toBe("0");

    await act(async () => observer?.fire(true));
    expect(observer?.disconnected).toBe(true);
    await settle(300);
    expect(root().textContent).toBe("42");
  });

});

describe("AnimatedNumber · 观察器静默与排队", () => {
  beforeEach(() => installReducedMotion(false));

  it("观察器两帧内没给初始回调(happy-dom 式空壳):直接画终值,断开观察,迟到的可见回调不再重滚", async () => {
    useObserver(FakeObserver);
    view = await mount(<AnimatedNumber value={42} duration={0.05} />);
    const observer = FakeObserver.instances.at(-1);
    expect(observer?.targets[0]).toBe(root());
    await settle(150);
    expect(root().textContent).toBe("42");
    expect(root().getAttribute("aria-label")).toBe("42");
    expect(observer?.disconnected).toBe(true);
    await act(async () => observer?.fire(true));
    await settle(100);
    expect(root().textContent).toBe("42");
  });

  it("初始回调还排在任务队列里(忙碌首屏):两帧后 takeRecords 取到可见记录,照常滚动而不是跳终值", async () => {
    useObserver(FakeObserver);
    view = await mount(<AnimatedNumber value={42} duration={0.4} />);
    const observer = FakeObserver.instances.at(-1);
    if (observer) observer.queued = true;
    await settle(60);
    expect(observer?.disconnected).toBe(true);
    expect(root().textContent).not.toBe("42");
    await settle(600);
    expect(root().textContent).toBe("42");
  });

  it("排队记录是不可见:继续等可见,不落终值", async () => {
    useObserver(FakeObserver);
    view = await mount(<AnimatedNumber value={42} duration={0.05} />);
    const observer = FakeObserver.instances.at(-1);
    if (observer) observer.queued = false;
    await settle(150);
    expect(observer?.disconnected).toBe(false);
    expect(root().textContent).toBe("0");
    await act(async () => observer?.fire(true));
    await settle(300);
    expect(root().textContent).toBe("42");
  });

  it("环境自带的 IntersectionObserver(单测环境从不回调)也在一两帧后落到终值,不必包 MotionPolicy none", async () => {
    view = await mount(<AnimatedNumber value={4321} />);
    await settle(150);
    expect(root().textContent).toBe("4,321");
  });

  it("等待期间卸载:取消等待,不留观察器也不报错", async () => {
    useObserver(FakeObserver);
    view = await mount(<AnimatedNumber value={9} duration={0.05} />);
    const observer = FakeObserver.instances.at(-1);
    await view.unmount();
    view = null;
    expect(observer?.disconnected).toBe(true);
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 100));
    });
  });

});

describe("AnimatedNumber · 水合与关闭动效", () => {
  beforeEach(() => installReducedMotion(false));

  it("服务端渲染 + 水合:首屏终值保持,不回到 0 重滚", async () => {
    useObserver(FakeObserver);
    const host = document.createElement("div");
    host.innerHTML = renderToString(<AnimatedNumber value={42} duration={0.05} />);
    document.body.appendChild(host);
    expect(host.textContent).toBe("42");
    let hydrated: ReturnType<typeof hydrateRoot> | null = null;
    await act(async () => {
      hydrated = hydrateRoot(host, <AnimatedNumber value={42} duration={0.05} />);
    });
    await settle(100);
    expect(host.textContent).toBe("42");
    expect(FakeObserver.instances).toHaveLength(0);
    await act(async () => {
      hydrated?.unmount();
    });
    host.remove();
  });

  it("MotionPolicy none / motion=\"none\":不滚,直接是终值", async () => {
    useObserver(FakeObserver);
    view = await mount(
      <MotionPolicy level="none" mirrorToDocument={false}>
        <AnimatedNumber value={42} />
      </MotionPolicy>,
    );
    expect(root().textContent).toBe("42");
    await view.unmount();
    view = await mount(<AnimatedNumber value={43} motion="none" />);
    expect(root().textContent).toBe("43");
    expect(FakeObserver.instances).toHaveLength(0);
  });

  it("duration 为 0 时不滚动", async () => {
    useObserver(undefined);
    view = await mount(<AnimatedNumber value={7} duration={0} />);
    expect(root().textContent).toBe("7");
  });
});

describe("AnimatedNumber · 入场作用域", () => {
  beforeEach(() => installReducedMotion(false));

  it("MotionEntryScope entry={false} 之下(同分区切页签重挂)首帧即终值:不从 0 滚、不建观察器", async () => {
    useObserver(FakeObserver);
    view = await mount(
      <MotionEntryScope entry={false}>
        <AnimatedNumber value={42} duration={0.05} />
      </MotionEntryScope>,
    );
    expect(root().textContent).toBe("42");
    expect(FakeObserver.instances).toHaveLength(0);
  });
});
