// @vitest-environment happy-dom
/**
 * 用户风险:删掉一张卡 / 重排一行后,其余项瞬间跳到新位置(看不出发生了什么);或位移动画动了宽高、
 * 在级别 none / 减少动态下仍在动、普通重渲染也反复量尺寸打断动画。
 * happy-dom 没有布局与 WAAPI:按兄弟序号伪造位置(每项 100px 高),并替换 Element.animate 记录调用。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy, MOTION_PRESETS } from "../motion-policy";
import { CardGrid } from "./card-grid";
import { List, ListRow } from "./list-row";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface AnimateCall {
  target: HTMLElement;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
}

let view: MountedView | null = null;
let calls: AnimateCall[] = [];
let offsetReads = 0;
const originalAnimate = HTMLElement.prototype.animate;
const originalRect = HTMLElement.prototype.getBoundingClientRect;
const OFFSET_PROPS = ["offsetTop", "offsetLeft", "offsetParent"] as const;
const originalOffsets = OFFSET_PROPS.map((name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const);

function isItem(node: HTMLElement): boolean {
  const part = node.getAttribute("data-part");
  return part === "card-grid-item" || part === "list-row";
}

/** 排版位置:项按兄弟序号每 100px 一格,offsetParent 是所在容器;容器自身在原点。 */
function installOffsets(): void {
  Object.defineProperty(HTMLElement.prototype, "offsetTop", {
    configurable: true,
    get(this: HTMLElement) {
      offsetReads += 1;
      return isItem(this) && this.parentElement ? Array.from(this.parentElement.children).indexOf(this) * 100 : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetLeft", { configurable: true, get: () => 0 });
  Object.defineProperty(HTMLElement.prototype, "offsetParent", {
    configurable: true,
    get(this: HTMLElement) {
      return isItem(this) ? this.parentElement : null;
    },
  });
}

/**
 * 「此刻画在哪」:叠加了入场 translateY(8px) 与内层滚动 -200px 的视觉矩形。
 * 位移只能按排版位置算,这些偏移不能被当成位移。
 */
function visualRect(this: HTMLElement): DOMRect {
  const top = (isItem(this) && this.parentElement ? Array.from(this.parentElement.children).indexOf(this) * 100 : 0) + 8 - 200;
  return { x: 0, y: top, left: 0, top, width: 100, height: 100, right: 100, bottom: top + 100, toJSON: () => ({}) } as DOMRect;
}

beforeEach(() => {
  installReducedMotion(false);
  calls = [];
  offsetReads = 0;
  installOffsets();
  HTMLElement.prototype.getBoundingClientRect = visualRect;
  HTMLElement.prototype.animate = function (this: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    calls.push({ target: this, keyframes, options });
    return { cancel: vi.fn(), onfinish: null } as unknown as Animation;
  } as typeof HTMLElement.prototype.animate;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  for (const [name, descriptor] of originalOffsets) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
  HTMLElement.prototype.getBoundingClientRect = originalRect;
  HTMLElement.prototype.animate = originalAnimate;
  installReducedMotion(false);
});

function grid(keys: string[], props: { layout?: boolean } = {}) {
  return (
    <CardGrid testId="grid" {...props}>
      {keys.map((key) => (
        <div key={key} data-card={key}>
          {key}
        </div>
      ))}
    </CardGrid>
  );
}

function cardOf(key: string): HTMLElement {
  const node = view!.host.querySelector<HTMLElement>(`[data-card='${key}']`)?.parentElement;
  if (!node) throw new Error(`no card ${key}`);
  return node;
}

const moveMs = Math.round(MOTION_PRESETS.default.state.duration * 1000);

describe("CardGrid 位移(FLIP)", () => {
  it("删掉一张卡后,后面的卡从旧位置平移回来(只动 transform,state 档时长)", async () => {
    view = await mount(grid(["a", "b", "c"]));
    const c = cardOf("c");
    await view.rerender(grid(["a", "c"]));
    expect(calls.map((call) => call.target)).toEqual([c]);
    const [call] = calls;
    expect(call?.keyframes).toEqual([{ transform: "translate(0px, 100px)" }, { transform: "none" }]);
    expect(call?.options.duration).toBe(moveMs);
    expect(Object.keys(call?.keyframes[0] ?? {})).toEqual(["transform"]);
  });

  it("重渲染但项没变:不量尺寸、不播", async () => {
    view = await mount(grid(["a", "b"]));
    offsetReads = 0;
    await view.rerender(grid(["a", "b"]));
    expect(offsetReads).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("按排版位置量:入场 transform 与内层滚动不算位移,未移动的卡不跳", async () => {
    // 视觉矩形整体带 +8px(入场 translateY)与 -200px(滚动);若按视觉矩形量,a 也会被判为移动。
    view = await mount(grid(["a", "b", "c", "d"]));
    const [a, , c, d] = ["a", "b", "c", "d"].map(cardOf);
    await view.rerender(grid(["a", "c", "d"]));
    expect(calls.map((call) => call.target)).toEqual([c, d]);
    expect(calls.map((call) => call.keyframes[0]?.transform)).toEqual(["translate(0px, 100px)", "translate(0px, 100px)"]);
    expect(calls.some((call) => call.target === a)).toBe(false);
  });

  it("layout={false}、MotionPolicy none、系统减少动态:直接落位", async () => {
    view = await mount(grid(["a", "b", "c"], { layout: false }));
    await view.rerender(grid(["a", "c"], { layout: false }));
    expect(calls).toHaveLength(0);
    await view.unmount();

    view = await mount(<MotionPolicy level="none">{grid(["a", "b", "c"])}</MotionPolicy>);
    await view.rerender(<MotionPolicy level="none">{grid(["c", "a"])}</MotionPolicy>);
    expect(calls).toHaveLength(0);
    await view.unmount();

    installReducedMotion(true);
    view = await mount(grid(["a", "b", "c"]));
    await view.rerender(grid(["c", "b", "a"]));
    expect(calls).toHaveLength(0);
  });
});

function list(keys: string[], layout?: boolean) {
  return (
    <List layout={layout} testId="list">
      {keys.map((key) => (
        <ListRow key={key} title={key} testId={`row-${key}`} />
      ))}
    </List>
  );
}

describe("List layout", () => {
  it("默认不做位移;layout 打开后重排的行平移到新位置", async () => {
    view = await mount(list(["a", "b", "c"]));
    await view.rerender(list(["c", "a", "b"]));
    expect(calls).toHaveLength(0);
    await view.unmount();

    view = await mount(list(["a", "b", "c"], true));
    await view.rerender(list(["c", "a", "b"], true));
    const moved = calls.map((call) => [call.target.getAttribute("data-test-id"), call.keyframes[0]?.transform]);
    expect(moved).toEqual([
      ["row-c", "translate(0px, 200px)"],
      ["row-a", "translate(0px, -100px)"],
      ["row-b", "translate(0px, -100px)"],
    ]);
  });
});
