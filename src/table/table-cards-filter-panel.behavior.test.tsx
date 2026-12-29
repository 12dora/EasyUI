// @vitest-environment happy-dom
/**
 * User risk: 卡片工具条的「筛选」开关与 FilterBar 紧凑版式共用 FilterDisclosure,
 * test id 不能变(开关 `-filters-toggle`、徽标 `-filters-count`、展开区 `-filters`)。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card } from "../primitives/card";
import { ControlSizeBridgeProvider, type ControlSizeBridgeProps } from "../primitives/control-size-bridge";
import { Input, Select } from "../primitives/field";
import { FilterBar, FilterMergeScope } from "../primitives/filter-bar";
import { LayerBoundary } from "../primitives/layer-boundary";
import { TabList } from "../primitives/tabs";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ListPageTemplate } from "../templates/list-page-template";
import { TableCardsFilterPanel } from "./table-cards-filter-panel";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("TableCardsFilterPanel", () => {
  it("共用 FilterDisclosure:开关行 data-part=filter-disclosure;test id 不变;有筛选时默认展开", async () => {
    view = await mount(
      <TableCardsFilterPanel testId="list-cards" label="筛选" activeCount={2} aside={<span data-test-id="aside">排序</span>}>
        <span data-test-id="chip">A</span>
      </TableCardsFilterPanel>,
    );
    const host = view.host;
    const toggle = byTestId(host, "list-cards-filters-toggle");
    expect(toggle.closest("[data-part='filter-disclosure']")).not.toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("data-active-count")).toBe("2");
    expect(byTestId(host, "list-cards-filters-count").textContent).toBe("2");
    expect(byTestId(host, "list-cards-filters").getAttribute("data-open")).toBe("true");
    expect(byTestId(host, "chip")).toBeTruthy();
    expect(byTestId(host, "aside")).toBeTruthy();
  });

  it("没有生效筛选时默认收起;点开关展开", async () => {
    view = await mount(
      <TableCardsFilterPanel testId="list-cards" label="筛选" activeCount={0}>
        <span data-test-id="chip">A</span>
      </TableCardsFilterPanel>,
    );
    const toggle = byTestId(view.host, "list-cards-filters-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(view.host.querySelector("[data-test-id='list-cards-filters-count']")).toBeNull();
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(byTestId(view.host, "list-cards-filters").getAttribute("data-open")).toBe("true");
  });
});

/**
 * 用户风险:手机列表页同时有筛选行(FilterBar)与卡片列筛选时出现两个同名「筛选」开关,读屏同名、各管一半。
 * 钉住:同一列表表面里只有 FilterBar 的开关,列筛选渲染在它的折叠区里,徽标两边相加;没有 FilterBar 时卡片照旧。
 */
describe("TableCardsFilterPanel 并入列表表面的 FilterBar", () => {
  const cardsPanel = (activeCount: number) => (
    <TableCardsFilterPanel testId="list-cards" label="筛选" activeCount={activeCount} aside={<span data-test-id="sort">排序</span>}>
      <span data-test-id="column-filter">状态</span>
    </TableCardsFilterPanel>
  );
  const page = (filters: ReactNode, activeCount = 1) => (
    <CompactLayoutProvider compact>
      <ListPageTemplate header="h" filters={filters}>
        {cardsPanel(activeCount)}
      </ListPageTemplate>
    </CompactLayoutProvider>
  );
  const controls = ["scope", "owner"].map((key) => <span key={key} data-test-id={`c-${key}`}>{key}</span>);

  it("只有一个「筛选」开关:列筛选在 FilterBar 的折叠区里,徽标 = 两边生效数之和,排序留在卡片上", async () => {
    view = await mount(page(<FilterBar testId="fb" activeKeys={["owner"]}>{controls}</FilterBar>));
    const host = view.host;
    expect(host.querySelectorAll("[data-part='filter-disclosure'] button[aria-expanded]")).toHaveLength(1);
    expect(host.querySelector("[data-test-id='list-cards-filters-toggle']")).toBeNull();
    const panel = byTestId(host, "fb-filters");
    expect(panel.contains(byTestId(host, "column-filter"))).toBe(true);
    expect(panel.contains(byTestId(host, "c-owner"))).toBe(true);
    expect(byTestId(host, "fb-filters-count").textContent).toBe("2");
    // 有生效条件 → 缺省展开
    expect(byTestId(host, "fb-filters-toggle").getAttribute("aria-expanded")).toBe("true");
    expect(panel.contains(byTestId(host, "sort"))).toBe(false);
  });

  it("FilterBar 只有一格时也出开关承接列筛选;列筛选未生效时收起、无徽标", async () => {
    view = await mount(page(<FilterBar testId="fb">{controls[0]}</FilterBar>, 0));
    const host = view.host;
    const toggle = byTestId(host, "fb-filters-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector("[data-test-id='fb-filters-count']")).toBeNull();
    expect(byTestId(host, "fb-filters").contains(byTestId(host, "column-filter"))).toBe(true);
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });

  it("列表表面里没有 FilterBar 时卡片保留自己的开关", async () => {
    view = await mount(page(null));
    const toggle = byTestId(view.host, "list-cards-filters-toggle");
    expect(byTestId(view.host, "list-cards-filters").contains(byTestId(view.host, "column-filter"))).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });

  it("卡片配方(Card flush + TabList inset + FilterBar + 卡片列表)包 FilterMergeScope 后同样只有一个「筛选」", async () => {
    const recipe = (scoped: boolean) => {
      const body = (
        <>
          <FilterBar testId="fb" activeKeys={["owner"]}>{controls}</FilterBar>
          {cardsPanel(1)}
        </>
      );
      return (
        <CompactLayoutProvider compact>
          <Card flush phoneSurface="plain">
            <TabList idBase="views" aria-label="视图" tabs={[{ key: "all", label: "全部" }]} activeKey="all" onSelect={() => undefined} inset />
            {scoped ? <FilterMergeScope>{body}</FilterMergeScope> : body}
          </Card>
        </CompactLayoutProvider>
      );
    };
    view = await mount(recipe(true));
    const host = view.host;
    expect(host.querySelectorAll("[data-part='filter-disclosure'] button[aria-expanded]")).toHaveLength(1);
    expect(host.querySelector("[data-test-id='list-cards-filters-toggle']")).toBeNull();
    expect(byTestId(host, "fb-filters").contains(byTestId(host, "column-filter"))).toBe(true);
    expect(byTestId(host, "fb-filters-count").textContent).toBe("2");
    await view.unmount();

    // 没有 scope:两个开关各管一半(这正是要宿主包一层的原因)
    view = await mount(recipe(false));
    expect(view.host.querySelectorAll("[data-part='filter-disclosure'] button[aria-expanded]")).toHaveLength(2);
  });
});

/**
 * 用户风险:列表页里打开的抽屉 / 弹窗中的卡片表格,列筛选被搬进底下页面的 FilterBar(够不着、徽标多算);
 * 浮层自带 FilterBar 时,关掉浮层页面的列筛选就没了。钉住:浮层切断列表表面;多个 FilterBar 时最早登记的承接,
 * 它之外的 FilterBar 卸载不影响落点,它自己卸载时由下一个接手。
 */
describe("列表表面与浮层 / 多个 FilterBar", () => {
  const controls = ["scope", "owner"].map((key) => <span key={key} data-test-id={`c-${key}`}>{key}</span>);
  const overlayCards = (
    <TableCardsFilterPanel testId="overlay-cards" label="筛选" activeCount={1}>
      <span data-test-id="overlay-filter">状态</span>
    </TableCardsFilterPanel>
  );

  it("浮层(LayerBoundary)里的卡片表格保留自己的开关,不并入页面的 FilterBar、不计入它的徽标", async () => {
    view = await mount(
      <CompactLayoutProvider compact>
        <ListPageTemplate header="h" filters={<FilterBar testId="fb">{controls}</FilterBar>}>
          <LayerBoundary>{overlayCards}</LayerBoundary>
        </ListPageTemplate>
      </CompactLayoutProvider>,
    );
    const host = view.host;
    expect(byTestId(host, "overlay-cards-filters").contains(byTestId(host, "overlay-filter"))).toBe(true);
    expect(byTestId(host, "overlay-cards-filters-toggle").getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelector("[data-test-id='fb-filters-count']")).toBeNull();
  });

  function TwoBars({ first, second }: { first: boolean; second: boolean }) {
    return (
      <CompactLayoutProvider compact>
        <FilterMergeScope>
          {first ? <FilterBar testId="fb-a">{controls}</FilterBar> : null}
          {second ? <FilterBar testId="fb-b">{controls}</FilterBar> : null}
          <TableCardsFilterPanel testId="list-cards" label="筛选" activeCount={1}>
            <span data-test-id="column-filter">状态</span>
          </TableCardsFilterPanel>
        </FilterMergeScope>
      </CompactLayoutProvider>
    );
  }

  it("最早登记的 FilterBar 承接;另一个卸载后落点不丢,承接方卸载后由剩下的接手", async () => {
    view = await mount(<TwoBars first second />);
    const host = view.host;
    expect(byTestId(host, "fb-a-filters").contains(byTestId(host, "column-filter"))).toBe(true);
    expect(byTestId(host, "fb-b-filters").contains(byTestId(host, "column-filter"))).toBe(false);
    expect(host.querySelector("[data-test-id='fb-b-filters-count']")).toBeNull();
    await view.rerender(<TwoBars first second={false} />);
    expect(byTestId(host, "fb-a-filters").contains(byTestId(host, "column-filter"))).toBe(true);
    await view.rerender(<TwoBars first={false} second />);
    expect(byTestId(host, "fb-b-filters").contains(byTestId(host, "column-filter"))).toBe(true);
    expect(byTestId(host, "fb-b-filters-count").textContent).toBe("1");
  });
});

/**
 * 用户风险:手机上切换视图页签换了一张表,那张表的列筛选已在链接里生效,共用的「筛选」却仍收着,用户看不见是什么筛窄了列表
 * (0.36.0 之前卡片自己的开关会自动展开)。钉住:新登记的卡片带着生效列筛选进来时展开;用户点过开关后不再替他展开。
 */
describe("之后登记的卡片带着生效列筛选进来", () => {
  const controls = ["scope", "owner"].map((key) => <span key={key} data-test-id={`c-${key}`}>{key}</span>);
  const tabPage = (tab: "all" | "mine") => (
    <CompactLayoutProvider compact>
      <ListPageTemplate header="h" filters={<FilterBar testId="fb">{controls}</FilterBar>}>
        {tab === "all" ? (
          <TableCardsFilterPanel key="all" testId="all-cards" label="筛选" activeCount={0}>
            <span data-test-id="all-filter">状态</span>
          </TableCardsFilterPanel>
        ) : (
          <TableCardsFilterPanel key="mine" testId="mine-cards" label="筛选" activeCount={2}>
            <span data-test-id="mine-filter">状态</span>
          </TableCardsFilterPanel>
        )}
      </ListPageTemplate>
    </CompactLayoutProvider>
  );

  it("用户没动过开关:换上的表有生效列筛选时自动展开", async () => {
    view = await mount(tabPage("all"));
    const toggle = byTestId(view.host, "fb-filters-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await view.rerender(tabPage("mine"));
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(byTestId(view.host, "fb-filters-count").textContent).toBe("2");
  });

  it("用户点过开关:保持用户的选择", async () => {
    view = await mount(tabPage("all"));
    const toggle = byTestId(view.host, "fb-filters-toggle");
    await click(toggle);
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await view.rerender(tabPage("mine"));
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });
});

/**
 * 用户风险:列筛选并进 FilterBar 的「筛选」后仍按卡片工具条的 md(32px)画,与同一折叠区里筛选行的 sm(24px)
 * 控件高度 / 字号 / 圆角各一套。钉住:并入的控件跟随 FilterBar 的尺寸档(经尺寸桥带动 antd),独立卡片工具条不变。
 */
describe("并入的列筛选跟随 FilterBar 的尺寸档", () => {
  const sizedPage = (filters: ReactNode) => (
    <CompactLayoutProvider compact>
      <ListPageTemplate header="h" filters={filters}>
        <TableCardsFilterPanel testId="list-cards" label="筛选" activeCount={1}>
          <Select aria-label="状态" data-test-id="column-filter">
            <option value="">全部</option>
          </Select>
        </TableCardsFilterPanel>
      </ListPageTemplate>
    </CompactLayoutProvider>
  );
  const owner = <Input key="owner" aria-label="负责人" data-test-id="owner" />;
  const scope = <Input key="scope" aria-label="范围" />;

  it("缺省 sm:列筛选与筛选行控件同档", async () => {
    view = await mount(sizedPage(<FilterBar testId="fb">{[scope, owner]}</FilterBar>));
    expect(byTestId(view.host, "column-filter").dataset.size).toBe("sm");
    expect(byTestId(view.host, "owner").dataset.size).toBe("sm");
  });

  it("FilterBar 换档时列筛选一起换", async () => {
    view = await mount(sizedPage(<FilterBar testId="fb" size="md">{[scope, owner]}</FilterBar>));
    expect(byTestId(view.host, "column-filter").dataset.size).toBe("md");
  });

  it("注册了尺寸桥时,并入的列筛选也经桥带上 FilterBar 的尺寸(antd 控件)", async () => {
    function Bridge({ size, children }: ControlSizeBridgeProps) {
      return <div data-part="bridge" data-bridge-size={size}>{children}</div>;
    }
    view = await mount(<ControlSizeBridgeProvider bridge={Bridge}>{sizedPage(<FilterBar testId="fb">{[scope, owner]}</FilterBar>)}</ControlSizeBridgeProvider>);
    expect(byTestId(view.host, "column-filter").closest<HTMLElement>("[data-part='bridge']")?.dataset.bridgeSize).toBe("sm");
  });

  it("没有 FilterBar 承接时卡片工具条照旧(缺省 md)", async () => {
    view = await mount(sizedPage(null));
    expect(byTestId(view.host, "column-filter").dataset.size).toBe("md");
  });
});
