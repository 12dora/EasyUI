// @vitest-environment happy-dom
/**
 * 用户风险:模板一旦排错区域顺序、空插槽留下空包裹层(多出一截 gap)、手机上仍套卡片、
 * 侧栏在窄屏不下沉、切换视图时整块重挂载 —— 这些都不报错,只能靠结构钉住。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DetailPageTemplate } from "./detail-page-template";
import { ListPageTemplate } from "./list-page-template";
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

function classesOf(element: Element): string[] {
  return element.className.split(/\s+/);
}

/** 按文档顺序列出模板区域(只取 template-* 区域)。 */
function regionOrder(root: Element): string[] {
  return Array.from(root.querySelectorAll("[data-part^='template-']")).map((node) => node.getAttribute("data-part") ?? "");
}

describe("ListPageTemplate", () => {
  it("按 页头 → 提示 → 指标行 → 筛选 → 列表 → 页脚 排列,根节点标记模板类型", async () => {
    const { host } = await render(
      <ListPageTemplate testId="list" header={<h1>客户</h1>} notice={<p>加载失败</p>} stats={<div>指标</div>} filters={<div>筛选</div>} footer={<div>共 120 条</div>}>
        <table />
      </ListPageTemplate>,
    );
    const root = byTestId(host, "list");
    expect(root.getAttribute("data-template")).toBe("list");
    expect(classesOf(root)).toEqual(expect.arrayContaining(["flex", "flex-col", "gap-[var(--ui-gap-lg,16px)]"]));
    expect(regionOrder(root)).toEqual(["template-header", "template-notice", "template-stats", "template-surface", "template-filters", "template-body", "template-footer"]);
  });

  it("可选区域未传时不渲染空包裹层", async () => {
    const { host } = await render(
      <ListPageTemplate testId="list" header={<h1>客户</h1>}>
        <table />
      </ListPageTemplate>,
    );
    for (const part of ["template-notice", "template-stats", "template-filters", "template-footer"]) expect(hasPart(host, part)).toBe(false);
    expect(partOf(host, "template-body").querySelector("table")).not.toBeNull();
  });

  it("filters 的子组件什么都不渲染时:包裹层没有子节点、带 empty:hidden,表面里不留空行与 gap", async () => {
    function NoFilters() {
      return null;
    }
    const { host } = await render(
      <ListPageTemplate testId="list" header={<h1>客户</h1>} filters={<NoFilters />}>
        <table />
      </ListPageTemplate>,
    );
    const filters = partOf(host, "template-filters");
    expect(filters.childNodes).toHaveLength(0);
    expect(filters.matches(":empty")).toBe(true);
    expect(classesOf(filters)).toContain("empty:hidden");
    expect(partOf(host, "template-body").querySelector("table")).not.toBeNull();
  });

  it("默认 desktop:使用 Card phoneSurface=plain(手机铺在页面底色上,ws-md 起为卡片)", async () => {
    const { host } = await render(
      <ListPageTemplate header="客户">
        <table />
      </ListPageTemplate>,
    );
    const surface = partOf(host, "template-surface");
    expect(surface.getAttribute("data-framed")).toBe("desktop");
    const card = partOf(surface, "card");
    expect(card.getAttribute("data-phone-surface")).toBe("plain");
    expect(hasPart(card, "template-body")).toBe(true);
  });

  it("always 使用 Card 表面;never 不带任何表面样式", async () => {
    const view1 = await render(
      <ListPageTemplate header="客户" framed="always">
        <table />
      </ListPageTemplate>,
    );
    const card = partOf(partOf(view1.host, "template-surface"), "card");
    expect(card.getAttribute("data-phone-surface")).toBe("card");
    expect(hasPart(card, "template-body")).toBe(true);
    await view1.rerender(
      <ListPageTemplate header="客户" framed="never">
        <table />
      </ListPageTemplate>,
    );
    const surface = partOf(view1.host, "template-surface");
    expect(surface.getAttribute("data-framed")).toBe("never");
    expect(surface.className).not.toMatch(/border|shadow|bg-paper/);
    expect(hasPart(surface, "card")).toBe(false);
  });

  it("列表始终包在 KeepPreviousFrame 内,stale 在 未传 / true / false 间切换都不重挂载", async () => {
    const list = (stale?: boolean) => (
      <ListPageTemplate testId="list" header="客户" stale={stale}>
        <input data-test-id="probe" />
      </ListPageTemplate>
    );
    const { host, rerender } = await render(list());
    const frame = byTestId(host, "list-stale");
    expect(partOf(host, "template-body").contains(frame)).toBe(true);
    const probe = byTestId(host, "probe");
    await rerender(list(true));
    expect(byTestId(host, "list-stale")).toBe(frame);
    expect(frame.getAttribute("data-stale")).toBe("true");
    expect(byTestId(host, "probe")).toBe(probe);
    await rerender(list(false));
    expect(byTestId(host, "probe")).toBe(probe);
  });

  it("未传 stale 时框架存在但不带 stale 标记", async () => {
    const { host } = await render(
      <ListPageTemplate testId="list" header="客户">
        <table />
      </ListPageTemplate>,
    );
    const frame = byTestId(host, "list-stale");
    expect(frame.hasAttribute("data-stale")).toBe(false);
    expect(frame.hasAttribute("aria-busy")).toBe(false);
  });
});

describe("DetailPageTemplate", () => {
  it("页头 → 主体两个区域;不再有顶行 / 摘要 / 页签区", async () => {
    const { host } = await render(
      <DetailPageTemplate testId="detail" header={<header>页头</header>}>
        <p>概览</p>
      </DetailPageTemplate>,
    );
    const root = byTestId(host, "detail");
    expect(root.getAttribute("data-template")).toBe("detail");
    expect(regionOrder(root)).toEqual(["template-header", "template-columns", "template-body"]);
    for (const part of ["template-back-row", "template-summary", "template-tabs", "template-meta"]) expect(hasPart(host, part)).toBe(false);
  });

  it("没有侧栏时不渲染侧栏与网格", async () => {
    const { host } = await render(
      <DetailPageTemplate header="页头">
        <p>概览</p>
      </DetailPageTemplate>,
    );
    expect(hasPart(host, "template-side")).toBe(false);
    expect(classesOf(partOf(host, "template-columns"))).not.toContain("grid");
  });

  it("有侧栏时 ws-lg 起两栏(默认 20rem),侧栏在主体之后", async () => {
    const { host } = await render(
      <DetailPageTemplate header="页头" side={<div>负责人</div>}>
        <p>概览</p>
      </DetailPageTemplate>,
    );
    const columns = partOf(host, "template-columns");
    expect(classesOf(columns)).toEqual(expect.arrayContaining(["grid", "grid-cols-1", "gap-[var(--ui-gap-lg,16px)]", "ws-lg:grid-cols-[minmax(0,1fr)_20rem]"]));
    const body = partOf(columns, "template-body");
    const side = partOf(columns, "template-side");
    expect(side.tagName).toBe("ASIDE");
    expect(Array.from(columns.children)).toEqual([body, side]);
  });

  it("侧栏异步出现 / 消失时主体不重挂载,其中的输入保留", async () => {
    const detail = (side?: ReactNode) => (
      <DetailPageTemplate header="页头" side={side}>
        <input data-test-id="probe" />
      </DetailPageTemplate>
    );
    const { host, rerender } = await render(detail());
    const body = partOf(host, "template-body");
    const probe = byTestId(host, "probe") as HTMLInputElement;
    probe.value = "草稿";
    await rerender(detail(<div>负责人</div>));
    expect(partOf(host, "template-body")).toBe(body);
    expect(byTestId(host, "probe")).toBe(probe);
    expect(probe.value).toBe("草稿");
    expect(classesOf(partOf(host, "template-columns"))).toContain("grid");
    await rerender(detail());
    expect(byTestId(host, "probe")).toBe(probe);
  });

  const emptySides: Array<[string, ReactNode]> = [
    ["空数组", []],
    ["全是空节点的数组", [null, false, undefined, ""]],
  ];
  it.each(emptySides)("side 为%s时不渲染侧栏与网格", async (_label, side) => {
    const { host } = await render(
      <DetailPageTemplate header="页头" side={side}>
        <p>概览</p>
      </DetailPageTemplate>,
    );
    expect(hasPart(host, "template-side")).toBe(false);
    expect(classesOf(partOf(host, "template-columns"))).not.toContain("grid");
  });

  it("sideWidth=sm 使用 16rem 侧栏", async () => {
    const { host } = await render(
      <DetailPageTemplate header="页头" side="侧栏" sideWidth="sm">
        <p>概览</p>
      </DetailPageTemplate>,
    );
    expect(classesOf(partOf(host, "template-columns"))).toContain("ws-lg:grid-cols-[minmax(0,1fr)_16rem]");
  });

  it("stale 包裹主体", async () => {
    const { host } = await render(
      <DetailPageTemplate testId="detail" header="页头" stale>
        <p>概览</p>
      </DetailPageTemplate>,
    );
    expect(partOf(host, "template-body").contains(byTestId(host, "detail-stale"))).toBe(true);
  });

  it("正文是纵向栈:多张卡片之间自带列缝(与工作台同一个 gap 类),不靠宿主包 ui-stack-lg", async () => {
    const { host } = await render(
      <DetailPageTemplate testId="detail" header="页头">
        <div data-part="card">一</div>
        <div data-part="card">二</div>
      </DetailPageTemplate>,
    );
    const frame = byTestId(host, "detail-stale");
    expect(classesOf(frame)).toEqual(expect.arrayContaining(["flex", "flex-col", "min-w-0", "gap-[var(--ui-gap-lg,16px)]"]));
    expect(Array.from(frame.children).map((el) => el.textContent)).toEqual(["一", "二"]);
  });

  it("侧栏同样是纵向栈:侧栏里多张卡片不粘连", async () => {
    const { host } = await render(
      <DetailPageTemplate header="页头" side={<><div>负责人</div><div>时间线</div></>}>
        <p>概览</p>
      </DetailPageTemplate>,
    );
    expect(classesOf(partOf(host, "template-side"))).toEqual(expect.arrayContaining(["flex", "flex-col", "gap-[var(--ui-gap-lg,16px)]"]));
  });
});

describe("DetailPageTemplate 全高与宽幅", () => {
  it("fill=true:模板根标 data-shell-fill=true,两栏层、主体(min-h-[20rem] 保底)与 StaleSlot 全链路弹性伸展,直接 TabPanel 子节点撑成纵向弹性容器", async () => {
    const { host } = await render(
      <DetailPageTemplate testId="detail" header="页头" fill>
        <div role="tabpanel" data-test-id="panel">
          <div className="min-h-0 flex-1" data-test-id="pdf" />
        </div>
      </DetailPageTemplate>,
    );
    const root = byTestId(host, "detail");
    expect(root.getAttribute("data-shell-fill")).toBe("true");
    expect(classesOf(root)).toEqual(expect.arrayContaining(["flex", "flex-col", "flex-1", "min-h-0"]));
    expect(classesOf(partOf(host, "template-header"))).toContain("shrink-0");
    expect(classesOf(partOf(host, "template-columns"))).toEqual(expect.arrayContaining(["flex", "flex-col", "flex-1", "min-h-0"]));
    expect(classesOf(partOf(host, "template-body"))).toEqual(expect.arrayContaining(["flex", "flex-col", "flex-1", "min-h-[20rem]"]));
    const frame = byTestId(host, "detail-stale");
    expect(classesOf(frame)).toEqual(
      expect.arrayContaining([
        "flex",
        "flex-col",
        "flex-1",
        "min-h-0",
        "[&>[role=tabpanel]]:flex",
        "[&>[role=tabpanel]]:min-h-0",
        "[&>[role=tabpanel]]:flex-1",
        "[&>[role=tabpanel]]:flex-col",
      ]),
    );
  });

  it("width='full':根节点带 data-width=full,仅自 md 起抵消工作区横向留白并保留 16px 安全边,手机端保持不变", async () => {
    const { host } = await render(
      <DetailPageTemplate testId="detail" header="页头" width="full">
        <p>正文</p>
      </DetailPageTemplate>,
    );
    const root = byTestId(host, "detail");
    expect(root.getAttribute("data-width")).toBe("full");
    expect(classesOf(root)).toEqual(
      expect.arrayContaining([
        "md:mx-[calc(var(--app-shell-main-px,0px)*-1)]",
        "md:px-[min(var(--app-shell-main-px,0px),16px)]",
      ]),
    );
    expect(classesOf(root)).not.toContain("mx-[calc(var(--app-shell-main-px,0px)*-1)]");
    expect(classesOf(root)).not.toContain("px-[min(var(--app-shell-main-px,0px),12px)]");
  });
});

describe("WorkbenchTemplate", () => {
  it("页头 → 提示 → 指标 → 主区 / 侧区,ws-lg 起 2:1", async () => {
    const { host } = await render(
      <WorkbenchTemplate testId="wb" header="工作台" notice="同步中" kpis={<div>指标</div>} main={<div>待办</div>} side={<div>动态</div>} />,
    );
    const root = byTestId(host, "wb");
    expect(root.getAttribute("data-template")).toBe("workbench");
    expect(regionOrder(root)).toEqual([
      "template-header",
      "template-notice",
      "template-body",
      "template-view",
      "template-kpis",
      "template-columns",
      "template-main",
      "template-stagger-item",
      "template-side",
      "template-stagger-item",
    ]);
    expect(classesOf(partOf(host, "template-columns"))).toEqual(expect.arrayContaining(["grid-cols-1", "ws-lg:grid-cols-3"]));
    expect(classesOf(partOf(host, "template-main"))).toContain("ws-lg:col-span-2");
  });

  it("无侧区、无指标、无提示时不渲染对应区域与两栏网格", async () => {
    const { host } = await render(<WorkbenchTemplate header="工作台" main={<div>待办</div>} />);
    for (const part of ["template-notice", "template-kpis", "template-side"]) expect(hasPart(host, part)).toBe(false);
    expect(classesOf(partOf(host, "template-columns"))).not.toContain("grid");
    expect(classesOf(partOf(host, "template-main"))).not.toContain("ws-lg:col-span-2");
  });

  it("侧区异步出现时主区不重挂载,其中的输入保留", async () => {
    const main = <input data-test-id="probe" />;
    const { host, rerender } = await render(<WorkbenchTemplate header="工作台" main={main} />);
    const mainNode = partOf(host, "template-main");
    const probe = byTestId(host, "probe") as HTMLInputElement;
    probe.value = "备注";
    await rerender(<WorkbenchTemplate header="工作台" main={main} side={<div>动态</div>} />);
    expect(partOf(host, "template-main")).toBe(mainNode);
    expect(byTestId(host, "probe")).toBe(probe);
    expect(probe.value).toBe("备注");
    expect(classesOf(mainNode)).toContain("ws-lg:col-span-2");
  });

  it("侧区为空数组时不渲染侧区", async () => {
    const { host } = await render(<WorkbenchTemplate header="工作台" main="待办" side={[]} />);
    expect(hasPart(host, "template-side")).toBe(false);
  });

  it("stale 只包页头以下,页头不在 KeepPreviousFrame 内", async () => {
    const { host } = await render(<WorkbenchTemplate testId="wb" header="工作台" kpis="指标" main="待办" stale={false} />);
    const frame = byTestId(host, "wb-stale");
    expect(frame.contains(partOf(host, "template-kpis"))).toBe(true);
    expect(frame.contains(partOf(host, "template-header"))).toBe(false);
  });
});
