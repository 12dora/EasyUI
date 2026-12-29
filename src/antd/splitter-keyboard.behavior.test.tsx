// @vitest-environment happy-dom
/**
 * 用户风险:分隔条只能用鼠标拖,键盘用户无法调整分栏;按键与拖动走的回调 / 存储不一致;换了账号键后沿用上一个账号的尺寸。
 * 渲染真实 antd Splitter(不 mock)。happy-dom 没有布局:这里给 ResizeObserver 与 offsetWidth / offsetHeight 打桩,
 * 让 antd 量到容器尺寸(1000 × 500)—— 量不到时带 `min` 的面板会被 antd 判为不可拖。面板宽度因此以 px 出现,按容器换回百分比比较。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EasyAntdProviderZh } from "./provider-zh";
import { Splitter, type SplitterPanel } from "./splitter";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WIDTH = 1000;
const HEIGHT = 500;

/** 观察到元素即回报一次尺寸(rc-resize-observer 的监听在 observe 之后才登记,所以延后一个微任务)。 */
class SizedResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe(target: Element): void {
    void Promise.resolve().then(() => this.callback([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver));
  }
  unobserve(): void {}
  disconnect(): void {}
}

// 文件级桩:rc-resize-observer 在第一次观察时才创建全局唯一的观察者,必须赶在任何挂载之前。
vi.stubGlobal("ResizeObserver", SizedResizeObserver);
Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => WIDTH });
Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => HEIGHT });

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
  window.localStorage.clear();
});

const BOUNDED: SplitterPanel[] = [
  { key: "list", content: <p>列表</p>, defaultSize: "30%", min: "20%", max: "80%" },
  { key: "detail", content: <p>详情</p>, min: "20%", max: "80%" },
];

function panel(index: number): SplitterPanel {
  const found = BOUNDED[index];
  if (!found) throw new Error("no panel");
  return found;
}

function page(props: Partial<Parameters<typeof Splitter>[0]> = {}) {
  return (
    <EasyAntdProviderZh layer={false}>
      <Splitter panels={BOUNDED} testId="split" {...props} />
    </EasyAntdProviderZh>
  );
}

async function mountSplitter(props: Partial<Parameters<typeof Splitter>[0]> = {}): Promise<MountedView> {
  const mounted = await mount(page(props));
  await settle();
  return mounted;
}

/** 面板的占比(%):量到容器后 flex-basis 是 px,量到之前是 `"30%"`。 */
function share(host: HTMLElement, key: string, total = WIDTH): number {
  const basis = byTestId(host, `split-panel-${key}`).closest<HTMLElement>(".ant-splitter-panel")?.style.flexBasis ?? "";
  return basis.endsWith("%") ? parseFloat(basis) : (parseFloat(basis) / total) * 100;
}

function separator(host: HTMLElement): HTMLElement {
  const node = host.querySelector<HTMLElement>("[role='separator']");
  if (!node) throw new Error("no separator");
  return node;
}

async function press(target: HTMLElement, key: string, shiftKey = false): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
  });
  await settle();
}

describe("Splitter 键盘调整", () => {
  it("分隔条可聚焦、带名称与 ARIA 取值", async () => {
    view = await mountSplitter();
    const bar = separator(view.host);
    expect(bar.tabIndex).toBe(0);
    expect(bar.getAttribute("aria-label")).toBe("调整面板大小");
    expect(bar.getAttribute("aria-orientation")).toBe("vertical");
    expect(bar.getAttribute("aria-valuenow")).toBe("30");
    expect(bar.getAttribute("aria-valuemin")).toBe("20");
    expect(bar.getAttribute("aria-valuemax")).toBe("80");
  });

  it("方向键每次 2%,Shift 10%,Home / End 到边界,到边界后不再动;回调与存储同指针拖动", async () => {
    const onResize = vi.fn();
    const onResizeEnd = vi.fn();
    view = await mountSplitter({ persistKey: "kb", onResize, onResizeEnd });
    await press(separator(view.host), "ArrowRight");
    expect(share(view.host, "list")).toBeCloseTo(32);
    expect(onResize).toHaveBeenLastCalledWith([320, 680]);
    expect(onResizeEnd).toHaveBeenLastCalledWith([320, 680]);
    expect(window.localStorage.getItem("kb")).toBe(JSON.stringify({ panels: ["list", "detail"], sizes: [32, 68] }));
    await press(separator(view.host), "ArrowRight", true);
    expect(share(view.host, "list")).toBeCloseTo(42);
    await press(separator(view.host), "ArrowLeft");
    expect(share(view.host, "list")).toBeCloseTo(40);
    await press(separator(view.host), "End");
    expect(share(view.host, "list")).toBeCloseTo(80);
    onResize.mockClear();
    await press(separator(view.host), "ArrowRight");
    expect(onResize).not.toHaveBeenCalled();
    await press(separator(view.host), "Home");
    expect(share(view.host, "list")).toBeCloseTo(20);
  });

  it("没有 persistKey 也能键盘调整,且不写存储", async () => {
    view = await mountSplitter();
    await press(separator(view.host), "ArrowRight");
    expect(share(view.host, "list")).toBeCloseTo(32);
    expect(window.localStorage.length).toBe(0);
  });

  it('layout="vertical" 用上下键,左右键无效', async () => {
    view = await mountSplitter({ layout: "vertical" });
    expect(separator(view.host).getAttribute("aria-orientation")).toBe("horizontal");
    await press(separator(view.host), "ArrowRight");
    expect(share(view.host, "list", HEIGHT)).toBeCloseTo(30);
    await press(separator(view.host), "ArrowDown");
    expect(share(view.host, "list", HEIGHT)).toBeCloseTo(32);
  });

  it("两块面板 min 都是 50%:上下限重合即锁定,Home / End / 方向键都不动", async () => {
    const onResize = vi.fn();
    const half: SplitterPanel[] = [
      { key: "list", content: <p>列表</p>, min: "50%" },
      { key: "detail", content: <p>详情</p>, min: "50%" },
    ];
    view = await mountSplitter({ panels: half, onResize });
    for (const key of ["Home", "End", "ArrowLeft", "ArrowRight"]) await press(separator(view.host), key);
    expect(onResize).not.toHaveBeenCalled();
    expect(share(view.host, "list")).toBeCloseTo(50);
  });

  it("小数上下限:Home 停在 30.5%(不按取整后的 ARIA 值越界)", async () => {
    const onResize = vi.fn();
    const fractional: SplitterPanel[] = [
      { key: "list", content: <p>列表</p>, defaultSize: "40%", min: "30.5%" },
      { key: "detail", content: <p>详情</p>, max: "69.5%" },
    ];
    view = await mountSplitter({ panels: fractional, onResize });
    await press(separator(view.host), "Home");
    expect(onResize).toHaveBeenLastCalledWith([expect.closeTo(305, 6), expect.closeTo(695, 6)]);
    expect(share(view.host, "list")).toBeCloseTo(30.5, 6);
  });

  it("三块面板:只改分隔条两侧,第三块精确不变", async () => {
    const onResize = vi.fn();
    const three: SplitterPanel[] = [
      { key: "list", content: <p>列表</p>, defaultSize: "20.4%" },
      { key: "detail", content: <p>详情</p>, defaultSize: "30.3%" },
      { key: "side", content: <p>侧栏</p> },
    ];
    view = await mountSplitter({ panels: three, onResize });
    const [first] = Array.from(view.host.querySelectorAll<HTMLElement>("[role='separator']"));
    await press(first!, "ArrowRight");
    const [list, detail, side] = onResize.mock.calls.at(-1)![0] as number[];
    expect(list).toBeCloseTo(224, 6);
    expect(detail).toBeCloseTo(283, 6);
    expect(side).toBeCloseTo(493, 6);
    expect(share(view.host, "side")).toBeCloseTo(49.3, 6);
  });

  it("resizable: false:分隔条不进 tab 序,按键不改尺寸", async () => {
    view = await mountSplitter({ panels: [{ ...panel(0), resizable: false }, panel(1)] });
    expect(separator(view.host).tabIndex).toBe(-1);
    await press(separator(view.host), "ArrowRight");
    expect(share(view.host, "list")).toBeCloseTo(30);
  });
});

describe("Splitter 当前尺寸随 persistKey 与面板集合", () => {
  it("调整过 A 的尺寸后换成 B:取 B 的存储值;换成没存过的键:回到默认", async () => {
    window.localStorage.setItem("acct-a", JSON.stringify({ panels: ["list", "detail"], sizes: [25, 75] }));
    window.localStorage.setItem("acct-b", JSON.stringify({ panels: ["list", "detail"], sizes: [60, 40] }));
    view = await mountSplitter({ persistKey: "acct-a" });
    await press(separator(view.host), "ArrowRight");
    expect(share(view.host, "list")).toBeCloseTo(27);
    await view.rerender(page({ persistKey: "acct-b" }));
    await settle();
    expect(share(view.host, "list")).toBeCloseTo(60);
    await view.rerender(page({ persistKey: "acct-c" }));
    await settle();
    expect(share(view.host, "list")).toBeCloseTo(30);
  });

  it("面板集合换了(同数量不同 key)也不沿用旧尺寸", async () => {
    view = await mountSplitter();
    await press(separator(view.host), "ArrowRight");
    expect(share(view.host, "list")).toBeCloseTo(32);
    await view.rerender(page({ panels: [{ ...panel(0), key: "nav" }, { ...panel(1), key: "body" }] }));
    await settle();
    expect(share(view.host, "nav")).toBeCloseTo(30);
  });

  it("换了尺寸(加一块面板 / 换 persistKey)不重挂载面板内容:未提交的输入与节点保留", async () => {
    const withInput: SplitterPanel[] = [{ ...panel(0), content: <input data-test-id="draft" defaultValue="" /> }, panel(1)];
    view = await mountSplitter({ panels: withInput, persistKey: "draft-a" });
    await press(separator(view.host), "ArrowRight");
    const input = byTestId(view.host, "draft") as HTMLInputElement;
    input.value = "未提交";
    await view.rerender(page({ panels: [...withInput, { key: "side", content: <p>侧栏</p> }], persistKey: "draft-a" }));
    await settle();
    expect(byTestId(view.host, "draft")).toBe(input);
    expect(share(view.host, "list")).toBeCloseTo(30);
    await view.rerender(page({ panels: withInput, persistKey: "draft-b" }));
    await settle();
    expect(byTestId(view.host, "draft")).toBe(input);
    expect(input.value).toBe("未提交");
  });

  it("没有面板声明 defaultSize:拖过之后换键回到平分,不沿用 antd 内部记着的尺寸", async () => {
    const plain: SplitterPanel[] = [
      { key: "list", content: <p>列表</p> },
      { key: "detail", content: <p>详情</p> },
    ];
    view = await mountSplitter({ panels: plain, persistKey: "plain-a" });
    await press(separator(view.host), "ArrowRight");
    expect(share(view.host, "list")).toBeCloseTo(52);
    await view.rerender(page({ panels: plain, persistKey: "plain-b" }));
    await settle();
    expect(share(view.host, "list")).toBeCloseTo(50);
  });

  it("英文文案:分隔条名称随 locale", async () => {
    view = await mountSplitter({ locale: "en" });
    expect(separator(view.host).getAttribute("aria-label")).toBe("Resize panels");
  });
});
