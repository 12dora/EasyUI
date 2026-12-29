// @vitest-environment happy-dom
/**
 * 用户风险:统计卡是工作台第一屏。卡片点不动 / 键盘进不去、待处理的强调线丢了、
 * 涨跌只靠颜色表达、骨架期间测试 id 落在会淡出的那一层 —— 这些都不会报错,只能在这里钉住。
 * 同时覆盖 StatGrid 的列数 / 入场错峰与 Sparkline 的绘制与 reduced-motion 分支。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionEntryScope } from "../motion-policy";
import { Sparkline, sparklinePath, sparklinePaths } from "./sparkline";
import { Delta, StatCard, type StatCardLinkArgs } from "./stat-card";
import { StatGrid, statGridDelay } from "./stat-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

let view: MountedView | null = null;

async function render(node: ReactNode, reduced = true): Promise<MountedView> {
  installReducedMotion(reduced);
  view = await mount(node);
  return view;
}

async function press(element: Element, key: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

/** Sparkline 的根是 SVGElement,`byTestId` 只认 HTMLElement,这里单独取。 */
function svgByTestId(host: ParentNode, testId: string): SVGElement {
  const element = host.querySelector(`[data-test-id='${testId}']`);
  if (!(element instanceof SVGElement)) throw new Error(`Missing svg [data-test-id='${testId}']`);
  return element;
}

/** 取 `data-part` 子节点;找不到直接抛错(免得断言里一串可选链)。 */
function partOf(host: ParentNode, part: string): HTMLElement {
  const element = host.querySelector(`[data-part='${part}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-part='${part}']`);
  return element;
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});

describe("StatCard", () => {
  it("渲染标签、数字(滚动组件)、单位与说明;测试 id 在卡片与静止的数值层上", async () => {
    const { host } = await render(<StatCard label="本月回款" value={1234} unit="元" hint="较上月" testId="kpi" />);
    const card = byTestId(host, "kpi");
    expect(card.className).toContain("paper-card");
    expect(card.className).toContain("rounded-[var(--radius-surface,0.5rem)]");
    expect(card.textContent).toContain("本月回款");
    expect(card.textContent).toContain("较上月");
    const value = byTestId(host, "kpi-value");
    expect(value.querySelector("[role='img']")?.getAttribute("aria-label")).toBe("1,234");
    expect(value.textContent).toBe("1,234元");
  });

  it("数字值走 format;非数字值原样显示", async () => {
    const { host } = await render(
      <>
        <StatCard label="金额" value={1_234_567} format={(n) => `${Math.round(n / 1e4)}万`} testId="a" />
        <StatCard label="状态" value={<span>正常</span>} testId="b" />
      </>,
    );
    expect(byTestId(host, "a-value").textContent).toBe("123万");
    expect(byTestId(host, "b-value").textContent).toBe("正常");
  });

  it("静态卡片不可聚焦;给了 aria-label 时作为命名分组", async () => {
    const { host } = await render(<StatCard label="客户数" value={8} aria-label="客户数 8" testId="kpi" />);
    expect(host.querySelector("a, [role='button']")).toBeNull();
    const card = byTestId(host, "kpi");
    expect(card.getAttribute("role")).toBe("group");
    expect(card.getAttribute("aria-label")).toBe("客户数 8");
  });

  it("href 默认渲染为 <a>,带悬停上浮与焦点环", async () => {
    const { host } = await render(<StatCard label="待审批" value={3} href="/approvals" aria-label="待审批 3 条" />);
    const link = host.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/approvals");
    expect(link?.getAttribute("aria-label")).toBe("待审批 3 条");
    expect(link?.className).toContain("hover:-translate-y-0.5");
    expect(link?.className).toContain("motion-reduce:hover:translate-y-0");
    expect(link?.className).toContain("focus-visible:outline-2");
  });

  it("renderLink 交给宿主渲染路由链接", async () => {
    const renderLink = vi.fn(({ href, className, children }: StatCardLinkArgs) => (
      <a data-router-link href={href} className={className}>
        {children}
      </a>
    ));
    const { host } = await render(<StatCard label="订单" value={5} href="/orders" renderLink={renderLink} testId="kpi" />);
    expect(renderLink).toHaveBeenCalled();
    const link = host.querySelector("a[data-router-link]");
    expect(link?.getAttribute("href")).toBe("/orders");
    expect(link?.contains(byTestId(host, "kpi"))).toBe(true);
  });

  it("onClick 渲染为可聚焦按钮,点击 / Enter / 空格都触发", async () => {
    const onClick = vi.fn();
    const { host } = await render(<StatCard label="逾期" value={2} onClick={onClick} aria-label="查看逾期" />);
    const button = host.querySelector("[role='button']");
    if (!button) throw new Error("缺少按钮");
    expect(button.getAttribute("tabindex")).toBe("0");
    expect(button.getAttribute("aria-label")).toBe("查看逾期");
    await click(button);
    await press(button, "Enter");
    await press(button, " ");
    await press(button, "a");
    expect(onClick).toHaveBeenCalledTimes(3);
  });

  it("attention 用琥珀左线、positive 用常青左线,默认没有", async () => {
    const { host } = await render(
      <>
        <StatCard label="待处理" value={4} tone="attention" testId="warn" />
        <StatCard label="已完成" value={9} tone="positive" testId="ok" />
        <StatCard label="普通" value={1} testId="plain" />
      </>,
    );
    const bar = (id: string) => byTestId(host, id).querySelector("[data-part='tone-bar']");
    expect(bar("warn")?.className).toContain("--status-pending");
    expect(bar("warn")?.getAttribute("aria-hidden")).toBe("true");
    expect(bar("ok")?.className).toContain("--evergreen");
    expect(bar("plain")).toBeNull();
  });

  it("图标放进 aria-hidden 的淡色圆里", async () => {
    const { host } = await render(<StatCard label="客户" value={1} icon={<svg data-icon />} testId="kpi" />);
    const circle = byTestId(host, "kpi").querySelector("[data-icon]")?.parentElement;
    expect(circle?.className).toContain("size-7");
    expect(circle?.getAttribute("aria-hidden")).toBe("true");
  });

  it("loading 时显示骨架、标记 aria-busy,数值层测试 id 仍在", async () => {
    const { host } = await render(<StatCard label="回款" value={10} hint="说明" loading testId="kpi" />);
    const card = byTestId(host, "kpi");
    expect(card.getAttribute("aria-busy")).toBe("true");
    const value = byTestId(host, "kpi-value");
    expect(value.querySelector(".animate-shimmer")).not.toBeNull();
    expect(value.textContent).toBe("");
    // 骨架与数值层同高(32px = text-stat 行高):数据到达时卡片不跳。
    expect(value.querySelector(".animate-shimmer")?.className).toContain("h-8");
    expect(card.textContent).not.toContain("说明");
  });

  it("delta 在页脚;trend 画出趋势线,trendLabel 让它可读", async () => {
    const { host } = await render(
      <StatCard label="销量" value={12} delta={<Delta value={0.1} caption="较上月" />} trend={[1, 3, 2, 5]} trendLabel="近四周上升" testId="kpi" />,
    );
    const card = byTestId(host, "kpi");
    expect(card.textContent).toContain("+10.0%");
    const svg = card.querySelector("svg[role='img']");
    expect(svg?.getAttribute("aria-label")).toBe("近四周上升");
  });
});

describe("StatCard 数值", () => {
  it("大数值不换行:数值层是 stat-value 尺寸容器,窄卡降到 20px,单位与数字同一行", async () => {
    const { host } = await render(
      <StatCard label="应收余额" value={12_345_000} format={(n) => `${(n / 1e4).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}万`} unit="元" testId="kpi" />,
    );
    const card = byTestId(host, "kpi");
    expect(partOf(card, "value").className.split(/\s+/)).toContain("@container/stat-value");
    const line = partOf(card, "value-line").className.split(/\s+/);
    expect(line).toEqual(expect.arrayContaining(["whitespace-nowrap", "items-baseline", "max-w-full"]));
    expect(line).not.toContain("flex-wrap");
    const number = partOf(card, "value-number").className.split(/\s+/);
    expect(number).toEqual(expect.arrayContaining(["text-stat", "@max-[12rem]/stat-value:text-page-title", "tabular-nums"]));
    const unit = partOf(card, "value-line").lastElementChild as HTMLElement;
    expect(unit.textContent).toBe("元");
    expect(unit.className.split(/\s+/)).toContain("shrink-0");
    expect(byTestId(host, "kpi-value").textContent).toBe("1,234.5万元");
  });
});

describe("StatGrid", () => {
  it("手机两列,按工作区宽度加列;列缝 = 卡片统一列缝 --ui-gap-lg(回退 16px = 紧凑档)", async () => {
    const { host } = await render(
      <StatGrid columns={5} testId="grid">
        <div />
      </StatGrid>,
    );
    const classes = byTestId(host, "grid").className.split(/\s+/);
    expect(classes).toContain("grid-cols-2");
    expect(classes).toContain("ws-md:grid-cols-3");
    expect(classes).toContain("ws-xl:grid-cols-5");
    expect(classes).not.toContain("max-md:grid-cols-3");
    expect(classes).toContain("gap-[var(--ui-gap-lg,16px)]");
    expect(classes).not.toContain("gap-[var(--ui-gap-sm,12px)]");
  });

  it("默认错峰入场:每个子元素包一层动画容器", async () => {
    const { host } = await render(
      <StatGrid testId="grid">
        <div data-card="1" />
        <div data-card="2" />
      </StatGrid>,
      false,
    );
    const grid = byTestId(host, "grid");
    expect(grid.dataset.stagger).toBe("true");
    expect(grid.querySelectorAll("[data-part='stat-grid-item']")).toHaveLength(2);
    expect(grid.querySelector("[data-part='stat-grid-item'] > [data-card='2']")).not.toBeNull();
  });

  it("reduced motion 或 stagger={false}:包裹层照旧(min-w-0),只是不挂入场动画", async () => {
    const { host } = await render(
      <>
        <StatGrid testId="reduced">
          <div data-card="1" />
        </StatGrid>
        <StatGrid testId="off" stagger={false}>
          <div data-card="1" />
        </StatGrid>
      </>,
    );
    for (const id of ["reduced", "off"]) {
      const grid = byTestId(host, id);
      expect(grid.dataset.stagger).toBeUndefined();
      const item = grid.firstElementChild;
      expect(item?.getAttribute("data-part")).toBe("stat-grid-item");
      expect(item?.className).toContain("min-w-0");
      expect(item?.className).toContain("h-full");
      expect(item?.getAttribute("style") ?? "").not.toContain("opacity: 0");
      expect(item?.firstElementChild?.getAttribute("data-card")).toBe("1");
    }
  });

  it("reduced motion 中途变化不重挂子树(卡片数字不会重滚)", async () => {
    const mounted = await render(
      <StatGrid testId="grid">
        <div data-card="1" />
      </StatGrid>,
      false,
    );
    const before = mounted.host.querySelector("[data-card='1']");
    installReducedMotion(true);
    await mounted.rerender(
      <StatGrid testId="grid">
        <div data-card="1" />
      </StatGrid>,
    );
    const grid = byTestId(mounted.host, "grid");
    expect(grid.dataset.stagger).toBeUndefined();
    expect(grid.querySelector("[data-card='1']")).toBe(before);
  });

  it("错峰 40ms 一步,最多 8 步", () => {
    expect(statGridDelay(0)).toBe(0);
    expect(statGridDelay(3)).toBeCloseTo(0.12);
    expect(statGridDelay(20)).toBeCloseTo(0.32);
  });
});

describe("Sparkline", () => {
  it("无 aria-label 时是装饰图形;路径从第一个点开始", async () => {
    const { host } = await render(<Sparkline values={[1, 2, 3]} testId="s" />);
    const svg = svgByTestId(host, "s");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("role")).toBeNull();
    expect(svg.querySelector("[data-part='line']")?.getAttribute("d")).toMatch(/^M2,26C/);
  });

  it("reduced motion 不挂画线过渡", async () => {
    const { host } = await render(<Sparkline values={[1, 2, 3]} tone="success" testId="s" />);
    const line = svgByTestId(host, "s").querySelector("[data-part='line']");
    expect(line?.getAttribute("style")).toBeNull();
    expect(line?.getAttribute("stroke")).toBe("rgb(var(--evergreen))");
  });

  it("正常动效用 stroke-dashoffset 画出;area 用渐变填充", async () => {
    const { host } = await render(<Sparkline values={[3, 1, 2]} area testId="s" />, false);
    const svg = svgByTestId(host, "s");
    const line = svg.querySelector("[data-part='line']");
    expect(line?.getAttribute("pathLength")).toBe("1");
    expect(line?.getAttribute("style")).toContain("stroke-dasharray");
    const gradient = svg.querySelector("linearGradient");
    expect(svg.querySelector("[data-part='area']")?.getAttribute("fill")).toBe(`url(#${gradient?.id})`);
  });

  it("全部相等时画在中线;空数据不画线", () => {
    expect(sparklinePath([])).toBe("");
    expect(sparklinePath([{ x: 10, y: 14 }])).toBe("");
  });

  it("缺数据(NaN)保留 x 位置并断开折线与面积", () => {
    // 5 个点、宽 96:x 步长 23;下标 2 缺失,后半段从 x=71 起笔而不是被挤到 48。
    const { line, area } = sparklinePaths([1, 2, Number.NaN, 2, 1], 96, 28);
    const moves = line.match(/M[\d.]+,[\d.]+/g) ?? [];
    expect(moves).toEqual(["M2,26", "M71,2"]);
    expect(line).not.toContain("48,");
    expect(area.match(/Z/g)).toHaveLength(2);
  });

  it("孤立的单点画圆点,折线与面积跳过不足两点的段", () => {
    const { line, area, dots } = sparklinePaths([Number.NaN, 3, Number.NaN, 1, 2], 96, 28);
    expect(dots).toEqual([{ x: 25, y: 2 }]);
    expect(line.startsWith("M71,")).toBe(true);
    expect(area.match(/Z/g)).toHaveLength(1);
  });

  it("相等值渲染为水平线", async () => {
    const { host } = await render(<Sparkline values={[5, 5]} height={28} testId="s" />);
    expect(svgByTestId(host, "s").querySelector("[data-part='line']")?.getAttribute("d")).toBe("M2,14C32.67,14,63.33,14,94,14");
  });
});

describe("Sparkline · 入场作用域", () => {
  it("MotionEntryScope entry={false} 之下首帧就是画好的终态(dashoffset 0、面积不透明)", async () => {
    const { host } = await render(
      <MotionEntryScope entry={false}>
        <Sparkline values={[3, 1, 2]} area testId="s" />
      </MotionEntryScope>,
      false,
    );
    const svg = svgByTestId(host, "s");
    expect(svg.querySelector("[data-part='line']")?.getAttribute("style")).toMatch(/stroke-dashoffset: 0(;|$)/);
    expect(svg.querySelector("[data-part='area']")?.getAttribute("style") ?? "").not.toMatch(/opacity: 0(;|$)/);
  });
});
