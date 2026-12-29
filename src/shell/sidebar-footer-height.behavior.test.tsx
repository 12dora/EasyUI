// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { byTestId, mount } from "../enterprise/behavior-test-utils";
import { SidebarFooterSlot } from "./sidebar-parts";
import { SIDEBAR_FOOTER_CONTENT_VAR, footerContentHeight } from "./sidebar-footer-height";

function rect(top: number, bottom: number): DOMRect {
  return { top, bottom, height: bottom - top, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
}

class FakeResizeObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sidebar footer height", () => {
  it("spans the children from the top edge to the bottom edge, gaps included", () => {
    const slot = document.createElement("div");
    const a = document.createElement("div");
    const b = document.createElement("div");
    slot.append(a, b);
    vi.spyOn(a, "getBoundingClientRect").mockReturnValue(rect(100, 124));
    vi.spyOn(b, "getBoundingClientRect").mockReturnValue(rect(128, 168.4));
    expect(footerContentHeight(slot)).toBe(69);
    expect(footerContentHeight(document.createElement("div"))).toBeNull();
  });

  it("writes the measured content height on the expanded footer only", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(rect(10, 107));
    const view = await mount(<SidebarFooterSlot variant="sidebar" testId="footer"><div>user</div></SidebarFooterSlot>);
    expect(byTestId(view.host, "footer").style.getPropertyValue(SIDEBAR_FOOTER_CONTENT_VAR)).toBe("97px");
    await view.rerender(<SidebarFooterSlot variant="rail" testId="footer"><div>user</div></SidebarFooterSlot>);
    expect(byTestId(view.host, "footer").style.getPropertyValue(SIDEBAR_FOOTER_CONTENT_VAR)).toBe("");
    await view.unmount();
  });

  it("leaves an empty footer without a height", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const view = await mount(<SidebarFooterSlot variant="sidebar" testId="footer">{null}</SidebarFooterSlot>);
    expect(byTestId(view.host, "footer").style.getPropertyValue(SIDEBAR_FOOTER_CONTENT_VAR)).toBe("");
    await view.unmount();
  });
});
