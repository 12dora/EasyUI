// @vitest-environment happy-dom
/**
 * 用户风险:涨跌幅只靠颜色表达、或者没有对比基准(孤零零的 +5.2%),读的人不知道比的是什么。
 * 方向由字形和符号表达,基准 caption 必填且在胶囊之前。统计卡本身的用例见 stat-card.behavior.test.tsx。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MINUS_SIGN } from "../format";
import { Delta } from "./stat-card";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

async function render(node: ReactNode): Promise<MountedView> {
  installReducedMotion(true);
  view = await mount(node);
  return view;
}

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("Delta", () => {
  it("上升:向上字形 + 带符号百分数,常青色;字形对读屏隐藏", async () => {
    const { host } = await render(<Delta value={0.052} caption="较上月" labels={{ up: "较上月上升" }} testId="d" />);
    const delta = byTestId(host, "d");
    expect(delta.dataset.direction).toBe("up");
    expect(delta.className).toContain("text-evergreen-ink");
    const glyph = delta.querySelector("[data-part='glyph']");
    expect(glyph?.getAttribute("aria-hidden")).toBe("true");
    expect(glyph?.getAttribute("data-glyph")).toBe("up");
    expect(delta.querySelector(".sr-only")?.textContent).toContain("较上月上升");
    expect(delta.textContent).toContain("+5.2%");
  });

  it("invert:下降算好、上升算坏", async () => {
    const { host } = await render(
      <>
        <Delta value={-0.03} invert caption="逾期率" testId="down" />
        <Delta value={0.03} invert caption="逾期率" testId="up" />
      </>,
    );
    expect(byTestId(host, "down").dataset.tone).toBe("good");
    expect(byTestId(host, "down").textContent).toContain(`${MINUS_SIGN}3.0%`);
    expect(byTestId(host, "up").dataset.tone).toBe("bad");
    expect(byTestId(host, "up").className).toContain("text-signal-ink");
  });

  it("舍入为 0 时持平,中性色", async () => {
    const { host } = await render(<Delta value={0.0004} caption="较上月" labels={{ flat: "持平" }} testId="d" />);
    const delta = byTestId(host, "d");
    expect(delta.dataset.direction).toBe("flat");
    expect(delta.className).toContain("text-ink-soft");
    expect(delta.textContent).toContain("0.0%");
  });

  it("方向按十进制舍入判断,与显示的百分数一致:−0.0005 一位小数是 −0.1%,向下", async () => {
    const { host } = await render(<Delta value={-0.0005} caption="较上月" testId="d" />);
    const delta = byTestId(host, "d");
    expect(delta.dataset.direction).toBe("down");
    expect(delta.textContent).toContain(`${MINUS_SIGN}0.1%`);
  });

  it("caption:基准文字可见,位于胶囊之前;测试 id 与方向仍在胶囊上", async () => {
    const { host } = await render(<Delta value={0.052} caption="较上月" labels={{ up: "上升" }} testId="d" />);
    const delta = byTestId(host, "d");
    const wrapper = delta.parentElement!;
    const caption = wrapper.querySelector("[data-part='caption']")!;
    expect(caption.textContent).toBe("较上月");
    expect(caption.className).toContain("text-ink-faint");
    expect(caption.classList.contains("sr-only")).toBe(false);
    expect(wrapper.firstElementChild).toBe(caption);
    expect(caption.nextElementSibling).toBe(delta);
    expect(delta.dataset.direction).toBe("up");
    expect(delta.dataset.tone).toBe("good");
    expect(delta.textContent).toContain("+5.2%");
  });

  it("caption 必填:涨跌永远带着基准,根节点是排版容器,胶囊紧跟其后", async () => {
    const { host } = await render(<Delta value={0.052} caption="较上季同期" testId="d" />);
    const delta = byTestId(host, "d");
    const wrapper = host.firstElementChild as HTMLElement;
    expect(wrapper).toBe(delta.parentElement);
    expect(wrapper.querySelector("[data-part='caption']")?.textContent).toBe("较上季同期");
    expect(wrapper.children).toHaveLength(2);
  });
});
