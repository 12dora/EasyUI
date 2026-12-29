// @vitest-environment happy-dom
/**
 * 用户风险:查询条件一多,筛选栏占掉半屏;收起后看不出隐藏的条件里有没有生效的,列表「莫名其妙变短」;
 * 手机上又冒出第二套筛选面板。钉住:按宽度分列、收起只留一行、「展开(N)」计数、收起区控件常驻、
 * 紧凑版式改用「筛选」折叠开关。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { FilterBar } from "./filter-bar";
import { filterCells, filterVisibleCount, splitFilterCells } from "./filter-bar-layout";
import {
  Named,
  filterCollapseFields as fields,
  filterCollapseParts as parts,
  filterCollapseWidth,
  installFilterCollapseMeasure,
} from "./filter-bar-collapse-test-support";
import { CompactLayoutProvider } from "./use-compact-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let restoreWidth: (() => void) | null = null;

beforeEach(() => {
  installReducedMotion(false);
  filterCollapseWidth.current = 1200;
  restoreWidth = installFilterCollapseMeasure();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  restoreWidth?.();
  restoreWidth = null;
});

describe("filter-bar-layout", () => {
  it("cell keys come from FormField name, then React key; arrays and fragments flatten", () => {
    const cells = filterCells(
      <>
        <Named name="a" />
        {[<Named key="b" />, null, false]}
        <>
          <Named name={["range", "start"]} />
        </>
        text
      </>,
    );
    expect(cells.map((cell) => cell.key)).toEqual(["a", "b", "range.start", "#3"]);
  });

  it("visible count = one row minus the actions cell; compact keeps only the first", () => {
    expect(filterVisibleCount(4, false, undefined)).toBe(3);
    expect(filterVisibleCount(1, false, undefined)).toBe(1);
    expect(filterVisibleCount(4, false, 5)).toBe(5);
    expect(filterVisibleCount(4, true, undefined)).toBe(1);
    expect(filterVisibleCount(4, true, 3)).toBe(1);
  });

  it("counts only active keys among hidden cells", () => {
    const cells = ["a", "b", "c", "d"].map((key) => ({ key, node: key }));
    expect(splitFilterCells(cells, 2, ["a", "c", "d"]).activeHidden).toBe(2);
  });
});

describe("FilterBar collapsible", () => {
  it("shows one row (columns − 1 cells) and keeps hidden cells mounted but inert", async () => {
    view = await mount(
      <FilterBar collapsible testId="fb">
        {fields()}
      </FilterBar>,
    );
    const { collapse, shown, more, toggle } = parts(view.host);
    expect(collapse?.dataset.columns).toBe("4");
    expect(collapse?.dataset.collapsed).toBe("true");
    expect(shown).toEqual(["keyword", "status", "owner"]);
    expect(more?.dataset.open).toBe("false");
    expect(more?.hasAttribute("inert")).toBe(true);
    expect(byTestId(view.host, "f-amount")).toBeTruthy();
    expect(toggle?.textContent).toBe("展开");
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    expect(toggle?.getAttribute("aria-controls")).toBe(more?.querySelector("[data-part='filter-more']")?.id);
  });

  it("columns follow the container width breakpoints", async () => {
    filterCollapseWidth.current = 600; // 37.5rem → 两列
    view = await mount(
      <FilterBar collapsible testId="fb">
        {fields()}
      </FilterBar>,
    );
    const { collapse, shown } = parts(view.host);
    expect(collapse?.dataset.columns).toBe("2");
    expect(collapse?.querySelector("[data-part='filter-grid']")?.className).toContain("grid-cols-2");
    expect(shown).toEqual(["keyword"]);
  });

  it("toggle expands / collapses through CollapseReveal", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <FilterBar collapsible testId="fb">
          {fields()}
        </FilterBar>
      </MotionPolicy>,
    );
    const toggle = parts(view.host).toggle;
    if (toggle) await click(toggle);
    expect(parts(view.host).more?.dataset.open).toBe("true");
    expect(parts(view.host).more?.hasAttribute("inert")).toBe(false);
    expect(parts(view.host).toggle?.textContent).toBe("收起");
    expect(parts(view.host).toggle?.getAttribute("aria-expanded")).toBe("true");
    if (toggle) await click(toggle);
    expect(parts(view.host).more?.dataset.open).toBe("false");
  });

  it("motion=\"none\" stops the chevron rotation transition", async () => {
    view = await mount(
      <FilterBar collapsible motion="none" testId="fb">
        {fields()}
      </FilterBar>,
    );
    const chevron = parts(view.host).toggle?.querySelector<HTMLElement>("[data-part='chevron']");
    expect(chevron?.className).not.toContain("transition-transform");
  });

  it("no toggle when every cell fits; trailing sits in the actions cell", async () => {
    view = await mount(
      <FilterBar collapsible trailing={<button type="button">导出</button>} testId="fb">
        <input aria-label="a" />
        <input aria-label="b" />
      </FilterBar>,
    );
    expect(parts(view.host).toggle).toBeNull();
    expect(parts(view.host).more).toBeNull();
    expect(view.host.querySelector("[data-part='filter-actions']")?.textContent).toBe("导出");
  });
});

describe("FilterBar collapsible — compact layout", () => {
  it("keeps the first cell and moves the rest behind the shared 筛选 disclosure", async () => {
    view = await mount(
      <CompactLayoutProvider compact>
        <FilterBar collapsible activeKeys={["region"]} defaultCollapsed testId="fb">
          {fields()}
        </FilterBar>
      </CompactLayoutProvider>,
    );
    const collapse = parts(view.host).collapse;
    expect(collapse?.dataset.compact).toBe("true");
    expect(parts(view.host).toggle).toBeNull();
    const toggle = byTestId(view.host, "fb-filters-toggle");
    expect(toggle.textContent).toContain("筛选");
    expect(byTestId(view.host, "fb-filters-count").textContent).toBe("1");
    expect(byTestId(view.host, "fb-filters").dataset.open).toBe("false");
    expect(byTestId(view.host, "f-amount")).toBeTruthy();
    await click(toggle);
    expect(byTestId(view.host, "fb-filters").dataset.open).toBe("true");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });
});
