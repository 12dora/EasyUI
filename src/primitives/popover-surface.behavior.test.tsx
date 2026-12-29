/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PopoverSurface } from "./popover-surface";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function surface(): HTMLElement {
  const node = view?.host.querySelector("[data-test-id='surface']");
  if (!(node instanceof HTMLElement)) throw new Error("弹层不存在");
  return node;
}

describe("PopoverSurface", () => {
  it("默认带 raised 阴影", async () => {
    view = await mount(<PopoverSurface data-test-id="surface">内容</PopoverSurface>);
    expect(surface().classList.contains("shadow-raised")).toBe(true);
    expect(surface().classList.contains("easy-popover-enter")).toBe(true);
  });

  it("调用方自带 shadow-* 时不再叠加默认阴影", async () => {
    view = await mount(<PopoverSurface className="p-2 shadow-overlay" data-test-id="surface">内容</PopoverSurface>);
    const classes = surface().className.split(/\s+/);
    expect(classes).toContain("shadow-overlay");
    expect(classes).not.toContain("shadow-raised");
  });

  it("变体前缀的 shadow 也视为调用方自带", async () => {
    view = await mount(<PopoverSurface className="md:shadow-[0_1px_2px_black]" data-test-id="surface">内容</PopoverSurface>);
    expect(surface().classList.contains("shadow-raised")).toBe(false);
  });

  it("className 不含 shadow 时保留默认阴影", async () => {
    view = await mount(<PopoverSurface className="p-2 w-40" data-test-id="surface">内容</PopoverSurface>);
    expect(surface().classList.contains("shadow-raised")).toBe(true);
    expect(surface().classList.contains("p-2")).toBe(true);
  });
});
