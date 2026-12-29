// @vitest-environment happy-dom
/**
 * User risk: a warning toast in Tailwind orange (or the blue accent) does not match the
 * kit's caution palette, and a flat toast sinks into the page instead of floating.
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { toast } from "../toast";
import { Toaster } from "./toaster";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  toast.clear();
  await view?.unmount();
  view = null;
});

async function render(variant: "success" | "error" | "warning" | "info"): Promise<HTMLElement> {
  view = await mount(<Toaster labels={{ dismiss: "close" }} />);
  toast[variant]("msg", { duration: 0 });
  await settle();
  const card = document.body.querySelector<HTMLElement>(`[data-toast-variant="${variant}"]`);
  if (!card) throw new Error("toast card missing");
  return card;
}

describe("Toaster", () => {
  it("warning: ring on the status-pending fill, bar + icon on status-pending-ink (the fill is 2.46:1 on white)", async () => {
    const card = await render("warning");
    expect(card.className).toContain("border-[rgb(var(--status-pending))]/40");
    expect(card.querySelector("[data-part='toast-accent']")?.className).toContain("bg-[rgb(var(--status-pending-ink))]");
    expect(card.querySelector("[data-part='toast-icon']")?.className).toContain("text-[rgb(var(--status-pending-ink))]");
    expect(card.outerHTML).not.toMatch(/amber-(400|500|700)/);
  });

  it.each([
    ["success", "checkCircle"],
    ["error", "alertCircle"],
    ["warning", "alertTriangle"],
    ["info", "info"],
  ] as const)("%s → library Icon %s (aria-hidden), never an ASCII mark", async (variant, glyph) => {
    const card = await render(variant);
    const icon = card.querySelector("[data-part='toast-icon'] svg");
    expect(icon?.getAttribute("data-icon")).toBe(glyph);
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    expect(card.textContent).toBe("msg");
  });

  it("uses the overlay elevation", async () => {
    const card = await render("warning");
    expect(card.className).toContain("shadow-overlay");
    expect(card.className).not.toContain("shadow-md");
  });

  it("keeps success and error on their own tokens", async () => {
    const ok = await render("success");
    expect(ok.className).toContain("--evergreen");
    toast.clear();
    await view?.unmount();
    view = null;
    const err = await render("error");
    expect(err.className).toContain("--signal");
  });

  it("testId 落到容器、每条通知与关闭按钮;labels / locale 取关闭按钮文案", async () => {
    view = await mount(<Toaster testId="tz" locale="en" />);
    toast.info("msg", { id: "t1", duration: 0 });
    await settle();
    expect(document.body.querySelector('[data-test-id="tz"]')?.hasAttribute("data-toaster")).toBe(true);
    expect(document.body.querySelector('[data-test-id="tz-t1"]')?.getAttribute("data-toast-variant")).toBe("info");
    expect(document.body.querySelector('[data-test-id="tz-t1-dismiss"]')?.getAttribute("aria-label")).toBe("Dismiss notification");
    await view.rerender(<Toaster testId="tz" labels={{ dismiss: "收起" }} />);
    expect(document.body.querySelector('[data-test-id="tz-t1-dismiss"]')?.getAttribute("aria-label")).toBe("收起");
  });
});
