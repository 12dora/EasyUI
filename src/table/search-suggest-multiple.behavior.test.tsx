// @vitest-environment happy-dom
/**
 * 用户风险:按客户筛选时,用户要在同一个漏斗里一次勾上几个客户,集团(标题行)与它的分厂分层显示、各带本表行数;
 * 勾了不生效、勾一个漏斗就关、集团勾着时分厂看不出已包含、取消一个分厂却把整个集团丢了、芯片删不掉,
 * 用户只能反复开关漏斗。键盘用户要能 ↑ / ↓ + 空格逐个勾选。这里逐条守住。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { clearAsyncDataCache } from "../data/async-data-cache";
import { byTestId, click, fill, installReducedMotion, settle } from "../enterprise/behavior-test-utils";
import { clearSearchSuggestMemo, type SearchSuggest } from "./search-suggest";
import { dropdownProps, fixture, key, MULTI, openDropdown, unmountView, waitLoad, type Customer } from "./search-suggest-test-utils";

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await unmountView();
  clearSearchSuggestMemo();
});

function optionIds(host: ParentNode): string[] {
  return Array.from(host.querySelectorAll("[data-test-id='name-suggestions'] [role='option']")).map((node) => node.getAttribute("data-test-id") ?? "");
}

function check(host: ParentNode, id: string): HTMLInputElement {
  return byTestId(host, `name-suggestions-${id}-check`) as HTMLInputElement;
}

function stateOf(host: ParentNode, id: string): string | null {
  return byTestId(host, `name-suggestions-${id}`).getAttribute("data-state");
}

async function openMulti(raw: string) {
  const f = fixture();
  const props = dropdownProps();
  const mounted = await openDropdown(f.columnOf(raw, MULTI), props);
  await settle();
  return { f, props, mounted, rerender: async (next: string) => void (await openDropdown(f.columnOf(next, MULTI), props)) };
}

describe("searchColumn({ suggest: { multiple } }) 多选", () => {
  it("打开即按空串加载顶层列表:标题行在前、分厂缩进在下,右侧是计数", async () => {
    const { f, mounted } = await openMulti("");
    expect(f.load.mock.calls[0]?.[0]).toBe("");
    expect(optionIds(mounted.host)).toEqual(["g1", "b1", "b2", "c2"].map((id) => `name-suggestions-${id}`));
    expect(byTestId(mounted.host, "name-suggestions").getAttribute("aria-multiselectable")).toBe("true");
    expect(byTestId(mounted.host, "name-suggestions-g1").getAttribute("data-header")).toBe("true");
    expect((byTestId(mounted.host, "name-suggestions-b1") as HTMLElement).style.paddingLeft).toBe("24px");
    expect(byTestId(mounted.host, "name-suggestions-g1-count").textContent).toBe("1,250");
    expect(byTestId(mounted.host, "name-suggestions-c2-count").textContent).toBe("7");
  });

  it("不给 getCount 时不显示计数", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.columnOf("", { ...MULTI, getCount: undefined }), dropdownProps());
    await settle();
    expect(mounted.host.querySelector("[data-test-id$='-count']")).toBeNull();
  });

  it("勾选即一次写入全部已选 id(并清关键词),漏斗与列表都不关;已选显示为芯片", async () => {
    const { f, props, mounted, rerender } = await openMulti("");
    await click(byTestId(mounted.host, "name-suggestions-c2"));
    expect(f.patches).toEqual([{ filters: { q: [], customer_id: ["c2"] } }]);
    expect(props.close).not.toHaveBeenCalled();
    expect(byTestId(mounted.host, "name-suggestions")).toBeTruthy();
    await rerender("customer_id=c2");
    expect(check(mounted.host, "c2").checked).toBe(true);
    expect(byTestId(mounted.host, "name-chip-c2").textContent).toContain("示例精工");
    await click(byTestId(mounted.host, "name-suggestions-b1"));
    expect(f.patches.at(-1)).toEqual({ filters: { q: [], customer_id: ["c2", "b1"] } });
    await rerender("customer_id=c2&customer_id=b1");
    await click(byTestId(mounted.host, "name-suggestions-c2"));
    expect(f.patches.at(-1)).toEqual({ filters: { q: [], customer_id: ["b1"] } });
  });

  it("勾标题行:只写它的 id,分厂显示为已含并禁用,点它不写入;取消标题行后逐个勾分厂,标题行半选", async () => {
    const { f, mounted, rerender } = await openMulti("customer_id=g1");
    expect(stateOf(mounted.host, "g1")).toBe("checked");
    expect(stateOf(mounted.host, "b1")).toBe("implied");
    expect(check(mounted.host, "b1").checked).toBe(true);
    const b1 = byTestId(mounted.host, "name-suggestions-b1");
    expect(b1.getAttribute("aria-disabled")).toBe("true");
    expect(b1.getAttribute("title")).toBe("已含在所选上级中");
    await click(b1);
    expect(f.patches).toEqual([]);
    await click(byTestId(mounted.host, "name-suggestions-g1"));
    expect(f.patches).toEqual([{ filters: { q: [], customer_id: [] } }]);
    await rerender("customer_id=b2");
    expect(stateOf(mounted.host, "g1")).toBe("mixed");
    expect(check(mounted.host, "g1").indeterminate).toBe(true);
    expect(byTestId(mounted.host, "name-suggestions-g1").getAttribute("aria-checked")).toBe("mixed");
  });

  it("键盘勾已含的分厂也不写入", async () => {
    const { f, mounted } = await openMulti("customer_id=g1");
    const input = byTestId(mounted.host, "name-input") as HTMLInputElement;
    await key(input, "ArrowDown");
    await key(input, "ArrowDown");
    await key(input, " ");
    expect(f.patches).toEqual([]);
  });

  it("上级与下级同时在 URL 里(先搜到下级勾上、再勾上级):下级仍按已含显示", async () => {
    const { mounted } = await openMulti("customer_id=b1&customer_id=g1");
    expect(stateOf(mounted.host, "b1")).toBe("implied");
    expect(stateOf(mounted.host, "g1")).toBe("checked");
  });

  it("已勾部分分厂时再勾标题行:写标题行 id,去掉已被它包含的分厂,其他客户保留", async () => {
    const { f, mounted } = await openMulti("customer_id=b1&customer_id=c2");
    await click(byTestId(mounted.host, "name-suggestions-g1"));
    expect(f.patches).toEqual([{ filters: { q: [], customer_id: ["c2", "g1"] } }]);
  });

  it("芯片 × 移除即写入其余 id;URL 里不在列表中的 id 经 resolveLabels 取名字", async () => {
    const { f, mounted } = await openMulti("customer_id=g1&customer_id=c9");
    await settle();
    expect(byTestId(mounted.host, "name-chip-g1").textContent).toContain("示例集团");
    expect(byTestId(mounted.host, "name-chip-c9").textContent).toContain("远方贸易");
    await click(byTestId(mounted.host, "name-chip-c9-remove"));
    expect(f.patches).toEqual([{ filters: { customer_id: ["g1"] } }]);
  });

  it("键盘:↓ 高亮后空格 / 回车勾选高亮项;没有高亮时空格照常输入、回车按关键词检索", async () => {
    const { f, props, mounted } = await openMulti("");
    const input = byTestId(mounted.host, "name-input") as HTMLInputElement;
    const plainSpace = await key(input, " ");
    expect(plainSpace.defaultPrevented).toBe(false);
    await key(input, "ArrowDown");
    const space = await key(input, " ");
    expect(space.defaultPrevented).toBe(true);
    expect(f.patches).toEqual([{ filters: { q: [], customer_id: ["g1"] } }]);
    await key(input, "ArrowDown");
    await key(input, "ArrowDown");
    await key(input, "ArrowDown");
    await key(input, "Enter");
    expect(f.patches.at(-1)).toEqual({ filters: { q: [], customer_id: ["c2"] } });
    expect(props.close).not.toHaveBeenCalled();

    f.patches.length = 0;
    await fill(input, "型号A");
    await key(input, "Enter");
    expect(f.patches).toEqual([{ filters: { q: ["型号A"] } }]);
    expect(props.close).toHaveBeenCalledTimes(1);
  });

  it("打字过滤:只列命中的行,命中分厂时标题行(上级)不在本页则分厂按顶层显示", async () => {
    const { mounted } = await openMulti("");
    await fill(byTestId(mounted.host, "name-input") as HTMLInputElement, "示例集团二");
    await settle(80);
    expect(optionIds(mounted.host)).toEqual(["name-suggestions-b2"]);
    expect((byTestId(mounted.host, "name-suggestions-b2") as HTMLElement).style.paddingLeft).toBe("");
  });
});

describe("searchColumn({ suggest }) 记过的芯片名字", () => {
  async function tickC2() {
    const f = fixture();
    const mounted = await openDropdown(f.columnOf("", MULTI), dropdownProps());
    await fill(byTestId(mounted.host, "name-input") as HTMLInputElement, "示例精");
    await waitLoad();
    await click(byTestId(mounted.host, "name-suggestions-c2"));
    await unmountView();
  }

  async function reopenWithC2(extra: Partial<SearchSuggest<Customer>> = {}) {
    const f = fixture();
    f.load.mockResolvedValue([]);
    const mounted = await openDropdown(f.columnOf("customer_id=c2", { ...MULTI, ...extra }), dropdownProps());
    await settle();
    return { f, mounted };
  }

  it("勾过的记录重开时直接给芯片名字,不再 resolveLabels", async () => {
    await tickC2();
    const { f, mounted } = await reopenWithC2();
    expect(byTestId(mounted.host, "name-chip-c2").textContent).toContain("示例精工");
    expect(f.resolveLabels).not.toHaveBeenCalled();
  });

  it("换人 / 登出(clearAsyncDataCache)后记过的记录作废:芯片名字重新按当前身份 resolveLabels", async () => {
    await tickC2();
    clearAsyncDataCache({ refetch: false });
    const { f } = await reopenWithC2();
    expect(f.resolveLabels.mock.calls[0]?.[0]).toEqual(["c2"]);
  });

  it("按当前列的 getLabel 取不到名字的记过记录不用(别的表同参数名、结构不同):照常 resolveLabels", async () => {
    await tickC2();
    const getLabel = (c: Customer): string => {
      if (c.id === "c2") throw new Error("other shape");
      return c.name;
    };
    const { f } = await reopenWithC2({ getLabel });
    expect(f.resolveLabels.mock.calls[0]?.[0]).toEqual(["c2"]);
  });
});
