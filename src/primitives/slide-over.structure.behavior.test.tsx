// @vitest-environment happy-dom
/**
 * 用户风险:滑出面板与 Dialog 结构不一致时,每个宿主都要自己拼标题栏 / 页脚,外观与安全区各不相同;
 * 提交进行中误关会丢请求结果;没有中英缺省文案时读屏用户听不到关闭按钮的名字。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { UiLocaleProvider } from "../ui-locale";
import { SlideOver, type SlideOverProps } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function node(testId: string): HTMLElement {
  const found = document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
  if (!found) throw new Error(`missing ${testId}`);
  return found;
}

function sheet(props: Partial<SlideOverProps> = {}) {
  return (
    <SlideOver open onClose={() => undefined} testId="so" {...props}>
      <p data-test-id="body-text">正文</p>
    </SlideOver>
  );
}

async function pressEscape() {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

describe("SlideOver 结构化用法", () => {
  it("title / eyebrow / actions / footer:渲染标题栏、正文滚动区与页脚,aria-labelledby 指向标题", async () => {
    view = await mount(sheet({ title: "客户详情", eyebrow: "客户", actions: <button type="button">编辑</button>, footer: <button type="button">保存</button> }));
    const root = node("so");
    const title = node("so-title");
    expect(title.textContent).toBe("客户详情");
    expect(root.getAttribute("aria-labelledby")).toBe(title.id);
    expect(root.hasAttribute("aria-label")).toBe(false);
    expect(root.querySelector("[data-part='slide-over-actions']")?.textContent).toBe("编辑");
    expect(root.querySelector("[data-part='slide-over-body']")?.contains(node("body-text"))).toBe(true);
    const footer = node("so-footer");
    expect(footer.getAttribute("data-part")).toBe("slide-over-footer");
    expect(footer.className).toContain("safe-area-inset-bottom");
    // 页脚上下留白读 --ui-dialog-py(随「行距」),不再写死 pt-4。
    expect(footer.className).toContain("pt-[var(--ui-dialog-py,20px)]");
    expect(footer.className.split(/\s+/)).not.toContain("pt-4");
  });

  it("详情滑窗:footerStart 靠左、footer 动作靠右,页脚在滚动正文之外(不随正文滚走)", async () => {
    view = await mount(
      sheet({
        title: "示例客户",
        footerStart: <span data-test-id="pager">第 1 / 10 条</span>,
        footer: <button type="button">录入回签</button>,
      }),
    );
    const root = node("so");
    const footer = node("so-footer");
    const start = footer.querySelector<HTMLElement>("[data-part='slide-over-footer-start']")!;
    expect(start.contains(node("pager"))).toBe(true);
    expect(start.className).toContain("mr-auto");
    expect(footer.className).toContain("justify-end");
    expect(footer.lastElementChild?.textContent).toBe("录入回签");
    expect(root.querySelector("[data-part='slide-over-body']")?.contains(footer)).toBe(false);
  });

  it("只有 footerStart 也渲染页脚;都没有时不渲染", async () => {
    view = await mount(sheet({ title: "详情", footerStart: <span>说明</span> }));
    expect(node("so-footer").textContent).toBe("说明");
    await view.unmount();
    view = await mount(sheet({ title: "详情" }));
    expect(document.body.querySelector("[data-test-id='so-footer']")).toBeNull();
  });

  it("正文:滚动节点不带内边距,内边距在内层包裹上;sticky 子节点在包裹里、滚动节点内", async () => {
    view = await mount(
      <SlideOver open onClose={() => undefined} testId="so" title="报价">
        <div className="sticky top-0" data-test-id="sticky-card">
          卡片
        </div>
      </SlideOver>,
    );
    const scroller = node("so").querySelector<HTMLElement>("[data-part='slide-over-body']");
    const inner = node("so").querySelector<HTMLElement>("[data-part='slide-over-body-inner']");
    if (!scroller || !inner) throw new Error("missing body parts");
    const scrollerClasses = scroller.className.split(/\s+/);
    expect(scrollerClasses).toEqual(expect.arrayContaining(["overflow-y-auto", "min-h-0", "flex-1"]));
    expect(scroller.style.scrollbarGutter).toBe("stable");
    expect(scrollerClasses).not.toContain("easy-workspace");
    expect(scrollerClasses.filter((name) => /^(max-md:)?p[xy]?-/.test(name))).toEqual([]);
    const innerClasses = inner.className.split(/\s+/);
    expect(innerClasses).toEqual(expect.arrayContaining(["easy-workspace", "ui-stack", "py-[var(--ui-dialog-py,20px)]", "max-md:py-4"]));
    expect(innerClasses).not.toContain("overflow-y-auto");
    expect(inner.parentElement).toBe(scroller);
    expect(inner.contains(node("sticky-card"))).toBe(true);
  });

  it("只传 children:原样渲染,不包标题栏与正文容器(逃生口)", async () => {
    view = await mount(sheet({ label: "目录" }));
    expect(node("so").getAttribute("aria-label")).toBe("目录");
    expect(node("so").querySelector("[data-part='slide-over-body']")).toBeNull();
    expect(node("so-panel").contains(node("body-text"))).toBe(true);
  });

  it("关闭按钮缺省文案随 UiLocaleProvider;点击调用 onClose", async () => {
    const onClose = vi.fn();
    view = await mount(<UiLocaleProvider locale="en">{sheet({ title: "Detail", onClose })}</UiLocaleProvider>);
    const close = node("so-close");
    expect(close.getAttribute("aria-label")).toBe("Close");
    expect(node("so-backdrop").getAttribute("aria-label")).toBe("Close");
    await click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("无 Provider 时中文「关闭」;locale 优先于 Provider;labels 逐键覆盖", async () => {
    view = await mount(sheet({ title: "详情" }));
    expect(node("so-close").getAttribute("aria-label")).toBe("关闭");
    await view.rerender(<UiLocaleProvider locale="zh-CN">{sheet({ title: "Detail", locale: "en" })}</UiLocaleProvider>);
    expect(node("so-close").getAttribute("aria-label")).toBe("Close");
    await view.rerender(sheet({ title: "详情", labels: { close: "收起" } }));
    expect(node("so-close").getAttribute("aria-label")).toBe("收起");
    expect(node("so-backdrop").getAttribute("aria-label")).toBe("收起");
  });

  it("busy:Esc、遮罩、关闭按钮都不触发 onClose", async () => {
    const onClose = vi.fn();
    view = await mount(sheet({ title: "详情", busy: true, onClose }));
    await pressEscape();
    await click(node("so-backdrop"));
    await click(node("so-close"));
    expect(onClose).not.toHaveBeenCalled();
    expect(node("so-close").hasAttribute("disabled")).toBe(true);
  });

  it("size 映射宽度;widthClass(任意宽度逃生口)优先", async () => {
    view = await mount(sheet({ size: "lg" }));
    expect(node("so-panel").classList.contains("w-[min(42rem,100vw)]")).toBe(true);
    await view.rerender(sheet({ size: "lg", widthClass: "w-80" }));
    expect(node("so-panel").classList.contains("w-80")).toBe(true);
    expect(node("so-panel").classList.contains("w-[min(42rem,100vw)]")).toBe(false);
  });

  it("motion 关闭(MotionPolicy none 或 motion=\"none\"):关闭后立即卸载,不等退场", async () => {
    view = await mount(<MotionPolicy level="none">{sheet()}</MotionPolicy>);
    await view.rerender(<MotionPolicy level="none">{sheet({ open: false })}</MotionPolicy>);
    expect(document.body.querySelector("[data-test-id='so']")).toBeNull();
    await view.rerender(sheet({ motion: "none" }));
    await view.rerender(sheet({ motion: "none", open: false }));
    expect(document.body.querySelector("[data-test-id='so']")).toBeNull();
  });
});

describe("SlideOver description", () => {
  it("标题下渲染说明段落,面板经 aria-describedby 指向它", async () => {
    view = await mount(sheet({ title: "客户详情", description: "最近 30 天的往来记录" }));
    const description = node("so-description");
    expect(description.tagName).toBe("DIV");
    expect(description.className).toContain("text-ink-soft");
    expect(node("so").getAttribute("aria-describedby")).toBe(description.id);
    expect(node("so").getAttribute("aria-labelledby")).toBe(node("so-title").id);
  });

  it("没有 description 时不写 aria-describedby", async () => {
    view = await mount(sheet({ title: "客户详情" }));
    expect(node("so").hasAttribute("aria-describedby")).toBe(false);
    expect(document.body.querySelector("[data-part='slide-over-description']")).toBeNull();
  });
});

describe("SlideOver 标题字号(0.34)", () => {
  it("标题 16px(text-section-title),不再与页面 h1 同为 22px", async () => {
    view = await mount(sheet({ title: "客户详情" }));
    const title = node("so-title");
    expect(title.className.split(/\s+/)).toContain("text-section-title");
    expect(title.className).not.toContain("text-page-title");
  });
});

describe("SlideOver 经典滚动条槽宽补偿与页脚对齐", () => {
  it("非覆盖式滚动条写入 --ui-body-gutter 并扣减正文末端内边距,展开前后槽宽一致", async () => {
    const offsetDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    const clientDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.getAttribute("data-part") === "slide-over-body" ? 640 : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.getAttribute("data-part") === "slide-over-body" ? 625 : 0;
      },
    });
    try {
      view = await mount(sheet({ title: "客户详情", footer: <button type="button">保存</button> }));
      const scroller = node("so").querySelector<HTMLElement>("[data-part='slide-over-body']")!;
      const inner = node("so").querySelector<HTMLElement>("[data-part='slide-over-body-inner']")!;
      expect(scroller.style.scrollbarGutter).toBe("stable");
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("15px");
      expect(inner.className.split(/\s+/)).toEqual(
        expect.arrayContaining([
          "pe-[max(0px,calc(var(--ui-dialog-px,24px)-var(--ui-body-gutter,0px)))]",
          "max-md:pe-[max(0px,calc(1rem-var(--ui-body-gutter,0px)))]",
        ]),
      );
    } finally {
      if (offsetDesc) Object.defineProperty(HTMLElement.prototype, "offsetWidth", offsetDesc);
      if (clientDesc) Object.defineProperty(HTMLElement.prototype, "clientWidth", clientDesc);
    }
  });
});
