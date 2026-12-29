// @vitest-environment happy-dom
/**
 * User risk: hosts forced `!h-6 !w-6 !px-0` onto buttons for row actions; the xs size and
 * iconOnly must give those boxes by construction while existing sizes stay unchanged.
 */
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CONTROL_CLASS } from "../control-class-tokens";
import { ControlSizeProvider } from "../control-size";
import { Button, buttonClasses } from "./button";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function classesOf(node: Parameters<typeof mount>[0]) {
  view = await mount(node);
  return byTestId(view.host, "b").className.split(/\s+/);
}

describe("Button sizes", () => {
  it("xs is 24px with caption text and padding px-2", async () => {
    const c = await classesOf(<Button size="xs" testId="b">x</Button>);
    expect(c).toEqual(expect.arrayContaining([CONTROL_CLASS.heightXS, "px-2", "text-caption", "[:where(&)_svg]:size-3.5"]));
  });

  it("keeps existing sizes unchanged", async () => {
    expect(await classesOf(<Button size="sm" testId="b">x</Button>)).toEqual(expect.arrayContaining(["h-6", "px-2.5"]));
    await view?.unmount();
    view = null;
    expect(await classesOf(<Button testId="b">x</Button>)).toEqual(expect.arrayContaining(["h-8", "px-4"]));
    await view?.unmount();
    view = null;
    expect(await classesOf(<Button size="lg" testId="b">x</Button>)).toEqual(expect.arrayContaining(["h-10", "px-6"]));
  });

  it("xs 带 data-size=\"xs\"(对齐巡检据此跳过行内动作),其余档不写", async () => {
    expect(await classesOf(<Button size="xs" testId="b">x</Button>)).toContain(CONTROL_CLASS.heightXS);
    expect(byTestId(view!.host, "b").getAttribute("data-size")).toBe("xs");
    await view?.unmount();
    view = null;
    await classesOf(<Button size="sm" testId="b">x</Button>);
    expect(byTestId(view!.host, "b").hasAttribute("data-size")).toBe(false);
  });

  it.each([
    ["xs", CONTROL_CLASS.heightXS, "w-6"],
    ["sm", "h-6", "w-6"],
    ["md", "h-8", "w-8"],
    ["lg", "h-10", "w-10"],
  ] as const)("iconOnly %s is square with no padding", async (size, h, w) => {
    const c = await classesOf(
      <Button size={size} iconOnly aria-label="删除" testId="b">
        <svg />
      </Button>,
    );
    expect(c).toEqual(expect.arrayContaining([h, w, "px-0", "shrink-0"]));
    const el = byTestId(view!.host, "b");
    expect(el.getAttribute("aria-label")).toBe("删除");
    expect(el.dataset.iconOnly).toBe("true");
  });
});

describe("Button variants", () => {
  it("过渡只走颜色 / 透明度 / 位移属性,时长与曲线取 token(subtle 档随之缩放),不用 transition-all", () => {
    const text = buttonClasses({ variant: "primary" });
    expect(text).not.toContain("transition-all");
    expect(text).not.toMatch(/duration-\d/);
    expect(text).toContain("transition-[color,background-color,border-color,opacity,box-shadow,transform,translate]");
    expect(text).toContain("duration-[var(--duration-fast)]");
    expect(text).toContain("ease-[var(--ease-out-paper)]");
  });

  it("secondary is the link-tier wash: no action fill, transparent border, opacity when disabled", () => {
    const c = buttonClasses({ variant: "secondary" }).split(/\s+/);
    expect(c).toEqual(
      expect.arrayContaining(["bg-secondary-fill", "hover:bg-secondary-fill-hover", "text-secondary-ink", "border", "border-transparent", "disabled:opacity-40"]),
    );
    expect(c).not.toContain("bg-action");
    expect(c).not.toContain("text-on-action");
    expect(buttonClasses({ variant: "primary" })).toContain("bg-action");
  });

  it("link is action-coloured text with no box and underline on hover", () => {
    const c = buttonClasses({ variant: "link" }).split(/\s+/);
    expect(c).toEqual(expect.arrayContaining(["bg-transparent", "text-amber", "hover:underline", "border-transparent"]));
    expect(c).not.toContain("border-hairline-strong");
    expect(c).not.toContain("bg-action");
  });

  it("iconOnly defaults to ghost; explicit outline still wins", () => {
    const ghost = buttonClasses({ iconOnly: true }).split(/\s+/);
    expect(ghost).toContain("bg-transparent");
    expect(ghost).not.toContain("border-hairline-strong");
    expect(buttonClasses({ iconOnly: true, variant: "outline" }).split(/\s+/)).toContain("border-hairline-strong");
  });

  it("the button box has no max-width (w-full buttons stay full); a wide sibling never squeezes it below its label (min-w-fit) and it never wraps", () => {
    const c = buttonClasses({}).split(/\s+/);
    expect(c).toEqual(expect.arrayContaining(["min-w-fit", "whitespace-nowrap"]));
    expect(c.some((name) => name.startsWith("max-w-") || name === "truncate")).toBe(false);
    expect(buttonClasses({ iconOnly: true }).split(/\s+/)).not.toContain("truncate");
  });
});

describe("Button inline link", () => {
  const PADDING = /^-?(?:p|px|pl|pr|ps|pe)-/;
  const NEGATIVE_MARGIN = /^-m[lrxyse]?-/;

  it("inline link: same height as the size, no horizontal padding or border, no hover tint, inset focus, starts at the content edge", async () => {
    const c = await classesOf(
      <Button variant="link" inline size="xs" testId="b">
        很长的页面名称
      </Button>,
    );
    expect(c).toEqual(expect.arrayContaining([CONTROL_CLASS.heightXS, "text-caption", "text-amber", "hover:underline", "border-0", "easy-inline-link", "justify-start", "max-w-full", "min-w-0"]));
    expect(c.some((name) => PADDING.test(name))).toBe(false);
    expect(c.some((name) => name.includes("hover:bg-"))).toBe(false);
    expect(c.some((name) => NEGATIVE_MARGIN.test(name))).toBe(false);
    expect(c).not.toContain("justify-center");
    expect(c).not.toContain("border");
    expect(byTestId(view!.host, "b").querySelector("[data-part='button-label']")?.className).toContain("truncate");
  });

  it("keeps the size's height: sm 24 / md 32 / lg 40", () => {
    expect(buttonClasses({ variant: "link", inline: true, size: "sm" }).split(/\s+/)).toContain("h-6");
    expect(buttonClasses({ variant: "link", inline: true }).split(/\s+/)).toContain("h-8");
    expect(buttonClasses({ variant: "link", inline: true, size: "lg" }).split(/\s+/)).toContain("h-10");
  });

  it("inline only applies to variant=link; plain link keeps its padding and hover tint", () => {
    expect(buttonClasses({ variant: "outline", inline: true, size: "xs" }).split(/\s+/)).toEqual(expect.arrayContaining(["px-2", "border-hairline-strong"]));
    const link = buttonClasses({ variant: "link", size: "xs" }).split(/\s+/);
    expect(link).toEqual(expect.arrayContaining(["px-2", "hover:bg-ink/[0.04]"]));
    expect(link).not.toContain("easy-inline-link");
  });
});

describe("Button defaults", () => {
  it("defaults to type=button and keeps explicit submit", async () => {
    view = await mount(<Button testId="b">x</Button>);
    expect(byTestId(view.host, "b").getAttribute("type")).toBe("button");
    await view.unmount();
    view = await mount(<Button type="submit" testId="b">x</Button>);
    expect(byTestId(view.host, "b").getAttribute("type")).toBe("submit");
  });

  it("maps testId to data-test-id without leaking a testid attribute", async () => {
    view = await mount(<Button testId="b">x</Button>);
    const el = byTestId(view.host, "b");
    expect(el.hasAttribute("testid")).toBe(false);
    expect(el.hasAttribute("testId")).toBe(false);
  });

  it("follows ControlSizeProvider when size is absent; prop wins", async () => {
    view = await mount(
      <ControlSizeProvider size="sm">
        <Button testId="b">x</Button>
        <Button testId="c" size="lg">y</Button>
      </ControlSizeProvider>,
    );
    expect(byTestId(view.host, "b").className.split(/\s+/)).toContain("h-6");
    expect(byTestId(view.host, "c").className.split(/\s+/)).toContain("h-10");
  });

  it.each([
    ["xs", "[:where(&)_svg]:size-3.5"],
    ["sm", "[:where(&)_svg]:size-3.5"],
    ["md", "[:where(&)_svg]:size-4"],
    ["lg", "[:where(&)_svg]:size-5"],
  ] as const)("icon size tier %s", (size, cls) => {
    expect(buttonClasses({ size }).split(/\s+/)).toContain(cls);
  });

  it("busy spinner takes the leading icon slot", async () => {
    view = await mount(
      <Button busy testId="b">
        <svg />
        保存
      </Button>,
    );
    const el = byTestId(view.host, "b");
    expect(el.firstElementChild?.getAttribute("data-part")).toBe("spinner");
    expect(el.className.split(/\s+/)).toContain("[&>[data-part=spinner]+svg]:hidden");
    expect(el.getAttribute("aria-busy")).toBe("true");
  });

  it("busy keeps focus: no native disabled, aria-disabled, click and submit swallowed", async () => {
    let clicks = 0;
    let submits = 0;
    view = await mount(
      <form onSubmit={(e) => { e.preventDefault(); submits += 1; }}>
        <Button busy type="submit" testId="b" onClick={() => { clicks += 1; }}>刷新</Button>
      </form>,
    );
    const el = byTestId(view.host, "b") as HTMLButtonElement;
    el.focus();
    expect(el.disabled).toBe(false);
    expect(el.getAttribute("aria-disabled")).toBe("true");
    el.click();
    expect(clicks).toBe(0);
    expect(submits).toBe(0);
    expect(document.activeElement).toBe(el);
    expect(el.className.split(/\s+/)).toContain("aria-busy:opacity-40");
  });

  it("explicit aria-disabled keeps focus, swallows click and submit, no spinner", async () => {
    let clicks = 0;
    let submits = 0;
    view = await mount(
      <form onSubmit={(e) => { e.preventDefault(); submits += 1; }}>
        <Button aria-disabled type="submit" testId="b" onClick={() => { clicks += 1; }}>取消</Button>
      </form>,
    );
    const el = byTestId(view.host, "b") as HTMLButtonElement;
    el.focus();
    expect(el.disabled).toBe(false);
    expect(el.getAttribute("aria-disabled")).toBe("true");
    expect(el.querySelector("[data-part=spinner]")).toBeNull();
    expect(el.className.split(/\s+/)).toContain("opacity-50");
    el.click();
    expect(clicks).toBe(0);
    expect(submits).toBe(0);
    expect(document.activeElement).toBe(el);
  });

  it("aria-disabled={false} stays clickable", async () => {
    let clicks = 0;
    view = await mount(<Button aria-disabled={false} testId="b" onClick={() => { clicks += 1; }}>取消</Button>);
    byTestId(view.host, "b").click();
    expect(clicks).toBe(1);
  });
});

describe("Button ref", () => {
  it("button mode forwards ref to the <button>", async () => {
    const ref = createRef<HTMLButtonElement>();
    view = await mount(<Button ref={ref} testId="b">x</Button>);
    expect(ref.current).toBe(byTestId(view.host, "b"));
    expect(ref.current?.tagName).toBe("BUTTON");
  });

  it("link mode forwards ref to the <a> so focus can be moved onto it", async () => {
    const ref = createRef<HTMLAnchorElement>();
    view = await mount(<Button ref={ref} href="/orders" testId="b">订单</Button>);
    expect(ref.current).toBe(byTestId(view.host, "b"));
    expect(ref.current?.tagName).toBe("A");
    ref.current?.focus();
    expect(document.activeElement).toBe(ref.current);
  });

  it("disabled link (no href) and busy link also carry the ref", async () => {
    const inert = createRef<HTMLAnchorElement>();
    view = await mount(<Button ref={inert} href="/orders" disabled testId="b">订单</Button>);
    expect(inert.current).toBe(byTestId(view.host, "b"));
    await view.unmount();
    const busy = createRef<HTMLAnchorElement>();
    view = await mount(<Button ref={busy} href="/orders" busy testId="b">订单</Button>);
    expect(busy.current).toBe(byTestId(view.host, "b"));
  });
});

describe("Button as link", () => {
  it("renders an anchor with button classes", async () => {
    view = await mount(
      <Button href="/orders" variant="primary" testId="b" target="_blank" rel="noopener">
        订单
      </Button>,
    );
    const el = byTestId(view.host, "b");
    expect(el.tagName).toBe("A");
    expect(el.getAttribute("href")).toBe("/orders");
    expect(el.getAttribute("target")).toBe("_blank");
    expect(el.className).toBe(buttonClasses({ variant: "primary", size: "md" }));
  });

  it("href changes the element, not the look: no variant → same default as a button (outline)", async () => {
    view = await mount(
      <Button href="/orders" testId="b">
        查看订单
      </Button>,
    );
    const el = byTestId(view.host, "b");
    expect(el.className).toBe(buttonClasses({ size: "md" }));
    expect(el.hasAttribute("title")).toBe(false);
  });
  it("testId is the only test hook: link mode ignores a raw data-test-id", async () => {
    view = await mount(
      <Button href="/orders" data-test-id="raw">
        订单
      </Button>,
    );
    expect(view.host.querySelector("[data-test-id]")).toBeNull();
  });

  it("disabled link has no href and aria-disabled", async () => {
    const props = { disabled: true };
    view = await mount(
      <Button href="/orders" testId="b" {...props}>
        订单
      </Button>,
    );
    const el = byTestId(view.host, "b");
    expect(el.tagName).toBe("A");
    expect(el.hasAttribute("href")).toBe(false);
    expect(el.getAttribute("aria-disabled")).toBe("true");
  });

  it("busy link keeps href (focusable), aria-disabled, click does not navigate", async () => {
    let clicks = 0;
    view = await mount(
      <Button href="/orders" busy testId="b" onClick={() => { clicks += 1; }}>
        订单
      </Button>,
    );
    const el = byTestId(view.host, "b") as HTMLAnchorElement;
    expect(el.getAttribute("href")).toBe("/orders");
    expect(el.getAttribute("aria-disabled")).toBe("true");
    expect(el.getAttribute("aria-busy")).toBe("true");
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    el.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(clicks).toBe(0);
  });
});

describe("Button busy — real keyboard", () => {
  const user = userEvent.setup({ delay: null });

  it("Enter in a text input (implicit submission) and Space on the busy button do nothing; focus stays", async () => {
    let clicks = 0;
    let submits = 0;
    view = await mount(
      <form onSubmit={(e) => { e.preventDefault(); submits += 1; }}>
        <input data-test-id="q" />
        <Button busy type="submit" testId="b" onClick={() => { clicks += 1; }}>刷新</Button>
      </form>,
    );
    const input = byTestId(view.host, "q") as HTMLInputElement;
    const el = byTestId(view.host, "b") as HTMLButtonElement;
    await user.click(input);
    await user.keyboard("{Enter}");
    expect(submits).toBe(0);
    el.focus();
    await user.keyboard(" ");
    await user.keyboard("{Enter}");
    expect(clicks).toBe(0);
    expect(submits).toBe(0);
    expect(document.activeElement).toBe(el);
  });
});

describe("Button label truncation", () => {
  function setLabelOverflow(el: HTMLElement, scrollWidth: number, clientWidth: number) {
    const label = el.querySelector<HTMLElement>("[data-part='button-label']")!;
    Object.defineProperty(label, "scrollWidth", { configurable: true, value: scrollWidth });
    Object.defineProperty(label, "clientWidth", { configurable: true, value: clientWidth });
  }

  it("text runs sit in a truncating label span; icons stay siblings", async () => {
    view = await mount(
      <Button testId="b">
        <i data-test-id="icon" />
        导出 {3} 项
      </Button>,
    );
    const el = byTestId(view.host, "b");
    const labels = el.querySelectorAll("[data-part='button-label']");
    expect(labels).toHaveLength(1);
    expect(labels[0]!.textContent).toBe("导出 3 项");
    expect(labels[0]!.className.split(/\s+/)).toEqual(expect.arrayContaining(["min-w-0", "truncate"]));
    expect(byTestId(view.host, "icon").parentElement).toBe(el);
  });

  it("no title by default; title = full text only while the label is actually truncated", async () => {
    view = await mount(<Button testId="b">导出华东区域本季度全部合同明细</Button>);
    const el = byTestId(view.host, "b");
    expect(el.hasAttribute("title")).toBe(false);
    setLabelOverflow(el, 100, 100);
    await userEvent.hover(el);
    expect(el.hasAttribute("title")).toBe(false);
    await userEvent.unhover(el);
    setLabelOverflow(el, 240, 100);
    await userEvent.hover(el);
    expect(el.getAttribute("title")).toBe("导出华东区域本季度全部合同明细");
  });

  it("a host title is kept as is and never measured over", async () => {
    let entered = 0;
    view = await mount(
      <Button testId="b" title="说明" onPointerEnter={() => (entered += 1)}>
        导出
      </Button>,
    );
    const el = byTestId(view.host, "b");
    setLabelOverflow(el, 240, 100);
    await userEvent.hover(el);
    expect(el.getAttribute("title")).toBe("说明");
    expect(entered).toBe(1);
  });
});
