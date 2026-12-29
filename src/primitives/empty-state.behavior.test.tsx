// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionEntryScope } from "../motion-policy";
import { Card } from "./card";
import { EmptyState } from "./empty-state";
import { EmptyIllustration, type EmptyIllustrationKind } from "./illustrations";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const KINDS: EmptyIllustrationKind[] = ["inbox", "search", "done", "locked", "error", "customers", "chart", "calendar"];

describe("EmptyState", () => {
  it("keeps the original markup when no illustration is given", async () => {
    installReducedMotion(false);
    view = await mount(<EmptyState title="暂无数据" description="说明" testId="e" />);
    const el = byTestId(view.host, "e");
    expect(el.querySelector(".easy-pop-in")).toBeNull();
    expect(el.children).toHaveLength(2);
    expect(el.firstElementChild?.textContent).toBe("暂无数据");
  });

  it("renders the illustration above the title with the pop-in class", async () => {
    view = await mount(<EmptyState title="暂无客户" illustration={<EmptyIllustration kind="customers" />} testId="e" />);
    const el = byTestId(view.host, "e");
    const first = el.firstElementChild;
    expect(first?.className).toContain("easy-pop-in");
    expect(first?.querySelector("svg[data-illustration-kind='customers']")).not.toBeNull();
    expect(el.children[1]?.textContent).toBe("暂无客户");
  });
});

describe("EmptyIllustration", () => {
  it.each(KINDS)("renders %s as a decorative svg", async (kind) => {
    view = await mount(<EmptyIllustration kind={kind} size={80} />);
    const svg = view.host.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("width")).toBe("80");
    expect(svg?.getAttribute("data-illustration-kind")).toBe(kind);
    expect(svg?.children.length).toBeGreaterThan(1);
  });

  it("surface card renders its own card surface", async () => {
    view = await mount(<EmptyState title="暂无数据" surface="card" testId="e" />);
    const el = byTestId(view.host, "e");
    expect(el.getAttribute("data-surface")).toBe("card");
    for (const cls of ["border", "border-hairline", "bg-paper", "shadow-card", "px-4"]) expect(el.classList).toContain(cls);
  });

  it("has no surface by default", async () => {
    view = await mount(<EmptyState title="暂无数据" testId="e" />);
    const el = byTestId(view.host, "e");
    expect(el.hasAttribute("data-surface")).toBe(false);
    expect(el.classList).not.toContain("shadow-card");
  });

  it("size page defaults to the card surface; surface none opts out", async () => {
    view = await mount(<EmptyState size="page" title="暂无数据" testId="e" />);
    expect(byTestId(view.host, "e").getAttribute("data-surface")).toBe("card");
    await view.unmount();
    view = await mount(<EmptyState size="page" surface="none" title="暂无数据" testId="e" />);
    expect(byTestId(view.host, "e").hasAttribute("data-surface")).toBe(false);
  });
});

describe("EmptyState · 缺省配图", () => {
  it.each([
    ["empty", "inbox"],
    ["noResults", "search"],
    ["notFound", "search"],
    ["prerequisite", "locked"],
  ] as const)("size=page 未给 illustration:kind=%s 配 %s", async (kind, illustration) => {
    view = await mount(<EmptyState size="page" kind={kind} title="暂无数据" testId="e" />);
    const el = byTestId(view.host, "e");
    expect(el.querySelector(`svg[data-illustration-kind='${illustration}']`)).not.toBeNull();
    expect(el.firstElementChild?.className).toContain("easy-pop-in");
  });

  it("illustration={null} 不配图;显式配图优先于 kind", async () => {
    view = await mount(
      <>
        <EmptyState size="page" illustration={null} title="暂无数据" testId="none" />
        <EmptyState size="page" kind="noResults" illustration={<EmptyIllustration kind="calendar" />} title="暂无数据" testId="own" />
      </>,
    );
    expect(byTestId(view.host, "none").querySelector("svg")).toBeNull();
    const own = byTestId(view.host, "own");
    expect(own.querySelectorAll("svg")).toHaveLength(1);
    expect(own.querySelector("svg[data-illustration-kind='calendar']")).not.toBeNull();
  });

  it("section / compact 未给 illustration 时不配图", async () => {
    view = await mount(
      <>
        <EmptyState size="section" title="暂无数据" testId="section" />
        <EmptyState size="compact" title="暂无数据" testId="compact" />
      </>,
    );
    expect(byTestId(view.host, "section").querySelector("svg")).toBeNull();
    expect(byTestId(view.host, "compact").querySelector("svg")).toBeNull();
  });
});

describe("EmptyState · 入场作用域", () => {
  it("MotionEntryScope entry={false} 之下配图不挂 easy-pop-in(同分区切页签重挂不再弹一次)", async () => {
    view = await mount(
      <MotionEntryScope entry={false}>
        <EmptyState title="暂无客户" illustration={<EmptyIllustration kind="customers" />} testId="e" />
      </MotionEntryScope>,
    );
    const el = byTestId(view.host, "e");
    expect(el.querySelector(".easy-pop-in")).toBeNull();
    expect(el.firstElementChild?.querySelector("svg")).not.toBeNull();
  });
});

describe("EmptyState · 标题 / 说明分级(0.34)", () => {
  it.each([
    ["section", "text-card-title", "text-body"],
    ["page", "text-card-title", "text-body"],
    ["compact", "text-body", "text-caption"],
  ] as const)("size=%s:标题 %s、说明 %s,不用 Tailwind 内置 text-sm", async (size, title, description) => {
    view = await mount(<EmptyState size={size} title="暂无数据" description="换个条件再试" testId="e" />);
    const el = byTestId(view.host, "e");
    const titleEl = el.querySelector<HTMLElement>("[data-part='empty-state-title']")!;
    const descriptionEl = el.querySelector<HTMLElement>("[data-part='empty-state-description']")!;
    expect(titleEl.className.split(/\s+/)).toContain(title);
    expect(descriptionEl.className.split(/\s+/)).toContain(description);
    expect(el.outerHTML).not.toMatch(/\btext-sm\b/);
  });

  it("卡片里同样居中、不降级为 caption;整页仍居中加大", async () => {
    view = await mount(
      <>
        <Card>
          <EmptyState title="尚未寄出" illustration={<EmptyIllustration kind="inbox" />} actions={<button type="button">查看全部</button>} testId="in-card" />
        </Card>
        <EmptyState size="page" surface="none" title="暂无合同" testId="page" />
      </>,
    );
    const inCard = byTestId(view.host, "in-card");
    expect(inCard.getAttribute("data-align")).toBe("center");
    expect(inCard.className.split(/\s+/)).toContain("text-center");
    expect(inCard.className.split(/\s+/)).not.toContain("text-left");
    expect(inCard.querySelector(".easy-pop-in")?.className.split(/\s+/)).toContain("justify-center");
    expect(inCard.querySelector("button")?.parentElement?.className.split(/\s+/)).toContain("justify-center");
    expect(inCard.querySelector("[data-part='empty-state-title']")!.className.split(/\s+/)).toContain("text-card-title");
    const page = byTestId(view.host, "page");
    expect(page.getAttribute("data-align")).toBe("center");
    expect(page.className.split(/\s+/)).toContain("text-center");
    expect(page.querySelector("[data-part='empty-state-title']")!.className.split(/\s+/)).toContain("text-card-title");
  });

  it("compact 在卡片里也居中,按 compact 档字号", async () => {
    view = await mount(
      <Card>
        <EmptyState size="compact" title="暂无附件" testId="e" />
      </Card>,
    );
    const el = byTestId(view.host, "e");
    expect(el.getAttribute("data-align")).toBe("center");
    expect(el.className.split(/\s+/)).toEqual(expect.arrayContaining(["text-center", "py-4"]));
    expect(el.querySelector("[data-part='empty-state-title']")!.className.split(/\s+/)).toContain("text-body");
  });

  it("操作行上距随「行距」:居中 = --ui-section-gap,左对齐 = --ui-gap-md,不写死 mt-4 / mt-2", async () => {
    view = await mount(
      <>
        <EmptyState title="暂无数据" actions={<button type="button">新建</button>} testId="center" />
        <EmptyState align="start" title="暂无拜访" actions={<button type="button">新增</button>} testId="start" />
      </>,
    );
    const center = byTestId(view.host, "center").querySelector("button")!.parentElement!.className.split(/\s+/);
    expect(center).toEqual(expect.arrayContaining(["mt-[var(--ui-section-gap,12px)]", "justify-center"]));
    expect(center).not.toContain("mt-4");
    const start = byTestId(view.host, "start").querySelector("button")!.parentElement!.className.split(/\s+/);
    expect(start).toEqual(expect.arrayContaining(["mt-[var(--ui-gap-md,4px)]", "justify-start"]));
    expect(start).not.toContain("mt-2");
  });

  it('align="start":caption、弱化、左对齐,与所在容器无关', async () => {
    view = await mount(
      <>
        <EmptyState align="start" title="暂无拜访" testId="outside" />
        <Card>
          <EmptyState align="start" title="尚未寄出" illustration={<EmptyIllustration kind="inbox" />} actions={<button type="button">新增</button>} testId="in-card" />
        </Card>
      </>,
    );
    const outside = byTestId(view.host, "outside");
    expect(outside.getAttribute("data-align")).toBe("start");
    expect(outside.className.split(/\s+/)).toEqual(expect.arrayContaining(["text-left", "py-0"]));
    expect(outside.className.split(/\s+/)).not.toContain("text-center");
    const title = outside.querySelector("[data-part='empty-state-title']")!;
    expect(title.className.split(/\s+/)).toEqual(expect.arrayContaining(["text-caption", "text-ink-faint"]));
    expect(title.className.split(/\s+/)).not.toContain("text-card-title");
    const inCard = byTestId(view.host, "in-card");
    expect(inCard.className.split(/\s+/)).toEqual(expect.arrayContaining(["text-left", "py-2"]));
    expect(inCard.querySelector(".easy-pop-in")?.className.split(/\s+/)).toContain("justify-start");
    expect(inCard.querySelector("button")?.parentElement?.className.split(/\s+/)).toContain("justify-start");
  });

  it("插画描边 55% 墨色、填充 16% 链接档(原 35% / 10% 像水印)", async () => {
    view = await mount(<EmptyIllustration kind="inbox" />);
    const strokes = Array.from(view.host.querySelectorAll("path[stroke]")).map((node) => node.getAttribute("stroke"));
    expect(strokes.length).toBeGreaterThan(0);
    expect(new Set(strokes)).toEqual(new Set(["rgb(var(--ink) / 0.55)"]));
    expect(view.host.querySelector("path[fill='rgb(var(--amber) / 0.16)']")).not.toBeNull();
  });
});

describe("EmptyState 语义", () => {
  it.each([
    ["page", "H2", "status"],
    ["section", "H3", "status"],
    ["compact", "P", null],
  ] as const)("size=%s:标题元素 %s,role=%s", async (size, tag, role) => {
    view = await mount(<EmptyState size={size} title="暂无数据" testId="e" />);
    const el = byTestId(view.host, "e");
    expect(el.querySelector("[data-part='empty-state-title']")?.tagName).toBe(tag);
    expect(el.getAttribute("role")).toBe(role);
  });

  it("缺省 size 是 section(与 AppErrorState 一致):h3 + status", async () => {
    view = await mount(<EmptyState title="暂无数据" testId="e" />);
    expect(byTestId(view.host, "e").getAttribute("data-surface")).toBeNull();
    expect(view.host.querySelector("h3")?.textContent).toBe("暂无数据");
    expect(byTestId(view.host, "e").getAttribute("role")).toBe("status");
  });

  it("headingLevel 显式指定层级(compact 也变成标题)", async () => {
    view = await mount(
      <>
        <EmptyState size="page" headingLevel={4} title="一" testId="a" />
        <EmptyState size="compact" headingLevel={3} title="二" testId="b" />
      </>,
    );
    expect(byTestId(view.host, "a").querySelector("h4")?.textContent).toBe("一");
    expect(byTestId(view.host, "b").querySelector("h3")?.textContent).toBe("二");
  });

  it("align=start 的内联一行是 p,不进标题大纲也不是 live region", async () => {
    view = await mount(<EmptyState align="start" title="暂无拜访" testId="e" />);
    const el = byTestId(view.host, "e");
    expect(el.querySelector("[data-part='empty-state-title']")?.tagName).toBe("P");
    expect(el.hasAttribute("role")).toBe(false);
  });
});
