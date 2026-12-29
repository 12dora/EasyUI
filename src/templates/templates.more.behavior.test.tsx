// @vitest-environment happy-dom
/**
 * templates.behavior.test.tsx 的续篇:入场动效与工作台视图切换。
 * 用户风险:模板一旦排错区域顺序、空插槽留下空包裹层(多出一截 gap)、手机上仍套卡片、
 * 侧栏在窄屏不下沉、切换视图时整块重挂载 —— 这些都不报错,只能靠结构钉住。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PageHeader } from "../primitives/page-header";
import { Section } from "../primitives/section";
import { StatCard } from "../primitives/stat-card";
import { StatGrid } from "../primitives/stat-grid";
import { DetailPageTemplate } from "./detail-page-template";
import { FormPageTemplate } from "./form-page-template";
import { ListPageTemplate } from "./list-page-template";
import { SettingsPageTemplate } from "./settings-page-template";
import { DENSITY_SCALE } from "../tokens";
import { WORKBENCH_SKELETON_KPI_HEIGHT } from "./workbench-skeleton";
import { WorkbenchTemplate } from "./workbench-template";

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

function hasPart(host: ParentNode, part: string): boolean {
  return host.querySelector(`[data-part='${part}']`) !== null;
}

describe("模板入场动效", () => {
  const enterParts = (host: ParentNode) => Array.from(host.querySelectorAll(".easy-motion-enter")).map((node) => node.getAttribute("data-part"));
  const workbench = (kpis: string, motion?: "none") => <WorkbenchTemplate testId="wb" header="工作台" notice="同步失败" kpis={kpis} main={<div>主区</div>} motion={motion} />;

  it("首次挂载按区域错峰入场;重渲染(刷新数据)保持同一类名不重放,不打断", async () => {
    const { host, rerender } = await render(workbench("12"));
    expect(enterParts(host)).toEqual(["template-notice", "template-kpis", "template-columns", "template-stagger-item"]);
    expect(partOf(host, "template-notice").style.getPropertyValue("--easy-motion-delay")).toBe("0ms");
    expect(partOf(host, "template-kpis").style.getPropertyValue("--easy-motion-delay")).not.toBe("0ms");
    const notice = partOf(host, "template-notice");
    await rerender(workbench("13"));
    expect(partOf(host, "template-notice")).toBe(notice);
    expect(enterParts(host)).toEqual(["template-notice", "template-kpis", "template-columns", "template-stagger-item"]);
  });

  it("页头区域在每种模板里都没有入场类与延迟,页头本身也没有入场类(首屏与路由切换都立即显示)", async () => {
    const header = <PageHeader title="标题" />;
    const templates = [
      <ListPageTemplate key="list" header={header} notice="n"><table /></ListPageTemplate>,
      <DetailPageTemplate key="detail" header={header}>主体</DetailPageTemplate>,
      <FormPageTemplate key="form" header={header} notice="n">表单</FormPageTemplate>,
      <SettingsPageTemplate key="settings" header={header}>分组</SettingsPageTemplate>,
      <WorkbenchTemplate key="workbench" header={header} notice="n" kpis="12" main={<div>主区</div>} />,
    ];
    for (const template of templates) {
      const mounted = await mount(template);
      const region = partOf(mounted.host, "template-header");
      expect(region.querySelector("header")).not.toBeNull();
      expect(region.classList.contains("easy-motion-enter")).toBe(false);
      expect(region.style.getPropertyValue("--easy-motion-delay")).toBe("");
      expect(region.querySelector("header")?.className).not.toMatch(/enter/);
      await mounted.unmount();
    }
  });

  it("页头槽里自带入场的组件(Section)不播入场:页头区域不入场后也不能让它们各播各的", async () => {
    const { host } = await render(
      <DetailPageTemplate header={<Section title="基本信息">内容</Section>}>
        <Section title="明细">内容</Section>
      </DetailPageTemplate>,
    );
    const sections = Array.from(host.querySelectorAll("section[data-part='section']"));
    expect(sections).toHaveLength(2);
    expect(partOf(host, "template-header").querySelector("section")?.classList.contains("easy-motion-enter")).toBe(false);
  });

  it("列表模板区域序号:提示 0 / 指标 1 / 表面 2 / 页脚 3(无页头占位),延迟按步长递增", async () => {
    const { host } = await render(
      <ListPageTemplate header="客户" notice="提示" stats="指标" footer="共 3 条">
        <table />
      </ListPageTemplate>,
    );
    const delays = ["template-notice", "template-stats", "template-surface", "template-footer"].map((part) => delayOf(partOf(host, part)));
    expect(delays[0]).toBe("0ms");
    expect(delays.map((delay) => Number.parseInt(delay, 10))).toEqual([0, 40, 80, 120]);
  });

  it("motion=none 时不带任何入场类", async () => expect(enterParts((await render(workbench("12", "none"))).host)).toEqual([]));
  it("首次渲染之后才出现的区域不播入场", async () => {
    const list = (stale: boolean, notice?: string) => <ListPageTemplate header="客户" notice={notice} stale={stale}><table /></ListPageTemplate>;
    const { host, rerender } = await render(list(false));
    await rerender(list(true, "加载失败"));
    expect(partOf(host, "template-notice").classList.contains("easy-motion-enter")).toBe(false);
  });

  it("入场播完即摘掉类名,之后显示 / 隐藏不再重放", async () => {
    const { host } = await render(workbench("12"));
    const notice = partOf(host, "template-notice");
    await act(async () => notice.dispatchEvent(new Event("animationend", { bubbles: true })));
    expect(notice.classList.contains("easy-motion-enter")).toBe(false);
    expect(notice.style.getPropertyValue("--easy-motion-delay")).toBe("");
    expect(partOf(host, "template-kpis").classList.contains("easy-motion-enter")).toBe(true);
  });

  const delayOf = (node: Element) => (node as HTMLElement).style.getPropertyValue("--easy-motion-delay");
  const items = (host: ParentNode, part: string) => Array.from(partOf(host, part).querySelectorAll(":scope > [data-part='template-stagger-item']"));

  it("staggerChildren 缺省:主区 / 侧区直接子节点各自从 0 起错峰", async () => {
    const { host } = await render(<WorkbenchTemplate header="工作台" main={[<div key="a">A</div>, null, <div key="b">B</div>]} side={<div>侧</div>} />);
    const main = items(host, "template-main");
    expect(main).toHaveLength(2);
    expect(main.every((node) => node.classList.contains("easy-motion-enter") && node.classList.contains("min-w-0"))).toBe(true);
    expect(delayOf(main[0])).toBe("0ms");
    expect(delayOf(main[1])).not.toBe("0ms");
    expect(delayOf(items(host, "template-side")[0])).toBe("0ms");
  });

  it("staggerChildren={false}:不包层", async () => {
    const { host } = await render(<WorkbenchTemplate header="工作台" staggerChildren={false} main={[<div key="a">A</div>, <div key="b">B</div>]} />);
    expect(hasPart(host, "template-stagger-item")).toBe(false);
    expect(partOf(host, "template-main").children).toHaveLength(2);
  });

  it("motion=none 时包层但不带入场类", async () => {
    const { host } = await render(<WorkbenchTemplate header="工作台" motion="none" main={[<div key="a">A</div>, <div key="b">B</div>]} />);
    expect(items(host, "template-main").some((node) => node.classList.contains("easy-motion-enter"))).toBe(false);
  });

  it("侧区异步出现:新子卡不播入场,主区子卡不重放", async () => {
    const main = [<div key="a">A</div>, <div key="b">B</div>];
    const { host, rerender } = await render(<WorkbenchTemplate header="工作台" main={main} />);
    const first = items(host, "template-main")[0];
    await rerender(<WorkbenchTemplate header="工作台" main={main} side={<div>侧</div>} />);
    expect(items(host, "template-main")[0]).toBe(first);
    expect(items(host, "template-side")[0].classList.contains("easy-motion-enter")).toBe(false);
  });

});

describe("WorkbenchTemplate 视图切换", () => {
  const stagger = (host: ParentNode) => Array.from(host.querySelectorAll("[data-part='template-stagger-item']"));
  const animated = (node: Element | null) => node?.classList.contains("easy-motion-enter") ?? false;
  const wb = (props: { view?: string; loading?: boolean; error?: ReactNode; stale?: boolean; main?: ReactNode }) => (
    <WorkbenchTemplate
      testId="wb"
      header={<input data-test-id="head-probe" />}
      kpis="指标"
      main={props.main ?? [<div key="a">A</div>, <div key="b">B</div>]}
      view={props.view}
      loading={props.loading}
      error={props.error}
      stale={props.stale}
      motion={{ duration: 0.01 }}
    />
  );
  const settleSwap = () => act(async () => new Promise((resolve) => setTimeout(resolve, 400)));

  it("加载中:页头照常显示,主体是缺省骨架;数据落地时卡片首次错峰入场", async () => {
    const { host, rerender } = await render(wb({ loading: true }));
    expect(byTestId(host, "wb-skeleton").getAttribute("aria-busy")).toBe("true");
    expect(hasPart(host, "template-view")).toBe(false);
    const head = byTestId(host, "head-probe");
    await rerender(wb({ loading: false }));
    await settleSwap();
    expect(byTestId(host, "head-probe")).toBe(head);
    expect(stagger(host).every(animated)).toBe(true);
    expect(animated(partOf(host, "template-kpis"))).toBe(true);
  });

  it("换 view:主体换一份并整体淡入一次,卡片不再错峰,页头不重挂载也不淡出", async () => {
    const { host, rerender } = await render(wb({ view: "a" }));
    const header = partOf(host, "template-header");
    const firstView = partOf(host, "template-view");
    await rerender(wb({ view: "b", main: [<div key="c">C</div>] }));
    const next = partOf(host, "template-view");
    expect(next).not.toBe(firstView);
    expect(next.getAttribute("data-view")).toBe("b");
    expect(next.classList.contains("easy-motion-fade")).toBe(true);
    expect(stagger(host).some(animated)).toBe(false);
    expect(animated(partOf(host, "template-kpis"))).toBe(false);
    expect(partOf(host, "template-header")).toBe(header);
    expect(header.classList.contains("easy-motion-enter")).toBe(false);
    await act(async () => next.dispatchEvent(new Event("animationend", { bubbles: true })));
    expect(next.classList.contains("easy-motion-fade")).toBe(false);
  });

  it("stale 期间保留上一视图(KeepPreviousFrame),包裹层不随 stale 重挂载", async () => {
    const { host, rerender } = await render(wb({ view: "a" }));
    const frame = byTestId(host, "wb-stale");
    await rerender(wb({ view: "a", stale: true }));
    expect(byTestId(host, "wb-stale")).toBe(frame);
    expect(frame.getAttribute("data-stale")).toBe("true");
    expect(frame.contains(partOf(host, "template-view"))).toBe(true);
  });

  it("error 替代主体,与加载 / 数据同一淡入淡出;重试成功后不再首次错峰", async () => {
    const { host, rerender } = await render(wb({ view: "a" }));
    await rerender(wb({ view: "a", error: <p data-test-id="failed">加载失败</p> }));
    await settleSwap();
    expect(byTestId(host, "failed").textContent).toBe("加载失败");
    expect(byTestId(host, "wb-body").getAttribute("data-async-state")).toBe("error");
    await rerender(wb({ view: "a" }));
    await settleSwap();
    expect(stagger(host).some(animated)).toBe(false);
    expect(partOf(host, "template-view").classList.contains("easy-motion-fade")).toBe(true);
  });

  it("skeleton 插槽替换缺省骨架", async () => {
    const { host } = await render(<WorkbenchTemplate header="工作台" main="m" loading skeleton={<p data-test-id="own-skeleton" />} />);
    expect(byTestId(host, "own-skeleton")).toBeTruthy();
    expect(hasPart(host, "template-skeleton")).toBe(false);
  });

  it("缺省骨架给读屏「正在加载」(目录,可换语言 / 覆盖);skeleton={null} 关闭缺省骨架", async () => {
    const first = await render(<WorkbenchTemplate header="工作台" main="m" loading testId="wb" />);
    expect(byTestId(first.host, "wb-skeleton").querySelector(".sr-only")?.textContent).toBe("正在加载");
    await first.rerender(<WorkbenchTemplate header="工作台" main="m" loading locale="en" testId="wb" />);
    expect(byTestId(first.host, "wb-skeleton").querySelector(".sr-only")?.textContent).toBe("Loading");
    await first.rerender(<WorkbenchTemplate header="工作台" main="m" loading labels={{ loading: "看板加载中" }} testId="wb" />);
    expect(byTestId(first.host, "wb-skeleton").querySelector(".sr-only")?.textContent).toBe("看板加载中");
    await first.rerender(<WorkbenchTemplate header="工作台" main="m" loading skeleton={null} testId="wb" />);
    expect(hasPart(first.host, "template-skeleton")).toBe(false);
    expect(hasPart(first.host, "template-view")).toBe(false);
  });

  it("换 view:kpis 里的 StatGrid 跟随模板入场作用域,不重放错峰;首次数据落地时照常错峰", async () => {
    const grid = (
      <StatGrid testId="grid">
        <StatCard label="待办" value={3} />
        <StatCard label="逾期" value={1} />
      </StatGrid>
    );
    const gridItems = (host: ParentNode) => Array.from(host.querySelectorAll("[data-part='stat-grid-item']"));
    const { host, rerender } = await render(<WorkbenchTemplate header="工作台" kpis={grid} main="m" view="a" />);
    expect(gridItems(host).every(animated)).toBe(true);
    await rerender(<WorkbenchTemplate header="工作台" kpis={grid} main="m" view="b" />);
    expect(gridItems(host)).toHaveLength(2);
    expect(gridItems(host).some(animated)).toBe(false);
  });

  it("notice 与主体在同一个 stale 框里一起变淡;加载 / 失败时不认 stale", async () => {
    const notice = <p data-test-id="notice">数据延迟</p>;
    const { host, rerender } = await render(<WorkbenchTemplate testId="wb" header="工作台" notice={notice} main="m" view="a" stale />);
    const frame = byTestId(host, "wb-stale");
    expect(frame.getAttribute("data-stale")).toBe("true");
    expect(frame.contains(byTestId(host, "notice"))).toBe(true);
    expect(frame.contains(partOf(host, "template-view"))).toBe(true);
    await rerender(<WorkbenchTemplate testId="wb" header="工作台" notice={notice} main="m" view="a" stale loading />);
    expect(byTestId(host, "wb-stale")).toBe(frame);
    expect(frame.hasAttribute("data-stale")).toBe(false);
  });

  it("缺省骨架的指标块与带页脚的 StatCard 同高", async () => {
    const { host } = await render(<WorkbenchTemplate header="工作台" main="m" loading testId="wb" />);
    const kpiRow = byTestId(host, "wb-skeleton").children[1];
    const heights = Array.from(kpiRow?.children ?? []).map((block) => (block as HTMLElement).style.height);
    // 四块都引用指标行上的同一个自定义属性,公式只写一处。
    expect(heights).toEqual(Array.from({ length: 4 }, () => "var(--easy-workbench-kpi-skeleton-h)"));
    expect((kpiRow as HTMLElement).style.getPropertyValue("--easy-workbench-kpi-skeleton-h")).toBe(WORKBENCH_SKELETON_KPI_HEIGHT);
    // 随「行距」:上下内边距 2 × --ui-card-pad + 两道槽间距 2 × --ui-gap-sm + 固定 90px(标题行 28 + 数值层 32 + 页脚带 28 + 边框 2)。
    expect(WORKBENCH_SKELETON_KPI_HEIGHT).toBe("calc(2 * var(--ui-card-pad, 8px) + 2 * var(--ui-gap-sm, 4px) + 90px)");
    expect(28 + 32 + 28 + 2).toBe(90);
    // 三档:紧凑 114 / 适中 122 / 宽松 138px(宽松 = 0.49 的固定值)。
    const height = (tier: "compact" | "cozy" | "comfortable") => 2 * DENSITY_SCALE[tier].cardPad + 2 * DENSITY_SCALE[tier].gapSm + 90;
    expect([height("compact"), height("cozy"), height("comfortable")]).toEqual([114, 122, 138]);
  });
});
