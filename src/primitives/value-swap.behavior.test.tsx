// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_STATE_MS } from "../motion";
import { MotionPolicy } from "../motion-policy";
import { useSwapSequence, ValueSwap, type ValueSwapProps } from "./value-swap";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  installReducedMotion(false);
  vi.restoreAllMocks();
  await view?.unmount();
  view = null;
});

function swap(value: string, props: Partial<ValueSwapProps> = {}) {
  return (
    <ValueSwap value={value} testId="v" {...props}>
      {`内容${value}`}
    </ValueSwap>
  );
}

const FULL = MOTION_STATE_MS.out + MOTION_STATE_MS.in + 40;

describe("ValueSwap 先出后入", () => {
  it("换值时旧内容先淡出,再换新内容淡入,最后 steady", async () => {
    view = await mount(swap("A"));
    const el = byTestId(view.host, "v");
    expect(el.dataset.swapPhase).toBe("steady");
    await view.rerender(swap("B"));
    expect(el.dataset.swapPhase).toBe("out");
    expect(el.textContent).toBe("内容A");
    expect(el.className).toContain("easy-value-swap-out");
    await settle(MOTION_STATE_MS.out + 20);
    expect(el.dataset.swapPhase).toBe("in");
    expect(el.textContent).toBe("内容B");
    await settle(MOTION_STATE_MS.in + 20);
    expect(el.dataset.swapPhase).toBe("steady");
    expect(el.textContent).toBe("内容B");
  });

  it("同一个值的内容更新直接替换,不播动画", async () => {
    view = await mount(<ValueSwap value="k" testId="v">一</ValueSwap>);
    await view.rerender(<ValueSwap value="k" testId="v">二</ValueSwap>);
    const el = byTestId(view.host, "v");
    expect(el.dataset.swapPhase).toBe("steady");
    expect(el.textContent).toBe("二");
  });

  it("缺省 children 时显示 value 本身", async () => {
    view = await mount(<ValueSwap value={42} testId="v" />);
    expect(byTestId(view.host, "v").textContent).toBe("42");
  });

  it("A→B→A 在淡出途中回到 A:停在 A 的 steady,不卡在透明", async () => {
    view = await mount(swap("A"));
    await view.rerender(swap("B"));
    await settle(MOTION_STATE_MS.out / 2);
    await view.rerender(swap("A"));
    const el = byTestId(view.host, "v");
    expect(el.dataset.swapPhase).toBe("steady");
    await settle(FULL);
    expect(el.dataset.swapPhase).toBe("steady");
    expect(el.textContent).toBe("内容A");
  });

  it("换值期间锁住旧内容高度,结束后释放", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ height: 48 } as DOMRect);
    view = await mount(swap("A"));
    const el = byTestId(view.host, "v");
    expect(el.style.minHeight).toBe("");
    await view.rerender(swap("B"));
    expect(el.style.minHeight).toBe("48px");
    await settle(MOTION_STATE_MS.out + 20);
    expect(el.style.minHeight).toBe("48px");
    await settle(MOTION_STATE_MS.in + 20);
    expect(el.style.minHeight).toBe("");
  });

  it("静态 minHeight 与锁住的高度取大者", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ height: 20 } as DOMRect);
    view = await mount(swap("A", { minHeight: 32 }));
    const el = byTestId(view.host, "v");
    expect(el.style.minHeight).toBe("32px");
    await view.rerender(swap("B", { minHeight: 32 }));
    expect(el.style.minHeight).toBe("32px");
  });

  it("as=span 渲染行内 inline-block", async () => {
    view = await mount(swap("A", { as: "span" }));
    const el = byTestId(view.host, "v");
    expect(el.tagName).toBe("SPAN");
    expect(el.className).toContain("inline-block");
  });
});

describe("ValueSwap 动效策略", () => {
  it("motion=none、级别 none、减少动态时立即替换", async () => {
    view = await mount(swap("A", { motion: "none" }));
    await view.rerender(swap("B", { motion: "none" }));
    expect(byTestId(view.host, "v").textContent).toBe("内容B");
    expect(byTestId(view.host, "v").dataset.swapPhase).toBe("steady");
    await view.unmount();

    view = await mount(<MotionPolicy level="none">{swap("A")}</MotionPolicy>);
    await view.rerender(<MotionPolicy level="none">{swap("B")}</MotionPolicy>);
    expect(byTestId(view.host, "v").textContent).toBe("内容B");
    await view.unmount();

    installReducedMotion(true);
    view = await mount(swap("A"));
    await view.rerender(swap("B"));
    expect(byTestId(view.host, "v").dataset.swapPhase).toBe("steady");
    expect(byTestId(view.host, "v").textContent).toBe("内容B");
  });

  it("subtle 写入更短的内联时长,默认级别不写", async () => {
    view = await mount(swap("A"));
    expect(byTestId(view.host, "v").style.transitionDuration).toBe("");
    await view.unmount();
    view = await mount(swap("A", { motion: "subtle" }));
    const duration = parseFloat(byTestId(view.host, "v").style.transitionDuration);
    expect(duration).toBeGreaterThan(0);
    expect(duration).toBeLessThan(0.16);
  });
});

/** 宿主自定义元素:antd 表格 body wrapper 那样的 <tbody>,只换行。 */
function SwapBody({ generation, motion }: { generation: number; motion?: "none" }) {
  const swap = useSwapSequence(generation, {
    content: (
      <tr>
        <td>{`第${generation}批`}</td>
      </tr>
    ),
    holdAs: "height",
    motion,
  });
  return (
    <table>
      <tbody {...swap.swapProps} className={`${swap.swapProps.className} rows`} data-test-id="body">
        {swap.content}
      </tbody>
    </table>
  );
}

describe("useSwapSequence 自定义元素", () => {
  it("tbody 套用同一套先出后入:阶段类、旧内容保留、height 锁高", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ height: 64 } as DOMRect);
    view = await mount(<SwapBody generation={1} />);
    const body = byTestId(view.host, "body");
    expect(body.className).toBe("easy-value-swap easy-value-swap-steady rows");
    expect(body.style.height).toBe("");
    await view.rerender(<SwapBody generation={2} />);
    expect(body.dataset.swapPhase).toBe("out");
    expect(body.className).toContain("easy-value-swap-out");
    expect(body.textContent).toBe("第1批");
    expect(body.style.height).toBe("64px");
    expect(body.style.minHeight).toBe("");
    await settle(MOTION_STATE_MS.out + 20);
    expect(body.dataset.swapPhase).toBe("in");
    expect(body.textContent).toBe("第2批");
    await settle(MOTION_STATE_MS.in + 20);
    expect(body.dataset.swapPhase).toBe("steady");
    expect(body.style.height).toBe("");
  });

  it("motion=none 时立即替换内容", async () => {
    view = await mount(<SwapBody generation={1} motion="none" />);
    await view.rerender(<SwapBody generation={2} motion="none" />);
    const body = byTestId(view.host, "body");
    expect(body.dataset.swapPhase).toBe("steady");
    expect(body.textContent).toBe("第2批");
  });
});
