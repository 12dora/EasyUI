// @vitest-environment happy-dom
/**
 * 用户风险:新通知进来或一条被关掉时,其余通知瞬间跳一格;级别 none / 减少动态下仍在动,或动了宽高。
 * happy-dom 没有布局与 WAAPI:通知按兄弟序号贴底排列(每张 100px),并替换 Element.animate 记录调用。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { toast } from "../toast";
import { Toaster } from "./toaster";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface AnimateCall {
  target: HTMLElement;
  keyframes: Keyframe[];
}

let view: MountedView | null = null;
let calls: AnimateCall[] = [];
const originalAnimate = HTMLElement.prototype.animate;
const OFFSET_PROPS = ["offsetTop", "offsetLeft", "offsetParent"] as const;
const originalOffsets = OFFSET_PROPS.map((name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const);

const isCard = (node: HTMLElement): boolean => node.hasAttribute("data-toast-id");

/** 栈贴底:卡片自下而上排,第 i 张的 top = 1000 − (总数 − i) × 100;offsetParent 是栈容器。 */
function installBottomAnchoredOffsets(): void {
  Object.defineProperty(HTMLElement.prototype, "offsetTop", {
    configurable: true,
    get(this: HTMLElement) {
      const parent = this.parentElement;
      if (!isCard(this) || !parent) return 0;
      const siblings = Array.from(parent.children);
      return 1000 - (siblings.length - siblings.indexOf(this)) * 100;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetLeft", { configurable: true, get: () => 0 });
  Object.defineProperty(HTMLElement.prototype, "offsetParent", {
    configurable: true,
    get(this: HTMLElement) {
      return isCard(this) ? this.parentElement : null;
    },
  });
}

beforeEach(() => {
  installReducedMotion(false);
  calls = [];
  installBottomAnchoredOffsets();
  HTMLElement.prototype.animate = function (this: HTMLElement, keyframes: Keyframe[]) {
    calls.push({ target: this, keyframes });
    return { cancel: vi.fn(), onfinish: null } as unknown as Animation;
  } as typeof HTMLElement.prototype.animate;
});

afterEach(async () => {
  toast.clear();
  await view?.unmount();
  view = null;
  for (const [name, descriptor] of originalOffsets) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
  HTMLElement.prototype.animate = originalAnimate;
  installReducedMotion(false);
});

const card = (id: string): HTMLElement => document.body.querySelector<HTMLElement>(`[data-toast-id="${id}"]`)!;
const callsFor = (id: string): AnimateCall[] => calls.filter((call) => call.target === card(id));

async function pushAndSettle(id: string): Promise<void> {
  toast.info(id, { id, duration: 0 });
  await settle();
}

describe("Toaster stack settle", () => {
  it("a new toast pushes the existing one up with a transform-only FLIP; the newcomer does not play it", async () => {
    view = await mount(<Toaster labels={{ dismiss: "close" }} />);
    await pushAndSettle("a");
    expect(calls).toHaveLength(0);
    await pushAndSettle("b");
    const moved = callsFor("a");
    expect(moved).toHaveLength(1);
    expect(moved[0]!.keyframes).toEqual([{ transform: "translate(0px, 100px)" }, { transform: "none" }]);
    expect(callsFor("b")).toHaveLength(0);
  });

  it("dismissing the lower toast drops the upper one into its place", async () => {
    view = await mount(<Toaster labels={{ dismiss: "close" }} />);
    await pushAndSettle("a");
    await pushAndSettle("b");
    calls = [];
    toast.dismiss("b");
    await settle();
    const moved = callsFor("a");
    expect(moved).toHaveLength(1);
    expect(moved[0]!.keyframes[0]).toEqual({ transform: "translate(0px, -100px)" });
  });

  it("motion none: toasts settle instantly, no animation is created", async () => {
    view = await mount(<Toaster motion="none" labels={{ dismiss: "close" }} />);
    await pushAndSettle("a");
    await pushAndSettle("b");
    expect(calls).toHaveLength(0);
  });

  it("prefers-reduced-motion: no animation is created", async () => {
    installReducedMotion(true);
    view = await mount(<Toaster labels={{ dismiss: "close" }} />);
    await pushAndSettle("a");
    await pushAndSettle("b");
    expect(calls).toHaveLength(0);
  });

  it("the stack column is bottom-anchored inside a fixed full-height box so card positions are measurable", async () => {
    view = await mount(<Toaster testId="tz" labels={{ dismiss: "close" }} />);
    const stack = document.body.querySelector<HTMLElement>("[data-toaster]")!;
    expect(stack.className).toContain("justify-end");
    expect(stack.className).toContain("inset-y-0");
  });

  it("cards keep their own height (shrink-0) so a tall stack never squeezes message text", async () => {
    view = await mount(<Toaster labels={{ dismiss: "close" }} />);
    await pushAndSettle("a");
    expect(card("a").className.split(/\s+/)).toContain("shrink-0");
  });

  it("a toast that slid away from a resting pointer is no longer held: hover is re-tested after the settle", async () => {
    view = await mount(<Toaster labels={{ dismiss: "close" }} />);
    toast.info("a", { id: "a", duration: 300 });
    await settle();
    const place = (node: HTMLElement, top: number) => {
      node.getBoundingClientRect = () => ({ left: 100, right: 300, top, bottom: top + 60, x: 100, y: top, width: 200, height: 60, toJSON: () => ({}) });
    };
    place(card("a"), 100);
    await act(async () => {
      document.dispatchEvent(new MouseEvent("pointermove", { clientX: 150, clientY: 130 }));
      await new Promise((resolve) => window.setTimeout(resolve, 40));
    });
    await settle(450);
    expect(card("a")).not.toBeNull();
    // 新卡进来,a 平移走;指针没动。
    toast.info("b", { id: "b", duration: 0 });
    await settle(20);
    place(card("a"), 400);
    // act 作用域内的更新要到作用域结束才提交,所以分段等。
    for (let i = 0; i < 20 && document.body.querySelector('[data-toast-id="a"]'); i += 1) await settle(100);
    expect(document.body.querySelector('[data-toast-id="a"]')).toBeNull();
  });
});
