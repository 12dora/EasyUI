// @vitest-environment happy-dom
/**
 * 用户风险:卡片并排时标题带 / 页脚带对不齐、同一行高低不齐、待处理强调线丢失、贴边表格仍有内边距 ——
 * 这些都不会报错,只能靠结构钉住:Card 是 h-full 纵向 flex,标题带与页脚带有按尺寸固定的最小高度,
 * 页脚 mt-auto 贴底,CardGrid 的每一项都包一层 h-full 的网格项。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card, CardBody, CardFooter, CardHeader, useCardLayout, type CardSize } from "./card";
import { CardGrid, cardGridColumnClass } from "./card-grid";
import { CompactLayoutProvider } from "./use-compact-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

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

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function fullCard(props: { size?: CardSize; flush?: boolean } = {}) {
  return (
    <Card {...props} testId="card">
      <CardHeader title="待办" count={3} meta="今日" icon={<svg />} toolbar={<button type="button">筛选</button>} actions={[{ key: "a", label: "a" }]} testId="card-head" />
      <CardBody>body</CardBody>
      <CardFooter>foot</CardFooter>
    </Card>
  );
}

describe("Card", () => {
  it("表层是 h-full 纵向 flex 的纸面卡片,默认 div + md,带 data-part 与测试 id", async () => {
    const { host } = await render(fullCard());
    const card = byTestId(host, "card");
    expect(card.tagName).toBe("DIV");
    expect(card.dataset.part).toBe("card");
    expect(card.dataset.size).toBe("md");
    expect(classesOf(card)).toEqual(
      expect.arrayContaining(["flex", "h-full", "min-w-0", "flex-col", "border", "border-hairline", "bg-paper", "shadow-card", "p-[var(--ui-card-pad,16px)]", "gap-[var(--ui-gap-lg,8px)]"]),
    );
    expect(card.querySelector("[data-part='tone-bar']")).toBeNull();
    expect(classesOf(card)).not.toContain("easy-lift");
  });

  it("as 切换语义标签", async () => {
    const { host } = await render(
      <Card as="section" testId="card">
        x
      </Card>,
    );
    expect(byTestId(host, "card").tagName).toBe("SECTION");
  });

  it("attention 画左侧 3px 待处理线(装饰,读屏忽略);interactive 加 easy-lift", async () => {
    const { host } = await render(
      <Card tone="attention" interactive testId="card">
        x
      </Card>,
    );
    const card = byTestId(host, "card");
    expect(card.dataset.tone).toBe("attention");
    const bar = partOf(card, "tone-bar");
    expect(bar.getAttribute("aria-hidden")).toBe("true");
    expect(bar.className).toContain("w-0.75");
    expect(bar.className).toContain("--status-pending");
    expect(classesOf(card)).toContain("relative");
    expect(classesOf(card)).toContain("easy-lift");
    expect(card.dataset.interactive).toBe("true");
  });

  const SIZE_CASES: Array<{ size: CardSize; padding: string; gap: string; header: string; title: string; footer: string[]; divider: boolean }> = [
    // sm / md 的内边距、槽间距、页脚上距都随「行距」:sm 内边距 = --ui-card-pad 封顶 12px(8 / 12 / 12),槽间距与页脚上距 = --ui-card-header-pb(4 / 8 / 12);
    // md 内边距 = --ui-card-pad(8 / 12 / 16),槽间距与页脚上距 = --ui-gap-lg(8 / 12 / 16)。lg 是固定档。
    { size: "sm", padding: "p-[min(var(--ui-card-pad,12px),12px)]", gap: "gap-[var(--ui-card-header-pb,4px)]", header: "min-h-6", title: "text-body", footer: ["min-h-6", "pt-[var(--ui-card-header-pb,4px)]"], divider: false },
    { size: "md", padding: "p-[var(--ui-card-pad,16px)]", gap: "gap-[var(--ui-gap-lg,8px)]", header: "min-h-8", title: "text-card-title", footer: ["min-h-8", "pt-[var(--ui-gap-lg,8px)]"], divider: true },
    { size: "lg", padding: "p-5", gap: "gap-4", header: "min-h-8", title: "text-section-title", footer: ["min-h-8", "pt-3"], divider: true },
  ];

  for (const c of SIZE_CASES) {
    it(`size=${c.size}:内边距 / 槽间距 / 标题行 / 标题字号 / 分隔线 / 页脚带随尺寸走(经 context 读取)`, async () => {
      const { host } = await render(fullCard({ size: c.size }));
      const card = byTestId(host, "card");
      expect(card.dataset.size).toBe(c.size);
      expect(classesOf(card)).toEqual(expect.arrayContaining([c.padding, c.gap]));
      expect(classesOf(partOf(card, "card-row"))).toContain(c.header);
      expect(partOf(card, "card-header").dataset.divider).toBe(c.divider ? "true" : undefined);
      expect(classesOf(partOf(card, "card-header"))).toEqual(expect.arrayContaining(c.divider ? ["border-b", "border-hairline"] : []));
      expect(classesOf(partOf(card, "card-title"))).toEqual(expect.arrayContaining([c.title, "font-semibold", "min-w-0"]));
      expect(classesOf(partOf(card, "card-title-text"))).toContain("truncate");
      expect(classesOf(partOf(card, "card-footer"))).toEqual(expect.arrayContaining(["mt-auto", ...c.footer]));
    });
  }

  it("flush:卡片只留上下内边距,标题带、默认 CardBody 与页脚补水平内边距;<CardBody flush> 才贴边", async () => {
    const { host } = await render(
      <Card size="lg" flush testId="card">
        <CardHeader title="待办" />
        <CardBody testId="body-default">
          <CardBody testId="body-nested">inner</CardBody>
        </CardBody>
        <CardBody flush testId="body-flush">table</CardBody>
        <CardFooter>foot</CardFooter>
      </Card>,
    );
    const card = byTestId(host, "card");
    expect(card.dataset.flush).toBe("true");
    expect(classesOf(card)).toContain("py-5");
    expect(classesOf(card)).not.toContain("p-5");
    // 贴边卡片本来就通栏:标题带只补水平内边距,不出血;CardBody 默认同样补 px-5 并通过 CardInsetScope 防止内部再缩进。
    expect(classesOf(partOf(card, "card-header"))).toContain("px-5");
    expect(classesOf(partOf(card, "card-header"))).not.toContain("-mx-5");
    expect(classesOf(byTestId(card, "body-default"))).toContain("px-5");
    expect(byTestId(card, "body-default").dataset.flush).toBeUndefined();
    expect(classesOf(byTestId(card, "body-nested"))).not.toContain("px-5");
    expect(byTestId(card, "body-flush").dataset.flush).toBe("true");
    expect(byTestId(card, "body-flush").className).not.toMatch(/\bp[xy]?-\d/);
    expect(classesOf(partOf(card, "card-footer"))).toContain("px-5");
  });

  it("非 flush:页脚不加水平内边距;带发丝线的标题带与 <CardBody flush> 用 -mx 出血到卡片边缘", async () => {
    const { host } = await render(
      <Card size="lg">
        <CardHeader title="待办" />
        <CardBody flush testId="bleed-body">table</CardBody>
        <CardFooter>foot</CardFooter>
      </Card>,
    );
    expect(partOf(host, "card-footer").className).not.toMatch(/\bpx-/);
    expect(classesOf(partOf(host, "card-header"))).toEqual(expect.arrayContaining(["-mx-5", "px-5", "border-b"]));
    expect(classesOf(byTestId(host, "bleed-body"))).toContain("-mx-5");
    expect(byTestId(host, "bleed-body").dataset.flush).toBe("true");
  });

  it("sm 无发丝线不出血;divider 可覆盖缺省", async () => {
    const { host } = await render(
      <>
        <Card size="sm"><CardHeader title="小卡" testId="sm-default" /></Card>
        <Card size="sm"><CardHeader title="小卡 + 线" divider testId="sm-line" /></Card>
        <Card><CardHeader title="大卡去线" divider={false} testId="md-bare" /></Card>
      </>,
    );
    expect(classesOf(byTestId(host, "sm-default"))).not.toContain("border-b");
    expect(classesOf(byTestId(host, "sm-default")).some((c) => c.startsWith("-mx-"))).toBe(false);
    // 出血量 = sm 卡片内边距(--ui-card-pad 封顶 12px),随「行距」一起变,发丝线始终正好到卡片边。
    expect(classesOf(byTestId(host, "sm-line"))).toEqual(expect.arrayContaining(["border-b", "-mx-[min(var(--ui-card-pad,12px),12px)]", "px-[min(var(--ui-card-pad,12px),12px)]"]));
    expect(classesOf(byTestId(host, "md-bare"))).not.toContain("border-b");
    expect(classesOf(byTestId(host, "md-bare"))).not.toContain("-mx-[var(--ui-card-pad,16px)]");
  });

  it("紧凑 plain 表面没有卡片内边距:发丝线不出血", async () => {
    const { host } = await render(
      <CompactLayoutProvider compact>
        <Card phoneSurface="plain">
          <CardHeader title="列表" testId="plain-head" />
        </Card>
      </CompactLayoutProvider>,
    );
    expect(classesOf(byTestId(host, "plain-head"))).toContain("border-b");
    expect(classesOf(byTestId(host, "plain-head"))).not.toContain("-mx-[var(--ui-card-pad,16px)]");
  });
});

describe("CardHeader", () => {
  it("一行带:图标 16px、标题截断、计数等宽、说明为 caption、操作靠右不收缩", async () => {
    const { host } = await render(fullCard());
    const header = byTestId(host, "card-head");
    expect(header.dataset.part).toBe("card-header");
    const row = partOf(header, "card-row");
    expect(classesOf(row)).toEqual(expect.arrayContaining(["flex", "items-center", "gap-2"]));
    const icon = partOf(header, "card-icon");
    expect(classesOf(icon)).toEqual(expect.arrayContaining(["size-4", "shrink-0"]));
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(partOf(header, "card-title").textContent).toBe("待办");
    const count = partOf(header, "card-count");
    expect(count.textContent).toBe("3");
    expect(classesOf(count)).toEqual(expect.arrayContaining(["text-caption", "text-ink-faint", "tabular-nums"]));
    expect(classesOf(partOf(header, "card-meta"))).toContain("text-caption");
    expect(classesOf(partOf(header, "card-trailing"))).toEqual(expect.arrayContaining(["ml-auto", "shrink-0", "items-center", "gap-2"]));
    expect(classesOf(partOf(header, "card-toolbar"))).toEqual(expect.arrayContaining(["shrink-0", "items-center", "gap-2"]));
    expect(classesOf(partOf(header, "card-action"))).toEqual(expect.arrayContaining(["shrink-0"]));
  });

  it("可选槽缺省时不渲染,但标题带仍保持最小高度;计数为 0 也显示", async () => {
    const { host } = await render(
      <Card>
        <CardHeader title="空" count={0} />
      </Card>,
    );
    const header = partOf(host, "card-header");
    expect(classesOf(partOf(header, "card-row"))).toContain("min-h-8");
    expect(header.querySelector("[data-part='card-icon']")).toBeNull();
    expect(header.querySelector("[data-part='card-meta']")).toBeNull();
    expect(header.querySelector("[data-part='card-action']")).toBeNull();
    expect(partOf(header, "card-count").textContent).toBe("0");
  });

  it("Card 之外使用时按 md 渲染", async () => {
    const { host } = await render(<CardHeader title="独立" />);
    expect(classesOf(partOf(host, "card-row"))).toContain("min-h-8");
    expect(classesOf(partOf(host, "card-title"))).toContain("text-card-title");
    // 不在 Card 里没有卡片内边距可抵消:不出血。
    expect(classesOf(partOf(host, "card-header"))).not.toContain("-mx-[var(--ui-card-pad,16px)]");
  });

  it("说明在标题下方、发丝线之上(同在标题带内),且去掉 min-h-8;无说明保留 min-h-8 且不渲染说明", async () => {
    const { host } = await render(
      <Card>
        <CardHeader title="有说明" description="这一块是做什么的" testId="with" />
        <CardHeader title="无说明" testId="without" />
      </Card>,
    );
    const [header, without] = [byTestId(host, "with"), byTestId(host, "without")];
    const [row, heading, description] = [partOf(header, "card-row"), partOf(header, "card-heading"), partOf(header, "card-description")];
    expect([description.textContent, header.firstElementChild, row.nextElementSibling]).toEqual(["这一块是做什么的", row, description]);
    expect(classesOf(description)).toContain("text-caption");
    expect([...classesOf(row), ...classesOf(heading)]).not.toContain("min-h-8");
    expect(without.querySelector("[data-part='card-description']")).toBeNull();
    expect(classesOf(partOf(without, "card-row"))).toContain("min-h-8");
  });
});

describe("CardBody / CardFooter", () => {
  it("普通正文按内容分配高度，滚动正文占剩余空间", async () => {
    const { host } = await render(<><CardBody className="extra">a</CardBody><CardBody scroll>b</CardBody></>);
    const [plain, scrolling] = Array.from(host.querySelectorAll("[data-part='card-body']"));
    expect(classesOf(plain)).toEqual(expect.arrayContaining(["flex-auto", "min-h-0", "extra"]));
    expect(classesOf(plain)).not.toContain("overflow-y-auto");
    expect(classesOf(scrolling)).toEqual(expect.arrayContaining(["flex-1", "overflow-y-auto"]));
  });

  it("页脚默认靠右,align 切换对齐方式", async () => {
    const { host } = await render(
      <><CardFooter>a</CardFooter><CardFooter align="between">b</CardFooter><CardFooter align="start">c</CardFooter></>,
    );
    const footers = Array.from(host.querySelectorAll("[data-part='card-footer']"));
    expect(footers.map((f) => (f as HTMLElement).dataset.align)).toEqual(["end", "between", "start"]);
    expect(classesOf(footers[0])).toContain("justify-end");
    expect(classesOf(footers[1])).toContain("justify-between");
    expect(classesOf(footers[2])).toContain("justify-start");
  });
});

describe("CardGrid", () => {
  it("每个子元素包一层 h-full min-w-0 的网格项,保留 key 顺序", async () => {
    const { host } = await render(
      <CardGrid testId="grid">
        <Card key="a">A</Card>
        <Card key="b">B</Card>
        {null}
        <Card key="c">C</Card>
      </CardGrid>,
    );
    const grid = byTestId(host, "grid");
    expect(grid.dataset.part).toBe("card-grid");
    expect(classesOf(grid)).toContain("grid");
    const items = Array.from(grid.children) as HTMLElement[];
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item.dataset.part).toBe("card-grid-item");
      expect(classesOf(item)).toEqual(expect.arrayContaining(["h-full", "min-w-0"]));
      expect(item.firstElementChild?.getAttribute("data-part")).toBe("card");
    }
    expect(items.map((i) => i.textContent)).toEqual(["A", "B", "C"]);
  });

  it("gap 档位走行距变量", async () => {
    const { host } = await render(<><CardGrid gap="md" testId="md">x</CardGrid><CardGrid gap="lg" testId="lg">y</CardGrid></>);
    expect(byTestId(host, "md").className).toContain("gap-[var(--ui-gap-md,16px)]");
    expect(byTestId(host, "lg").className).toContain("gap-[var(--ui-gap-lg,16px)]");
  });

  it("数字列数按工作区断点递增(手机一列),对象逐断点指定", () => {
    expect(cardGridColumnClass()).toBe("grid-cols-1 ws-md:grid-cols-2 ws-lg:grid-cols-3 ws-xl:grid-cols-3");
    expect(cardGridColumnClass(4)).toBe("grid-cols-1 ws-md:grid-cols-2 ws-lg:grid-cols-3 ws-xl:grid-cols-4");
    expect(cardGridColumnClass(1)).toBe("grid-cols-1 ws-md:grid-cols-1 ws-lg:grid-cols-1 ws-xl:grid-cols-1");
    expect(cardGridColumnClass(9)).toContain("ws-xl:grid-cols-6");
    expect(cardGridColumnClass({ base: 2, lg: 4 })).toBe("grid-cols-2 ws-lg:grid-cols-4");
    expect(cardGridColumnClass({ md: 2 })).toBe("grid-cols-1 ws-md:grid-cols-2");
  });
});

describe("Card overflow / phoneSurface", () => {
  it("不传新 prop 时表层 class 与以往完全一致", async () => {
    const { host } = await render(<Card testId="c">x</Card>);
    const card = partOf(host, "card");
    expect(card.className).toBe(
      "relative flex h-full min-w-0 flex-col overflow-clip [overflow-clip-margin:4px] rounded-[var(--radius-surface,0.5rem)] border border-hairline bg-paper shadow-card gap-[var(--ui-gap-lg,8px)] p-[var(--ui-card-pad,16px)]",
    );
    expect(card.getAttribute("data-overflow")).toBe("clip");
    expect(card.getAttribute("data-phone-surface")).toBe("card");
  });

  it("overflow=visible 换成 overflow-visible", async () => {
    const { host } = await render(<Card overflow="visible">x</Card>);
    const card = partOf(host, "card");
    expect(classesOf(card)).toContain("overflow-visible");
    expect(classesOf(card)).not.toContain("overflow-hidden");
    expect(classesOf(card)).not.toContain("overflow-clip");
    expect(card.getAttribute("data-overflow")).toBe("visible");
  });

  it("overflow=hidden 保留旧的 overflow-hidden;强调线仍在裁切盒内", async () => {
    const { host } = await render(<Card overflow="hidden" tone="attention">x</Card>);
    const card = partOf(host, "card");
    expect(classesOf(card)).toContain("overflow-hidden");
    expect(classesOf(card)).not.toContain("overflow-clip");
    expect(partOf(card, "tone-bar").parentElement).toBe(card);
    // 默认 clip 有 4px 余量,强调线须继承卡片圆角,才不会在圆角处露出方角。
    expect(classesOf(partOf(card, "tone-bar"))).toContain("rounded-l-[inherit]");
  });

  it("phoneSurface=plain 紧凑时去外观(与表格换卡片同一判定)", async () => {
    const { host } = await render(
      <CompactLayoutProvider compact>
        <Card phoneSurface="plain" size="lg">x</Card>
      </CompactLayoutProvider>,
    );
    const card = partOf(host, "card");
    const classes = classesOf(card);
    expect(classes).toContain("py-5");
    for (const cls of ["border", "border-hairline", "shadow-card", "bg-paper", "p-5", "px-5"]) {
      expect(classes).not.toContain(cls);
    }
    // 不再靠 ws-md 容器查询:判定只有 useCompactLayout 一处。
    expect(classes.some((cls) => cls.startsWith("ws-md:"))).toBe(false);
    expect(card.getAttribute("data-phone-surface")).toBe("plain");
    expect(card.getAttribute("data-surface")).toBe("plain");
  });

  it("phoneSurface=plain 不紧凑时就是完整卡片(桌面表格不会没有外框)", async () => {
    const { host } = await render(
      <CompactLayoutProvider compact={false}>
        <Card phoneSurface="plain" size="lg">x</Card>
      </CompactLayoutProvider>,
    );
    const card = partOf(host, "card");
    expect(classesOf(card)).toEqual(expect.arrayContaining(["border", "border-hairline", "bg-paper", "shadow-card", "p-5"]));
    expect(card.getAttribute("data-phone-surface")).toBe("plain");
    expect(card.getAttribute("data-surface")).toBe("card");
  });

  it("phoneSurface=plain 在 AppShell 之外按视口判定(happy-dom 默认桌面宽 → 有外框)", async () => {
    const { host } = await render(<Card phoneSurface="plain">x</Card>);
    expect(partOf(host, "card").getAttribute("data-surface")).toBe("card");
  });

  it("plain + flush 紧凑时只留上下内边距", async () => {
    const { host } = await render(
      <CompactLayoutProvider compact>
        <Card phoneSurface="plain" flush>x</Card>
      </CompactLayoutProvider>,
    );
    const classes = classesOf(partOf(host, "card"));
    expect(classes).toContain("py-[var(--ui-card-pad,16px)]");
    expect(classes).not.toContain("px-[var(--ui-card-pad,16px)]");
    expect(classes).not.toContain("p-[var(--ui-card-pad,16px)]");
  });

  it("CardLayout.phoneSurface 给出生效的表面", async () => {
    const seen: string[] = [];
    function Probe() {
      seen.push(useCardLayout().phoneSurface);
      return null;
    }
    await render(
      <>
        <CompactLayoutProvider compact>
          <Card phoneSurface="plain"><Probe /></Card>
        </CompactLayoutProvider>
        <CompactLayoutProvider compact={false}>
          <Card phoneSurface="plain"><Probe /></Card>
        </CompactLayoutProvider>
      </>,
    );
    expect(seen.slice(-2)).toEqual(["plain", "card"]);
  });
});

describe("CardHeader 窄卡换行 / 标题语义", () => {
  it("仅 toolbar(无结构化 actions)时标题组可收缩到 12rem 后整体换行,toolbar 靠右且不超过整行", async () => {
    const { host } = await render(
      <Card>
        <CardHeader title="待办" count={3} toolbar={<button type="button">筛选</button>} />
      </Card>,
    );
    const header = partOf(host, "card-header");
    expect(classesOf(partOf(header, "card-row"))).toContain("flex-wrap");
    const heading = partOf(header, "card-heading");
    expect(classesOf(heading)).toEqual(expect.arrayContaining(["flex-1", "min-w-[min(100%,12rem)]"]));
    expect(heading.contains(partOf(header, "card-title"))).toBe(true);
    expect(heading.contains(partOf(header, "card-count"))).toBe(true);
    const trailing = partOf(header, "card-trailing");
    const toolbar = partOf(trailing, "card-toolbar");
    expect(heading.contains(toolbar)).toBe(false);
    expect(classesOf(trailing)).toEqual(expect.arrayContaining(["ml-auto", "max-w-full", "justify-end"]));
    expect(classesOf(toolbar)).toEqual(expect.arrayContaining(["max-w-full", "justify-end"]));
  });

  it("titleAs 默认 div,可切换为 h2/h3/h4", async () => {
    const { host } = await render(<Card><CardHeader title="默认" /><CardHeader title="二级" titleAs="h3" /></Card>);
    const titles = host.querySelectorAll("[data-part='card-title']");
    expect([titles[0]?.tagName, titles[1]?.tagName, titles[1]?.textContent]).toEqual(["DIV", "H3", "二级"]);
  });

  it("长标题截断:截断落在标题内层 span 上(可点卡片的拉伸层不被裁切)", async () => {
    const { host } = await render(<CardHeader title={"很长的标题".repeat(20)} />);
    expect(classesOf(partOf(host, "card-title"))).toContain("min-w-0");
    expect(classesOf(partOf(host, "card-title"))).not.toContain("truncate");
    expect(classesOf(partOf(host, "card-title-text"))).toEqual(expect.arrayContaining(["block", "min-w-0", "truncate"]));
  });

  it("CardHeader badge 透传到标题带(紧挨标题、与 Section/BlockHeader 一致),且标题行与 toolbar 钉在 text-body 垂直居中(StatusBadge 不超行高)", async () => {
    const { host } = await render(
      <Card size="sm" testId="card"><CardHeader title="商业发票" titleAs="h3" badge={<span data-part="status-badge" data-test-id="badge">已上传</span>} toolbar={<button type="button">切换</button>} /></Card>,
    );
    const [row, heading, toolbar, badge] = [partOf(host, "card-row"), partOf(host, "card-heading"), partOf(host, "card-toolbar"), byTestId(host, "badge")];
    expect([heading.contains(badge), toolbar.contains(badge)]).toEqual([true, false]);
    expect(classesOf(row)).toEqual(expect.arrayContaining(["items-center", "text-body", "min-h-6"]));
    expect(classesOf(heading)).toEqual(expect.arrayContaining(["items-center", "min-h-6"]));
    expect(classesOf(toolbar)).toEqual(expect.arrayContaining(["items-center", "min-h-6", "text-body"]));
  });
});
