// @vitest-environment happy-dom
/**
 * User risk: 编辑器要撑满弹窗 / 详情页剩余高度时,宿主只能写 [&_.easy-rte-scroll] 穿透内部类;
 * fill 模式、工具条 / 内容区追加类与 testId 让这类覆盖走公开 API。
 */
import { afterEach, describe, expect, it } from "vitest";

import type { MountedView } from "../enterprise/behavior-test-utils";
import { mountRte } from "./rich-text-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function part(host: ParentNode, selector: string): HTMLElement {
  const el = host.querySelector(selector);
  if (!(el instanceof HTMLElement)) throw new Error(`Missing ${selector}`);
  return el;
}

describe("RichMarkdownEditor — 布局与样式扩展点", () => {
  it("默认 auto:没有 data-height,滚动区默认最小高度 16rem", async () => {
    view = await mountRte();
    expect(part(view.host, ".easy-rte").hasAttribute("data-height")).toBe(false);
    expect(part(view.host, ".easy-rte-scroll").style.minHeight).toBe("16rem");
  });

  it("height=fill 标记根节点,且不再强加默认最小高度", async () => {
    view = await mountRte({ height: "fill" });
    expect(part(view.host, ".easy-rte").getAttribute("data-height")).toBe("fill");
    expect(part(view.host, ".easy-rte-scroll").style.minHeight).toBe("");
  });

  it("height=fill 仍尊重显式 minHeight", async () => {
    view = await mountRte({ height: "fill", minHeight: "14rem" });
    expect(part(view.host, ".easy-rte-scroll").style.minHeight).toBe("14rem");
  });

  it("toolbarClassName / contentClassName / className 追加到对应节点", async () => {
    view = await mountRte({ className: "w-full", toolbarClassName: "tb-x", contentClassName: "flex-1" });
    expect(part(view.host, ".easy-rte").classList.contains("w-full")).toBe(true);
    expect(part(view.host, ".easy-rte-toolbar").classList.contains("tb-x")).toBe(true);
    expect(part(view.host, ".easy-rte-scroll").classList.contains("flex-1")).toBe(true);
  });

  it("testId 写到根节点", async () => {
    view = await mountRte({ testId: "notes-editor" });
    expect(view.host.querySelector("[data-test-id='notes-editor']")?.classList.contains("easy-rte")).toBe(true);
  });

  it("子部件 testId 由根 testId 派生;缺省根为 rte", async () => {
    view = await mountRte({ testId: "notes-editor" });
    expect(view.host.querySelector("[data-test-id='notes-editor-toolbar']")?.getAttribute("role")).toBe("toolbar");
    expect(view.host.querySelector("[data-test-id='notes-editor-bold']")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='notes-editor-image-input']")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='rte-bold']")).toBeNull();
    await view.unmount();
    view = await mountRte();
    expect(view.host.querySelector("[data-test-id='rte']")?.classList.contains("easy-rte")).toBe(true);
    expect(view.host.querySelector("[data-test-id='rte-bold']")).not.toBeNull();
  });
});
