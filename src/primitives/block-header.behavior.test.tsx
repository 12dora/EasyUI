// @vitest-environment happy-dom
/**
 * 用户风险:Card / Section / FormSection 三套标题带各写各的(字号、分隔线、说明位置都不一样)。
 * BlockHeader 是唯一一套规格:标题行 + 说明在发丝线之上 + 操作靠右;这里钉住它自己的结构。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { BlockHeader, blockHeaderHasDivider } from "./block-header";
import { Card, CardHeader } from "./card";
import { ChartCard } from "./chart-card";
import { Input } from "./field";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

async function render(node: ReactNode): Promise<MountedView> {
  view = await mount(node);
  return view;
}

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function partOf(host: ParentNode, part: string): HTMLElement {
  const element = host.querySelector(`[data-part='${part}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-part='${part}']`);
  return element;
}

function classesOf(element: Element): string[] {
  return element.className.split(/\s+/);
}

describe("BlockHeader", () => {
  it("默认 md:16px semibold 标题 + 发丝线;data-part 前缀默认 block", async () => {
    const { host } = await render(<BlockHeader title="基本信息" testId="h" />);
    const header = byTestId(host, "h");
    expect(header.dataset.part).toBe("block-header");
    expect(header.dataset.size).toBe("md");
    expect(classesOf(header)).toEqual(expect.arrayContaining(["border-b", "border-hairline", "pb-[var(--ui-card-header-pb,12px)]"]));
    expect(classesOf(partOf(header, "block-title"))).toEqual(expect.arrayContaining(["text-card-title", "font-semibold", "text-ink", "min-w-0"]));
    expect(classesOf(partOf(header, "block-row"))).toContain("min-h-8");
  });

  it("尺寸 → 标题字号 / 标题行高 / 缺省分隔线", async () => {
    const { host } = await render(
      <>
        <BlockHeader title="s" size="sm" testId="sm" />
        <BlockHeader title="l" size="lg" testId="lg" />
      </>,
    );
    expect(classesOf(partOf(byTestId(host, "sm"), "block-title"))).toContain("text-body");
    expect(classesOf(partOf(byTestId(host, "sm"), "block-row"))).toContain("min-h-6");
    expect(classesOf(byTestId(host, "sm"))).not.toContain("border-b");
    expect(classesOf(partOf(byTestId(host, "lg"), "block-title"))).toContain("text-section-title");
    expect(classesOf(partOf(byTestId(host, "lg"), "block-row"))).toContain("min-h-8");
    expect(classesOf(byTestId(host, "lg"))).toContain("border-b");
    // 线上距 md / lg 同一个行距变量(紧凑 4 / 适中 8 / 宽松 12),不再是固定 12px(标题会离自己的线比离上一块还远)。
    expect(classesOf(byTestId(host, "lg"))).toContain("pb-[var(--ui-card-header-pb,12px)]");
    expect(classesOf(byTestId(host, "lg"))).not.toContain("pb-3");
    expect(blockHeaderHasDivider("sm")).toBe(false);
    expect(blockHeaderHasDivider("sm", true)).toBe(true);
    expect(blockHeaderHasDivider("md", false)).toBe(false);
    expect(blockHeaderHasDivider("md", undefined, false)).toBe(false);
    expect(blockHeaderHasDivider("lg", undefined, false)).toBe(false);
    expect(blockHeaderHasDivider("md", true, false)).toBe(true);
  });

  it("toolbar:排在标题行右侧容器内、actions 之前,注入 sm 控件尺寸与 text-body 行高,part=card 时渲染 card-toolbar", async () => {
    const { host } = await render(
      <Card>
        <CardHeader
          title="回款记录"
          toolbar={<Input aria-label="搜索" data-test-id="tb-input" />}
          actions={[{ key: "export", label: "导出" }]}
        />
      </Card>,
    );
    const row = partOf(host, "card-row");
    const trailing = partOf(row, "card-trailing");
    const toolbar = partOf(trailing, "card-toolbar");
    const actions = partOf(trailing, "card-action");
    expect(Array.from(row.children)).toEqual([partOf(row, "card-heading"), trailing]);
    expect(Array.from(trailing.children)).toEqual([toolbar, actions]);
    expect(classesOf(row)).toEqual(expect.arrayContaining(["items-center", "text-body", "min-h-8"]));
    expect(classesOf(trailing)).toEqual(expect.arrayContaining(["ml-auto", "flex-wrap", "justify-end", "max-w-full"]));
    expect(classesOf(toolbar)).toEqual(expect.arrayContaining(["min-h-6", "items-center", "gap-2", "text-body"]));
    expect(classesOf(toolbar)).not.toContain("ml-auto");
    expect(classesOf(actions)).not.toContain("ml-auto");
    expect(byTestId(host, "tb-input").dataset.size).toBe("sm");
  });

  it("说明在标题行之后、同在 header 内(发丝线之上);操作在右侧容器靠右", async () => {
    const { host } = await render(<BlockHeader title="t" description="说明" actions={<button type="button">编辑</button>} part="x" testId="h" />);
    const header = byTestId(host, "h");
    expect(header.dataset.part).toBe("x-header");
    const row = partOf(header, "x-row");
    const trailing = partOf(row, "x-trailing");
    expect(header.firstElementChild).toBe(row);
    expect(header.lastElementChild).toBe(partOf(header, "x-description"));
    expect(trailing.contains(partOf(header, "x-actions"))).toBe(true);
    expect(classesOf(trailing)).toEqual(expect.arrayContaining(["ml-auto", "justify-end"]));
  });

  it("titleAs / titleId / index / badge / titleTruncate", async () => {
    const { host } = await render(
      <BlockHeader title="长标题" titleAs="h3" titleId="tid" index="2.3" badge={<i data-test-id="badge" />} titleTruncate part="b" />,
    );
    const title = partOf(host, "b-title");
    expect(title.tagName).toBe("H3");
    expect(title.id).toBe("tid");
    expect(partOf(host, "b-index").textContent).toBe("2.3");
    expect(classesOf(partOf(host, "b-title-text"))).toContain("truncate");
    expect(byTestId(host, "badge")).toBeTruthy();
  });

  it("默认标题可换行(不截断);as=header 渲染 header 元素", async () => {
    const { host } = await render(<BlockHeader title="标题" as="header" />);
    expect(host.querySelector("header")).not.toBeNull();
    expect(classesOf(partOf(host, "block-title-text"))).not.toContain("truncate");
  });

  it("只有 part=card 的标题接可点卡片的拉伸层;其它块标题在可点 Card 里仍是纯文字", async () => {
    const { host } = await render(
      <Card href="#/x" testId="c">
        <BlockHeader title="分区" part="section" />
        <CardHeader title="卡片标题" />
      </Card>,
    );
    expect(host.querySelectorAll("[data-part='card-title-link']")).toHaveLength(1);
    expect(partOf(host, "section-title").querySelector("a, button")).toBeNull();
  });

  it("part=card 的操作槽沿用 card-action;无可选槽时不渲染空节点,计数 0 显示", async () => {
    const { host } = await render(
      <>
        <BlockHeader title="t" part="card" actions={<span>a</span>} />
        <BlockHeader title="t" count={0} testId="bare" />
      </>,
    );
    expect(partOf(host, "card-action")).toBeTruthy();
    expect(host.querySelector("[data-part='card-actions']")).toBeNull();
    const bare = byTestId(host, "bare");
    expect(bare.querySelector("[data-part='block-description']")).toBeNull();
    expect(bare.querySelector("[data-part='block-filters']")).toBeNull();
    expect(bare.querySelector("[data-part='block-trailing']")).toBeNull();
    expect(bare.querySelector("[data-part='block-actions']")).toBeNull();
    expect(partOf(bare, "block-count").textContent).toBe("0");
  });
});

describe("BlockHeader filters 与右侧折行容器", () => {
  it("filters:紧跟标题组之后在左侧渲染,可截断标题按 16rem 封顶匹配预算;右侧三槽统一落在 ml-auto flex-wrap justify-end 容器", async () => {
    const { host } = await render(
      <Card>
        <CardHeader
          title="开票中"
          count={21}
          filters={<Input aria-label="阶段筛选" data-test-id="filter-input" />}
          toolbar={<Input aria-label="搜索" data-test-id="toolbar-input" />}
          status={<span data-test-id="hdr-status">同步中</span>}
          actions={[{ key: "export", label: "导出" }]}
        />
      </Card>,
    );
    const row = partOf(host, "card-row");
    const heading = partOf(row, "card-heading");
    const filters = partOf(row, "card-filters");
    const trailing = partOf(row, "card-trailing");
    const toolbar = partOf(trailing, "card-toolbar");
    const status = partOf(trailing, "card-status");
    const actions = partOf(trailing, "card-action");
    expect(Array.from(row.children)).toEqual([heading, filters, trailing]);
    expect(Array.from(trailing.children)).toEqual([toolbar, status, actions]);
    expect(heading.contains(filters)).toBe(false);
    // 有 filters 且可截断标题:去掉 flex-1 让短标题紧贴筛选,同时 max-w 封顶 16rem(与 CardHeaderActions 预算 12rem+4rem 一致)。
    expect(classesOf(heading)).not.toContain("flex-1");
    expect(classesOf(heading)).toEqual(expect.arrayContaining(["min-w-0", "max-w-[min(100%,16rem)]"]));
    expect(classesOf(row)).toContain("flex-wrap");
    expect(classesOf(filters)).not.toContain("ml-auto");
    expect(classesOf(filters)).toEqual(expect.arrayContaining(["flex", "flex-wrap", "max-w-full", "shrink-0", "*:shrink-0", "items-center", "gap-2", "text-body"]));
    // 右侧统一容器带 ml-auto + flex-wrap + justify-end:搜索与动作跨行时仍共同贴右缘。
    expect(classesOf(trailing)).toEqual(expect.arrayContaining(["ml-auto", "flex-wrap", "justify-end", "max-w-full"]));
    expect(classesOf(toolbar)).not.toContain("ml-auto");
    expect(byTestId(host, "filter-input").dataset.size).toBe("sm");
    expect(byTestId(host, "toolbar-input").dataset.size).toBe("sm");
  });

  it("filters 在非 card 块(标题可换行不封顶 16rem)与 ChartCard 上转发;可点卡片里抬到拉伸层之上", async () => {
    const { host } = await render(
      <>
        <BlockHeader title="清单" filters={<button type="button">未开票</button>} actions={<button type="button">导出</button>} part="demo" testId="b" />
        <Card href="#/detail" testId="clickable">
          <CardHeader title="合同" filters={<button type="button" data-test-id="chip">有效</button>} />
        </Card>
        <ChartCard title="趋势" filters={<button type="button" data-test-id="chart-chip">近 30 天</button>} testId="chart">
          <div />
        </ChartCard>
      </>,
    );
    const demoRow = partOf(byTestId(host, "b"), "demo-row");
    const demoHeading = partOf(demoRow, "demo-heading");
    const demoTrailing = partOf(demoRow, "demo-trailing");
    expect(Array.from(demoRow.children)).toEqual([demoHeading, partOf(demoRow, "demo-filters"), demoTrailing]);
    expect(Array.from(demoTrailing.children)).toEqual([partOf(demoTrailing, "demo-actions")]);
    expect(classesOf(demoHeading)).toEqual(expect.arrayContaining(["min-w-0", "max-w-full"]));
    expect(classesOf(demoTrailing)).toContain("ml-auto");
    const clickableFilters = partOf(byTestId(host, "clickable"), "card-filters");
    expect(classesOf(clickableFilters)).toEqual(expect.arrayContaining(["relative", "z-10"]));
    expect(partOf(byTestId(host, "chart"), "card-filters").contains(byTestId(host, "chart-chip"))).toBe(true);
  });
});
