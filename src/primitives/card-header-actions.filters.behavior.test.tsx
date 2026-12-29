// @vitest-environment happy-dom
/**
 * CardHeaderActions 与左侧 filters 槽、长标题上限(16rem)的折叠预算对齐回归。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card, CardHeader } from "./card";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let scrollWidthDescriptor: PropertyDescriptor | undefined;
let scrollWidthStubbed = false;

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

interface SlotWidths {
  headingWidth?: number;
  filtersWidth?: number;
  toolbarWidth?: number;
}

function stubSlots(rowWidth: number, actionWidths: Record<string, number>, titleScrollWidth: number | undefined, slots: SlotWidths) {
  const original = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const part = this.getAttribute("data-part") ?? "";
    if (part === "header-actions-measure-item") return rect(actionWidths[this.textContent ?? ""] ?? 0);
    const fixed: Record<string, number | undefined> = {
      "card-row": rowWidth,
      "card-heading": slots.headingWidth,
      "card-filters": slots.filtersWidth,
      "card-toolbar": slots.toolbarWidth,
      "header-actions-measure-menu": 24,
    };
    return fixed[part] !== undefined ? rect(fixed[part]!) : original.call(this);
  });
  if (titleScrollWidth === undefined) return;
  scrollWidthStubbed = true;
  scrollWidthDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth") ?? Object.getOwnPropertyDescriptor(Element.prototype, "scrollWidth");
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
    configurable: true,
    get(this: HTMLElement) {
      if ((this.getAttribute("data-part") ?? "").endsWith("-title")) return titleScrollWidth;
      return (scrollWidthDescriptor?.get as ((this: HTMLElement) => number) | undefined)?.call(this) ?? 0;
    },
  });
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  if (scrollWidthStubbed) {
    if (scrollWidthDescriptor) Object.defineProperty(HTMLElement.prototype, "scrollWidth", scrollWidthDescriptor);
    else delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
    scrollWidthDescriptor = undefined;
    scrollWidthStubbed = false;
  }
});

describe("CardHeaderActions 与 filters / 长标题上限", () => {
  it("filters 永不收进「⋯」,且其宽度从 actions 预算中扣除", async () => {
    stubSlots(420, { 调整额度: 64, 申请临时额度: 80 }, undefined, { headingWidth: 160, filtersWidth: 100 });
    const { host } = await render(
      <Card style={{ width: 420 }}>
        <CardHeader
          title="账期与额度"
          filters={<span data-test-id="left-filter">未开票 15</span>}
          actions={[
            { key: "adjust", label: "调整额度" },
            { key: "temp", label: "申请临时额度" },
          ]}
        />
      </Card>,
    );
    expect(partOf(host, "card-filters").querySelector("[data-test-id='left-filter']")).not.toBeNull();
    const slot = partOf(host, "header-actions");
    expect(slot.getAttribute("data-visible")).toBe("1");
    expect(slot.querySelector("[aria-haspopup='menu']")).not.toBeNull();
  });

  it("长标题 + filters:600px 下标题组上限 16rem 与预算 256px 一致,动作全露;320px 下动作收进「⋯」且右侧容器靠右", async () => {
    stubSlots(600, { 核对: 56, 导出: 56 }, 550, { headingWidth: 256, filtersWidth: 100 });
    const items = [
      { key: "check", label: "核对" },
      { key: "export", label: "导出" },
    ];
    const wide = await render(
      <Card style={{ width: 600 }}>
        <CardHeader
          title="华东区域重点客户季度经营分析与回款风险跟踪汇总清单"
          filters={<span data-test-id="left-filter">未开票 15</span>}
          actions={items}
        />
      </Card>,
    );
    expect(classesOf(partOf(wide.host, "card-heading"))).toContain("max-w-[min(100%,16rem)]");
    expect(partOf(wide.host, "header-actions").getAttribute("data-visible")).toBe("2");
    await wide.unmount();
    vi.restoreAllMocks();
    stubSlots(320, { 核对: 56, 导出: 56 }, 550, { headingWidth: 256, filtersWidth: 100, toolbarWidth: 120 });
    const narrow = await render(
      <Card style={{ width: 320 }}>
        <CardHeader
          title="华东区域重点客户季度经营分析与回款风险跟踪汇总清单"
          filters={<span data-test-id="left-filter">未开票 15</span>}
          toolbar={<span data-test-id="right-search">搜索</span>}
          actions={items}
        />
      </Card>,
    );
    expect(partOf(narrow.host, "header-actions").getAttribute("data-visible")).toBe("0");
    expect(classesOf(partOf(narrow.host, "card-trailing"))).toEqual(expect.arrayContaining(["ml-auto", "flex-wrap", "justify-end"]));
  });
});
