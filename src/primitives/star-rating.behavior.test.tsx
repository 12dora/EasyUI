// @vitest-environment happy-dom
/**
 * 用户风险:评分只靠颜色和鼠标 —— 读屏念不出分数、键盘改不了分。展示态要念「4.5 / 5」并画出半星;
 * 输入态是 radiogroup,方向键改值、只有选中星在 Tab 序列里,禁用 / 只读不触发 onChange。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { StarRating } from "./star-rating";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function key(el: Element, k: string) {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
  });
}

describe("StarRating 展示态", () => {
  it("半星 + 读屏名「4.5 / 5」,实星用琥珀令牌", async () => {
    view = await mount(<StarRating value={4.5} testId="r" />);
    const root = byTestId(view.host, "r");
    expect(root.getAttribute("role")).toBe("img");
    expect(root.getAttribute("aria-label")).toBe("4.5 / 5");
    const portions = Array.from(root.querySelectorAll("[data-portion]")).map((n) => n.getAttribute("data-portion"));
    expect(portions).toEqual(["1", "1", "1", "1", "0.5"]);
    expect(root.querySelector(".text-status-pending")).not.toBeNull();
    expect(root.querySelector(".text-hairline-strong")).not.toBeNull();
  });

  it("按 0.5 取整并夹在 0–max,英文目录与自定义 max", async () => {
    view = await mount(<StarRating value={3.74} max={4} locale="en" size="sm" testId="r" />);
    expect(byTestId(view.host, "r").getAttribute("aria-label")).toBe("3.5 / 4");
    await view.rerender(<StarRating value={9} max={4} testId="r" />);
    expect(byTestId(view.host, "r").getAttribute("aria-label")).toBe("4 / 4");
  });

  it("readOnly 即使给 onChange 也是展示态", async () => {
    view = await mount(<StarRating value={2} onChange={() => {}} readOnly aria-label="满意度" testId="r" />);
    expect(byTestId(view.host, "r").getAttribute("role")).toBe("img");
  });
});

describe("StarRating 输入态", () => {
  it("radiogroup + 漫游 tabindex + aria-checked", async () => {
    view = await mount(<StarRating value={3} onChange={() => {}} aria-label="满意度" testId="r" />);
    const group = byTestId(view.host, "r");
    expect(group.getAttribute("role")).toBe("radiogroup");
    expect(group.getAttribute("aria-label")).toBe("满意度");
    const radios = Array.from(group.querySelectorAll('[role="radio"]'));
    expect(radios.map((r) => r.getAttribute("tabindex"))).toEqual(["-1", "-1", "0", "-1", "-1"]);
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "false", "true", "false", "false"]);
    expect(radios[3].getAttribute("aria-label")).toBe("4 星，满意");
    // 触屏命中区:easy-hit 补高到 44px,粗指针下横向内边距补到 44px 宽,相邻星命中区不重叠。
    for (const r of radios) expect(r.className).toMatch(/\beasy-hit\b.*pointer-coarse:px-3/);
  });

  it("未评分时第一颗星可聚焦", async () => {
    view = await mount(<StarRating value={0} onChange={() => {}} aria-label="满意度" testId="r" />);
    expect(byTestId(view.host, "r-star-1").getAttribute("tabindex")).toBe("0");
  });

  it("方向键 / Home / End 改值,点击选中", async () => {
    const onChange = vi.fn();
    view = await mount(<StarRating value={3} onChange={onChange} aria-label="满意度" testId="r" />);
    const star3 = byTestId(view.host, "r-star-3");
    await key(star3, "ArrowRight");
    await key(star3, "ArrowLeft");
    await key(star3, "Home");
    await key(star3, "End");
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([4, 2, 1, 5]);
    await click(byTestId(view.host, "r-star-5"));
    expect(onChange).toHaveBeenLastCalledWith(5);
  });

  it("disabled 不触发 onChange,星不可聚焦", async () => {
    const onChange = vi.fn();
    view = await mount(<StarRating value={2} onChange={onChange} disabled aria-label="满意度" testId="r" />);
    const group = byTestId(view.host, "r");
    expect(group.getAttribute("aria-disabled")).toBe("true");
    await key(byTestId(view.host, "r-star-2"), "ArrowRight");
    await click(byTestId(view.host, "r-star-4"));
    expect(onChange).not.toHaveBeenCalled();
    expect(Array.from(group.querySelectorAll('[role="radio"]')).every((r) => r.getAttribute("tabindex") === "-1")).toBe(true);
  });
});

async function pointer(el: Element, type: "pointerover" | "pointerout", pointerType = "mouse") {
  await act(async () => {
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType }));
  });
}

describe("StarRating 展示态 compact / count", () => {
  it("compact:一颗实星 + 1 位小数分值,读屏名同精度", async () => {
    view = await mount(<StarRating value={4.66} compact testId="r" />);
    const root = byTestId(view.host, "r");
    expect(root.querySelectorAll("[data-portion]")).toHaveLength(1);
    expect(root.querySelector("[data-portion]")?.getAttribute("data-portion")).toBe("1");
    expect(byTestId(view.host, "r-score").textContent).toBe("4.7");
    expect(byTestId(view.host, "r-score").className).toContain("tabular-nums");
    expect(root.getAttribute("aria-label")).toBe("4.7 / 5");
  });

  it("compact 0 分画空星", async () => {
    view = await mount(<StarRating value={0} compact testId="r" />);
    expect(byTestId(view.host, "r").querySelector("[data-portion]")?.getAttribute("data-portion")).toBe("0");
    expect(byTestId(view.host, "r-score").textContent).toBe("0.0");
  });

  it("count:可见「(n)」并入读屏名,中英目录", async () => {
    view = await mount(<StarRating value={4.5} count={128} testId="r" />);
    expect(byTestId(view.host, "r-count").textContent).toBe("(128)");
    expect(byTestId(view.host, "r").getAttribute("aria-label")).toBe("4.5 / 5，128 条评价");
    await view.rerender(<StarRating value={4.5} count={128} compact size="sm" locale="en" testId="r" />);
    expect(byTestId(view.host, "r").getAttribute("aria-label")).toBe("4.5 / 5, 128 ratings");
    expect(byTestId(view.host, "r").className).toContain("text-caption");
  });

  it("aria-label 覆盖缺省读屏名;labels 逐键覆盖", async () => {
    view = await mount(<StarRating value={3} aria-label="服务评分 3 分" testId="r" />);
    expect(byTestId(view.host, "r").getAttribute("aria-label")).toBe("服务评分 3 分");
    await view.rerender(<StarRating value={3} count={2} labels={{ count: (n) => `${n} 条` }} testId="r" />);
    expect(byTestId(view.host, "r-count").textContent).toBe("2 条");
  });
});

describe("StarRating 输入态 悬停预览 / 分档文案", () => {
  it("显示当前档文案;鼠标悬停预览星数与文案,离开复原", async () => {
    view = await mount(<StarRating value={2} onChange={() => {}} aria-label="满意度" testId="r" />);
    const filled = () =>
      Array.from(byTestId(view!.host, "r").querySelectorAll("[data-portion]")).filter((n) => n.getAttribute("data-portion") === "1").length;
    expect(byTestId(view.host, "r-level").textContent).toBe("较差");
    expect(byTestId(view.host, "r-level").getAttribute("aria-hidden")).toBe("true");
    await pointer(byTestId(view.host, "r-star-4"), "pointerover");
    expect(filled()).toBe(4);
    expect(byTestId(view.host, "r-level").textContent).toBe("满意");
    await pointer(byTestId(view.host, "r"), "pointerout");
    expect(filled()).toBe(2);
    expect(byTestId(view.host, "r-level").textContent).toBe("较差");
  });

  it("触屏与禁用不预览", async () => {
    view = await mount(<StarRating value={1} onChange={() => {}} aria-label="满意度" testId="r" />);
    await pointer(byTestId(view.host, "r-star-5"), "pointerover", "touch");
    expect(byTestId(view.host, "r-level").textContent).toBe("很差");
    await view.rerender(<StarRating value={1} onChange={() => {}} disabled aria-label="满意度" testId="r" />);
    await pointer(byTestId(view.host, "r-star-5"), "pointerover");
    expect(byTestId(view.host, "r-level").textContent).toBe("很差");
  });

  it("未评分不显示文案;levels 长度与 max 不等或为空时不显示,读屏名退回「n 星」", async () => {
    view = await mount(<StarRating value={0} onChange={() => {}} aria-label="满意度" testId="r" />);
    expect(view.host.querySelector('[data-test-id="r-level"]')).toBeNull();
    await view.rerender(<StarRating value={3} max={10} onChange={() => {}} aria-label="满意度" testId="r" />);
    expect(view.host.querySelector('[data-test-id="r-level"]')).toBeNull();
    expect(byTestId(view.host, "r-star-3").getAttribute("aria-label")).toBe("3 星");
    await view.rerender(<StarRating value={3} onChange={() => {}} labels={{ levels: [] }} aria-label="满意度" testId="r" />);
    expect(view.host.querySelector('[data-test-id="r-level"]')).toBeNull();
  });

  it("英文目录分档文案", async () => {
    view = await mount(<StarRating value={5} onChange={() => {}} locale="en" aria-labelledby="lbl" testId="r" />);
    expect(byTestId(view.host, "r-level").textContent).toBe("Excellent");
    expect(byTestId(view.host, "r-star-5").getAttribute("aria-label")).toBe("5 stars, Excellent");
    expect(byTestId(view.host, "r-star-1").getAttribute("aria-label")).toBe("1 star, Very poor");
    expect(byTestId(view.host, "r").getAttribute("aria-labelledby")).toBe("lbl");
    await view.rerender(<StarRating value={1} max={3} onChange={() => {}} locale="en" aria-labelledby="lbl" testId="r" />);
    expect(byTestId(view.host, "r-star-1").getAttribute("aria-label")).toBe("1 star");
    expect(byTestId(view.host, "r-star-2").getAttribute("aria-label")).toBe("2 stars");
  });

  it("英文展示态评价数单复数", async () => {
    view = await mount(<StarRating value={1} count={1} locale="en" testId="r" />);
    expect(byTestId(view.host, "r").getAttribute("aria-label")).toBe("1 / 5, 1 rating");
    await view.rerender(<StarRating value={1} count={2} locale="en" testId="r" />);
    expect(byTestId(view.host, "r").getAttribute("aria-label")).toBe("1 / 5, 2 ratings");
  });

  it("输入态无读屏名是类型错误", () => {
    // @ts-expect-error 输入态必须给 aria-label 或 aria-labelledby
    const missing = <StarRating value={1} onChange={() => {}} />;
    expect(missing).toBeTruthy();
  });
});
