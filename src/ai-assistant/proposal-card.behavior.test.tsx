// @vitest-environment happy-dom
/**
 * 用户风险:有错误仍能写入、提醒把人拦住、重复点击写两次、写入的不是屏幕上的内容、取消勾选的行被写入、
 * 失败后没有说明、改过的字段看不出来。
 */
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { click, settle } from "../enterprise/behavior-test-utils";
import { CONTACT, RATES, byId, card, installAiHooks, must, press, type } from "./ai-assistant.test-support";
import type { AiApplyResult, AiCheckResult, AiEntityValue, AiProposal, AiValues } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installAiHooks();

const state = () => must("card").getAttribute("data-state");

describe("AiProposalCard", () => {
  it("确认后收成一行,带记录链接;焦点留在这一行", async () => {
    const { onApply } = await card(CONTACT);
    must("card-confirm").focus();
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p1", CONTACT.values, [], {});
    expect(state()).toBe("applied");
    expect(byId("card-confirm")).toBeNull();
    expect(must("card-target").getAttribute("href")).toBe("/contacts/1");
    expect(document.activeElement).toBe(must("card"));
  });

  it("忽略后收成一行,不写入", async () => {
    const { onApply, onDismiss } = await card(CONTACT);
    await click(must("card-dismiss"));
    await settle();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onApply).not.toHaveBeenCalled();
    expect(state()).toBe("dismissed");
  });

  it("必填为空:不能确认,焦点到该字段;填上即可确认", async () => {
    const { onApply } = await card({ ...CONTACT, values: { name: "", phone: "200" } });
    expect(must("card").textContent).toContain("未识别到，请填写");
    expect(must("card").textContent).toContain("1 项需处理");
    await click(must("card-confirm"));
    expect(onApply).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(must("card-name"));
    await type("card-name", "李明");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p1", { name: "李明", phone: "200" }, ["name"], {});
  });

  it("提醒不拦确认,错误拦", async () => {
    const { onApply } = await card({ ...CONTACT, issues: [{ level: "warning", field: "phone", message: "号码较短" }] });
    expect(must("card").textContent).toContain("号码较短");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it("依赖的内容未处理:不能确认并说明先处理哪一项", async () => {
    const { onApply } = await card(CONTACT, { blockedBy: "新建客户" });
    expect(must("card").textContent).toContain("请先处理「新建客户」");
    await press(must("card-name"), "Enter", { ctrlKey: true });
    expect(onApply).not.toHaveBeenCalled();
  });

  it("Ctrl + Enter 确认;写入进行中再次触发不重复发", async () => {
    let finish: (result: AiApplyResult) => void = () => undefined;
    const onApply = vi.fn(() => new Promise<AiApplyResult>((resolve) => { finish = resolve; }));
    await card(CONTACT, { onApply });
    await press(must("card-name"), "Enter", { ctrlKey: true });
    await press(must("card-name"), "Enter", { metaKey: true });
    await click(must("card-confirm"));
    expect(onApply).toHaveBeenCalledTimes(1);
    // 写入进行中的修改不生效:写入的就是屏幕上的内容。
    await type("card-name", "改名");
    expect((must("card-name") as HTMLInputElement).value).toBe("王小明");
    await act(async () => finish({ ok: true }));
    await settle();
    expect(state()).toBe("applied");
  });

  it("单独的 Enter 不确认", async () => {
    const { onApply } = await card(CONTACT);
    await press(must("card-name"), "Enter");
    expect(onApply).not.toHaveBeenCalled();
  });

  it("业务失败给出原因与字段问题,卡片保留;抛错给通用提示", async () => {
    const onApply = vi.fn().mockResolvedValueOnce({ ok: false, message: "客户已停用", issues: [{ level: "error", field: "phone", message: "电话重复" }] }).mockRejectedValueOnce(new Error("ECONNREFUSED 10.0.0.1"));
    await card(CONTACT, { onApply });
    await click(must("card-confirm"));
    await settle();
    expect(must("card-failure").textContent).toContain("客户已停用");
    expect(must("card").textContent).toContain("电话重复");
    await type("card-phone", "300");
    await click(must("card-confirm"));
    await settle();
    expect(must("card-failure").textContent).toBe("写入失败，请重试");
    expect((must("card-phone") as HTMLInputElement).value).toBe("300");
  });

});

describe("AiProposalCard · 核对", () => {
  it("改过的字段标「已修改」并带识别值,改回即取消;与现有值不同时写出现有值", async () => {
    await card(CONTACT);
    expect(must("card").textContent).toContain("现有：100");
    expect(must("card").textContent).not.toContain("已修改");
    await type("card-phone", "300");
    expect(must("card").textContent).toContain("已修改");
    expect(must("card-phone").closest("[title]")?.getAttribute("title")).toBe("识别值：200");
    await type("card-phone", "200");
    expect(must("card").textContent).not.toContain("已修改");
  });

  it("修改后马上确认:先检查,检查出错误就不写入", async () => {
    const onCheck = vi.fn(async () => ({ issues: [{ level: "error" as const, field: "name", message: "该联系人已存在" }] }));
    const { onApply } = await card(CONTACT, { onCheck });
    await type("card-name", "李明");
    await click(must("card-confirm"));
    await settle();
    expect(onCheck).toHaveBeenCalledWith("p1", { name: "李明", phone: "200" }, ["name"], expect.any(AbortSignal), {});
    expect(onApply).not.toHaveBeenCalled();
    expect(must("card").textContent).toContain("该联系人已存在");
  });

  it("没有宿主检查时,整张卡片的服务端错误在修改后不再拦住", async () => {
    const { onApply } = await card({ ...CONTACT, issues: [{ level: "error", message: "该联系人已存在" }] });
    await click(must("card-confirm"));
    expect(onApply).not.toHaveBeenCalled();
    await type("card-name", "李明");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it("焦点进入字段给出依据,没有依据的给空", async () => {
    const onEvidence = vi.fn();
    await card(CONTACT, { onEvidence });
    await act(async () => must("card-name").focus());
    expect(onEvidence).toHaveBeenLastCalledWith({ quote: "联系人王小明" });
    await act(async () => must("card-phone").focus());
    expect(onEvidence).toHaveBeenLastCalledWith(null);
  });

  it("多个候选:未选不能确认,选中后写入所选记录", async () => {
    const { onApply } = await card({
      ...CONTACT,
      fields: [{ key: "customer", label: "客户", kind: "entity" }],
      values: { customer: null },
      matches: [{ field: "customer", noun: "客户", state: "ambiguous", candidates: [{ id: "a", label: "甲公司" }, { id: "b", label: "乙公司" }], newLabel: "丙公司" }],
    });
    expect(must("card").textContent).toContain("有 2 个相近的客户，请选择");
    await click(must("card-confirm"));
    expect(onApply).not.toHaveBeenCalled();
    await click(must("card-match-customer-choice-id:b"));
    expect(must("card-match-customer").getAttribute("data-state")).toBe("matched");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p1", { customer: { id: "b", label: "乙公司" } }, ["customer"], {});
  });
});

describe("AiProposalCard · 目标更换", () => {
  const DERIVED: Record<string, { currency: string; port: string }> = { a: { currency: "USD", port: "甲港" }, b: { currency: "EUR", port: "乙港" }, c: { currency: "CNY", port: "丙港" } };
  const ORDER: AiProposal = {
    id: "p3",
    title: "登记合同",
    state: "pending",
    fields: [
      { key: "customer", label: "客户", kind: "entity", reload: true },
      { key: "currency", label: "币种", kind: "text" },
      { key: "port", label: "目的港", kind: "text" },
    ],
    values: { customer: { id: "a", label: "甲公司" }, ...DERIVED.a },
    matches: [{ field: "customer", noun: "客户", state: "ambiguous", candidates: ["a", "b", "c"].map((id) => ({ id, label: `客户 ${id}` })) }],
  };
  /** 与内核同一规则:从识别值算起,叠加本人的修改,其余按目标重算。 */
  const answer = (values: AiValues, edited: readonly string[]): AiCheckResult => {
    const own = Object.fromEntries(edited.map((key) => [key, values[key]]));
    const target = (own.customer ?? ORDER.values.customer) as AiEntityValue;
    return { issues: [], values: { customer: target, ...DERIVED[target.id ?? "a"], ...own } };
  };
  const checker = () => vi.fn(async (_id: string, values: AiValues, edited: readonly string[]) => answer(values, edited));
  const pick = async (id: string) => {
    await click(must(`card-match-customer-choice-id:${id}`));
    await settle();
  };
  const shown = (key: string) => (must(`card-${key}`) as HTMLInputElement).value;

  it("换客户立即检查:推出的值跟着换并写明是哪些,本人改过的不动;再换一次仍按识别值重算", async () => {
    const onCheck = checker();
    const { onApply } = await card(ORDER, { onCheck });
    await type("card-port", "丁港");
    expect(onCheck).not.toHaveBeenCalled();
    await pick("b");
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(onCheck.mock.calls[0]?.[2]).toEqual(["port", "customer"]);
    expect([shown("currency"), shown("port")]).toEqual(["EUR", "丁港"]);
    expect(must("card-updated").textContent).toBe("已更新：币种");
    // 推出的值不是本人改的,不标「已修改」。
    expect(must("card-currency").closest("[title]")).toBeNull();
    await pick("c");
    expect(onCheck.mock.calls[1]?.[2]).toEqual(["port", "customer"]);
    expect(shown("currency")).toBe("CNY");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p3", { customer: { id: "c", label: "客户 c" }, currency: "CNY", port: "丁港" }, ["port", "customer"], {});
  });

  it("换回原来的客户:推出的值恢复识别值,不再算作修改", async () => {
    const { onApply } = await card(ORDER, { onCheck: checker() });
    await pick("b");
    await pick("a");
    expect(shown("currency")).toBe("USD");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p3", ORDER.values, [], {});
  });

  it("换客户后把字段改回识别值:算本人的修改,不会又被换掉", async () => {
    const { onApply } = await card(ORDER, { onCheck: checker() });
    await pick("b");
    await type("card-currency", "USD");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p3", expect.objectContaining({ currency: "USD", port: "乙港" }), ["customer", "currency"], {});
  });

  it("确认前的检查换了值:先不写入,核对后再确认才写入", async () => {
    const onCheck = vi.fn().mockRejectedValueOnce(new Error("offline")).mockImplementation(async (_id: string, values: AiValues, edited: readonly string[]) => answer(values, edited));
    const { onApply } = await card(ORDER, { onCheck });
    await pick("b");
    expect(shown("currency")).toBe("USD");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).not.toHaveBeenCalled();
    expect(shown("currency")).toBe("EUR");
    expect(must("card-updated").textContent).toContain("内容已更新，请核对后再确认");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it("写入时发现内容已更新:重新检查、显示新值并请核对,卡片保留", async () => {
    const onApply = vi.fn().mockResolvedValueOnce({ ok: false, changed: true }).mockResolvedValue({ ok: true });
    const onCheck = vi.fn(async () => ({ issues: [], values: { ...ORDER.values, port: "戊港" } }));
    await card(ORDER, { onApply, onCheck });
    await click(must("card-confirm"));
    await settle();
    expect(state()).toBe("pending");
    expect(shown("port")).toBe("戊港");
    expect(must("card-updated").textContent).toContain("内容已更新，请核对后再确认");
    expect(must("card-updated").textContent).toContain("已更新：目的港");
    expect(byId("card-failure")).toBeNull();
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenLastCalledWith("p3", { ...ORDER.values, port: "戊港" }, [], {});
    expect(state()).toBe("applied");
  });
});

describe("AiProposalCard · 问题里的链接", () => {
  it("本应用内的路径生成链接,在当前页打开;其他地址只显示文字", async () => {
    await card({
      ...CONTACT,
      issues: [
        { level: "warning", message: "该客户有未完成的询价", href: "/inquiries/7" },
        { level: "warning", field: "phone", message: "与已有联系人相同", href: "/contacts/3" },
        ...["https://example.com", "//example.com", "/\\example.com", "/\t/example.com", "javascript:alert(1)"].map((href, index) => ({ level: "warning" as const, message: `说明 ${index}`, href })),
      ],
    });
    const links = Array.from(must("card").querySelectorAll("a"));
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([["该客户有未完成的询价", "/inquiries/7"], ["与已有联系人相同", "/contacts/3"]]);
    expect(links.every((link) => link.target === "")).toBe(true);
    expect(must("card").textContent).toContain("说明 4");
  });
});

describe("AiProposalCard · 表格", () => {
  const boxes = () => Array.from(must("card-rates").querySelectorAll<HTMLInputElement>("tr[data-row-key] input[type='checkbox']"));

  it("缺值的行拦住确认;取消勾选该行后可确认,且不写入该行", async () => {
    const { onApply } = await card(RATES);
    expect(must("card-rates-issues").textContent).toContain("第 2 行 价格：未识别到，请填写");
    await click(must("card-confirm"));
    expect(onApply).not.toHaveBeenCalled();
    await click(boxes()[1]!);
    expect(must("card-rates").textContent).toContain("已选 2 / 3 行");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p2", { rates: [{ port: "甲港", price: 100 }, { port: "丙港", price: 300 }] }, ["rates"], { rates: { total: 3, kept: [0, 2], cells: [] } });
  });

  it("改一格只标这一格,提交含新值", async () => {
    const { onApply } = await card({ ...RATES, values: { rates: [{ port: "甲港", price: 100 }, { port: "乙港", price: 200 }] } });
    await type("card-rates-1-port", "丁港");
    expect(must("card-rates").querySelectorAll("[data-part='ai-cell-changed']")).toHaveLength(1);
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p2", { rates: [{ port: "甲港", price: 100 }, { port: "丁港", price: 200 }] }, ["rates"], { rates: { total: 2, kept: [0, 1], cells: [{ row: 1, column: "port" }] } });
  });
});
