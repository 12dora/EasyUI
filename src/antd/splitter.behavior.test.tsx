// @vitest-environment happy-dom
/**
 * 用户风险:分栏的初始比例 / 上下方向不对、持久化的尺寸读坏数据崩溃或被套用、存储不可用时拖动抛错、
 * 折叠状态被存下来导致重载后面板打不开、锁定的面板仍可拖。渲染真实 antd Splitter(不 mock);
 * happy-dom 没有布局,拖动换算走 `usePersistedSizes` 的纯回调。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EasyAntdProviderZh } from "./provider-zh";
import { Splitter, type SplitterPanel } from "./splitter";
import { hasCollapsedPanel, parseStoredPercents, toPercents, usePersistedSizes } from "./splitter-persist";
import { fillPercents } from "./splitter-sizes";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
  window.localStorage.clear();
});

const LIST: SplitterPanel = { key: "list", content: <p>列表</p>, defaultSize: "30%", min: "20%" };
const DETAIL: SplitterPanel = { key: "detail", content: <p>详情</p> };
const PANELS: SplitterPanel[] = [LIST, DETAIL];

/** 存储里的一份尺寸:面板标识 + 百分比。 */
function stored(panels: string[], sizes: number[]): string {
  return JSON.stringify({ panels, sizes });
}

function basis(host: HTMLElement, key: string): string {
  const panel = byTestId(host, `split-panel-${key}`).closest<HTMLElement>(".ant-splitter-panel");
  return panel?.style.flexBasis ?? "";
}

function mountSplitter(props: Partial<Parameters<typeof Splitter>[0]> = {}) {
  return mount(
    <EasyAntdProviderZh layer={false}>
      <Splitter panels={PANELS} testId="split" {...props} />
    </EasyAntdProviderZh>,
  );
}

describe("splitter-persist helpers", () => {
  it("像素换算百分比;总和不是正数时放弃", () => {
    expect(toPercents([300, 700])).toEqual([30, 70]);
    expect(toPercents([0, 0])).toBeNull();
    expect(toPercents([-1, 5])).toBeNull();
    expect(hasCollapsedPanel([0, 100])).toBe(true);
    expect(hasCollapsedPanel([30, 70])).toBe(false);
  });

  it("解析存下的尺寸:面板标识(含顺序)对不上 / 长度不符 / 非数值 / 负数 / 全零 / 损坏 JSON 一律当没存过", () => {
    const keys = ["a", "b"];
    expect(parseStoredPercents(stored(keys, [25, 75]), keys)).toEqual([25, 75]);
    expect(parseStoredPercents(stored(["b", "a"], [25, 75]), keys)).toBeNull();
    expect(parseStoredPercents(stored(["a", "c"], [25, 75]), keys)).toBeNull();
    expect(parseStoredPercents(stored(keys, [25, 75]), ["a", "b", "c"])).toBeNull();
    expect(parseStoredPercents(stored(keys, [25, 75, 0]), keys)).toBeNull();
    expect(parseStoredPercents(JSON.stringify({ panels: keys, sizes: ["a", 75] }), keys)).toBeNull();
    expect(parseStoredPercents(stored(keys, [-5, 105]), keys)).toBeNull();
    expect(parseStoredPercents(stored(keys, [0, 0]), keys)).toBeNull();
    expect(parseStoredPercents("[25,75]", keys)).toBeNull();
    expect(parseStoredPercents("null", keys)).toBeNull();
    expect(parseStoredPercents("{oops", keys)).toBeNull();
    expect(parseStoredPercents(null, keys)).toBeNull();
  });

  it("toPercents 不取整:三块面板各占三分之一时和仍为 100", () => {
    const percents = toPercents([100, 100, 100])!;
    expect(percents[0]).toBeCloseTo(100 / 3, 10);
    expect(percents.reduce((sum, value) => sum + value, 0)).toBeCloseTo(100, 10);
  });

  it("fillPercents:平分;越过上下限时按上下限贪心分配", () => {
    expect(fillPercents([{}, {}], 0)).toEqual([50, 50]);
    expect(fillPercents([{ max: "20%" }, { max: "90%" }], 0).map((value) => Math.round(value))).toEqual([20, 80]);
    // px 上下限在容器尺寸未知时当作没给。
    expect(fillPercents([{ max: 200 }, {}], 0)).toEqual([50, 50]);
    expect(fillPercents([{ max: 200 }, {}], 1000).map((value) => Math.round(value))).toEqual([20, 80]);
  });
});

describe("Splitter", () => {
  it("渲染各面板内容与 testId,缺省左右并排;缺省尺寸取 defaultSize", async () => {
    view = await mountSplitter();
    expect(byTestId(view.host, "split-panel-list").textContent).toBe("列表");
    expect(byTestId(view.host, "split-panel-detail").textContent).toBe("详情");
    expect(view.host.querySelector(".ant-splitter-horizontal")).not.toBeNull();
    expect(view.host.querySelectorAll("[role='separator']")).toHaveLength(1);
    expect(basis(view.host, "list")).toBe("30%");
  });

  it('layout="vertical" 上下堆叠', async () => {
    view = await mountSplitter({ layout: "vertical" });
    expect(view.host.querySelector(".ant-splitter-vertical")).not.toBeNull();
    expect(view.host.querySelector(".ant-splitter-horizontal")).toBeNull();
  });

  it("resizable: false 的面板:分隔条标为不可用", async () => {
    view = await mountSplitter({ panels: [{ ...LIST, resizable: false }, DETAIL] });
    expect(view.host.querySelector("[role='separator']")?.getAttribute("aria-disabled")).toBe("true");
  });

  it("persistKey:套用存下的比例;损坏、长度不符或面板对不上的存储被忽略", async () => {
    window.localStorage.setItem("split-a", stored(["list", "detail"], [25, 75]));
    view = await mountSplitter({ persistKey: "split-a" });
    expect(basis(view.host, "list")).toBe("25%");
    expect(basis(view.host, "detail")).toBe("75%");
    await view.unmount();

    window.localStorage.setItem("split-b", stored(["list", "detail"], [25, 75, 0]));
    view = await mountSplitter({ persistKey: "split-b" });
    expect(basis(view.host, "list")).toBe("30%");
    await view.unmount();

    // 同一个键下面板换了顺序:存下的比例属于另一套面板,不套用。
    window.localStorage.setItem("split-r", stored(["list", "detail"], [25, 75]));
    view = await mountSplitter({ persistKey: "split-r", panels: [{ ...DETAIL, defaultSize: "60%" }, LIST] });
    expect(basis(view.host, "detail")).toBe("60%");
    await view.unmount();

    window.localStorage.setItem("split-c", "{oops");
    view = await mountSplitter({ persistKey: "split-c" });
    expect(basis(view.host, "list")).toBe("30%");
  });

  it("没有 persistKey 时不读不写存储", async () => {
    window.localStorage.setItem("split-d", stored(["list", "detail"], [25, 75]));
    view = await mountSplitter();
    expect(basis(view.host, "list")).toBe("30%");
  });

  it("存储读取抛错(隐私模式)时照常渲染", async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });
    try {
      view = await mountSplitter({ persistKey: "split-e" });
      expect(basis(view.host, "list")).toBe("30%");
    } finally {
      if (original) Object.defineProperty(globalThis, "localStorage", original);
    }
  });
});

function SizesProbe({ persistKey }: { persistKey: string }) {
  const persisted = usePersistedSizes(persistKey, ["a", "b"], [undefined, undefined]);
  return (
    <div>
      <output data-test-id="sizes">{persisted.sizes.every((size) => size === undefined) ? "-" : persisted.sizes.join(",")}</output>
      <button type="button" data-test-id="drag" onClick={() => persisted.onResize([400, 600])} />
      <button type="button" data-test-id="drop" onClick={() => persisted.onResizeEnd([400, 600])} />
      <button type="button" data-test-id="collapse" onClick={() => persisted.onResizeEnd([0, 1000])} />
    </div>
  );
}

describe("usePersistedSizes", () => {
  it("拖动中跟随最新比例;拖动结束按百分比写入存储", async () => {
    view = await mount(<SizesProbe persistKey="probe" />);
    expect(byTestId(view.host, "sizes").textContent).toBe("-");
    await click(byTestId(view.host, "drag"));
    expect(byTestId(view.host, "sizes").textContent).toBe("40%,60%");
    expect(window.localStorage.getItem("probe")).toBeNull();
    await click(byTestId(view.host, "drop"));
    expect(window.localStorage.getItem("probe")).toBe(stored(["a", "b"], [40, 60]));
  });

  it("折叠状态不写入存储:重载后回到上次展开的比例", async () => {
    window.localStorage.setItem("probe", stored(["a", "b"], [40, 60]));
    view = await mount(<SizesProbe persistKey="probe" />);
    expect(byTestId(view.host, "sizes").textContent).toBe("40%,60%");
    await click(byTestId(view.host, "collapse"));
    expect(window.localStorage.getItem("probe")).toBe(stored(["a", "b"], [40, 60]));
  });
});
