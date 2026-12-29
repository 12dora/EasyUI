// @vitest-environment happy-dom
/**
 * User risk: 标签旁的 ⓘ 曾是 16px 带边框方块里的等宽字母,比 12px 标签还抢眼。
 * 这里钉住精简后的图标口径(14px 描边 SVG、faint→soft),以及 hover/focus/点击/Escape 行为。
 * 另一风险:按钮读屏名曾与旁边的字段标签相同(读屏听到两个同名控件),说明也没挂到被说明的控件上。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { InfoTooltip } from "./info-tooltip";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render() {
  view = await mount(<InfoTooltip label="Logo" testId="tip">建议尺寸 200×60</InfoTooltip>);
  const button = byTestId(view.host, "tip") as HTMLButtonElement;
  return { button };
}

function content(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-test-id='tip-content']");
}

describe("InfoTooltip 图标", () => {
  it("14px 描边 SVG,不是带边框的等宽字母", async () => {
    const { button } = await render();
    const glyph = button.querySelector("svg[data-icon='info']") as SVGElement;

    expect(glyph).not.toBeNull();
    expect(glyph.getAttribute("width")).toBe("14");
    expect(glyph.getAttribute("stroke")).toBe("currentColor");
    expect(glyph.getAttribute("stroke-width")).toBe("1.75");
    expect(glyph.getAttribute("aria-hidden")).toBe("true");
    expect(button.textContent).toBe("");
    expect(button.innerHTML).not.toContain("font-mono");
    expect(button.innerHTML).not.toContain("border");
  });

  it("faint 常态、hover/focus 转 soft;24px 命中区用负外边距抵消布局占位", async () => {
    const { button } = await render();

    expect(button.className).toContain("text-ink-faint");
    expect(button.className).toContain("hover:text-ink-soft");
    expect(button.className).toContain("focus-visible:text-ink-soft");
    expect(button.className).toContain("size-6");
    expect(button.className).toContain("-m-1.25");
    // 表格单元格的按钮省略规则按它排除(table.css),否则 24px 命中区被压成 14px、图标贴住前面的文字。
    expect(button.getAttribute("data-part")).toBe("help-trigger");
  });
});

describe("InfoTooltip 无障碍", () => {
  it("按钮读屏名为「说明：<标签>」,不与标签同名;en 下为 About <label>", async () => {
    const { button } = await render();
    expect(button.getAttribute("aria-label")).toBe("说明：Logo");
    await view?.unmount();

    view = await mount(
      <UiLocaleProvider locale="en">
        <InfoTooltip label="Logo" testId="en">Size</InfoTooltip>
      </UiLocaleProvider>,
    );
    expect(byTestId(view.host, "en").getAttribute("aria-label")).toBe("About Logo");
  });

  it("标签没有纯文本时用通用名;labels 可逐键覆盖", async () => {
    view = await mount(
      <>
        <InfoTooltip label={<span aria-hidden="true" />} testId="generic">说明文字</InfoTooltip>
        <InfoTooltip label="Logo" testId="custom" labels={{ help: (label) => `${label} 的说明` }}>说明文字</InfoTooltip>
      </>,
    );
    expect(byTestId(view.host, "generic").getAttribute("aria-label")).toBe("说明");
    expect(byTestId(view.host, "custom").getAttribute("aria-label")).toBe("Logo 的说明");
  });

  it("说明正文常驻(hidden):按钮始终 describedby 它,宿主控件经 descriptionId 挂上同一节点", async () => {
    view = await mount(
      <>
        <InfoTooltip label="Logo" descriptionId="logo-desc" testId="tip">建议尺寸 200×60</InfoTooltip>
        <div role="button" tabIndex={0} aria-describedby="logo-desc" data-test-id="tile" />
      </>,
    );
    const button = byTestId(view.host, "tip");
    const node = document.getElementById("logo-desc") as HTMLElement;

    expect(node.hidden).toBe(true);
    expect(node.textContent).toBe("建议尺寸 200×60");
    expect(button.getAttribute("aria-describedby")).toBe("logo-desc");
    expect(content()).toBeNull();
  });
});

describe("InfoTooltip 行为", () => {
  it("点击打开、Escape 关闭,aria 同步", async () => {
    const { button } = await render();
    expect(content()).toBeNull();

    await act(async () => button.click());
    const tip = content();
    expect(tip).not.toBeNull();
    expect(tip?.hasAttribute("role")).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-controls")).toBe(tip?.id);

    await act(async () => {
      button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(content()).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBeNull();
  });

  it("触屏:点按切换开合(与 Field help 同一接线)", async () => {
    const { button } = await render();
    const tap = async () => {
      await act(async () => {
        button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
        button.focus();
        button.click();
      });
    };
    await tap();
    expect(content()).not.toBeNull();
    await tap();
    expect(content()).toBeNull();
  });

  it("浮层 portal 到 body,不在 .easy-workspace 容器里被裁剪", async () => {
    const mounted = await mount(
      <div className="easy-workspace overflow-hidden" data-test-id="ws">
        <InfoTooltip label="Logo" testId="tip">
          说明文字
        </InfoTooltip>
      </div>,
    );
    view = mounted;
    await act(async () => byTestId(mounted.host, "tip").click());
    const tip = content();
    expect(tip).not.toBeNull();
    expect(byTestId(mounted.host, "ws").contains(tip)).toBe(false);
    expect(tip?.style.position).toBe("fixed");
    expect(tip?.getAttribute("data-placement")).toBe("bottom");
  });

  it("点外面关闭", async () => {
    const { button } = await render();
    await act(async () => button.click());
    await act(async () => {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    expect(content()).toBeNull();
  });
});

describe("InfoTooltip 对齐与外观", () => {
  it("align=end 右缘对齐触发点;align=start 左缘对齐", async () => {
    view = await mount(
      <>
        <InfoTooltip label="Logo" testId="end" align="end">说明</InfoTooltip>
        <InfoTooltip label="Logo" testId="start" align="start">说明</InfoTooltip>
      </>,
    );
    await act(async () => byTestId(view!.host, "end").click());
    expect(document.querySelector("[data-test-id='end-content']")?.getAttribute("data-placement")).toBe("bottom-end");
    await act(async () => byTestId(view!.host, "start").click());
    expect(document.querySelector("[data-test-id='start-content']")?.getAttribute("data-placement")).toBe("bottom-start");
  });

  it("浮层正文用 text-caption 字号 token,不用任意像素类", async () => {
    const { button } = await render();
    await act(async () => button.click());
    const tip = content();
    expect(tip?.classList.contains("text-caption")).toBe(true);
    expect(tip?.className).not.toMatch(/text-\[\d+px\]/);
  });

  it("locale 属性覆盖 UiLocaleProvider", async () => {
    view = await mount(<InfoTooltip label="Logo" locale="en" testId="tip">说明</InfoTooltip>);
    expect(byTestId(view.host, "tip").getAttribute("aria-label")).toBe("About Logo");
  });
});
