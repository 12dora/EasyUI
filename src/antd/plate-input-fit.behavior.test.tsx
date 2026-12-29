// @vitest-environment happy-dom
/**
 * 用户风险(发货单表头 7.5rem 列、表格格子、FieldStack 半高):「牵引车 + 挂车」在窄格子里被截断看不全;聚焦后仍看不全、改不了;
 * 浮起时把表单 / 表格挤动;单块车牌被改样子;只读 / 禁用露出半截。
 * happy-dom 没有排版:替换 plate-input-measure(每个字 10px、输入框内容盒 60px、控件盒 120px 在 x=100;输入框以外 60px,编辑态尾部再 80px),其余真实渲染。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const measure = vi.hoisted(() => ({ totalWidth: 60, suffixWidth: 0 }));

vi.mock("./plate-input-measure", () => {
  const BASE = { left: 100, top: 40, width: 120, height: 32, display: "inline-flex", verticalAlign: "top" };
  return {
    inputContentWidth: (input: HTMLInputElement) => {
      const hasTrailer = measure.suffixWidth > 0 && Boolean(input.closest(".ant-input-affix-wrapper")?.querySelector("[data-part='plate-trailer']"));
      return hasTrailer ? Math.max(0, measure.totalWidth - measure.suffixWidth) : measure.totalWidth;
    },
    affixChrome: (root: HTMLElement) => (root.querySelector("[data-part='plate-tail']") ? 140 : 60),
    inputTextWidth: (_input: HTMLInputElement, text: string) => text.length * 10,
    viewportSpan: () => ({ left: 0, right: 300 }),
    // 浮起后控件盒就在行内样式给的位置(包含块 = 视口);占位与原位同盒。
    boxOf: (node: HTMLElement) =>
      node.style.position === "fixed"
        ? { ...BASE, left: Number.parseFloat(node.style.left), top: Number.parseFloat(node.style.top), width: Number.parseFloat(node.style.width) }
        : BASE,
  };
});

import { byTestId, fill, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { compactPlateText, plateFloatBox } from "./plate-input-fit";
import { PlateInput, type PlateInputProps } from "./plate-input";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
  measure.totalWidth = 60;
  measure.suffixWidth = 0;
  vi.restoreAllMocks();
});

const PAIR = "沪A00123/沪AA345挂";

function Harness(props: Omit<PlateInputProps, "value" | "onChange"> & { initial?: string }) {
  const { initial = "", ...rest } = props;
  const [value, setValue] = useState(initial);
  return (
    <Field label="车牌">
      <PlateInput {...rest} value={value} onChange={setValue} testId="plate" />
    </Field>
  );
}

const inputOf = () => byTestId(view!.host, "plate") as HTMLInputElement;
const rootOf = () => inputOf().closest<HTMLElement>(".ant-input-affix-wrapper")!;
const trailerOf = () => byTestId(view!.host, "plate-trailer") as HTMLInputElement;
const placeholderOf = () => view!.host.querySelector<HTMLElement>("[data-part='plate-input-placeholder']");

describe("plate fit helpers", () => {
  it("compacts only a valid tractor + trailer pair; the province in the cell is not repeated", () => {
    expect(compactPlateText("沪A00123/沪AA345挂", "沪")).toBe("A00123+挂");
    expect(compactPlateText("湘A12345辽A1234超", "湘")).toBe("A12345+超");
    expect(compactPlateText("京A12345", "京")).toBeNull();
    expect(compactPlateText("沪A12345/沪AA123", "沪")).toBeNull();
    expect(compactPlateText("", "")).toBeNull();
  });

  it("float box: none when it fits; clamps to the visible span and shifts left at the right edge", () => {
    expect(plateFloatBox({ left: 100, width: 120 }, 120, { left: 0, right: 1000 })).toBeNull();
    expect(plateFloatBox({ left: 100, width: 120 }, 200, { left: 0, right: 1000 })).toEqual({ width: 200, shift: 0 });
    expect(plateFloatBox({ left: 100, width: 120 }, 212, { left: 0, right: 300 })).toEqual({ width: 212, shift: 16 });
    // 视口放不下整串:取视口宽(两边各留 4px),从左边起。
    expect(plateFloatBox({ left: 100, width: 120 }, 500, { left: 0, right: 300 })).toEqual({ width: 292, shift: 96 });
    // 视口比原盒还窄 / 没有排版:不浮起。
    expect(plateFloatBox({ left: 0, width: 120 }, 500, { left: 0, right: 100 })).toBeNull();
    expect(plateFloatBox({ left: 0, width: 0 }, 500, { left: 0, right: 1000 })).toBeNull();
  });
});

describe("PlateInput in a narrow cell", () => {
  it("display: a pair that does not fit shows the tractor in full + 「+挂」, the full plate in title and the accessible name", async () => {
    view = await mount(<Harness initial={PAIR} />);
    expect(inputOf().value).toBe("A00123+挂");
    expect(inputOf().title).toBe(PAIR);
    expect(inputOf().getAttribute("aria-label")).toBe(`车牌 ${PAIR}`);
    expect(inputOf().getAttribute("data-plate-display")).toBe("compact");
    expect(view.host.querySelector("[data-part='plate-trailer']")).toBeNull();
    expect(placeholderOf()).toBeNull();
    expect(rootOf().style.position).toBe("");
  });

  it("single plates never change (no compact text, no title); focused, only the editing tail (尾字格 + 「+挂车」) makes it float", async () => {
    view = await mount(<Harness initial="京A12345" />);
    expect(inputOf().value).toBe("A12345");
    expect(inputOf().hasAttribute("title")).toBe(false);
    expect(inputOf().hasAttribute("aria-label")).toBe(false);
    expect(rootOf().style.position).toBe("");
    await act(async () => inputOf().focus());
    expect(inputOf().value).toBe("A12345");
    // 6 个字 60 + 输入框以外 140 + 光标 2 = 202:窄格子里浮起,原位占位。
    expect(rootOf().style.width).toBe("202px");
    expect(placeholderOf()?.style.width).toBe("120px");
    await act(async () => inputOf().blur());
    expect(rootOf().style.position).toBe("");
    expect(placeholderOf()).toBeNull();
    expect(inputOf().value).toBe("A12345");
  });

  it("focus: the box floats over its cell with tractor + trailer segment editable, a same-size placeholder keeps the layout; blur collapses back", async () => {
    view = await mount(<Harness initial={PAIR} />);
    await act(async () => inputOf().focus());
    expect(inputOf().value).toBe("A00123");
    expect(trailerOf().value).toBe("AA345");
    expect(inputOf().hasAttribute("title")).toBe(false);
    const root = rootOf();
    // 宽 = 6 个字 60 + 省份格 / 尾部(尾字格 + 挂车一段)/ 边框 / 内边距 140 + 光标 2 = 202;视口右边 300 − 4 → 往左挪 6。
    expect(root.style.position).toBe("fixed");
    expect(root.style.width).toBe("202px");
    expect(root.style.left).toBe("94px");
    expect(root.style.top).toBe("40px");
    expect(root.style.height).toBe("32px");
    const holder = placeholderOf()!;
    expect(holder.getAttribute("aria-hidden")).toBe("true");
    expect(holder.style.width).toBe("120px");
    expect(holder.style.height).toBe("32px");
    expect(holder.style.display).toBe("inline-block");
    expect(holder.previousElementSibling).toBe(root);
    // 浮起中照常编辑挂车一段。
    await fill(trailerOf(), "AA678");
    expect(trailerOf().value).toBe("AA678");
    expect(rootOf().style.position).toBe("fixed");
    await act(async () => inputOf().blur());
    expect(rootOf().style.position).toBe("");
    expect(placeholderOf()).toBeNull();
    expect(inputOf().value).toBe("A00123+挂");
    expect(inputOf().title).toBe("沪A00123/沪AA678挂");
    expect(view.host.querySelector("[data-part='plate-tail']")).toBeNull();
    expect(view.host.querySelector("[data-part='plate-trailer']")).toBeNull();
  });

  it("read-only and disabled stay in display mode (focus does not float)", async () => {
    view = await mount(<Harness initial={PAIR} readOnly />);
    expect(inputOf().value).toBe("A00123+挂");
    expect(view.host.querySelector("[data-part='plate-trailer']")).toBeNull();
    await act(async () => inputOf().focus());
    expect(inputOf().value).toBe("A00123+挂");
    expect(view.host.querySelector("[data-part='plate-trailer']")).toBeNull();
    expect(rootOf().style.position).toBe("");
    await view.unmount();
    view = await mount(<Harness initial={PAIR} disabled />);
    expect(inputOf().value).toBe("A00123+挂");
    expect(inputOf().title).toBe(PAIR);
    expect(view.host.querySelector("[data-part='plate-trailer']")).toBeNull();
  });

  it("host aria-label is kept and extended with the full plate while compact", async () => {
    view = await mount(<PlateInput value={PAIR} aria-label="发货车牌" testId="plate" />);
    expect(inputOf().getAttribute("aria-label")).toBe(`发货车牌 ${PAIR}`);
    expect(view.host.querySelector("[data-part='plate-trailer']")).toBeNull();
  });

  it("measures against tractor text + trailer segment width: tractor overflow compacts, fitting shows the segment, and '/' vs no-'/' decide identically", async () => {
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (measure.suffixWidth > 0 && this.classList.contains("ant-input-suffix") && this.querySelector("[data-part='plate-trailer']")) {
        return { x: 0, y: 0, left: 0, top: 0, right: measure.suffixWidth, bottom: 32, width: measure.suffixWidth, height: 32, toJSON: () => ({}) } as DOMRect;
      }
      return originalRect.call(this);
    });

    // 牵引车 A12345(60px) + 只读挂车段(88px) = 148px:
    // 总宽 140px 时放不下(虽然整串文字 130px < 140px,但牵引车内容盒只剩 52px < 60px) → 收起,且带 / 与不带 / 一致。
    measure.suffixWidth = 88;
    measure.totalWidth = 140;
    for (const raw of ["苏A12345/苏AB123挂", "苏A12345苏AB123挂"]) {
      view = await mount(<Harness initial={raw} />);
      expect(inputOf().value).toBe("A12345+挂");
      expect(inputOf().getAttribute("data-plate-display")).toBe("compact");
      expect(view.host.querySelector("[data-part='plate-trailer']")).toBeNull();
      await view.unmount();
      view = null;
    }

    // 总宽 150px 时牵引车内容盒 62px >= 60px → 展示只读挂车段,带 / 与不带 / 一致,读屏名仍含完整车牌。
    measure.totalWidth = 150;
    for (const raw of ["苏A12345/苏AB123挂", "苏A12345苏AB123挂"]) {
      view = await mount(<Harness initial={raw} />);
      expect(inputOf().value).toBe("A12345");
      expect(inputOf().getAttribute("data-plate-display")).toBeNull();
      expect(view.host.querySelector("[data-part='plate-trailer']")?.textContent).toBe("苏AB123挂");
      expect(inputOf().getAttribute("aria-label")).toBe(`车牌 ${raw}`);
      await view.unmount();
      view = null;
    }
  });
});
