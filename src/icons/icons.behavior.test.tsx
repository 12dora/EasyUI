// @vitest-environment happy-dom
/**
 * 用户风险:某个字形渲染崩溃、尺寸不跟 size 走、装饰图标被读屏念出、有含义的图标没有名称。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { glyphs, type IconGlyph } from "./glyphs";
import { Icon, ICON_SIZES, ICON_STROKE } from "./icon";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function svg(): SVGSVGElement {
  const node = view?.host.querySelector("svg");
  if (!node) throw new Error("svg missing");
  return node;
}

describe("Icon", () => {
  it("每个字形都能渲染出子节点", async () => {
    const names = Object.keys(glyphs) as IconGlyph[];
    view = await mount(
      <>
        {names.map((name) => (
          <Icon key={name} glyph={name} />
        ))}
      </>,
    );
    const rendered = view.host.querySelectorAll("svg");
    expect(rendered).toHaveLength(names.length);
    rendered.forEach((node, index) => {
      expect(node.getAttribute("data-icon")).toBe(names[index]);
      expect(node.childElementCount).toBeGreaterThan(0);
    });
  });

  it("默认 16px、描边 1.75、对读屏隐藏", async () => {
    view = await mount(<Icon glyph="search" testId="ico" />);
    const node = svg();
    expect(node.getAttribute("width")).toBe(String(ICON_SIZES.md));
    expect(node.getAttribute("height")).toBe("16");
    expect(node.getAttribute("stroke-width")).toBe(String(ICON_STROKE));
    expect(node.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(node.getAttribute("stroke")).toBe("currentColor");
    expect(node.getAttribute("fill")).toBe("none");
    expect(node.getAttribute("aria-hidden")).toBe("true");
    expect(node.getAttribute("role")).toBeNull();
    expect(node.getAttribute("data-test-id")).toBe("ico");
    expect(node.getAttribute("class")).toContain("align-[-0.125em]");
  });

  it.each([14, 20] as const)("size=%i 写入宽高", async (size) => {
    view = await mount(<Icon glyph="plus" size={size} />);
    expect(svg().getAttribute("width")).toBe(String(size));
    expect(svg().getAttribute("height")).toBe(String(size));
  });

  it("自定义描边与 className", async () => {
    view = await mount(<Icon glyph="x" strokeWidth={2} className="text-ink-soft" />);
    expect(svg().getAttribute("stroke-width")).toBe("2");
    expect(svg().getAttribute("class")).toContain("text-ink-soft");
  });

  it("label 让图标成为有名称的 img", async () => {
    view = await mount(<Icon glyph="bell" label="通知" />);
    expect(svg().getAttribute("role")).toBe("img");
    expect(svg().getAttribute("aria-label")).toBe("通知");
    expect(svg().getAttribute("aria-hidden")).toBeNull();
  });
});
