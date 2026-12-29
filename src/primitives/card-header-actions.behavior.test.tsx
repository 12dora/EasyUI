// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Card, CardHeader } from "./card";
import { isCardHeaderActionList, splitHeaderActions, visibleHeaderActionCount, type CardHeaderAction } from "./card-header-actions";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const REAL_RESIZE_OBSERVER = globalThis.ResizeObserver;
let scrollWidthDescriptor: PropertyDescriptor | undefined;
let scrollWidthStubbed = false;

type ResizeCallback = (entries: ResizeObserverEntry[], observer: ResizeObserver) => void;
const resizeObservers: Array<{ callback: ResizeCallback; targets: Element[]; disconnected: boolean }> = [];

class FakeResizeObserver {
  private readonly record: (typeof resizeObservers)[number];
  constructor(callback: ResizeCallback) {
    this.record = { callback, targets: [], disconnected: false };
    resizeObservers.push(this.record);
  }
  observe(target: Element) {
    this.record.targets.push(target);
  }
  disconnect() {
    this.record.disconnected = true;
  }
  unobserve() {}
}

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

interface StubbedSlotWidths {
  headingWidth?: number;
  toolbarWidth?: number;
  filtersWidth?: number;
}

function stubbedPartWidth(el: HTMLElement, rowWidth: number, actionWidths: Record<string, number>, slots: StubbedSlotWidths = {}): number | undefined {
  const part = el.getAttribute("data-part") ?? "";
  if (part === "header-actions-measure-item") return actionWidths[el.textContent ?? ""] ?? 0;
  const fixed: Record<string, number | undefined> = {
    "card-row": rowWidth,
    "card-heading": slots.headingWidth,
    "card-filters": slots.filtersWidth,
    "card-toolbar": slots.toolbarWidth,
    "header-actions-measure-menu": 24,
  };
  return fixed[part];
}

function stubTitleRow(rowWidth: number, actionWidths: Record<string, number>, titleScrollWidth?: number, headingWidth?: number, toolbarWidth?: number) {
  stubTitleRowWithSlots(rowWidth, actionWidths, titleScrollWidth, { headingWidth, toolbarWidth });
}

function stubTitleRowWithSlots(rowWidth: number, actionWidths: Record<string, number>, titleScrollWidth?: number, slots: StubbedSlotWidths = {}) {
  const original = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const width = stubbedPartWidth(this, rowWidth, actionWidths, slots);
    return width !== undefined ? rect(width) : original.call(this);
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

/** 约 320px 侧栏卡:标题行 320、长动作标签宽于剩余预算。 */
function stubNarrowTitleRow(rowWidth: number, actionWidths: Record<string, number>) {
  stubTitleRow(rowWidth, actionWidths);
}

/** 等溢出菜单的分包到达:占位带 data-part="header-actions-more-placeholder",真实触发器没有。 */
async function settleOverflowMenu(host: HTMLElement): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt++) {
    await settle(20);
    const trigger = partOf(host, "header-actions").querySelector("[aria-haspopup='menu']");
    if (trigger && trigger.getAttribute("data-part") !== "header-actions-more-placeholder") return;
  }
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  globalThis.ResizeObserver = REAL_RESIZE_OBSERVER;
  resizeObservers.length = 0;
  if (scrollWidthStubbed) {
    if (scrollWidthDescriptor) Object.defineProperty(HTMLElement.prototype, "scrollWidth", scrollWidthDescriptor);
    else delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
    scrollWidthDescriptor = undefined;
    scrollWidthStubbed = false;
  }
});

const ITEMS: CardHeaderAction[] = [
  { key: "a", label: "调整额度" },
  { key: "b", label: "申请临时额度" },
  { key: "c", label: "登记协议" },
];

describe("splitHeaderActions", () => {
  it("最多 2 个可见,其余进溢出", () => {
    expect(splitHeaderActions(ITEMS, 2)).toEqual({ visible: ITEMS.slice(0, 2), overflow: ITEMS.slice(2) });
    expect(splitHeaderActions(ITEMS.slice(0, 2), 2)).toEqual({ visible: ITEMS.slice(0, 2), overflow: [] });
  });

  it("可见数为 0 时全部进溢出", () => {
    expect(splitHeaderActions(ITEMS.slice(0, 2), 0)).toEqual({ visible: [], overflow: ITEMS.slice(0, 2) });
    expect(splitHeaderActions(ITEMS.slice(0, 1), 0)).toEqual({ visible: [], overflow: ITEMS.slice(0, 1) });
  });
});

describe("visibleHeaderActionCount", () => {
  it("宽预算最多 2 个可见", () => {
    expect(visibleHeaderActionCount([64, 64, 64], 24, 8, 600)).toBe(2);
  });

  it("中等预算只留 1 个", () => {
    expect(visibleHeaderActionCount([64, 64], 24, 8, 100)).toBe(1);
  });

  it("320px 行、长动作标签:一个都放不下则全部进「⋯」", () => {
    expect(visibleHeaderActionCount([112, 72], 24, 8, 120)).toBe(0);
  });
});

describe("isCardHeaderActionList", () => {
  it("认结构化动作列表,不认 React 元素数组", () => {
    expect(isCardHeaderActionList(ITEMS)).toBe(true);
    expect(isCardHeaderActionList([])).toBe(true);
    expect(isCardHeaderActionList("导出")).toBe(false);
    expect(isCardHeaderActionList([{ type: "button", props: {}, key: "x" }])).toBe(false);
  });
});

describe("CardHeader 空态 / 动作槽", () => {
  it("empty:标题行右侧弱化文案,不画分隔线", async () => {
    const { host } = await render(
      <Card>
        <CardHeader title="承担上限" empty="管理规定未设承担上限" />
      </Card>,
    );
    const header = partOf(host, "card-header");
    expect(partOf(header, "card-meta").textContent).toBe("管理规定未设承担上限");
    expect(classesOf(partOf(header, "card-meta"))).toEqual(expect.arrayContaining(["text-caption", "text-ink-faint"]));
    expect(header.dataset.divider).toBeUndefined();
    expect(header.querySelector("[data-part='card-body']")).toBeNull();
  });

  it("actions 超过 2 个收进「⋯」,按钮同一规格 link/xs", async () => {
    const { host } = await render(
      <Card>
        <CardHeader
          title="账期与额度"
          actions={[
            { key: "adjust", label: "调整额度" },
            { key: "temp", label: "申请临时额度" },
            { key: "register", label: "登记协议" },
          ]}
        />
      </Card>,
    );
    const slot = partOf(host, "header-actions");
    expect(classesOf(slot)).toEqual(expect.arrayContaining(["flex-nowrap"]));
    const labels = Array.from(slot.querySelectorAll("button:not([aria-haspopup])")).map((btn) => btn.textContent);
    expect(labels).toEqual(["调整额度", "申请临时额度"]);
    expect(slot.querySelector("button")?.className).toContain("text-caption");
    expect(slot.querySelector("[aria-haspopup='menu']")).not.toBeNull();
  });

  it("约 320px 卡 + 长动作标签:全部收进「⋯」,标题行单行", async () => {
    stubNarrowTitleRow(320, { 申请临时额度: 112, 调整额度: 72 });
    const { host } = await render(
      <Card style={{ width: 320 }}>
        <CardHeader title="账期与额度" actions={[{ key: "temp", label: "申请临时额度" }, { key: "adjust", label: "调整额度" }]} />
      </Card>,
    );
    const row = partOf(host, "card-row");
    expect(classesOf(row)).toEqual(expect.arrayContaining(["flex-nowrap"]));
    expect(classesOf(row)).not.toContain("flex-wrap");
    expect(classesOf(partOf(host, "card-action"))).toEqual(expect.arrayContaining(["flex-nowrap"]));
    expect(classesOf(partOf(host, "card-heading"))).toContain("min-w-0");
    const slot = partOf(host, "header-actions");
    expect(slot.getAttribute("data-visible")).toBe("0");
    expect(Array.from(slot.querySelectorAll("button:not([aria-haspopup])"))).toHaveLength(0);
    expect(slot.querySelector("[aria-haspopup='menu']")).not.toBeNull();
  });
});

describe("CardHeaderActions 溢出菜单按需加载", () => {
  it("只有内联动作时不渲染「⋯」", async () => {
    const { host } = await render(
      <Card>
        <CardHeader title="商机" actions={[{ key: "a", label: "调整额度" }]} />
      </Card>,
    );
    await settle();
    expect(partOf(host, "header-actions").querySelector("[aria-haspopup='menu']")).toBeNull();
  });

  it("有溢出时先给同盒子的占位,加载后换成可点开的菜单触发器", async () => {
    stubNarrowTitleRow(320, { 申请临时额度: 200 });
    const { host } = await render(
      <Card style={{ width: 320 }}>
        <CardHeader title="账期与额度" actions={[{ key: "temp", label: "申请临时额度" }]} />
      </Card>,
    );
    const slot = partOf(host, "header-actions");
    const trigger = slot.querySelector("[aria-haspopup='menu']");
    expect(trigger).not.toBeNull();
    await settleOverflowMenu(host);
    const loaded = slot.querySelector("[aria-haspopup='menu']");
    expect(trigger?.getAttribute("data-part")).toBe("header-actions-more-placeholder");
    expect(loaded?.getAttribute("data-part")).not.toBe("header-actions-more-placeholder");
    expect(loaded?.getAttribute("aria-disabled")).toBeNull();
    expect(loaded?.getAttribute("aria-label")).toBe(trigger?.getAttribute("aria-label"));
    expect(loaded?.getAttribute("data-icon-only")).toBe(trigger?.getAttribute("data-icon-only"));
    expect(loaded?.getAttribute("data-size")).toBe(trigger?.getAttribute("data-size"));
  });
});

describe("CardHeaderActions 测宽 / 折叠", () => {
  it("测宽层不复制 testId / href,可见动作只有一份", async () => {
    const { host } = await render(
      <Card>
        <CardHeader title="账期与额度" actions={[{ key: "temp", label: "申请临时额度", href: "/quota", testId: "temp-action" }]} />
      </Card>,
    );
    const measure = partOf(host, "header-actions-measure");
    expect(measure.querySelector("[data-test-id]")).toBeNull();
    expect(measure.querySelector("[href]")).toBeNull();
    expect(measure.querySelector("a")).toBeNull();
    expect(measure.querySelector("button")).toBeNull();
    expect(host.querySelectorAll("[data-test-id='temp-action']")).toHaveLength(1);
    expect(host.querySelector("[data-test-id='temp-action']")?.closest("[data-part='header-actions-measure']")).toBeNull();
  });

  it("收进「⋯」的动作可从菜单点到,测宽层没有同 href", async () => {
    const onSelect = vi.fn();
    stubNarrowTitleRow(320, { 申请临时额度: 200 });
    const { host } = await render(
      <Card style={{ width: 320 }}>
        <CardHeader title="账期与额度" actions={[{ key: "temp", label: "申请临时额度", href: "/quota", testId: "temp-action", onSelect }]} />
      </Card>,
    );
    expect(partOf(host, "header-actions").getAttribute("data-visible")).toBe("0");
    const measure = partOf(host, "header-actions-measure");
    expect(measure.querySelector("[data-test-id='temp-action']")).toBeNull();
    expect(measure.querySelector("[href='/quota']")).toBeNull();
    expect(host.querySelectorAll("[data-test-id='temp-action']")).toHaveLength(0);
    await settleOverflowMenu(host);
    const more = partOf(host, "header-actions").querySelector("[aria-haspopup='menu']");
    if (!(more instanceof HTMLElement)) throw new Error("Missing overflow menu");
    await click(more);
    const item = document.querySelector("[data-test-id='temp-action']");
    if (!(item instanceof HTMLElement)) throw new Error("Missing folded action");
    expect(item.closest("[data-part='header-actions-measure']")).toBeNull();
    await click(item);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("宽卡长标题可省略:一个动作仍露出,不因全文宽收进「⋯」", async () => {
    stubTitleRow(800, { 申请临时额度: 80 }, 720);
    const { host } = await render(
      <Card style={{ width: 800 }}>
        <CardHeader title="这是一段很长很长很长很长很长很长很长很长的卡片标题" actions={[{ key: "temp", label: "申请临时额度" }]} />
      </Card>,
    );
    const slot = partOf(host, "header-actions");
    expect(slot.getAttribute("data-visible")).toBe("1");
    expect(Array.from(slot.querySelectorAll("button:not([aria-haspopup])")).map((btn) => btn.textContent)).toEqual(["申请临时额度"]);
    expect(slot.querySelector("[aria-haspopup='menu']")).toBeNull();
    const measure = partOf(host, "header-actions-measure");
    expect(classesOf(measure)).toEqual(expect.arrayContaining(["end-0", "w-0", "overflow-hidden"]));
    expect(classesOf(measure.parentElement!)).toEqual(expect.arrayContaining(["overflow-hidden"]));
  });

  it("标题组尺寸变化(ResizeObserver)会重测折叠", async () => {
    globalThis.ResizeObserver = FakeResizeObserver;
    const actionWidths: Record<string, number> = { 申请临时额度: 64 };
    stubTitleRow(400, actionWidths, undefined, 100);
    const { host } = await render(
      <Card style={{ width: 400 }}>
        <CardHeader title="账期与额度" actions={[{ key: "temp", label: "申请临时额度" }]} />
      </Card>,
    );
    const slot = partOf(host, "header-actions");
    expect(slot.getAttribute("data-visible")).toBe("1");
    const heading = partOf(host, "card-heading");
    const observer = resizeObservers.find((record) => !record.disconnected && record.targets.includes(heading));
    if (!observer) throw new Error("Missing heading ResizeObserver");
    actionWidths["申请临时额度"] = 300;
    const entry = { target: heading, contentRect: { width: 220, height: 24 }, borderBoxSize: [{ inlineSize: 220, blockSize: 24 }] } as unknown as ResizeObserverEntry;
    await act(async () => observer.callback([entry], observer as unknown as ResizeObserver));
    expect(partOf(host, "header-actions").getAttribute("data-visible")).toBe("0");
    expect(partOf(host, "header-actions").querySelector("[aria-haspopup='menu']")).not.toBeNull();
  });
});

describe("CardHeaderActions 与 toolbar 同行 / 窄宽换行", () => {
  it("toolbar 永不收进「⋯」,且其宽度从 actions 预算中扣除", async () => {
    // 标题组预留 floor = 12rem = 192px;两个动作全露需 64 + 80 + 8 = 152px,只露第 1 个 + ⋯ 需 64 + 24 + 8 = 96px。
    // 无 toolbar 时预算 420 - 192 - 8 = 220 ≥ 152(2 个全露);加 toolbar(100px + 间距 8px)后预算 220 - 108 = 112,
    // 112 < 152 但 ≥ 96,故只露出第 1 个动作 + ⋯,而 toolbar 原样保留。
    stubTitleRow(420, { 调整额度: 64, 申请临时额度: 80 }, undefined, 160, 100);
    const { host } = await render(
      <Card style={{ width: 420 }}>
        <CardHeader
          title="账期与额度"
          toolbar={<span data-test-id="inline-filter">人民币 / 原币</span>}
          actions={[
            { key: "adjust", label: "调整额度" },
            { key: "temp", label: "申请临时额度" },
          ]}
        />
      </Card>,
    );
    expect(partOf(host, "card-toolbar").querySelector("[data-test-id='inline-filter']")).not.toBeNull();
    const slot = partOf(host, "header-actions");
    expect(slot.getAttribute("data-visible")).toBe("1");
    expect(Array.from(slot.querySelectorAll("button:not([aria-haspopup])")).map((btn) => btn.textContent)).toEqual(["调整额度"]);
    expect(slot.querySelector("[aria-haspopup='menu']")).not.toBeNull();
  });

  it("toolbar 较宽(140px)时全部动作收进「⋯」,toolbar 仍完整保留", async () => {
    // 预算 420 - 192 - (140 + 8) - 8 = 72 < 96:0 个文字按钮 + ⋯,toolbar 自身不折叠。
    stubTitleRow(420, { 调整额度: 64, 申请临时额度: 80 }, undefined, 160, 140);
    const { host } = await render(
      <Card style={{ width: 420 }}>
        <CardHeader
          title="账期与额度"
          toolbar={<span data-test-id="inline-filter">人民币 / 原币</span>}
          actions={[
            { key: "adjust", label: "调整额度" },
            { key: "temp", label: "申请临时额度" },
          ]}
        />
      </Card>,
    );
    expect(partOf(host, "card-toolbar").querySelector("[data-test-id='inline-filter']")).not.toBeNull();
    const slot = partOf(host, "header-actions");
    expect(slot.getAttribute("data-visible")).toBe("0");
    expect(slot.querySelector("[aria-haspopup='menu']")).not.toBeNull();
  });

  it("约 320px 窄卡同时有 toolbar 与结构化 actions:动作收进「⋯」,标题行允许换行以守住 12rem 标题下限", async () => {
    stubTitleRow(320, { 调整额度: 64, 申请临时额度: 80 }, undefined, 192, 140);
    const { host } = await render(
      <Card style={{ width: 320 }}>
        <CardHeader
          title="账期与额度"
          toolbar={<span data-test-id="inline-filter">人民币 / 原币</span>}
          actions={[
            { key: "adjust", label: "调整额度" },
            { key: "temp", label: "申请临时额度" },
          ]}
        />
      </Card>,
    );
    expect(classesOf(partOf(host, "card-row"))).toContain("flex-wrap");
    expect(classesOf(partOf(host, "card-heading"))).toContain("min-w-[min(100%,12rem)]");
    expect(classesOf(partOf(host, "card-trailing"))).toEqual(expect.arrayContaining(["ml-auto", "flex-wrap", "justify-end"]));
    expect(partOf(host, "header-actions").getAttribute("data-visible")).toBe("0");
  });

  it("动态挂载 toolbar 时经回调 ref 触发重测,且不误把嵌套 *-toolbar 当标题行 toolbar", async () => {
    stubTitleRow(420, { 调整额度: 64, 申请临时额度: 80 }, undefined, 160, 140);
    const items = [
      { key: "adjust", label: "调整额度" },
      { key: "temp", label: "申请临时额度" },
    ];
    const mounted = await render(
      <Card style={{ width: 420 }}>
        <CardHeader title={<span data-part="nested-toolbar">账期与额度</span>} actions={items} />
      </Card>,
    );
    // 嵌套在 heading 内部的 data-part="nested-toolbar" 不应被 :scope > [data-part$='-toolbar'] 匹配。
    expect(partOf(mounted.host, "header-actions").getAttribute("data-visible")).toBe("2");
    await mounted.rerender(
      <Card style={{ width: 420 }}>
        <CardHeader title="账期与额度" toolbar={<span>筛选</span>} actions={items} />
      </Card>,
    );
    expect(partOf(mounted.host, "header-actions").getAttribute("data-visible")).toBe("0");
  });
});
