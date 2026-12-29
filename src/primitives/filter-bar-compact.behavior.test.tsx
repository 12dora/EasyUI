// @vitest-environment happy-dom
/**
 * 用户风险:列表筛选行(范围 + 快筛 + 负责人 + 业务线)不是查询表单、没开 collapsible,手机上挤成三四行,
 * 表格被推到第二屏;或者把业务线 / 列设置也收进「筛选」,用户找不到。钉住:紧凑版式第一格留在外面、
 * 其余进「筛选」开关(数字只数收起里生效的)、trailing 留在同一行;桌面与只有一格时照旧一行;trailing 多个节点按顺序排。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FilterBar } from "./filter-bar";
import { CompactLayoutProvider } from "./use-compact-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion(false));

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const CONTROLS = ["scope", "status", "owner"].map((key) => <button key={key} type="button" data-test-id={`c-${key}`}>{key}</button>);
const TRAILING = (
  <>
    <span data-test-id="t-line">业务线</span>
    <span data-test-id="t-mode">显示方式</span>
    <span data-test-id="t-columns">列设置</span>
  </>
);

async function render(compact: boolean, node = CONTROLS, extra: { activeKeys?: string[] } = {}) {
  view = await mount(
    <CompactLayoutProvider compact={compact}>
      <FilterBar testId="fb" trailing={TRAILING} activeKeys={extra.activeKeys}>
        {node}
      </FilterBar>
    </CompactLayoutProvider>,
  );
  return view.host;
}

describe("FilterBar(非折叠)紧凑版式", () => {
  it("第一格与「筛选」开关、trailing 同一行;其余控件收进折叠区且保持挂载", async () => {
    const host = await render(true);
    const row = host.querySelector<HTMLElement>("[data-part='filter-disclosure']")!;
    const toggle = byTestId(host, "fb-filters-toggle");
    expect(row.contains(byTestId(host, "c-scope"))).toBe(true);
    expect(byTestId(host, "c-scope").compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(row.querySelector("[data-part='filter-actions']")?.contains(byTestId(host, "t-columns"))).toBe(true);
    const panel = byTestId(host, "fb-filters");
    expect(panel.contains(byTestId(host, "c-status"))).toBe(true);
    expect(panel.contains(byTestId(host, "c-owner"))).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });

  it("开关数字 = 收起区里生效的格(按 key 对上);对不上就不显示数字", async () => {
    let host = await render(true, CONTROLS, { activeKeys: ["scope", "owner"] });
    expect(byTestId(host, "fb-filters-count").textContent).toBe("1");
    // 收起区有生效条件 → 缺省展开,用户看得见是什么把列表筛窄了。
    expect(byTestId(host, "fb-filters-toggle").getAttribute("aria-expanded")).toBe("true");
    await view?.unmount();
    host = await render(true, CONTROLS, { activeKeys: ["unrelated"] });
    expect(host.querySelector("[data-test-id='fb-filters-count']")).toBeNull();
  });

  it("桌面一行:控件 + 靠右 trailing,trailing 的多个节点按给出的顺序", async () => {
    const host = await render(false);
    expect(host.querySelector("[data-part='filter-disclosure']")).toBeNull();
    const trailing = host.querySelector<HTMLElement>("[data-part='filter-trailing']")!;
    expect(Array.from(trailing.children).map((el) => el.getAttribute("data-test-id"))).toEqual(["t-line", "t-mode", "t-columns"]);
  });

  it("只有一格时紧凑也不加「筛选」开关", async () => {
    const host = await render(true, [CONTROLS[0]]);
    expect(host.querySelector("[data-part='filter-disclosure']")).toBeNull();
    expect(host.querySelector("[data-part='filter-trailing']")?.contains(byTestId(host, "t-line"))).toBe(true);
  });
});
