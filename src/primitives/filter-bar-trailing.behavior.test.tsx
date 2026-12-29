// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { renderToString } from "react-dom/server";

import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_PRESETS } from "../motion-policy";
import { FilterBar } from "./filter-bar";
import { clearChip, expectFocusableInBrowser } from "./filter-bar-test-utils";
import { TrailingSlot, TrailingSlotScope } from "./trailing-slot";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 默认档胶囊退场时长 + 余量。 */
const EXIT_WAIT_MS = Math.round(MOTION_PRESETS.default.exit.duration * 1000) + 40;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("FilterBar 无左侧筛选控件时的 trailing", () => {
  const toggle = <button type="button" data-test-id="promoted">人民币 / 原币</button>;

  it("没有尾槽(模板之外 / 没有页签行)时回退为单独一行,trailing 靠右", async () => {
    view = await mount(<FilterBar testId="fb" trailing={toggle} />);
    const bar = byTestId(view.host, "fb");
    const row = bar.querySelector('[data-part="filter-controls"]');
    expect(row).toBeTruthy();
    const trailing = row?.querySelector<HTMLElement>('[data-part="filter-trailing"]');
    expect(trailing?.className).toContain("ml-auto");
    expect(trailing?.querySelector('[data-test-id="promoted"]')).toBeTruthy();
    expect(bar.querySelector('[data-part="filter-chips"]')).toBeNull();
  });

  it("什么都没有(无 trailing、无 form、无 chips)时不渲染", async () => {
    view = await mount(<FilterBar testId="fb" />);
    expect(view.host.querySelector('[data-part="filter-bar"]')).toBeNull();
  });

  it("声明了尾槽时 portal 进槽,原位不渲染任何节点;宿主包一层组件也一样", async () => {
    function HostFilterBar() {
      return <FilterBar testId="fb" trailing={toggle} />;
    }
    view = await mount(
      <TrailingSlotScope enabled>
        <div data-test-id="origin"><HostFilterBar /></div>
        <div data-test-id="row"><TrailingSlot /></div>
      </TrailingSlotScope>,
    );
    expect(byTestId(view.host, "origin").childElementCount).toBe(0);
    expect(view.host.querySelector('[data-part="filter-bar"]')).toBeNull();
    const slot = byTestId(view.host, "row").querySelector<HTMLElement>('[data-part="trailing-slot"]');
    const promoted = slot?.querySelector<HTMLElement>('[data-part="filter-trailing"]');
    expect(promoted?.dataset.promoted).toBe("true");
    expect(promoted?.dataset.size).toBe("sm");
    expect(promoted?.getAttribute("data-test-id")).toBe("fb");
    expect(promoted?.querySelector('[data-test-id="promoted"]')).toBeTruthy();
  });

  it("没有 FilterBar 申请时兜底槽不渲染(不留空节点)", async () => {
    view = await mount(
      <TrailingSlotScope enabled>
        <TrailingSlot />
      </TrailingSlotScope>,
    );
    expect(view.host.querySelector('[data-part="trailing-slot"]')).toBeNull();
  });

  it("尾槽内容保持 React 事件与状态(portal 不丢交互)", async () => {
    const onPick = vi.fn();
    view = await mount(
      <TrailingSlotScope enabled>
        <FilterBar trailing={<button type="button" data-test-id="pick" onClick={onPick}>原币</button>} />
        <TrailingSlot />
      </TrailingSlotScope>,
    );
    await click(byTestId(view.host, "pick"));
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it("尾槽作用域关闭(enabled=false,如没有页签行)时走回退的单独一行", async () => {
    view = await mount(
      <TrailingSlotScope enabled={false}>
        <FilterBar testId="fb" trailing={toggle} />
      </TrailingSlotScope>,
    );
    expect(byTestId(view.host, "fb").querySelector('[data-part="filter-controls"]')).toBeTruthy();
  });
});

describe("FilterBar 无左侧筛选控件时的 trailing(chips / 边界 / SSR)", () => {
  const toggle = <button type="button" data-test-id="promoted">人民币 / 原币</button>;

  it("有 chips 时 trailing 照样上提,胶囊行留在原位;胶囊出现 / 消失不重挂 trailing", async () => {
    function Toggle() {
      const [count, setCount] = useState(0);
      return <button type="button" data-test-id="promoted" onClick={() => setCount(count + 1)}>{`切换 ${count}`}</button>;
    }
    const chip = [{ key: "a", label: "华东", onClear: () => {} }];
    const node = (chips: typeof chip | undefined) => (
      <TrailingSlotScope enabled>
        <FilterBar testId="fb" chips={chips} trailing={<Toggle />} />
        <TrailingSlot />
      </TrailingSlotScope>
    );
    view = await mount(node(chip));
    const slotted = view.host.querySelector('[data-part="trailing-slot"]');
    expect(slotted?.querySelector('[data-test-id="promoted"]')).toBeTruthy();
    expect(view.host.querySelector('[data-part="filter-bar"] [data-part="filter-controls"]')).toBeNull();
    expect(view.host.querySelector('[data-part="filter-bar"] [data-part="filter-chips"]')).toBeTruthy();
    const button = byTestId(view.host, "promoted");
    await click(button);
    expect(button.textContent).toBe("切换 1");
    await view.rerender(node(undefined));
    expect(byTestId(view.host, "promoted")).toBe(button);
    expect(button.textContent).toBe("切换 1");
    // 最后一个胶囊先收起(退场),随后整条移除。
    await settle(EXIT_WAIT_MS);
    expect(view.host.querySelector('[data-part="filter-bar"]')).toBeNull();
    await view.rerender(node(chip));
    expect(byTestId(view.host, "promoted")).toBe(button);
  });

  it("有左侧筛选控件时不上提", async () => {
    view = await mount(
      <TrailingSlotScope enabled>
        <FilterBar testId="fb" trailing={toggle}><input /></FilterBar>
        <TrailingSlot />
      </TrailingSlotScope>,
    );
    expect(byTestId(view.host, "fb").querySelector('[data-test-id="promoted"]')).toBeTruthy();
    expect(view.host.querySelector('[data-part="trailing-slot"]')).toBeNull();
  });

  it("服务端渲染:上提场景输出为空(不依赖挂载,无水合不一致)", () => {
    const html = renderToString(
      <TrailingSlotScope enabled>
        <div id="origin"><FilterBar trailing={toggle} /></div>
        <TrailingSlot />
      </TrailingSlotScope>,
    );
    expect(html).toContain('<div id="origin"></div>');
    expect(html).not.toContain("人民币");
  });
});

describe("FilterBar 上提后清除最后一个胶囊的焦点(不依赖 CSS 被忽略)", () => {
  function PromotedHarness({ withTrailing = true }: { withTrailing?: boolean }) {
    const [keys, setKeys] = useState(["a"]);
    const chips = keys.map((key) => ({ key, label: key, onClear: () => setKeys((current) => current.filter((item) => item !== key)) }));
    return (
      <TrailingSlotScope enabled>
        <div data-test-id="filters">
          <FilterBar chips={chips} labels={{ clearChip: (l) => `移除 ${l}` }} trailing={withTrailing ? <button type="button" data-test-id="promoted">原币</button> : undefined} testId="fb" />
        </div>
        <div data-test-id="views"><TrailingSlot /></div>
      </TrailingSlotScope>
    );
  }

  it("上提的 trailing 里有可聚焦元素时,焦点落到它(它在页签行里,可见)", async () => {
    view = await mount(<PromotedHarness />);
    await clearChip(view.host, "a");
    const promoted = byTestId(view.host, "promoted");
    expect(document.activeElement).toBe(promoted);
    expectFocusableInBrowser(promoted);
    expect(byTestId(view.host, "views").contains(promoted)).toBe(true);
    await settle(EXIT_WAIT_MS);
    expect(view.host.querySelector('[data-part="filter-bar"]')).toBeNull();
  });

  it("没有可聚焦的去处时保留可聚焦的空容器到失焦(容器不带 hidden / empty:hidden)", async () => {
    view = await mount(<PromotedHarness withTrailing={false} />);
    await clearChip(view.host, "a");
    const container = byTestId(view.host, "fb");
    expect(document.activeElement).toBe(container);
    expectFocusableInBrowser(container);
  });

  it("回退单独一行(有 trailing、无尾槽)时清除最后一个胶囊,焦点落到仍显示的容器", async () => {
    function Fallback() {
      const [keys, setKeys] = useState(["a"]);
      const chips = keys.map((key) => ({ key, label: key, onClear: () => setKeys([]) }));
      return <FilterBar chips={chips} labels={{ clearChip: (l) => `移除 ${l}` }} trailing={<button type="button">原币</button>} testId="fb" />;
    }
    view = await mount(<Fallback />);
    await clearChip(view.host, "a");
    const container = byTestId(view.host, "fb");
    expect(document.activeElement).toBe(container);
    expectFocusableInBrowser(container);
    expect(container.querySelector('[data-part="filter-controls"]')).toBeTruthy();
  });

  it("onClear 一次移除全部胶囊(候选胶囊随之消失)时,焦点同样落到上提的 trailing,不掉到 body", async () => {
    function ClearsAll() {
      const [keys, setKeys] = useState(["a", "b"]);
      const chips = keys.map((key) => ({ key, label: key, onClear: () => setKeys([]) }));
      return (
        <TrailingSlotScope enabled>
          <FilterBar chips={chips} labels={{ clearChip: (l) => `移除 ${l}` }} trailing={<button type="button" data-test-id="promoted">原币</button>} testId="fb" />
          <TrailingSlot />
        </TrailingSlotScope>
      );
    }
    view = await mount(<ClearsAll />);
    await clearChip(view.host, "a");
    expect(document.activeElement).toBe(byTestId(view.host, "promoted"));
    expectFocusableInBrowser(document.activeElement);
  });
});
