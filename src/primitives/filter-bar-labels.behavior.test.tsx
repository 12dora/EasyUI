// @vitest-environment happy-dom
/** 用户风险:宿主不给清除文案时读屏听不到胶囊 × 的名字;英文界面混入中文缺省。 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { FilterBar } from "./filter-bar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const CHIPS = [{ key: "k", label: "华东", onClear: () => undefined }];

function parts(host: HTMLElement) {
  const root = byTestId(host, "fb");
  return {
    group: root.querySelector("[data-part='filter-chips']"),
    clear: root.querySelector("[data-part='filter-chip-clear']"),
    clearAll: root.querySelector("[data-part='filter-clear-all']"),
  };
}

describe("FilterBar 缺省文案", () => {
  it("不传 labels 时取中文目录", async () => {
    view = await mount(<FilterBar chips={CHIPS} onClearAll={vi.fn()} testId="fb" />);
    const { group, clear, clearAll } = parts(view.host);
    expect(clear?.getAttribute("aria-label")).toBe("删除筛选：华东");
    expect(clearAll?.textContent).toBe("清除筛选");
    expect(group?.getAttribute("aria-label")).toBe("已选条件");
  });

  it("跟随 UiLocaleProvider;labels 逐键覆盖", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <FilterBar chips={CHIPS} onClearAll={vi.fn()} labels={{ chips: "Applied", clearAll: "Reset" }} testId="fb" />
      </UiLocaleProvider>,
    );
    const { group, clear, clearAll } = parts(view.host);
    expect(clear?.getAttribute("aria-label")).toBe("Remove filter: 华东");
    expect(clearAll?.textContent).toBe("Reset");
    expect(group?.getAttribute("aria-label")).toBe("Applied");
  });

  it("locale 属性优先于 UiLocaleProvider", async () => {
    view = await mount(
      <UiLocaleProvider locale="zh-CN">
        <FilterBar chips={CHIPS} onClearAll={vi.fn()} locale="en" testId="fb" />
      </UiLocaleProvider>,
    );
    const { group, clear, clearAll } = parts(view.host);
    expect(clear?.getAttribute("aria-label")).toBe("Remove filter: 华东");
    expect(clearAll?.textContent).toBe("Clear filters");
    expect(group?.getAttribute("aria-label")).toBe("Active filters");
  });

  it("labels.clearAll 为空串时不渲染无名的清除全部按钮", async () => {
    view = await mount(<FilterBar chips={CHIPS} onClearAll={vi.fn()} labels={{ clearAll: "" }} testId="fb" />);
    expect(parts(view.host).clearAll).toBeNull();
  });

  it("只有控件行时无需任何文案属性", async () => {
    view = await mount(
      <FilterBar testId="fb">
        <span>控件</span>
      </FilterBar>,
    );
    expect(parts(view.host).group).toBeNull();
  });
});
