// @vitest-environment happy-dom
/**
 * 用户风险:列表页只有 `trailing`(币种 / 显示方式 / 列设置)的 FilterBar 要并进视图页签行右端,而不是占一整行空白;
 * 宿主往往再包一层组件(如自定义的筛选条包装组件),所以必须经 context 而不是检查元素树;没有页签行时回退为单独一行;
 * 只有筛选区里的 FilterBar 能上提(正文区 / 浮层里的不能)。窄宽换行只能用类名钉住(happy-dom 不排版)。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FilterBar, type FilterBarProps } from "../primitives/filter-bar";
import { LayerBoundary } from "../primitives/layer-boundary";
import { TabList } from "../primitives/tabs";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ListPageTemplate } from "./list-page-template";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const PAD = "px-[var(--ui-card-pad,16px)]";
const TABS = [
  { key: "contracts", label: "合同" },
  { key: "lines", label: "明细" },
];
const TOGGLE = <button type="button" data-test-id="currency">人民币 / 原币</button>;
const VIEWS = <TabList idBase="v" aria-label="视图" tabs={TABS} activeKey="contracts" onSelect={() => undefined} inset testId="views" />;
/** 视图行不是 TabList(如 SegmentedToggle 类控件)。 */
const PLAIN_VIEWS = <div data-test-id="plain-views" role="group">我的 / 团队</div>;

/** 宿主封装:内部才渲染 FilterBar(元素树里看不到 FilterBar)。 */
function ListFilterBar(props: FilterBarProps) {
  return <FilterBar {...props} />;
}

async function render(node: ReactNode): Promise<HTMLElement> {
  view = await mount(<CompactLayoutProvider compact={false}>{node}</CompactLayoutProvider>);
  return view.host;
}

function part(host: ParentNode, name: string): HTMLElement {
  const element = host.querySelector(`[data-part='${name}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-part='${name}']`);
  return element;
}

function tokens(element: Element): string[] {
  return element.className.split(/\s+/);
}

describe("ListPageTemplate 视图页签行尾槽", () => {
  it("视图是 TabList:它自己当槽(同一外框、同一份内边距),不另渲染兜底槽", async () => {
    const host = await render(
      <ListPageTemplate header="h" views={VIEWS} filters={<ListFilterBar trailing={TOGGLE} testId="fb" />} surface={{ flush: true }} framed="always">
        <table />
      </ListPageTemplate>,
    );
    const row = part(host, "template-views");
    const frame = part(row, "tab-list-frame");
    const slot = part(frame, "tab-list-trailing");
    expect(slot.contains(byTestId(host, "currency"))).toBe(true);
    expect(host.querySelector("[data-part='trailing-slot']")).toBeNull();
    // 右内边距只来自 TabList inset(外框),槽自己不再补一次。
    expect(tokens(frame)).toContain(PAD);
    expect(tokens(slot)).not.toContain(PAD);
    // 底线在页签条上,同行时槽补一段同样的底线,让线通到右缘。
    expect(tokens(byTestId(host, "views"))).toContain("border-b");
    expect(tokens(slot)).toContain("border-b");
    expect(tokens(frame)).not.toContain("border-b");
    expect(part(slot, "filter-trailing").dataset.size).toBe("sm");
    const filters = part(host, "template-filters");
    expect(filters.childNodes).toHaveLength(0);
    expect(tokens(filters)).toContain("empty:hidden");
  });

  it("没有 FilterBar 申请时外框是 display: contents(不参与版式),无槽容器", async () => {
    const host = await render(<ListPageTemplate header="h" views={VIEWS} filters={<div>筛选</div>}><table /></ListPageTemplate>);
    const frame = part(host, "tab-list-frame");
    expect(frame.className).toBe("contents");
    expect(frame.contains(byTestId(host, "views"))).toBe(true);
    // 条自己带全部类(底线、内边距),与不用本机制时一致。
    expect(tokens(byTestId(host, "views"))).toContain("border-b");
    expect(host.querySelector("[data-part='tab-list-trailing']")).toBeNull();
    expect(host.querySelector("[data-part='trailing-slot']")).toBeNull();
  });

  it("视图不是 TabList 时用右端的兜底槽;视图行可换行,窄宽下槽掉到视图下方靠右(360px:视图 basis min(100%,20rem))", async () => {
    const host = await render(
      <ListPageTemplate header="h" views={PLAIN_VIEWS} filters={<ListFilterBar trailing={TOGGLE} />}>
        <table />
      </ListPageTemplate>,
    );
    const row = part(host, "template-views");
    expect(tokens(row)).toEqual(expect.arrayContaining(["flex", "flex-wrap", "items-center", "min-w-0"]));
    const main = row.firstElementChild as HTMLElement;
    expect(main.contains(byTestId(host, "plain-views"))).toBe(true);
    expect(tokens(main)).toEqual(expect.arrayContaining(["min-w-0", "flex-1", "basis-[min(100%,20rem)]"]));
    const slot = part(row, "trailing-slot");
    expect(tokens(slot)).toEqual(expect.arrayContaining(["ml-auto", "shrink-0", "justify-end"]));
    expect(row.lastElementChild).toBe(slot);
    expect(slot.contains(byTestId(host, "currency"))).toBe(true);
  });

  it("没有视图页签行时回退为筛选区里的单独一行,trailing 靠右", async () => {
    const host = await render(
      <ListPageTemplate header="h" filters={<ListFilterBar trailing={TOGGLE} testId="fb" />}>
        <table />
      </ListPageTemplate>,
    );
    expect(host.querySelector("[data-part='template-views']")).toBeNull();
    const filters = part(host, "template-filters");
    expect(filters.contains(byTestId(host, "currency"))).toBe(true);
    expect(part(filters, "filter-trailing").className).toContain("ml-auto");
  });

  it("有已生效条件胶囊时 trailing 照样上提到页签行,胶囊行留在筛选区", async () => {
    const host = await render(
      <ListPageTemplate
        header="h"
        views={VIEWS}
        filters={<ListFilterBar trailing={TOGGLE} chips={[{ key: "a", label: "华东", onClear: () => undefined }]} testId="fb" />}
      >
        <table />
      </ListPageTemplate>,
    );
    const filters = part(host, "template-filters");
    expect(part(filters, "filter-chips")).toBeTruthy();
    expect(filters.contains(byTestId(host, "currency"))).toBe(false);
    expect(part(host, "template-views").contains(byTestId(host, "currency"))).toBe(true);
  });

  it("有左侧筛选控件时不上提", async () => {
    const host = await render(
      <ListPageTemplate header="h" views={VIEWS} filters={<ListFilterBar trailing={TOGGLE}><input data-test-id="q" /></ListFilterBar>}>
        <table />
      </ListPageTemplate>,
    );
    expect(part(host, "template-filters").contains(byTestId(host, "currency"))).toBe(true);
    expect(host.querySelector("[data-part='tab-list-trailing']")).toBeNull();
  });

  it("views 变为空后 FilterBar 回退为单独一行(尾槽随页签行卸载)", async () => {
    const node = (views: ReactNode) => (
      <CompactLayoutProvider compact={false}>
        <ListPageTemplate header="h" views={views} filters={<ListFilterBar trailing={TOGGLE} />}>
          <table />
        </ListPageTemplate>
      </CompactLayoutProvider>
    );
    view = await mount(node(VIEWS));
    expect(part(view.host, "tab-list-trailing").contains(byTestId(view.host, "currency"))).toBe(true);
    await view.rerender(node(null));
    expect(view.host.querySelector("[data-part='tab-list-trailing']")).toBeNull();
    expect(part(view.host, "template-filters").contains(byTestId(view.host, "currency"))).toBe(true);
  });
});

describe("ListPageTemplate 尾槽作用域", () => {
  it("只有筛选区能上提:正文区里只有 trailing 的 FilterBar 留在原位,不进页签行", async () => {
    const host = await render(
      <ListPageTemplate header="h" views={VIEWS} filters={<ListFilterBar trailing={TOGGLE} />}>
        <div data-test-id="body-bar">
          <FilterBar trailing={<button type="button" data-test-id="body-toggle">正文内切换</button>} testId="body-fb" />
        </div>
      </ListPageTemplate>,
    );
    expect(part(host, "template-body").contains(byTestId(host, "body-toggle"))).toBe(true);
    expect(part(host, "template-views").contains(byTestId(host, "body-toggle"))).toBe(false);
    expect(part(host, "template-views").contains(byTestId(host, "currency"))).toBe(true);
    expect(part(host, "tab-list-trailing").querySelectorAll("button")).toHaveLength(1);
  });

  it("浮层(LayerBoundary:Dialog / SlideOver / Portal)里的 FilterBar 不上提,即使在筛选区内渲染", async () => {
    const host = await render(
      <ListPageTemplate
        header="h"
        views={VIEWS}
        filters={
          <LayerBoundary>
            <FilterBar trailing={<button type="button" data-test-id="layer-toggle">浮层内</button>} testId="layer-fb" />
          </LayerBoundary>
        }
      >
        <table />
      </ListPageTemplate>,
    );
    expect(part(host, "template-filters").contains(byTestId(host, "layer-toggle"))).toBe(true);
    expect(host.querySelector("[data-part='tab-list-trailing']")).toBeNull();
    expect(host.querySelector("[data-part='trailing-slot']")).toBeNull();
  });
});
