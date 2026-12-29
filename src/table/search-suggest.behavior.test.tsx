// @vitest-environment happy-dom
/**
 * 用户风险:台账按客户筛选时,用户打开表头漏斗就要看到候选,敲客户名(或拼音)边打边收窄,点一下就按这个客户筛,
 * 不必先「搜索」、再重开漏斗才出选项。
 * 建议没跟着输入出来 / 旧请求晚到盖掉新结果,用户看到的候选与输入对不上;选中后漏斗关了或关键词还留着,
 * 列表被关键词与客户叠加筛空;回车把型号当客户选,用户按型号检索不了;重开漏斗芯片只剩一串 id。这里逐条守住。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, fill, installReducedMotion, settle } from "../enterprise/behavior-test-utils";
import { advanceTimers, B1, B2, CUSTOMER_2, CUSTOMER_9, compose, DEBOUNCE, dropdownProps, fixture, freezeTimers, G1, key, openDropdown, suggestionTexts, unmountView, waitLoad, type Customer } from "./search-suggest-test-utils";
import { searchColumn } from "./table-columns";
import { parseTableQuery } from "./table-query";

beforeEach(() => installReducedMotion());

afterEach(async () => {
  vi.useRealTimers();
  await unmountView();
});

function inputOf(host: ParentNode): HTMLInputElement {
  return byTestId(host, "name-input") as HTMLInputElement;
}

describe("searchColumn({ suggest }) 建议列表", () => {
  it("打开漏斗(输入为空)立即按空串加载顶层列表", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.columnOf(""), dropdownProps());
    await settle();
    expect(f.load).toHaveBeenCalledTimes(1);
    expect(f.load.mock.calls[0]?.[0]).toBe("");
    expect(suggestionTexts(mounted.host)).toEqual([G1, B1, B2, CUSTOMER_2].map((c) => c.name));
  });

  it("输入后防抖到点才请求,建议按分组列在输入框下面;输入框是 combobox;清空输入回到顶层列表", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.columnOf(""), dropdownProps());
    await settle();
    const input = inputOf(mounted.host);
    expect(input.getAttribute("role")).toBe("combobox");
    freezeTimers();
    await fill(input, "示例");
    await advanceTimers(DEBOUNCE - 1);
    expect(f.load).toHaveBeenCalledTimes(1);
    await advanceTimers(1);
    vi.useRealTimers();
    await settle();
    expect(f.load).toHaveBeenCalledTimes(2);
    expect(f.load.mock.calls[1]?.[0]).toBe("示例");
    expect(suggestionTexts(mounted.host)).toEqual(["示例集团", "示例集团一分厂", "示例集团二分厂", "示例精工"]);
    expect(byTestId(mounted.host, "name-suggestions").querySelector("[role='group']")?.getAttribute("aria-label")).toBe("示例集团");
    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(input.getAttribute("aria-controls")).toBe(byTestId(mounted.host, "name-suggestions").id);
    await fill(input, "示例精");
    await waitLoad();
    await fill(input, "");
    await waitLoad();
    expect(f.load.mock.calls.at(-1)?.[0]).toBe("");
    expect(suggestionTexts(mounted.host)).toHaveLength(4);
  });

  it("新输入取代在途请求:旧请求被中止,晚到的结果不显示", async () => {
    const f = fixture();
    const signals: AbortSignal[] = [];
    const mounted = await openDropdown(f.columnOf(""), dropdownProps());
    await settle();
    f.load.mockImplementationOnce((_query, { signal }) => {
      signals.push(signal);
      return new Promise<readonly Customer[]>(() => undefined);
    });
    await fill(inputOf(mounted.host), "示");
    await waitLoad();
    expect(signals).toHaveLength(1);
    await fill(inputOf(mounted.host), "示例精");
    await waitLoad();
    expect(signals[0]?.aborted).toBe(true);
    expect(suggestionTexts(mounted.host)).toEqual(["示例精工"]);
  });

  it("点选建议:一次写入实体 id 并清掉关键词,漏斗不关,输入框清空", async () => {
    const f = fixture();
    const props = dropdownProps(["旧词"]);
    const mounted = await openDropdown(f.columnOf("q=旧词"), props);
    await fill(inputOf(mounted.host), "示例精");
    await waitLoad();
    await click(byTestId(mounted.host, "name-suggestions-c2"));
    expect(f.patches).toEqual([{ filters: { q: [], customer_id: ["c2"] } }]);
    expect(props.close).not.toHaveBeenCalled();
    expect(props.confirm).not.toHaveBeenCalled();
    expect(inputOf(mounted.host).value).toBe("");
    expect(mounted.host.querySelector("[data-test-id='name-suggestions']")).toBeNull();
  });

  it("↑ / ↓ 移动高亮(aria-activedescendant),回车选中高亮项", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.columnOf(""), dropdownProps());
    const input = inputOf(mounted.host);
    await fill(input, "示例");
    await waitLoad();
    await key(input, "ArrowDown");
    await key(input, "ArrowDown");
    const active = input.getAttribute("aria-activedescendant");
    expect(active && mounted.host.querySelector(`[id='${active}']`)?.textContent).toBe("示例集团一分厂");
    await key(input, "ArrowUp");
    await key(input, "ArrowUp");
    expect(mounted.host.querySelector("[role='option'][aria-selected='true']")?.textContent).toBe("示例精工");
    const enter = await key(input, "Enter");
    expect(enter.defaultPrevented).toBe(true);
    expect(f.patches).toEqual([{ filters: { q: [], customer_id: ["c2"] } }]);
  });

  it("没有高亮时回车 = 按关键词检索(只写关键词,关漏斗);Esc 先收起列表", async () => {
    const f = fixture();
    const props = dropdownProps();
    const mounted = await openDropdown(f.columnOf("customer_id=c9"), props);
    const input = inputOf(mounted.host);
    await fill(input, "示例");
    await waitLoad();
    const escape = await key(input, "Escape");
    expect(escape.defaultPrevented).toBe(true);
    expect(mounted.host.querySelector("[data-test-id='name-suggestions']")).toBeNull();
    await key(input, "Enter");
    expect(f.patches).toEqual([{ filters: { q: ["示例"] } }]);
    expect(props.close).toHaveBeenCalledTimes(1);
  });

});

describe("searchColumn({ suggest }) 输入法与状态行", () => {
  it("输入法组字中不请求,上屏后才按最终文字请求", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.columnOf(""), dropdownProps());
    const input = inputOf(mounted.host);
    await settle();
    await compose(input, "compositionstart");
    await fill(input, "shi");
    await waitLoad();
    expect(f.load).toHaveBeenCalledTimes(1);
    await fill(input, "示例精");
    await compose(input, "compositionend");
    await waitLoad();
    expect(f.load).toHaveBeenCalledTimes(2);
    expect(f.load.mock.calls[1]?.[0]).toBe("示例精");
  });

  it("没有匹配 / 加载失败:列表里一行状态,关键词检索照常可用", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.columnOf(""), dropdownProps());
    await fill(inputOf(mounted.host), "无此客户");
    await waitLoad();
    expect(byTestId(mounted.host, "name-suggestions-status").textContent).toBe("无匹配项");
    f.load.mockRejectedValueOnce(new Error("down"));
    await fill(inputOf(mounted.host), "示例");
    await waitLoad();
    expect(byTestId(mounted.host, "name-suggestions-status").getAttribute("data-status")).toBe("failed");
    await click(byTestId(mounted.host, "name-submit"));
    expect(f.patches).toEqual([{ filters: { q: ["示例"] } }]);
  });
});

describe("searchColumn({ suggest }) 漏斗收起(antd 不卸载内容)", () => {
  it("收起时清掉建议列表并中止在途请求,没提交的输入回到已应用值;重开从顶层列表开始,晚到的结果不显示", async () => {
    const f = fixture();
    const signals: AbortSignal[] = [];
    const mounted = await openDropdown(f.columnOf(""), dropdownProps());
    await fill(inputOf(mounted.host), "示例");
    await waitLoad();
    expect(suggestionTexts(mounted.host)).toHaveLength(4);
    f.load.mockImplementationOnce((_query, { signal }) => {
      signals.push(signal);
      return new Promise<readonly Customer[]>(() => undefined);
    });
    await fill(inputOf(mounted.host), "示例精");
    await waitLoad();
    await openDropdown(f.columnOf(""), { ...dropdownProps(), visible: false });
    expect(signals[0]?.aborted).toBe(true);
    expect(mounted.host.querySelector("[data-test-id='name-suggestions']")).toBeNull();
    await openDropdown(f.columnOf(""), dropdownProps());
    await settle();
    expect(inputOf(mounted.host).value).toBe("");
    expect(f.load.mock.calls.at(-1)?.[0]).toBe("");
    expect(suggestionTexts(mounted.host)).toHaveLength(4);
  });

  it("已应用关键词时收起漏斗:草稿回到已应用的关键词", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.columnOf("q=泵"), dropdownProps(["泵"]));
    await fill(inputOf(mounted.host), "泵体");
    await openDropdown(f.columnOf("q=泵"), { ...dropdownProps(["泵"]), visible: false });
    await openDropdown(f.columnOf("q=泵"), dropdownProps(["泵"]));
    expect(inputOf(mounted.host).value).toBe("泵");
  });

  it("「重置」后漏斗收起再打开:输入框为空,列表是重新加载的顶层列表,没有上次的状态行", async () => {
    const f = fixture();
    const props = dropdownProps();
    const mounted = await openDropdown(f.columnOf(""), props);
    await fill(inputOf(mounted.host), "无此客户");
    await waitLoad();
    expect(byTestId(mounted.host, "name-suggestions-status").textContent).toBe("无匹配项");
    await click(byTestId(mounted.host, "name-reset"));
    expect(props.close).toHaveBeenCalledTimes(1);
    await openDropdown(f.columnOf(""), { ...props, visible: false });
    await openDropdown(f.columnOf(""), dropdownProps());
    await settle();
    expect(inputOf(mounted.host).value).toBe("");
    expect(mounted.host.querySelector("[data-test-id='name-suggestions-status']")).toBeNull();
    expect(suggestionTexts(mounted.host)).toHaveLength(4);
  });
});

describe("searchColumn({ suggest }) 芯片与重置", () => {
  it("重开漏斗:URL 里的 id 经 resolveLabels 取回名字显示成芯片;× 移除即写入", async () => {
    const f = fixture();
    const mounted = await openDropdown(f.columnOf(`customer_id=${CUSTOMER_9.id}`), dropdownProps());
    await settle();
    expect(f.resolveLabels.mock.calls[0]?.[0]).toEqual(["c9"]);
    expect(byTestId(mounted.host, "name-chip-c9").textContent).toContain("远方贸易");
    await click(byTestId(mounted.host, "name-chip-c9-remove"));
    expect(f.patches).toEqual([{ filters: { customer_id: [] } }]);
  });

  it("「重置」关键词与实体参数一起清;图标在任一生效时高亮", async () => {
    const f = fixture();
    const props = dropdownProps(["型号"]);
    const mounted = await openDropdown(f.columnOf("q=型号&customer_id=c9"), props);
    await click(byTestId(mounted.host, "name-reset"));
    expect(f.patches).toEqual([{ filters: { q: [], customer_id: [] } }]);
    expect(props.close).toHaveBeenCalledTimes(1);
    expect(f.columnOf("").filtered).toBe(false);
    expect(f.columnOf("customer_id=c9").filtered).toBe(true);
    expect(f.columnOf("q=型号").filtered).toBe(true);
  });

  it("不带 suggest 的检索列不变:搜索走 antd 通道", async () => {
    const plain = searchColumn<{ id: string }>({ title: "名称" }, { param: "q", query: parseTableQuery("", { keys: ["q"] }), testId: "name" });
    const props = dropdownProps();
    const mounted = await openDropdown(plain, props);
    expect(inputOf(mounted.host).getAttribute("role")).toBeNull();
    await fill(inputOf(mounted.host), "泵");
    await click(byTestId(mounted.host, "name-submit"));
    expect(props.setSelectedKeys).toHaveBeenCalledWith(["泵"]);
    expect(props.confirm).toHaveBeenCalledTimes(1);
  });
});
