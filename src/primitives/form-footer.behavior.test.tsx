// @vitest-environment happy-dom
/**
 * 用户风险:长表单的保存按钮滚出可视区、被 iPhone 底部横条遮住、卡片内动作条与卡片边缘错位。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card } from "./card";
import { FormFooter } from "./form-footer";
import { nearestScrollContainer } from "./scroll-container";
import { CompactLayoutProvider } from "./use-compact-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

async function render(node: ReactNode): Promise<MountedView> {
  view = await mount(node);
  return view;
}

function footerOf(host: ParentNode): HTMLElement {
  const element = host.querySelector("[data-part='form-footer']");
  if (!(element instanceof HTMLElement)) throw new Error("Missing form-footer");
  return element;
}

function classesOf(element: Element): string[] {
  return element.className.split(/\s+/);
}

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const buttons = (
  <>
    <button type="button">取消</button>
    <button type="button">保存</button>
  </>
);

describe("FormFooter", () => {
  it("默认 page + sticky:抵消主区底内边距,不透明底,上分隔线,安全区内边距", async () => {
    const { host } = await render(<FormFooter testId="ff">{buttons}</FormFooter>);
    const footer = footerOf(host);
    const classes = classesOf(footer);
    for (const cls of [
      "sticky",
      "bottom-[calc(-1*var(--app-shell-main-pb,0px)+var(--easy-form-footer-bottom,0px))]",
      "mb-[var(--easy-form-footer-bottom,0px)]",
      "easy-safe-bottom",
      "[--easy-safe-bottom-min:0.75rem]",
      "z-10",
      "border-t",
      "border-hairline",
      "bg-paper",
      "shadow-raised",
      "px-3",
      "pt-3",
    ]) {
      expect(classes).toContain(cls);
    }
    expect(classes).not.toContain("bg-paper-deep/95");
    expect(footer.getAttribute("data-placement")).toBe("page");
    expect(footer.getAttribute("data-test-id")).toBe("ff");
    // 吸底时是悬浮导航条要让开的底部障碍物。
    expect(footer.getAttribute("data-easy-float-avoid")).toBe("true");
  });

  it("sticky=false 不吸附,但保留安全区内边距", async () => {
    const { host } = await render(<FormFooter sticky={false}>{buttons}</FormFooter>);
    const footer = footerOf(host);
    const classes = classesOf(footer);
    expect(classes).not.toContain("sticky");
    expect(classes.some((cls) => cls.startsWith("bottom-"))).toBe(false);
    expect(classes).toContain("easy-safe-bottom");
    // 静态行不算障碍物:悬浮导航条不会随它滚过视口底而上下跳。
    expect(footer.hasAttribute("data-easy-float-avoid")).toBe(false);
  });

  it("动作行:窄时按钮按内容保留最小宽度,宽时右对齐;between 两端对齐", async () => {
    const { host } = await render(<FormFooter>{buttons}</FormFooter>);
    const row = footerOf(host).firstElementChild as HTMLElement;
    expect(classesOf(row)).toEqual(expect.arrayContaining(["justify-end", "[&>*]:flex-1", "ws-sm:[&>*]:flex-none"]));
    await view?.unmount();
    const next = await render(<FormFooter align="between">{buttons}</FormFooter>);
    expect(classesOf(footerOf(next.host).firstElementChild as HTMLElement)).toContain("justify-between");
  });

  it("card 放置:按卡片尺寸负外边距贴边,吸附视口底部", async () => {
    const { host } = await render(
      <Card size="lg" overflow="visible">
        <FormFooter placement="card">{buttons}</FormFooter>
      </Card>,
    );
    const footer = footerOf(host);
    expect(classesOf(footer)).toEqual(expect.arrayContaining(["-mx-5", "px-5", "sticky", "bg-paper", "bottom-[calc(-1*var(--app-shell-main-pb,0px)+var(--easy-form-footer-bottom,0px))]"]));
    expect(classesOf(footer)).not.toContain("shadow-raised");
    expect(footer.getAttribute("data-placement")).toBe("card");
  });

  it("card 放置 + plain 卡片:紧凑时(生效表面 plain)仅 ws-md 起贴边;flush 卡片只补内边距", async () => {
    const plain = await render(
      <CompactLayoutProvider compact>
        <Card phoneSurface="plain" overflow="visible">
          <FormFooter placement="card">{buttons}</FormFooter>
        </Card>
      </CompactLayoutProvider>,
    );
    // md 卡片的出血量 = --ui-card-pad(随「行距」),不写死 16px。
    expect(classesOf(footerOf(plain.host))).toEqual(expect.arrayContaining(["ws-md:-mx-[var(--ui-card-pad,16px)]", "ws-md:px-[var(--ui-card-pad,16px)]"]));
    await view?.unmount();
    const flush = await render(
      <Card flush size="sm" overflow="visible">
        <FormFooter placement="card">{buttons}</FormFooter>
      </Card>,
    );
    const classes = classesOf(footerOf(flush.host));
    // sm 卡片的内边距随「行距」(`--ui-card-pad` 封顶 12px)。
    expect(classes).toContain("px-[min(var(--ui-card-pad,12px),12px)]");
    expect(classes.some((c) => c.startsWith("-mx-"))).toBe(false);
  });

  it("card 放置但不在 Card 内:不做负外边距贴边", async () => {
    const { host } = await render(<FormFooter placement="card">{buttons}</FormFooter>);
    const classes = classesOf(footerOf(host));
    expect(classes.some((cls) => cls.includes("-mx-") || /^(ws-md:)?px-/.test(cls))).toBe(false);
  });

  it("offsetBottom:写元素级变量叠在主区补偿之上;缺省不写", async () => {
    const lifted = await render(<FormFooter offsetBottom="3.5rem">{buttons}</FormFooter>);
    const footer = footerOf(lifted.host);
    expect(footer.style.getPropertyValue("--easy-form-footer-bottom")).toBe("3.5rem");
    expect(footer.getAttribute("data-offset-bottom")).toBe("3.5rem");
    await view?.unmount();
    const plain = await render(<FormFooter>{buttons}</FormFooter>);
    expect(footerOf(plain.host).hasAttribute("data-offset-bottom")).toBe(false);
  });
});

describe("FormFooter 滚动容器 scroll-padding 与主区内边距保持", () => {
  it("吸底时给最近滚动容器写 scroll-padding-bottom 与 --easy-sticky-footer-height,不改写 padding-bottom,卸载还原;静态行不写", async () => {
    const mounted = await render(
      <div data-scroller data-scroll-root style={{ overflowY: "auto", paddingBottom: "var(--app-shell-main-pb)" }}>
        <FormFooter>{buttons}</FormFooter>
      </div>,
    );
    const scroller = mounted.host.querySelector("[data-scroller]") as HTMLElement;
    expect(scroller.style.scrollPaddingBottom).toMatch(/^\d+px$/);
    expect(scroller.style.getPropertyValue("--easy-sticky-footer-height")).toMatch(/^\d+px$/);
    expect(scroller.style.paddingBottom).toBe("var(--app-shell-main-pb)");
    expect(document.documentElement.style.getPropertyValue("--easy-form-footer-offset")).toBe("");
    await view?.unmount();
    view = null;
    expect(scroller.style.scrollPaddingBottom).toBe("");
    expect(scroller.style.getPropertyValue("--easy-sticky-footer-height")).toBe("");
    expect(scroller.style.paddingBottom).toBe("var(--app-shell-main-pb)");
    const fallback = document.scrollingElement as HTMLElement;
    const beforeScrollPadding = fallback.style.scrollPaddingBottom;
    const beforePadding = fallback.style.paddingBottom;
    await render(<FormFooter sticky={false}>{buttons}</FormFooter>);
    expect(fallback.style.scrollPaddingBottom).toBe(beforeScrollPadding);
    expect(fallback.style.paddingBottom).toBe(beforePadding);
  });

  it("同一容器两条底栏:按容器计数取最大高度,只剩一条时不清除,全部卸载才还原 scrollPaddingBottom 与 --easy-sticky-footer-height", async () => {
    const both = await render(
      <div
        data-scroller
        style={{ overflowY: "scroll", scrollPaddingBottom: "4px", paddingBottom: "24px", ["--easy-sticky-footer-height" as string]: "12px" }}
      >
        <FormFooter>{buttons}</FormFooter>
        <FormFooter offsetBottom="3.5rem">{buttons}</FormFooter>
      </div>,
    );
    const scroller = both.host.querySelector("[data-scroller]") as HTMLElement;
    expect(scroller.style.scrollPaddingBottom).toMatch(/^\d+px$/);
    expect(scroller.style.getPropertyValue("--easy-sticky-footer-height")).toMatch(/^\d+px$/);
    expect(scroller.style.paddingBottom).toBe("24px");
    await both.rerender(
      <div
        data-scroller
        style={{ overflowY: "scroll", scrollPaddingBottom: "4px", paddingBottom: "24px", ["--easy-sticky-footer-height" as string]: "12px" }}
      >
        <FormFooter>{buttons}</FormFooter>
      </div>,
    );
    expect(scroller.style.scrollPaddingBottom).toMatch(/^\d+px$/);
    expect(scroller.style.getPropertyValue("--easy-sticky-footer-height")).toMatch(/^\d+px$/);
    expect(scroller.style.paddingBottom).toBe("24px");
    await both.rerender(
      <div
        data-scroller
        style={{ overflowY: "scroll", scrollPaddingBottom: "4px", paddingBottom: "24px", ["--easy-sticky-footer-height" as string]: "12px" }}
      />,
    );
    expect(scroller.style.scrollPaddingBottom).toBe("4px");
    expect(scroller.style.getPropertyValue("--easy-sticky-footer-height")).toBe("12px");
    expect(scroller.style.paddingBottom).toBe("24px");
  });

  it("安全区走 easy-safe-bottom 令牌,不再手写 env()", async () => {
    const { host } = await render(<FormFooter>{buttons}</FormFooter>);
    const classes = classesOf(footerOf(host));
    expect(classes).toContain("easy-safe-bottom");
    expect(classes.some((cls) => cls.includes("env("))).toBe(false);
  });

  it("offsetBottom 由未设改为设置:重新量,探针高度计入 scroll-padding-bottom 与 --easy-sticky-footer-height,不碰 padding-bottom", async () => {
    const proto = HTMLElement.prototype;
    const original = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function rect(this: HTMLElement) {
      const height = this.getAttribute("data-part") === "form-footer" ? 60 : this.getAttribute("aria-hidden") === "true" ? 56 : 0;
      return { ...original.call(this), height } as DOMRect;
    };
    try {
      const again = await render(
        <main style={{ overflowY: "auto" }}>
          <FormFooter>{buttons}</FormFooter>
        </main>,
      );
      const scroller = again.host.querySelector("main") as HTMLElement;
      expect(scroller.style.scrollPaddingBottom).toBe("60px");
      expect(scroller.style.getPropertyValue("--easy-sticky-footer-height")).toBe("60px");
      expect(scroller.style.paddingBottom).toBe("");
      await again.rerender(
        <main style={{ overflowY: "auto" }}>
          <FormFooter offsetBottom="3.5rem">{buttons}</FormFooter>
        </main>,
      );
      expect(scroller.style.scrollPaddingBottom).toBe("116px");
      expect(scroller.style.getPropertyValue("--easy-sticky-footer-height")).toBe("116px");
      expect(scroller.style.paddingBottom).toBe("");
    } finally {
      proto.getBoundingClientRect = original;
    }
  });
});

async function assertFooterScrollGeometry(mainPb: number, offsetPx: number, footerHeight: number) {
  const offsetProp = offsetPx > 0 ? `${offsetPx}px` : undefined;
  const mounted = await render(
    <main
      data-scroll-root
      style={{
        overflowY: "auto",
        ["--app-shell-main-pb" as string]: `${mainPb}px`,
        paddingBottom: "var(--app-shell-main-pb)",
      }}
    >
      <div data-last-field />
      <FormFooter offsetBottom={offsetProp}>{buttons}</FormFooter>
    </main>,
  );
  const scroller = mounted.host.querySelector("main") as HTMLElement;
  const footer = footerOf(mounted.host);
  expect(scroller.style.paddingBottom).toBe("var(--app-shell-main-pb)");
  const actualMainPb = Number.parseInt(scroller.style.getPropertyValue("--app-shell-main-pb"), 10);
  expect(actualMainPb).toBe(mainPb);

  const classes = classesOf(footer);
  expect(classes).toContain("bottom-[calc(-1*var(--app-shell-main-pb,0px)+var(--easy-form-footer-bottom,0px))]");
  expect(classes).toContain("mb-[var(--easy-form-footer-bottom,0px)]");
  const resolvedOffset = Number.parseInt(footer.style.getPropertyValue("--easy-form-footer-bottom") || "0", 10);
  expect(resolvedOffset).toBe(offsetPx);

  const viewportBottom = 600;
  const lastFieldFlowBottom = 1200;
  const footerFlowBottom = lastFieldFlowBottom + 20 + footerHeight;
  const scrollHeight = footerFlowBottom + resolvedOffset + actualMainPb;
  const stickyBottomInset = -1 * actualMainPb + resolvedOffset;
  const stickyMaxBottomInViewport = viewportBottom - actualMainPb - stickyBottomInset;

  const stuckBottom = Math.min(footerFlowBottom, stickyMaxBottomInViewport);
  expect(stuckBottom).toBe(viewportBottom - offsetPx);

  const maxScroll = scrollHeight - viewportBottom;
  const lastFieldBottomAtMax = lastFieldFlowBottom - maxScroll;
  const barBottomAtMax = Math.min(footerFlowBottom - maxScroll, stickyMaxBottomInViewport);
  expect(lastFieldBottomAtMax).toBeLessThanOrEqual(barBottomAtMax - footerHeight);
  expect(barBottomAtMax).toBeLessThanOrEqual(viewportBottom - offsetPx);

  await view?.unmount();
  view = null;
}

describe("FormFooter 吸底几何校验", () => {
  it("1440 桌面 24px / 390 紧凑 16px(含与不含 offsetBottom):吸附时底边贴齐视口底,滚到底时末字段不被遮挡", async () => {
    const proto = HTMLElement.prototype;
    const original = proto.getBoundingClientRect;
    const footerHeight = 60;
    proto.getBoundingClientRect = function rect(this: HTMLElement) {
      const height = this.getAttribute("data-part") === "form-footer" ? footerHeight : this.getAttribute("aria-hidden") === "true" ? 56 : 0;
      return { ...original.call(this), height } as DOMRect;
    };
    try {
      for (const mainPb of [24, 16]) {
        for (const offsetPx of [0, 56]) {
          await assertFooterScrollGeometry(mainPb, offsetPx, footerHeight);
        }
      }
    } finally {
      proto.getBoundingClientRect = original;
    }
  });
});

describe("nearestScrollContainer", () => {
  it("overflow-x-hidden 计算出的 overflow-y:auto 且无溢出的节点不算;<main> / data-scroll-root 算", async () => {
    const { host } = await render(
      <div data-scroll-root style={{ overflowY: "auto" }} data-outer>
        <div style={{ overflowX: "hidden", overflowY: "auto" }} data-inner>
          <span data-leaf />
        </div>
      </div>,
    );
    const leaf = host.querySelector("[data-leaf]") as HTMLElement;
    expect(nearestScrollContainer(leaf)).toBe(host.querySelector("[data-outer]"));
    const inner = host.querySelector("[data-inner]") as HTMLElement;
    Object.defineProperty(inner, "scrollHeight", { configurable: true, get: () => 500 });
    Object.defineProperty(inner, "clientHeight", { configurable: true, get: () => 100 });
    expect(nearestScrollContainer(leaf)).toBe(inner);
  });
});
