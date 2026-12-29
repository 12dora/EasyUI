// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Card, CardHeader } from "./card";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

async function render(node: ReactNode): Promise<MountedView> {
  view = await mount(node);
  return view;
}

function partOf(host: ParentNode, part: string): HTMLElement {
  const element = host.querySelector(`[data-part='${part}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-part='${part}']`);
  return element;
}

function classesOf(element: Element): string[] {
  return element.className.split(/\s+/);
}

function rect(width: number): DOMRect {
  return { x: 0, y: 0, width, height: 24, top: 0, left: 0, right: width, bottom: 24, toJSON: () => ({}) } as DOMRect;
}

/** 窄卡:标题行 `rowWidth`,每个动作测宽 `actionWidth`,「⋯」24。 */
function stubNarrowRow(rowWidth: number, actionWidth: number) {
  const original = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const part = this.getAttribute("data-part") ?? "";
    if (part === "card-row") return rect(rowWidth);
    if (part === "header-actions-measure-item") return rect(actionWidth);
    if (part === "header-actions-measure-menu") return rect(24);
    return original.call(this);
  });
}

async function settleOverflowMenu(host: HTMLElement): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt++) {
    await settle(20);
    const trigger = partOf(host, "header-actions").querySelector("[aria-haspopup='menu']");
    if (trigger && trigger.getAttribute("data-part") !== "header-actions-more-placeholder") return;
  }
}

describe("CardHeaderAction variant", () => {
  it("variant=outline 渲染白底描边按钮(同为 xs,与 link 动作同高),缺省与 danger 不受影响", async () => {
    const { host } = await render(
      <Card>
        <CardHeader
          title="合同"
          actions={[
            { key: "new", label: "新建", variant: "outline", testId: "new-action" },
            { key: "open", label: "打开", testId: "open-action" },
          ]}
        />
      </Card>,
    );
    const created = partOf(host, "header-actions").querySelector("[data-test-id='new-action']");
    const opened = partOf(host, "header-actions").querySelector("[data-test-id='open-action']");
    if (!(created instanceof HTMLElement) || !(opened instanceof HTMLElement)) throw new Error("Missing action buttons");
    expect(classesOf(created)).toEqual(expect.arrayContaining(["bg-paper", "border-hairline-strong"]));
    expect(classesOf(opened)).not.toContain("bg-paper");
    expect(classesOf(opened)).toContain("text-amber");
    const height = (el: HTMLElement) => classesOf(el).filter((cls) => /^h-\d/.test(cls));
    expect(height(created)).toEqual(height(opened));
    expect(classesOf(created)).toContain("text-caption");
    // 测宽副本用同款外观,宽度口径一致
    const measured = partOf(host, "header-actions-measure").querySelector("[data-part='header-actions-measure-item'] > span");
    expect(measured && classesOf(measured)).toContain("bg-paper");
  });

  it("outline 动作收进「⋯」后是普通菜单项,仍可选", async () => {
    const onSelect = vi.fn();
    stubNarrowRow(320, 200);
    const { host } = await render(
      <Card style={{ width: 320 }}>
        <CardHeader title="账期与额度" actions={[{ key: "new", label: "新建", variant: "outline", testId: "new-action", onSelect }]} />
      </Card>,
    );
    expect(partOf(host, "header-actions").getAttribute("data-visible")).toBe("0");
    await settleOverflowMenu(host);
    const more = partOf(host, "header-actions").querySelector("[aria-haspopup='menu']");
    if (!(more instanceof HTMLElement)) throw new Error("Missing overflow menu");
    await click(more);
    const item = document.querySelector("[data-test-id='new-action']");
    if (!(item instanceof HTMLElement)) throw new Error("Missing folded action");
    expect(classesOf(item)).not.toContain("border-hairline-strong");
    await click(item);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});
