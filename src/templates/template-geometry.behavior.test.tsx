// @vitest-environment happy-dom
/**
 * 用户风险:模板页的几何回归 —— 页头自带下外边距与模板 gap 叠成 36px、工作台主侧栏列缝与
 * 指标卡列缝不一、贴边表格把筛选条也拉到卡片边缘、详情页顶行高度不在控件尺寸档上。
 * 都不报错,只能靠结构钉住。
 */
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FilterBar } from "../primitives/filter-bar";
import { PageHeader } from "../primitives/page-header";
import { TabList, TabPanel } from "../primitives/tabs";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { AppShell } from "../shell/AppShell";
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

function classesOf(element: Element): string[] {
  return element.className.split(/\s+/);
}

const GUTTER = "gap-[var(--ui-gap-lg,16px)]";

describe("模板里的页头间距", () => {
  it("页头 → 第一块内容只有模板的 --ui-gap-lg 栈间距(页头不带下外边距)", async () => {
    const { host } = await render(
      <ListPageTemplate testId="list" header={<PageHeader title="客户" />}>
        <table />
      </ListPageTemplate>,
    );
    expect(classesOf(byTestId(host, "list"))).toContain(GUTTER);
    expect(classesOf(byTestId(host, "list"))).not.toContain("gap-4");
    const header = host.querySelector("header") as HTMLElement;
    expect(classesOf(header).some((name) => /^mb-|:mb-/.test(name))).toBe(false);
  });
});

describe("ListPageTemplate 指标行间距", () => {
  it("stats 是根节点直接子区域,与 notice 一样只靠模板栈间距隔开,不自带外边距", async () => {
    const { host } = await render(
      <ListPageTemplate testId="list" header="h" notice={<p>提示</p>} stats={<div>指标</div>}>
        <table />
      </ListPageTemplate>,
    );
    const root = byTestId(host, "list");
    for (const part of ["template-notice", "template-stats"]) {
      const region = root.querySelector(`[data-part='${part}']`) as HTMLElement;
      expect(region.parentElement).toBe(root);
      expect(classesOf(region).some((name) => /(^|:)(m[tby]?|p[tby]?)-/.test(name))).toBe(false);
    }
  });
});

describe("模板根节点 className", () => {
  it("列表 / 详情 / 工作台都把 className 追加到根节点,保留栈类", async () => {
    const { host } = await render(
      <>
        <ListPageTemplate testId="list" header="h" className="max-w-6xl">
          <div />
        </ListPageTemplate>
        <DetailPageTemplate testId="detail" header="h" className="max-w-5xl">
          <div />
        </DetailPageTemplate>
        <WorkbenchTemplate testId="wb" header="h" main="m" className="mx-auto" />
      </>,
    );
    expect(classesOf(byTestId(host, "list"))).toEqual(expect.arrayContaining(["flex", GUTTER, "max-w-6xl"]));
    expect(classesOf(byTestId(host, "detail"))).toEqual(expect.arrayContaining(["flex", GUTTER, "max-w-5xl"]));
    expect(classesOf(byTestId(host, "wb"))).toEqual(expect.arrayContaining(["flex", GUTTER, "mx-auto"]));
  });
});

describe("WorkbenchTemplate 卡片列缝", () => {
  it("主侧栏与指标行 → 主区都用 --ui-gap-lg(与 StatGrid / CardGrid 同一列缝)", async () => {
    const { host } = await render(<WorkbenchTemplate testId="wb" header="h" kpis="k" main="m" side="s" />);
    const columns = classesOf(partOf(host, "template-columns"));
    expect(columns).toContain(GUTTER);
    expect(columns).not.toContain("gap-4");
    const stack = partOf(host, "template-view");
    expect(classesOf(stack)).toContain(GUTTER);
  });
});

describe("ListPageTemplate surface.flush", () => {
  it("卡片贴边;desktop 表面不紧凑时筛选条补回卡片内边距(--ui-card-pad),紧凑(无卡片外观)时不补", async () => {
    const wide = await render(
      <CompactLayoutProvider compact={false}>
        <ListPageTemplate header="h" filters={<div>筛选</div>} surface={{ flush: true }}>
          <table />
        </ListPageTemplate>
      </CompactLayoutProvider>,
    );
    const surface = partOf(wide.host, "template-surface");
    expect(surface.getAttribute("data-flush")).toBe("true");
    expect(partOf(surface, "card").getAttribute("data-flush")).toBe("true");
    expect(classesOf(partOf(wide.host, "template-filters"))).toContain("px-[var(--ui-card-pad,16px)]");
    expect(partOf(wide.host, "template-filters").className).not.toMatch(/ws-md:px-/);
    await wide.unmount();
    view = null;

    const compact = await render(
      <CompactLayoutProvider compact>
        <ListPageTemplate header="h" filters={<div>筛选</div>} surface={{ flush: true }}>
          <table />
        </ListPageTemplate>
      </CompactLayoutProvider>,
    );
    expect(partOf(compact.host, "template-filters").className).not.toMatch(/(^|\s)px-/);
  });

  it("always 表面上筛选条始终补卡片内边距(紧凑也补);never 表面与默认不加内边距", async () => {
    const always = await render(
      <CompactLayoutProvider compact>
        <ListPageTemplate header="h" filters={<div>筛选</div>} framed="always" surface={{ flush: true }}>
          <table />
        </ListPageTemplate>
      </CompactLayoutProvider>,
    );
    expect(classesOf(partOf(always.host, "template-filters"))).toContain("px-[var(--ui-card-pad,16px)]");
    await always.unmount();
    view = null;

    const never = await render(
      <ListPageTemplate header="h" filters={<div>筛选</div>} framed="never" surface={{ flush: true }}>
        <table />
      </ListPageTemplate>,
    );
    expect(partOf(never.host, "template-filters").className).not.toMatch(/(^|\s)px-/);
    await never.unmount();
    view = null;

    const plain = await render(
      <ListPageTemplate header="h" filters={<div>筛选</div>}>
        <table />
      </ListPageTemplate>,
    );
    expect(partOf(plain.host, "template-filters").className).not.toMatch(/(^|\s)px-/);
    expect(partOf(plain.host, "template-surface").hasAttribute("data-flush")).toBe(false);
  });
});

describe("ListPageTemplate 筛选区纵向栈", () => {
  it("两个子项(Fragment 里的页签条 + 筛选条)直接落在 ui-stack 里,第二项拿到行距 --ui-gap-md", async () => {
    const { host } = await render(
      <CompactLayoutProvider compact={false}>
        <ListPageTemplate
          header="h"
          surface={{ flush: true }}
          filters={
            <>
              <div data-test-id="tabs">页签</div>
              <div data-test-id="bar">本人 / 全部</div>
            </>
          }
        >
          <table />
        </ListPageTemplate>
      </CompactLayoutProvider>,
    );
    const filters = partOf(host, "template-filters");
    expect(classesOf(filters)).toEqual(expect.arrayContaining(["min-w-0", "ui-stack", "empty:hidden", "px-[var(--ui-card-pad,16px)]"]));
    // Fragment 不留包裹层:两项是栈的直接子项,`.ui-stack > * + *` 才作用到第二项。
    expect(byTestId(host, "tabs").parentElement).toBe(filters);
    expect(byTestId(host, "bar").parentElement).toBe(filters);
    expect(byTestId(host, "bar").previousElementSibling).toBe(byTestId(host, "tabs"));
  });

  it("单个子项照旧:不加包裹层(ui-stack 只给第二项起上外边距,首项不受影响)", async () => {
    const { host } = await render(
      <ListPageTemplate header="h" filters={<div data-test-id="only">筛选</div>}>
        <table />
      </ListPageTemplate>,
    );
    const filters = partOf(host, "template-filters");
    expect(classesOf(filters)).toContain("ui-stack");
    expect(byTestId(host, "only").parentElement).toBe(filters);
    expect(filters.children).toHaveLength(1);
  });
});

describe("ListPageTemplate views(卡顶视图页签行)", () => {
  const PAD = "px-[var(--ui-card-pad,16px)]";
  const BLEED = "-mx-[var(--ui-card-pad,16px)]";
  const WIDE_PAD = "ws-md:px-[var(--ui-card-pad,16px)]";
  const WIDE_BLEED = "ws-md:-mx-[var(--ui-card-pad,16px)]";
  const TABS = [
    { key: "contracts", label: "合同" },
    { key: "lines", label: "明细" },
  ];
  const page = (props: { flush?: boolean; framed?: "always" | "desktop" | "never" }) => (
    <ListPageTemplate
      header="h"
      framed={props.framed}
      surface={{ flush: props.flush }}
      views={<TabList idBase="v" aria-label="视图" tabs={TABS} activeKey="contracts" onSelect={() => undefined} inset testId="views" />}
      filters={<div data-test-id="bar">筛选</div>}
    >
      <table />
    </ListPageTemplate>
  );

  it("在卡片里、筛选之上、不在筛选区的内边距里;普通卡片负外边距通栏,页签 inset 补回卡片内边距", async () => {
    const { host } = await render(<CompactLayoutProvider compact={false}>{page({})}</CompactLayoutProvider>);
    const views = partOf(host, "template-views");
    const card = partOf(host, "card");
    expect(views.parentElement).toBe(card);
    expect(views.nextElementSibling).toBe(partOf(host, "template-filters"));
    expect(classesOf(views)).toContain(BLEED);
    expect(classesOf(byTestId(host, "views"))).toContain(PAD);
  });

  it("贴边卡片不加外边距(本来就通栏),页签照样 inset;筛选区仍补内边距", async () => {
    const { host } = await render(<CompactLayoutProvider compact={false}>{page({ flush: true })}</CompactLayoutProvider>);
    expect(classesOf(partOf(host, "template-views"))).not.toContain(BLEED);
    expect(classesOf(byTestId(host, "views"))).toContain(PAD);
    expect(classesOf(partOf(host, "template-filters"))).toContain(PAD);
  });

  it("紧凑无卡片外观、framed=never:不出血、页签不缩进(与正文同宽)", async () => {
    for (const node of [<CompactLayoutProvider key="c" compact>{page({ flush: true })}</CompactLayoutProvider>, <CompactLayoutProvider key="n" compact={false}>{page({ framed: "never" })}</CompactLayoutProvider>]) {
      const mounted = await render(node);
      expect(classesOf(partOf(mounted.host, "template-views"))).not.toContain(BLEED);
      expect(classesOf(byTestId(mounted.host, "views"))).not.toContain(PAD);
      await mounted.unmount();
      view = null;
    }
  });

  it("framed=always 紧凑时仍是卡片:普通卡片照样通栏 + inset", async () => {
    const { host } = await render(<CompactLayoutProvider compact>{page({ framed: "always" })}</CompactLayoutProvider>);
    expect(classesOf(partOf(host, "template-views"))).toContain(BLEED);
    expect(classesOf(byTestId(host, "views"))).toContain(PAD);
  });

  it("紧凑与否未知(服务端 / 水合那一帧):出血与 inset 只从 ws-md 起,与筛选区、卡片外观同一条容器查询;筛选行先按桌面一行", () => {
    const serverHost = (node: ReactNode) => {
      const host = document.createElement("div");
      host.innerHTML = renderToString(node);
      return host;
    };
    const withBar = (flush: boolean) => (
      <ListPageTemplate
        header="h"
        surface={{ flush }}
        views={<TabList idBase="v" aria-label="视图" tabs={TABS} activeKey="contracts" onSelect={() => undefined} inset testId="views" />}
        filters={
          <FilterBar testId="fb" trailing={<span>列设置</span>}>
            <span key="a">a</span>
            <span key="b">b</span>
          </FilterBar>
        }
      >
        <table />
      </ListPageTemplate>
    );
    const flush = serverHost(withBar(true));
    expect(classesOf(partOf(flush, "template-views"))).not.toContain(BLEED);
    expect(classesOf(partOf(flush, "template-views"))).not.toContain(WIDE_BLEED);
    expect(classesOf(byTestId(flush, "views"))).toContain(WIDE_PAD);
    expect(classesOf(byTestId(flush, "views"))).not.toContain(PAD);
    expect(classesOf(partOf(flush, "template-filters"))).toContain(WIDE_PAD);
    expect(classesOf(partOf(flush, "template-filters"))).not.toContain(PAD);
    expect(flush.querySelector("[data-part='filter-disclosure']")).toBeNull();
    const framed = serverHost(withBar(false));
    expect(classesOf(partOf(framed, "template-views"))).toContain(WIDE_BLEED);
    expect(classesOf(byTestId(framed, "views"))).toContain(WIDE_PAD);
  });

  it("视图页签的 aria-controls 指向模板里的 TabPanel(列表本体包一层同 idBase / activeKey 的 TabPanel)", async () => {
    const { host } = await render(
      <CompactLayoutProvider compact={false}>
        <ListPageTemplate
          header="h"
          views={<TabList idBase="v" aria-label="视图" tabs={TABS} activeKey="lines" onSelect={() => undefined} inset testId="views" />}
        >
          <TabPanel idBase="v" activeKey="lines">
            <table />
          </TabPanel>
        </ListPageTemplate>
      </CompactLayoutProvider>,
    );
    const selected = byTestId(host, "views").querySelector("[role='tab'][aria-selected='true']")!;
    const controls = selected.getAttribute("aria-controls");
    expect(controls).toBeTruthy();
    const panel = host.querySelector(`[id='${controls}']`);
    expect(panel?.getAttribute("role")).toBe("tabpanel");
    expect(partOf(host, "template-body").contains(panel)).toBe(true);
    expect(panel?.getAttribute("aria-labelledby")).toBe(selected.id);
  });

  it("没给 views 不留区域", async () => {
    const { host } = await render(
      <ListPageTemplate header="h" filters={<div>筛选</div>}>
        <table />
      </ListPageTemplate>,
    );
    expect(host.querySelector("[data-part='template-views']")).toBeNull();
  });
});

describe("DetailPageTemplate 页头卡", () => {
  it("PageHeader 承载返回 / 标题 / 状态 / 关键事实 / 操作 / 页签:模板第一块就是页头,其后是主体", async () => {
    const { host } = await render(
      <DetailPageTemplate
        testId="detail"
        header={
          <PageHeader
            back={{ href: "/x", label: "返回订单列表" }}
            title="订单 A-1"
            status={<span>审批中</span>}
            facts={<dl><dt>金额</dt><dd>12,000</dd></dl>}
            actions={<button type="button">提交</button>}
            tabs={<div role="tablist">明细</div>}
          />
        }
      >
        <div />
      </DetailPageTemplate>,
    );
    const root = byTestId(host, "detail");
    const parts = Array.from(root.children).map((child) => child.getAttribute("data-part"));
    expect(parts).toEqual(["template-header", "template-columns"]);
    const header = partOf(host, "template-header");
    expect(header.querySelector("h1")?.textContent).toBe("订单 A-1");
    for (const part of ["page-header-status", "page-header-fact-list", "page-header-actions", "page-header-tabs"]) {
      expect(header.querySelector(`[data-part='${part}']`)).not.toBeNull();
    }
    expect(header.querySelector("a")?.getAttribute("aria-label")).toBe("返回订单列表");
  });

  it("空 header 不留包裹层", async () => {
    const { host } = await render(
      <DetailPageTemplate header={null}>
        <div />
      </DetailPageTemplate>,
    );
    expect(host.querySelector("[data-part='template-header']")).toBeNull();
  });

  it("AppShell → ShellContent → DetailPageTemplate(fill, width=full) → TabPanel 全高阅读几何链路(main 不锁 overflow-hidden,主体带 min-h-[20rem] 保底)", async () => {
    const { host } = await render(
      <AppShell
        testId="shell"
        brand={<span>Example Admin</span>}
        nav={{
          model: { groups: [] },
          openPanelId: null,
          onOpenPanel: () => undefined,
          onBack: () => undefined,
          pathKey: "/patents/1",
        }}
      >
        <DetailPageTemplate
          testId="detail"
          fill
          width="full"
          header={<PageHeader title="CN114000001A" tabs={<div role="tablist">原文</div>} />}
        >
          <TabPanel idBase="pat" activeKey="pdf">
            <div className="min-h-0 flex-1" data-test-id="pdf-fill" />
          </TabPanel>
        </DetailPageTemplate>
      </AppShell>,
    );
    const main = byTestId(host, "shell-main");
    const content = byTestId(host, "shell-content");
    const detail = byTestId(host, "detail");
    expect(classesOf(main)).toContain("overflow-y-auto");
    expect(main.className).not.toContain("overflow-hidden");
    expect(classesOf(content)).toEqual(
      expect.arrayContaining(["min-w-0", "flex-1", "has-[[data-shell-fill]]:flex", "has-[[data-shell-fill]]:min-h-0", "has-[[data-shell-fill]]:flex-col"]),
    );
    // 滚动容器在模板根(负外边距在它自己的盒子上),不在 ShellContent:外层滚动会裁掉 width="full" 的外扩。
    // ShellContent 只裁纵向(overflow-y: clip,横向仍 visible):子孙溢出不进 <main> 的滚动区,不会滚过页脚。
    expect(classesOf(content)).not.toContain("has-[[data-shell-fill]]:overflow-y-auto");
    expect(classesOf(content)).toContain("has-[[data-shell-fill]]:overflow-y-clip");
    expect(classesOf(content)).not.toContain("has-[[data-shell-fill]]:overflow-hidden");
    expect(classesOf(detail)).toContain("overflow-y-auto");
    expect(classesOf(content)).not.toContain("flex-col");
    expect(detail.getAttribute("data-shell-fill")).toBe("true");
    expect(detail.getAttribute("data-width")).toBe("full");
    expect(classesOf(detail)).toEqual(expect.arrayContaining(["flex-1", "min-h-0", "md:mx-[calc(var(--app-shell-main-px,0px)*-1)]"]));
    expect(classesOf(partOf(detail, "template-body"))).toEqual(expect.arrayContaining(["flex", "flex-col", "flex-1", "min-h-[20rem]"]));
  });

  it("非 fill 页面内嵌定高容器的 [data-fill](如 <PdfPreview fill>)时:<main> 保持可滚动,不触发 data-shell-fill 链路", async () => {
    const { host } = await render(
      <AppShell
        testId="shell"
        brand={<span>Example Admin</span>}
        nav={{
          model: { groups: [] },
          openPanelId: null,
          onOpenPanel: () => undefined,
          onBack: () => undefined,
          pathKey: "/patents/1",
        }}
      >
        <DetailPageTemplate testId="detail" header={<PageHeader title="CN114000001A" />}>
          <div className="flex h-[32rem] flex-col">
            <div data-part="pdf-preview" data-fill="" data-test-id="embedded-pdf" />
          </div>
          <p>页脚下方长内容</p>
        </DetailPageTemplate>
      </AppShell>,
    );
    const main = byTestId(host, "shell-main");
    const detail = byTestId(host, "detail");
    expect(detail.hasAttribute("data-shell-fill")).toBe(false);
    expect(main.querySelector("[data-shell-fill]")).toBeNull();
    expect(classesOf(main)).toContain("overflow-y-auto");
    expect(main.className).not.toContain("overflow-hidden");
  });
});
