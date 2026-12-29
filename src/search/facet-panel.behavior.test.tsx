// @vitest-environment happy-dom
/**
 * 用户风险:勾选后条件不生效 / 被重复写入、勾过的项藏进「更多」找不回、组内搜不到拼音、
 * 计数加载时选项闪空、清除按钮清错组、计数没有千分位。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { fill, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FacetPanel, type FacetPanelProps } from "./facet-panel";
import { facetVisibility, filterFacetOptions, toggleFacetValue, type FacetGroup, type FacetOption } from "./facet-panel-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

/** 原生 click():勾选框的切换与 change 由浏览器默认动作完成。 */
const click = (element: HTMLElement) => act(async () => element.click());
const q = (id: string) => view!.host.querySelector<HTMLElement>(`[data-test-id="${id}"]`);
const rows = (key: string) => [...view!.host.querySelectorAll<HTMLElement>(`[data-test-id="facets-group-${key}"] [data-part="facet-option"]`)];

const PARTS: FacetOption[] = [
  { value: "copper", label: "铜制热管散热器", count: 1234, namePinyin: "tongzhireguansanreqi", namePinyinInitials: "tzrgsrq" },
  { value: "aluminum", label: "铝制热管散热器", count: 862, namePinyin: "lvzhireguansanreqi", namePinyinInitials: "lzrgsrq" },
  { value: "vapor", label: "均热板散热器", count: 415, namePinyin: "junrebansanreqi", namePinyinInitials: "jrbsrq" },
  { value: "fin", label: "折叠散热片", count: 0, disabled: true },
];

const YEARS: FacetOption[] = Array.from({ length: 10 }, (_, index) => ({ value: String(2024 - index), label: String(2024 - index), count: 300 - index * 20 }));

function groups(overrides: Partial<Record<string, Partial<FacetGroup>>> = {}): FacetGroup[] {
  return [
    { key: "part", label: "部件", options: PARTS, selected: [], searchable: true, ...overrides.part },
    { key: "year", label: "公开年", options: YEARS, selected: [], ...overrides.year },
  ];
}

function props(overrides: Partial<FacetPanelProps> = {}): FacetPanelProps {
  return { groups: groups(), onChange: vi.fn(), testId: "facets", ...overrides };
}

describe("FacetPanel 勾选与计数", () => {
  it("counts use thousands separators and tabular numbers; checking appends, unchecking removes", async () => {
    const onChange = vi.fn();
    view = await mount(<FacetPanel {...props({ onChange, groups: groups({ part: { selected: ["vapor"] } }) })} />);
    const first = rows("part")[0]!;
    expect(first.querySelector("[data-part='facet-count']")!.textContent).toBe("1,234");
    expect(first.querySelector("[data-part='facet-count']")!.className).toContain("tabular-nums");
    await click(q("facets-group-part-option-copper")!);
    expect(onChange).toHaveBeenLastCalledWith("part", ["vapor", "copper"]);
    await click(q("facets-group-part-option-vapor")!);
    expect(onChange).toHaveBeenLastCalledWith("part", []);
  });

  it("disabled options cannot be checked, but a selected one with count 0 can still be cleared", async () => {
    view = await mount(<FacetPanel {...props()} />);
    expect((q("facets-group-part-option-fin") as HTMLInputElement).disabled).toBe(true);
    await view.rerender(<FacetPanel {...props({ groups: groups({ part: { selected: ["fin"] } }) })} />);
    expect((q("facets-group-part-option-fin") as HTMLInputElement).disabled).toBe(false);
  });

  it("each group is a labelled group; the panel is a named region", async () => {
    view = await mount(<FacetPanel {...props()} />);
    const group = q("facets-group-year")!;
    expect(group.getAttribute("role")).toBe("group");
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)!.textContent).toBe("公开年");
    expect(q("facets")!.getAttribute("aria-label")).toBe("筛选");
  });
});

describe("FacetPanel 更多 / 收起", () => {
  it("collapses after 8 by default; 更多（N）expands, 收起 folds back", async () => {
    view = await mount(<FacetPanel {...props()} />);
    expect(rows("year")).toHaveLength(8);
    const more = q("facets-group-year-more")!;
    expect(more.textContent).toBe("更多（2）");
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await click(more);
    expect(rows("year")).toHaveLength(10);
    expect(q("facets-group-year-more")!.textContent).toBe("收起");
    expect(q("facets-group-year-more")!.getAttribute("aria-expanded")).toBe("true");
  });

  it("a selected option beyond the fold stays visible while collapsed", async () => {
    view = await mount(<FacetPanel {...props({ groups: groups({ year: { selected: ["2015"] } }) })} />);
    expect(rows("year")).toHaveLength(9);
    expect(q("facets-group-year-option-2015")).not.toBeNull();
    expect(q("facets-group-year-more")!.textContent).toBe("更多（1）");
  });

  it("collapseAfter 0 never folds", async () => {
    view = await mount(<FacetPanel {...props({ groups: groups({ year: { collapseAfter: 0 } }) })} />);
    expect(rows("year")).toHaveLength(10);
    expect(q("facets-group-year-more")).toBeNull();
  });

  it("selecting an expanded tail option preserves original order and keeps checkbox DOM node & focus", async () => {
    const initial = groups({ year: { collapseAfter: 2 } });
    view = await mount(<FacetPanel {...props({ groups: initial })} />);
    await click(q("facets-group-year-more")!);
    const target = q("facets-group-year-option-2015") as HTMLInputElement;
    act(() => target.focus());
    expect(document.activeElement).toBe(target);
    await view.rerender(<FacetPanel {...props({ groups: groups({ year: { collapseAfter: 2, selected: ["2015"] } }) })} />);
    expect(rows("year").map((r) => r.title)).toEqual(YEARS.map((y) => y.label));
    expect(q("facets-group-year-option-2015")).toBe(target);
    expect(document.activeElement).toBe(target);
  });
});

describe("FacetPanel 组内搜索", () => {
  it("filters by Chinese substring and by pinyin initials, highlighting the hit; no match shows a note", async () => {
    view = await mount(<FacetPanel {...props()} />);
    const input = q("facets-group-part-search-input") as HTMLInputElement;
    expect(input.getAttribute("aria-label")).toBe("搜索部件");
    await fill(input, "热管");
    expect(rows("part").map((row) => row.textContent)).toEqual(["铜制热管散热器1,234", "铝制热管散热器862"]);
    expect(rows("part")[0]!.querySelector("mark")!.textContent).toBe("热管");
    await fill(input, "jrbsrq");
    expect(rows("part").map((row) => row.title)).toEqual(["均热板散热器"]);
    await fill(input, "水冷泵");
    expect(q("facets-group-part-no-match")!.textContent).toBe("无匹配项");
  });

  it("the search box is an sm native field that carries its own control font (no wrapper font)", async () => {
    view = await mount(<FacetPanel {...props()} />);
    const wrapper = q("facets-group-part-search")!.parentElement!;
    expect(wrapper.getAttribute("data-part")).toBe("facet-search");
    expect(wrapper.className).toBe("");
    const input = q("facets-group-part-search-input")!;
    expect(input.getAttribute("data-size")).toBe("sm");
    expect(input.className).toMatch(/(^|\s)text-body(\s|$)/);
  });

  it("groups without searchable get no search box", async () => {
    view = await mount(<FacetPanel {...props()} />);
    expect(q("facets-group-year-search")).toBeNull();
  });
});

describe("FacetPanel 加载与空", () => {
  it("first load shows a busy skeleton; a refresh keeps the old options and marks them busy", async () => {
    view = await mount(<FacetPanel {...props({ groups: groups({ year: { options: [], loading: true } }) })} />);
    expect(q("facets-group-year-loading")!.getAttribute("aria-busy")).toBe("true");
    expect(q("facets-group-year-more")).toBeNull();
    await view.rerender(<FacetPanel {...props({ groups: groups({ year: { loading: true } }) })} />);
    expect(q("facets-group-year-loading")).toBeNull();
    expect(q("facets-group-year-options")!.getAttribute("aria-busy")).toBe("true");
    expect(rows("year")).toHaveLength(8);
  });

  it("a group without options says so", async () => {
    view = await mount(<FacetPanel {...props({ groups: groups({ year: { options: [] } }) })} />);
    expect(q("facets-group-year-empty")!.textContent).toBe("无可选项");
  });
});

describe("FacetPanel 清除", () => {
  it("clear on a group falls back to onChange(key, []) and prefers onClearGroup when given", async () => {
    const onChange = vi.fn();
    const selected = groups({ part: { selected: ["copper"] }, year: { selected: ["2024", "2023"] } });
    view = await mount(<FacetPanel {...props({ onChange, groups: selected })} />);
    expect(q("facets-group-part-clear")!.getAttribute("aria-label")).toBe("清除「部件」筛选");
    await click(q("facets-group-year-clear")!);
    expect(onChange).toHaveBeenCalledWith("year", []);
    const onClearGroup = vi.fn();
    await view.rerender(<FacetPanel {...props({ onChange, onClearGroup, groups: selected })} />);
    await click(q("facets-group-part-clear")!);
    expect(onClearGroup).toHaveBeenCalledWith("part");
  });

  it("summary counts every selection; 清除全部 only with onClearAll", async () => {
    const selected = groups({ part: { selected: ["copper"] }, year: { selected: ["2024", "2023"] } });
    view = await mount(<FacetPanel {...props({ groups: selected })} />);
    expect(q("facets-summary")!.textContent).toBe("已选 3 项");
    expect(q("facets-clear-all")).toBeNull();
    const onClearAll = vi.fn();
    await view.rerender(<FacetPanel {...props({ groups: selected, onClearAll })} />);
    await click(q("facets-clear-all")!);
    expect(onClearAll).toHaveBeenCalledTimes(1);
    await view.rerender(<FacetPanel {...props({ onClearAll })} />);
    // 播报区始终挂着(同一个节点),只是变空、整行视觉隐藏;「清除全部」随之消失。
    expect(q("facets-summary")!.textContent).toBe("");
    expect(q("facets-summary")!.getAttribute("role")).toBe("status");
    expect(q("facets-clear-all")).toBeNull();
    expect(q("facets-group-year-clear")).toBeNull();
  });

  it("the status node stays mounted across 0 → N → 0 so changes are announced", async () => {
    view = await mount(<FacetPanel {...props()} />);
    const status = q("facets-summary")!;
    expect(status.getAttribute("role")).toBe("status");
    expect(status.textContent).toBe("");
    expect(status.parentElement!.className).toContain("sr-only");
    await view.rerender(<FacetPanel {...props({ groups: groups({ year: { selected: ["2024"] } }) })} />);
    expect(q("facets-summary")).toBe(status);
    expect(status.textContent).toBe("已选 1 项");
    expect(status.parentElement!.className).not.toContain("sr-only");
    await view.rerender(<FacetPanel {...props()} />);
    expect(q("facets-summary")).toBe(status);
    expect(status.textContent).toBe("");
  });

  it("labels and locale", async () => {
    view = await mount(<FacetPanel {...props({ locale: "en", labels: { less: "Fewer" }, groups: groups({ year: { selected: ["2024"] } }) })} />);
    expect(q("facets-summary")!.textContent).toBe("1 selected");
    expect(q("facets-group-year-more")!.textContent).toBe("More (2)");
    await click(q("facets-group-year-more")!);
    expect(q("facets-group-year-more")!.textContent).toBe("Fewer");
  });
});

describe("facet-panel-model", () => {
  it("toggleFacetValue does not duplicate, keeps order", () => {
    expect(toggleFacetValue(["a"], "a", true)).toEqual(["a"]);
    expect(toggleFacetValue(["a", "b", "c"], "b", false)).toEqual(["a", "c"]);
  });

  it("filterFacetOptions matches aliases and full pinyin; empty query keeps all", () => {
    const options: FacetOption[] = [{ value: "g06f", label: "G06F", count: 3, aliases: ["数据处理"] }, ...PARTS];
    expect(filterFacetOptions(options, "数据").map((o) => o.value)).toEqual(["g06f"]);
    expect(filterFacetOptions(options, "reguansan").map((o) => o.value)).toEqual(["copper", "aluminum"]);
    expect(filterFacetOptions(options, " ")).toHaveLength(options.length);
  });

  it("facetVisibility does not fold while searching", () => {
    const result = facetVisibility({ options: YEARS, selected: [], query: "20", expanded: false, collapseAfter: 3 });
    expect(result).toMatchObject({ hidden: 0, collapsible: false });
    expect(result.visible).toHaveLength(10);
  });
});
