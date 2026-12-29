// @vitest-environment happy-dom
/**
 * 用户风险:隐藏条件里有生效项时收起栏看不出;受控收起被组件自己改掉;英文界面混入中文。
 * 钉住:chip / activeKeys 计数与默认展开、量宽后才落入隐藏区仍展开、受控、locale。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { FilterBar } from "./filter-bar";
import {
  filterCollapseFields as fields,
  filterCollapseParts as parts,
  filterCollapseWidth,
  installFilterCollapseMeasure,
} from "./filter-bar-collapse-test-support";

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

describe("FilterBar collapsible — active and controlled", () => {
  it("counts active hidden filters from chip keys; starts expanded when one is active", async () => {
    const chips = [
      { key: "keyword", label: "关键字：华东", onClear: vi.fn() },
      { key: "region", label: "区域：华北", onClear: vi.fn() },
    ];
    view = await mount(
      <FilterBar collapsible chips={chips} testId="fb">
        {fields()}
      </FilterBar>,
    );
    const { toggle, collapse } = parts(view.host);
    expect(collapse?.dataset.collapsed).toBe("false");
    expect(toggle?.dataset.activeCount).toBe("1");
    if (toggle) await click(toggle);
    expect(parts(view.host).toggle?.textContent).toBe("展开（1）");
  });

  it("narrow container: an active filter that only falls into the hidden area after measuring still starts expanded", async () => {
    filterCollapseWidth.current = 600; // 两列 → 只显示 keyword;首帧按 4 列时 status 还在可见区
    view = await mount(
      <FilterBar collapsible activeKeys={["status"]} testId="fb">
        {fields()}
      </FilterBar>,
    );
    const { collapse, shown, toggle } = parts(view.host);
    expect(shown).toEqual(["keyword"]);
    expect(toggle?.dataset.activeCount).toBe("1");
    expect(collapse?.dataset.collapsed).toBe("false");
  });

  it("activeKeys overrides chips; visibleCount overrides the row", async () => {
    view = await mount(
      <FilterBar collapsible visibleCount={2} defaultCollapsed activeKeys={["owner", "amount"]} testId="fb">
        {fields()}
      </FilterBar>,
    );
    expect(parts(view.host).shown).toEqual(["keyword", "status"]);
    expect(parts(view.host).toggle?.textContent).toBe("展开（2）");
  });

  it("controlled collapsed: toggling only reports, host decides", async () => {
    const onChange = vi.fn();
    view = await mount(
      <FilterBar collapsible collapsed onCollapsedChange={onChange} testId="fb">
        {fields()}
      </FilterBar>,
    );
    const toggle = parts(view.host).toggle;
    if (toggle) await click(toggle);
    expect(onChange).toHaveBeenCalledWith(false);
    expect(parts(view.host).collapse?.dataset.collapsed).toBe("true");
    await view.rerender(
      <FilterBar collapsible collapsed={false} onCollapsedChange={onChange} testId="fb">
        {fields()}
      </FilterBar>,
    );
    expect(parts(view.host).more?.dataset.open).toBe("true");
  });

  it("labels follow locale", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <FilterBar collapsible defaultCollapsed activeKeys={["amount"]} testId="fb">
          {fields()}
        </FilterBar>
      </UiLocaleProvider>,
    );
    expect(parts(view.host).toggle?.textContent).toBe("More (1)");
  });
});
