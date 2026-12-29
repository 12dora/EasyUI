// @vitest-environment happy-dom
/**
 * 模态层打开信号(GuideTour 遇模态层即结束的依据)。
 * 用户风险:引导开着时,页面上每一次 class / style 变动(悬停、动效、引导自己重定位)都强制重算样式,滚动卡顿。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { subscribeModalOpen } from "./modal-open-watch";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("subscribeModalOpen", () => {
  it("页面其余元素的 class / style 变动不重算样式;模态层出现、由隐藏变显示时通知", async () => {
    const page = document.createElement("div");
    const wrap = document.createElement("div");
    const modal = document.createElement("div");
    modal.setAttribute("aria-modal", "true");
    wrap.style.display = "none";
    wrap.appendChild(modal);
    document.body.append(page, wrap);
    const listener = vi.fn();
    const stop = subscribeModalOpen(listener);
    const styles = vi.spyOn(window, "getComputedStyle");

    for (let i = 0; i < 20; i += 1) {
      page.className = `row-${i}`;
      page.style.transform = `translateY(${i}px)`;
    }
    await flush();
    expect(styles).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();

    // antd 关闭后保留的 Modal 重开:祖先由 display:none 变回显示。
    wrap.style.display = "";
    await flush();
    expect(listener).toHaveBeenCalledTimes(1);

    // 新挂上的模态层(库的 SlideOver / Dialog portal)。
    const sheet = document.createElement("div");
    sheet.innerHTML = '<div role="dialog" aria-modal="true"></div>';
    document.body.appendChild(sheet);
    await flush();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });

  it("订阅时已经显示着的模态层不算", async () => {
    document.body.innerHTML = '<div aria-modal="true"></div>';
    const listener = vi.fn();
    const stop = subscribeModalOpen(listener);
    document.body.firstElementChild!.className = "x";
    await flush();
    expect(listener).not.toHaveBeenCalled();
    stop();
  });
});
