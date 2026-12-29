// @vitest-environment happy-dom
/** 用户风险:× 与主体误触;× 在鼠标下常驻显得杂乱、在触屏上又看不到;读屏听不到 × 删的是哪个。 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { RemovablePill } from "./removable-pill";
import { REMOVABLE_PILL_LABEL_CATALOG } from "./removable-pill-labels";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("RemovablePill", () => {
  it("主体与 × 是两个独立按钮,各自回调", async () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    view = await mount(<RemovablePill label="本月" onSelect={onSelect} onRemove={onRemove} testId="p" />);
    await click(byTestId(view.host, "p-body"));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onRemove).not.toHaveBeenCalled();
    await click(byTestId(view.host, "p-remove"));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(byTestId(view.host, "p-remove").getAttribute("aria-label")).toBe("删除：本月");
  });

  it("× 默认细指针悬停 / 焦点进入才显示,粗指针常显(纯 CSS);always 常显", async () => {
    view = await mount(<RemovablePill label="a" onRemove={vi.fn()} testId="p" />);
    const remove = byTestId(view.host, "p-remove");
    expect(remove.className).toContain("pointer-fine:opacity-0");
    expect(remove.className).toContain("pointer-fine:group-hover/pill:opacity-100");
    expect(remove.className).toContain("pointer-fine:group-focus-within/pill:opacity-100");
    expect(remove.className).not.toMatch(/(^|\s)opacity-0/);
    expect(byTestId(view.host, "p").className).toContain("group/pill");
    await view.rerender(<RemovablePill label="a" onRemove={vi.fn()} removeReveal="always" testId="p" />);
    expect(byTestId(view.host, "p-remove").className).not.toContain("opacity-0");
  });

  it("选中态 action 色 + aria-pressed;主体与 × 都有 easy-hit", async () => {
    view = await mount(<RemovablePill label="a" selected onSelect={vi.fn()} onRemove={vi.fn()} testId="p" />);
    expect(byTestId(view.host, "p").className).toContain("bg-action-soft");
    expect(byTestId(view.host, "p-body").getAttribute("aria-pressed")).toBe("true");
    expect(byTestId(view.host, "p-body").className).toContain("easy-hit");
    expect(byTestId(view.host, "p-remove").className).toContain("easy-hit");
    expect(byTestId(view.host, "p").className).toContain("h-6");
  });

  it("无 onSelect 主体为纯文字,无 onRemove 不渲染 ×;removeLabel / 英文目录", async () => {
    view = await mount(<RemovablePill label="a" testId="p" />);
    expect(view.host.querySelector("button")).toBeNull();
    await view.rerender(<UiLocaleProvider locale="en"><RemovablePill label="a" onRemove={vi.fn()} testId="p" /></UiLocaleProvider>);
    expect(byTestId(view.host, "p-remove").getAttribute("aria-label")).toBe("Remove a");
    await view.rerender(<RemovablePill label="a" onRemove={vi.fn()} removeLabel="去掉 a" testId="p" />);
    expect(byTestId(view.host, "p-remove").getAttribute("aria-label")).toBe("去掉 a");
    expect(Object.keys(REMOVABLE_PILL_LABEL_CATALOG.en)).toEqual(Object.keys(REMOVABLE_PILL_LABEL_CATALOG["zh-CN"]));
  });

  it("文字限宽单行省略(TruncatedText,`-label`);busy 时主体禁用、无 ×、aria-busy", async () => {
    view = await mount(<RemovablePill label="华东区域重点客户季度经营分析" onSelect={vi.fn()} onRemove={vi.fn()} testId="p" />);
    expect(byTestId(view.host, "p-label").className).toContain("max-w-40");
    expect(byTestId(view.host, "p-label").className).toContain("truncate");
    await view.rerender(<RemovablePill label="a" busy onSelect={vi.fn()} onRemove={vi.fn()} testId="p" />);
    expect(byTestId(view.host, "p").getAttribute("aria-busy")).toBe("true");
    expect((byTestId(view.host, "p-body") as HTMLButtonElement).disabled).toBe(true);
    expect(view.host.querySelector("[data-test-id='p-remove']")).toBeNull();
  });

  it("文字被截断时也不在主体按钮里单独可聚焦:胶囊只占一个 Tab 位", async () => {
    const width = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(400);
    view = await mount(<RemovablePill label="华东区域重点客户季度经营分析" onSelect={vi.fn()} testId="p" />);
    const text = byTestId(view.host, "p-label");
    expect(text.getAttribute("data-truncated")).toBe("true");
    expect(text.hasAttribute("tabindex")).toBe(false);
    expect(view.host.querySelectorAll("[tabindex]")).toHaveLength(0);
    width.mockRestore();
  });
});
