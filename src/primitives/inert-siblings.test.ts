// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { INERT_KEEP_SELECTOR, markSiblingsInert } from "./inert-siblings";

/** 等 MutationObserver 回调与微任务跑完。 */
async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
  document.body.innerHTML = "";
});

function add(html: string): HTMLElement {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const element = holder.firstElementChild as HTMLElement;
  document.body.appendChild(element);
  return element;
}

describe("markSiblingsInert", () => {
  it("把外壳设为 inert;跳过自身、提示条、脚本与宿主已设 inert 的节点,还原只摘自己设的", () => {
    const shell = add('<div id="shell"></div>');
    const toaster = add("<div data-toaster></div>");
    const script = add("<script></script>");
    const other = add('<div id="other"></div>');
    other.setAttribute("inert", "");
    const host = add('<div id="host"></div>');
    const restore = markSiblingsInert(host);
    expect(shell.hasAttribute("inert")).toBe(true);
    expect(host.hasAttribute("inert")).toBe(false);
    expect(toaster.hasAttribute("inert")).toBe(false);
    expect(script.hasAttribute("inert")).toBe(false);
    restore();
    expect(shell.hasAttribute("inert")).toBe(false);
    expect(other.hasAttribute("inert")).toBe(true);
  });

  it("打开之后才挂上的弹层不受影响", () => {
    const host = add('<div id="host"></div>');
    const restore = markSiblingsInert(host);
    const dialog = add('<div role="dialog"></div>');
    expect(dialog.hasAttribute("inert")).toBe(false);
    restore();
  });

  it("keep 选择器替换缺省的提示条选择器", () => {
    expect(INERT_KEEP_SELECTOR).toBe("[data-toaster]");
    const toaster = add("<div data-toaster></div>");
    const live = add('<div data-live-region=""></div>');
    const host = add("<div></div>");
    const restore = markSiblingsInert(host, { keep: "[data-live-region]" });
    expect(live.hasAttribute("inert")).toBe(false);
    expect(toaster.hasAttribute("inert")).toBe(true);
    restore();
    expect(toaster.hasAttribute("inert")).toBe(false);
  });

  it("嵌套:外层先关时外壳仍保持 inert,最后一层关掉才摘除", () => {
    const shell = add('<div id="shell"></div>');
    const outer = add('<div id="outer"></div>');
    const restoreOuter = markSiblingsInert(outer);
    const inner = add('<div id="inner"></div>');
    const restoreInner = markSiblingsInert(inner);
    expect(outer.hasAttribute("inert")).toBe(true);
    restoreOuter();
    expect(shell.hasAttribute("inert")).toBe(true);
    expect(outer.hasAttribute("inert")).toBe(true);
    restoreInner();
    expect(shell.hasAttribute("inert")).toBe(false);
    expect(outer.hasAttribute("inert")).toBe(false);
  });

  it("还原函数重复调用无害;没有父节点时为空操作", () => {
    const shell = add("<div></div>");
    const outer = add("<div></div>");
    const inner = add("<div></div>");
    const restoreOuter = markSiblingsInert(outer);
    const restoreInner = markSiblingsInert(inner);
    restoreInner();
    restoreInner();
    expect(shell.hasAttribute("inert")).toBe(true);
    restoreOuter();
    expect(shell.hasAttribute("inert")).toBe(false);
    const detached = document.createElement("div");
    expect(() => markSiblingsInert(detached)()).not.toThrow();
  });

});

describe("markSiblingsInert 动态 DOM", () => {
  it("层重挂(先卸后挂):旧层打开期间挂上的弹层不被新层冻住,外壳照常冻住", async () => {
    const shell = add('<div id="shell"></div>');
    const first = add('<div id="first"></div>');
    const restoreFirst = markSiblingsInert(first);
    const popup = add('<div class="popup-layer"></div>');
    restoreFirst();
    first.remove();
    const second = add('<div id="second"></div>');
    const restoreSecond = markSiblingsInert(second);
    expect(shell.hasAttribute("inert")).toBe(true);
    expect(popup.hasAttribute("inert")).toBe(false);
    restoreSecond();
  });

  it("所有层都关掉后,之前的弹层记录清空:下次打开照常冻住", async () => {
    const host = add('<div id="host"></div>');
    const restore = markSiblingsInert(host);
    const leftover = add('<div id="leftover"></div>');
    await flush();
    restore();
    await flush();
    const restoreAgain = markSiblingsInert(host);
    expect(leftover.hasAttribute("inert")).toBe(true);
    restoreAgain();
    expect(leftover.hasAttribute("inert")).toBe(false);
  });

  it("打开期间背景节点被替换:新节点补上 inert;被别处摘掉的 inert 重新设上", async () => {
    const shell = add('<div id="shell"></div>');
    const host = add('<div id="host"></div>');
    const restore = markSiblingsInert(host);
    const next = document.createElement("div");
    document.body.replaceChild(next, shell);
    await flush();
    expect(next.hasAttribute("inert")).toBe(true);
    next.removeAttribute("inert");
    await flush();
    expect(next.hasAttribute("inert")).toBe(true);
    restore();
    expect(next.hasAttribute("inert")).toBe(false);
  });
});
