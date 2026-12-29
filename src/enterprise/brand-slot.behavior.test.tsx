// @vitest-environment happy-dom
/**
 * User risk: the brand slot sits in every topbar. A logo `<img>` rendered with
 * an empty `src` shows a broken-image glyph on hosts that never uploaded one.
 */
import { afterEach, describe, expect, it } from "vitest";

import { EnterpriseBrandSlot } from "./brand-slot";
import { mount, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

/** Visible text contribution, minus anything hidden from the accessibility tree. */
function accessibleName(element: Element): string {
  const clone = element.cloneNode(true) as Element;
  for (const hidden of clone.querySelectorAll("[aria-hidden='true']")) hidden.remove();
  return (clone.textContent ?? "").replace(/\s+/g, " ").trim();
}

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("EnterpriseBrandSlot", () => {
  it("renders text only when no logo is configured", async () => {
    view = await mount(<EnterpriseBrandSlot href="/app" title="学习工作台" testId="brand" />);
    expect(view.host.querySelector("[data-test-id='brand-logo']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='brand-subtitle']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='brand-title']")?.textContent).toBe("学习工作台");
    expect(view.host.querySelector("[data-test-id='brand']")?.getAttribute("href")).toBe("/app");
  });

  it("renders a decorative logo and the optional subtitle when both are supplied", async () => {
    view = await mount(
      <EnterpriseBrandSlot
        href="/app"
        title="Example Admin"
        subtitle="Enterprise learning"
        logoSrc="data:image/png;base64,AAAA"
        testId="brand"
      />,
    );
    const logo = view.host.querySelector("[data-test-id='brand-logo']") as HTMLImageElement | null;
    expect(logo?.getAttribute("src")).toBe("data:image/png;base64,AAAA");
    // The product name is the link's visible text, so the logo must not repeat it.
    expect(logo?.getAttribute("alt")).toBe("");
    expect(logo?.getAttribute("aria-hidden")).toBe("true");
    const subtitle = view.host.querySelector("[data-test-id='brand-subtitle']") as HTMLElement;
    expect(subtitle.textContent).toBe("Enterprise learning");
    // 手机(< md)上顶栏只留 logo + 标题:副标题从 md 起才显形,不再是 sm。
    const subtitleClasses = subtitle.className.split(/\s+/);
    expect(subtitleClasses).toContain("hidden");
    expect(subtitleClasses).toContain("md:block");
    expect(subtitleClasses).not.toContain("sm:block");
    // 侧栏头部只有 48px 一行,长副标题必须单行截断。
    expect(subtitleClasses).toContain("truncate");
    // 标题始终 truncate,窄屏上不会把右侧动作挤出去。
    expect((view.host.querySelector("[data-test-id='brand-title']") as HTMLElement).className).toContain("truncate");
  });

  it("names the link with the product name alone", async () => {
    view = await mount(
      <EnterpriseBrandSlot
        href="/app"
        title="Learning"
        subtitle="Enterprise learning"
        logoSrc="data:image/png;base64,AAAA"
        testId="brand"
      />,
    );
    // Screen readers announce the link once, as "Learning": the logo and the
    // visible subtitle are decoration, not part of where the link goes.
    const logo = view.host.querySelector("[data-test-id='brand-logo']");
    const subtitle = view.host.querySelector("[data-test-id='brand-subtitle']");
    expect(logo?.getAttribute("aria-hidden")).toBe("true");
    expect(subtitle?.getAttribute("aria-hidden")).toBe("true");
    expect(accessibleName(view.host.querySelector("[data-test-id='brand']")!)).toBe("Learning");
  });

  it("hands href and class to a host router link", async () => {
    view = await mount(
      <EnterpriseBrandSlot
        href="/zh-CN/app"
        title="学习工作台"
        testId="brand"
        renderLink={({ href, className, children, testId }) => (
          <span data-host-link={href} className={className} data-test-id={testId}>
            {children}
          </span>
        )}
      />,
    );
    const link = view.host.querySelector("[data-test-id='brand']");
    expect(link?.tagName).toBe("SPAN");
    expect(link?.getAttribute("data-host-link")).toBe("/zh-CN/app");
    expect(link?.className).toContain("min-w-0");
    expect(view.host.querySelector("[data-test-id='brand-title']")?.textContent).toBe("学习工作台");
  });

  it("手机显示短名,全名留给读屏与桌面;短名与全名相同则只渲染一份", async () => {
    view = await mount(<EnterpriseBrandSlot href="/app" title="示例制造业客户管理" shortTitle="示例 CRM" testId="brand" />);
    const short = view.host.querySelector("[data-test-id='brand-short-title']") as HTMLElement;
    expect(short.textContent).toBe("示例 CRM");
    expect(short.getAttribute("aria-hidden")).toBe("true");
    expect(short.className.split(/\s+/)).toContain("md:hidden");
    const full = view.host.querySelector("[data-test-id='brand-title']") as HTMLElement;
    expect(full.className.split(/\s+/)).toEqual(expect.arrayContaining(["sr-only", "md:not-sr-only"]));
    // 链接的可访问名称仍是全名,读屏不会念两遍。
    expect(accessibleName(view.host.querySelector("[data-test-id='brand']")!)).toBe("示例制造业客户管理");
    await view.unmount();

    view = await mount(<EnterpriseBrandSlot href="/app" title="示例 CRM" shortTitle="示例 CRM" testId="brand" />);
    expect(view.host.querySelector("[data-test-id='brand-short-title']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='brand-title']")?.textContent).toBe("示例 CRM");
  });
});
