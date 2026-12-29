// @vitest-environment happy-dom
/**
 * 用户风险:卡片几何对不齐 —— 同一行统计卡的数值线高低不一(32.5px 小数行高、加载骨架 30px
 * 换成数字后跳 2px、标签换两行把数值往下推),工作台上 StatGrid / CardGrid / 主侧栏三种列缝
 * (8 / 12 / 16px)并排出现。全是纯 class 契约,回归不报错,在这里钉住。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CardGrid } from "./card-grid";
import { StatCard } from "./stat-card";
import { StatGrid } from "./stat-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

let view: MountedView | null = null;

async function render(node: ReactNode): Promise<MountedView> {
  installReducedMotion(true);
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
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});

describe("StatCard 几何", () => {
  it("数值行高只取字号档 token(text-stat 的 32px),不写 leading-tight;窄卡降字号不改行高", async () => {
    const { host } = await render(<StatCard label="本月回款" value={<span>1,234</span>} testId="kpi" />);
    const number = classesOf(partOf(host, "value-number"));
    expect(number).toContain("text-stat");
    expect(number.some((name) => name.startsWith("leading-"))).toBe(false);
    expect(number).toContain("@max-[12rem]/stat-value:text-page-title");
    expect(classesOf(partOf(byTestId(host, "kpi"), "value"))).toContain("min-h-8");
  });

  it("加载骨架与数值层同高(h-8 = 32px),数据到达不跳", async () => {
    const { host } = await render(<StatCard label="回款" value={10} loading testId="kpi" />);
    const shimmer = byTestId(host, "kpi-value").querySelector(".animate-shimmer");
    expect(shimmer && classesOf(shimmer)).toEqual(expect.arrayContaining(["h-8"]));
    expect(shimmer?.className).not.toContain("h-[30px]");
  });

  it("标签单行省略,全文只经 TruncatedText 浮层给出,不再写 title", async () => {
    const { host } = await render(
      <>
        <StatCard label="本季度已签约未回款合同金额合计" value={1} testId="long" />
        <StatCard label={<span>自定义</span>} value={1} testId="node" />
      </>,
    );
    const text = partOf(byTestId(host, "long"), "label-text");
    expect(classesOf(text)).toEqual(expect.arrayContaining(["truncate", "min-w-0"]));
    expect(text.hasAttribute("title")).toBe(false);
    expect(partOf(byTestId(host, "node"), "label-text").hasAttribute("title")).toBe(false);
    // 标签行高固定 20px(text-body 自带),不再 leading-snug。
    expect(classesOf(partOf(byTestId(host, "long"), "label"))).toContain("text-body");
  });
});

describe("卡片统一列缝 --ui-gap-lg", () => {
  it("StatGrid 与 CardGrid 默认同一条列缝,回退值 = 紧凑档 16px", async () => {
    const { host } = await render(
      <>
        <StatGrid testId="stats">
          <div />
        </StatGrid>
        <CardGrid testId="cards">
          <div />
        </CardGrid>
      </>,
    );
    expect(classesOf(byTestId(host, "stats"))).toContain("gap-[var(--ui-gap-lg,16px)]");
    expect(classesOf(byTestId(host, "cards"))).toContain("gap-[var(--ui-gap-lg,16px)]");
  });

  it("CardGrid 仍可显式收紧到 md(12px)", async () => {
    const { host } = await render(
      <CardGrid testId="cards" gap="md">
        <div />
      </CardGrid>,
    );
    expect(classesOf(byTestId(host, "cards"))).toContain("gap-[var(--ui-gap-md,16px)]");
  });
});
