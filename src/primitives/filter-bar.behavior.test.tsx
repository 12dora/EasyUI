// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, useState } from "react";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ControlSizeBridgeProvider, type ControlSizeBridgeProps } from "./control-size-bridge";
import { Input, Select } from "./field";
import { FilterBar, FilterChip, FilterToggleChip } from "./filter-bar";
import { clearChip, expectFocusableInBrowser } from "./filter-bar-test-utils";
import { SegmentedToggle } from "./segmented-toggle";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("FilterChip", () => {
  it("labels the clear button and calls onClear", async () => {
    const onClear = vi.fn();
    view = await mount(<FilterChip label="华东" clearLabel="移除 华东" onClear={onClear} testId="chip" />);
    const button = byTestId(view.host, "chip").querySelector("button");
    expect(button?.getAttribute("aria-label")).toBe("移除 华东");
    expect(button?.className).toContain("easy-hit");
    if (button) await click(button);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("truncates long labels", async () => {
    view = await mount(<FilterChip label={"很长".repeat(40)} clearLabel="移除" onClear={() => {}} testId="chip" />);
    expect(byTestId(view.host, "chip").querySelector(".truncate")).toBeTruthy();
  });
});

describe("FilterBar", () => {
  it("renders only the controls row without chips", async () => {
    view = await mount(<FilterBar testId="fb"><input /></FilterBar>);
    const bar = byTestId(view.host, "fb");
    expect(bar.dataset.part).toBe("filter-bar");
    expect(bar.querySelector('[data-part="filter-controls"]')).toBeTruthy();
    expect(bar.querySelector('[data-part="filter-chips"]')).toBeNull();
  });

  it("renders chips and the clear-all button", async () => {
    const onA = vi.fn();
    const onAll = vi.fn();
    const chips = [{ key: "a", label: "华东", onClear: onA }, { key: "b", label: "本月", onClear: () => {} }];
    view = await mount(<FilterBar chips={chips} labels={{ clearChip: (l) => `移除 ${l}`, clearAll: "清除全部" }} onClearAll={onAll} testId="fb" />);
    const row = byTestId(view.host, "fb").querySelector('[data-part="filter-chips"]');
    expect(row?.querySelectorAll('[data-part="filter-chip"]')).toHaveLength(2);
    const clearA = row?.querySelector('[aria-label="移除 华东"]');
    if (clearA) await click(clearA);
    expect(onA).toHaveBeenCalledTimes(1);
    const all = Array.from(row?.querySelectorAll("button") ?? []).find((b) => b.textContent === "清除全部");
    if (all) await click(all);
    expect(onAll).toHaveBeenCalledTimes(1);
  });

  it("shows clear-all with the catalog default when only onClearAll is given (0.9.0)", async () => {
    view = await mount(<FilterBar chips={[{ key: "a", label: "华东", onClear: () => {} }]} onClearAll={() => {}} testId="fb" />);
    expect(byTestId(view.host, "fb").querySelector("[data-part='filter-clear-all']")?.textContent).toBe("清除筛选");
  });

  it("omits clear-all without onClearAll", async () => {
    view = await mount(<FilterBar chips={[{ key: "a", label: "华东", onClear: () => {} }]} labels={{ clearAll: "清除全部" }} testId="fb" />);
    expect(byTestId(view.host, "fb").querySelectorAll("button")).toHaveLength(1);
  });
});

function Harness({ initial, withClearAll = true }: { initial: string[]; withClearAll?: boolean }) {
  const [keys, setKeys] = useState(initial);
  const chips = keys.map((key) => ({ key, label: key, onClear: () => setKeys((prev) => prev.filter((k) => k !== key)) }));
  return (
    <FilterBar
      chips={chips}
      labels={{ chips: "已选条件", clearChip: (l) => `移除 ${l}`, clearAll: withClearAll ? "清除全部" : undefined }}
      onClearAll={withClearAll ? () => setKeys([]) : undefined}
      testId="fb"
    />
  );
}

describe("FilterBar focus handoff", () => {
  it("labels the chips group", async () => {
    view = await mount(<Harness initial={["a"]} />);
    const group = view.host.querySelector('[data-part="filter-chips"]');
    expect(group?.getAttribute("role")).toBe("group");
    expect(group?.getAttribute("aria-label")).toBe("已选条件");
  });

  it("moves focus to the next chip, then the previous one", async () => {
    view = await mount(<Harness initial={["a", "b", "c"]} />);
    await clearChip(view.host, "b");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("移除 c");
    await clearChip(view.host, "c");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("移除 a");
  });

  it("falls back to the container when the last chip goes, and to the previous chip at the end", async () => {
    view = await mount(<Harness initial={["a"]} />);
    await clearChip(view.host, "a");
    const container = byTestId(view.host, "fb");
    expect(document.activeElement).toBe(container);
    expect(document.activeElement).not.toBe(document.body);
    expectFocusableInBrowser(container);
    await act(async () => {
      container.blur();
    });
    // 最后一个胶囊先收起,随后整条移除。
    await settle(300);
    expect(view.host.querySelector('[data-part="filter-bar"]')).toBeNull();
    await view.unmount();
    view = await mount(<Harness initial={["a", "b"]} withClearAll={false} />);
    await clearChip(view.host, "b");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("移除 a");
  });

  it("focuses the container after clear-all", async () => {
    view = await mount(<Harness initial={["a", "b"]} />);
    const all = Array.from(view.host.querySelectorAll("button")).find((b) => b.textContent === "清除全部");
    all?.focus();
    if (all) await click(all);
    const container = byTestId(view.host, "fb");
    expect(document.activeElement).toBe(container);
    expect(document.activeElement).not.toBe(document.body);
    expect(container.getAttribute("tabindex")).toBe("-1");
    expectFocusableInBrowser(container);
  });
});

function LateRemoval() {
  const [keys, setKeys] = useState(["a", "b"]);
  const chips = keys.map((key) => ({ key, label: key, testId: `chip-${key}`, onClear: () => {} }));
  return (
    <div>
      <button type="button" data-test-id="remove-b" onClick={() => setKeys(["a"])}>
        remove
      </button>
      <FilterBar chips={chips} labels={{ clearChip: (l) => `移除 ${l}` }} testId="fb" />
    </div>
  );
}

describe("FilterBar stale handoff", () => {
  it("renders chip test ids", async () => {
    view = await mount(<LateRemoval />);
    expect(byTestId(view.host, "chip-a").dataset.part).toBe("filter-chip");
  });

  it("drops the handoff when onClear leaves the chip in place", async () => {
    view = await mount(<LateRemoval />);
    await clearChip(view.host, "b");
    await settle(50);
    const external = byTestId(view.host, "remove-b");
    external.focus();
    await click(external);
    expect(document.activeElement).toBe(external);
  });
});

describe("FilterBar 控件尺寸", () => {
  it("缺省 sm:控件行里的原生 Input / Select 变成 24px(h-6)", async () => {
    view = await mount(
      <FilterBar testId="fb">
        <Input aria-label="关键字" data-test-id="q" />
        <Select aria-label="状态" data-test-id="s"><option>全部</option></Select>
      </FilterBar>,
    );
    expect(byTestId(view.host, "q").dataset.size).toBe("sm");
    expect(byTestId(view.host, "q").className).toContain("h-6");
    expect(byTestId(view.host, "s").dataset.size).toBe("sm");
    expect(byTestId(view.host, "fb").querySelector('[data-part="filter-controls"]')?.getAttribute("data-size")).toBe("sm");
  });

  it("size 可覆盖;控件自己的 size 优先于栏", async () => {
    view = await mount(
      <FilterBar size="md" testId="fb">
        <Input aria-label="关键字" data-test-id="q" />
        <Input aria-label="编码" data-test-id="code" size="lg" />
      </FilterBar>,
    );
    expect(byTestId(view.host, "q").dataset.size).toBe("md");
    expect(byTestId(view.host, "code").dataset.size).toBe("lg");
  });

  it("注册了尺寸桥时,控件行经桥包一层(antd componentSize 走这里)", async () => {
    const seen: string[] = [];
    function Bridge({ size, children }: ControlSizeBridgeProps) {
      seen.push(size);
      return <div data-test-id="bridge" data-bridge-size={size}>{children}</div>;
    }
    view = await mount(
      <ControlSizeBridgeProvider bridge={Bridge}>
        <FilterBar testId="fb"><Input aria-label="关键字" data-test-id="q" /></FilterBar>
      </ControlSizeBridgeProvider>,
    );
    expect(byTestId(view.host, "bridge").dataset.bridgeSize).toBe("sm");
    expect(byTestId(view.host, "bridge").contains(byTestId(view.host, "q"))).toBe(true);
    expect(seen).toContain("sm");
  });
});

describe("FilterToggleChip", () => {
  it("FilterBar 缺省 sm 时与 FilterChip 同为 24px;aria-pressed 反映选中,点击回调", async () => {
    const onToggle = vi.fn();
    view = await mount(
      <FilterBar testId="fb" chips={[{ key: "a", label: "华东", testId: "chip", onClear: () => {} }]}>
        <FilterToggleChip label="A 级" pressed onToggle={onToggle} testId="toggle" />
      </FilterBar>,
    );
    const toggle = byTestId(view.host, "toggle");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(toggle.className.split(/\s+/)).toEqual(expect.arrayContaining(["h-6", "text-caption", "easy-hit"]));
    expect(byTestId(view.host, "chip").className).toContain("h-6");
    await click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  // 用户风险:FilterBar size="md" 时开关芯片仍是 24px caption,同一行的输入框 32px,高度 / 字号两套。
  it("高度与字号跟随控件尺寸档:FilterBar size=md 时 32px 正文字号", async () => {
    view = await mount(
      <FilterBar testId="fb" size="md">
        <FilterToggleChip label="待确认" pressed={false} onToggle={() => {}} testId="toggle" />
        <Input aria-label="关键字" data-test-id="q" />
      </FilterBar>,
    );
    const classes = byTestId(view.host, "toggle").className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["h-8", "text-body"]));
    expect(classes).not.toContain("h-6");
    expect(byTestId(view.host, "q").dataset.size).toBe("md");
  });

  // 用户风险:筛选行里开关芯片是全圆角胶囊、旁边的输入框 / 分段切换是 6px 圆角,同一行两种外形。
  it("开关芯片是筛选控件,用控件圆角;可删除的条件胶囊仍是全圆角", async () => {
    view = await mount(
      <FilterBar testId="fb" chips={[{ key: "a", label: "华东", testId: "chip", onClear: () => {} }]}>
        <FilterToggleChip label="待确认" pressed={false} onToggle={() => {}} testId="toggle" />
        <Input aria-label="关键字" />
      </FilterBar>,
    );
    const toggle = byTestId(view.host, "toggle");
    expect(toggle.className).toContain("rounded-[var(--radius-control)]");
    expect(toggle.className).not.toContain("rounded-full");
    expect(byTestId(view.host, "chip").className).toContain("rounded-full");
  });
});

describe("FilterBar className / trailing / 胶囊 ReactNode / 清除 testId", () => {
  it("className 追加到根节点,保留原有类", async () => {
    view = await mount(<FilterBar className="mb-4" testId="fb"><input /></FilterBar>);
    const bar = byTestId(view.host, "fb");
    expect(bar.className).toContain("mb-4");
    expect(bar.className).toContain("flex-col");
  });

  it("trailing 位于控件行末尾、靠右,并跟随栏的尺寸档", async () => {
    view = await mount(
      <FilterBar testId="fb" trailing={<Input aria-label="尾部" />}>
        <input data-test-id="first" />
      </FilterBar>,
    );
    const row = byTestId(view.host, "fb").querySelector('[data-part="filter-controls"]');
    const trailing = row?.querySelector<HTMLElement>('[data-part="filter-trailing"]');
    expect(trailing?.className).toContain("ml-auto");
    expect(row?.lastElementChild).toBe(trailing);
    expect(trailing?.querySelector("input")?.className).toContain("h-6");
  });

  it("放不下时整个控件换行、不削控件:控件不收缩且最宽与行同宽,靠右的操作区排最后(最先换行)", async () => {
    view = await mount(
      <FilterBar testId="fb" trailing={<button type="button" data-test-id="columns" />}>
        <SegmentedToggle value="all" options={[{ value: "all", label: "全部", count: 100 }, { value: "open", label: "待回款", count: 20 }]} onChange={() => undefined} aria-label="进度" testId="quick" />
        <input data-test-id="keyword" />
      </FilterBar>,
    );
    const row = byTestId(view.host, "fb").querySelector<HTMLElement>('[data-part="filter-controls"]');
    const tokens = row?.className.split(/\s+/) ?? [];
    // 折行 + 控件不收缩(不被压窄 / 削边);每一格(含操作区)最宽 100%,单个控件比整行宽也不伸出控件行。
    expect(tokens).toEqual(expect.arrayContaining(["flex", "flex-wrap", "[&>*]:max-w-full", "[&>:not([data-part=filter-trailing])]:shrink-0"]));
    expect(tokens.some((cls) => cls.includes("overflow-") || cls === "flex-nowrap")).toBe(false);
    // 控件是控件行的直接子节点(上面两条选择器才作用得到),操作区在最后。
    const cells = Array.from(row?.children ?? []);
    expect(cells.map((cell) => cell.getAttribute("data-test-id") ?? cell.getAttribute("data-part"))).toEqual(["quick", "keyword", "filter-trailing"]);
    const trailing = cells[2] as HTMLElement;
    expect(trailing.className.split(/\s+/)).toEqual(expect.arrayContaining(["ml-auto", "flex-wrap"]));
    // 分段切换自己不带裁剪层:换行前后描边与圆角都完整。
    expect(byTestId(view.host, "quick").outerHTML).not.toContain("overflow-");
  });

  it("ReactNode 胶囊用 textValue 拼读屏名;字符串 label 缺省即为 textValue", async () => {
    const chips = [
      { key: "a", label: <b>华东</b>, textValue: "区域：华东", onClear: () => {} },
      { key: "b", label: "本月", onClear: () => {} },
    ];
    view = await mount(<FilterBar chips={chips} testId="fb" />);
    const bar = byTestId(view.host, "fb");
    expect(bar.querySelector('[aria-label="删除筛选：区域：华东"]')).toBeTruthy();
    expect(bar.querySelector('[aria-label="删除筛选：本月"]')).toBeTruthy();
    expect(bar.querySelector('[data-part="filter-chip"] .truncate b')?.textContent).toBe("华东");
  });

  it("胶囊 × 为 `${testId}-clear`,清除全部为 `${testId}-clear-all`", async () => {
    const chips = [{ key: "a", label: "华东", testId: "chip-a", onClear: () => {} }];
    view = await mount(<FilterBar chips={chips} onClearAll={() => {}} testId="fb" />);
    const clear = byTestId(view.host, "chip-a-clear");
    expect(clear.dataset.part).toBe("filter-chip-clear");
    expect(byTestId(view.host, "fb-clear-all").dataset.part).toBe("filter-clear-all");
  });

  it("ReactNode 胶囊未给 textValue 时用通用读屏名「删除筛选」", async () => {
    view = await mount(<FilterBar chips={[{ key: "a", label: <b>华东</b>, onClear: () => {} }]} testId="fb" />);
    expect(byTestId(view.host, "fb").querySelector('[data-part="filter-chip-clear"]')?.getAttribute("aria-label")).toBe("删除筛选");
  });

  it("没有 testId 时不输出清除按钮的 data-test-id", async () => {
    view = await mount(<FilterBar chips={[{ key: "a", label: "华东", onClear: () => {} }]} onClearAll={() => {}} />);
    expect(view.host.querySelector("[data-test-id]")).toBeNull();
  });

  it("ReactNode 胶囊清除后焦点仍移交到下一个", async () => {
    function NodeHarness() {
      const [keys, setKeys] = useState(["a", "b"]);
      const chips = keys.map((key) => ({ key, label: <i>{key}</i>, textValue: key, testId: `c-${key}`, onClear: () => setKeys((prev) => prev.filter((k) => k !== key)) }));
      return <FilterBar chips={chips} testId="fb" />;
    }
    view = await mount(<NodeHarness />);
    const clearA = byTestId(view.host, "c-a-clear");
    clearA.focus();
    await click(clearA);
    expect(document.activeElement).toBe(byTestId(view.host, "c-b-clear"));
  });
});
