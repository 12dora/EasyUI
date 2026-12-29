// @vitest-environment happy-dom
/**
 * 异步影响面:打开才评估;评估中 / 失败 / 阻断都不能确认。
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ConfirmAction, type ConfirmActionProps } from "./confirm-action";
import { CONFIRM_IMPACT_GROUP_LIMIT, type ConfirmImpact } from "./confirm-impact";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
// 影响面部件是 React.lazy:先载入模块缓存,用例里 settle 后即可断言。
beforeAll(async () => {
  await import("./confirm-impact-section");
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const labels = { confirm: "删除", cancel: "取消", close: "关闭" };

function props(overrides: Partial<ConfirmActionProps> = {}): ConfirmActionProps {
  return { open: true, onClose: () => undefined, title: "删除客户", labels, onConfirm: () => undefined, ...overrides };
}

function q<T extends Element = HTMLElement>(selector: string): T {
  const node = document.body.querySelector<T>(selector);
  if (!node) throw new Error(`缺少节点 ${selector}`);
  return node;
}

function buttonByText(text: string): HTMLButtonElement {
  const found = Array.from(document.body.querySelectorAll("button")).find((b) => b.textContent?.trim() === text);
  if (!found) throw new Error(`缺少按钮 ${text}`);
  return found;
}

const confirmBtn = () => buttonByText("删除");

describe("ConfirmAction — 异步影响面 load", () => {
  function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  it("关闭时不加载,打开才调用 load;评估中确认禁用", async () => {
    const pending = deferred<ConfirmImpact>();
    const load = vi.fn(() => pending.promise);
    view = await mount(<ConfirmAction {...props({ open: false, load })} />);
    expect(load).not.toHaveBeenCalled();
    await view.rerender(<ConfirmAction {...props({ open: true, load })} />);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(q("[data-part='confirm-impact-loading']").textContent).toBe("正在评估影响…");
    expect(confirmBtn().disabled || confirmBtn().getAttribute("aria-disabled") === "true").toBe(true);
  });

  it("成功后展示计数与分组,超过上限折成 +N,并放行确认", async () => {
    const items = Array.from({ length: CONFIRM_IMPACT_GROUP_LIMIT + 2 }, (_, i) => ({ id: `o${i}`, label: `订单 ${i}`, href: `/o/${i}` }));
    const load = vi.fn(async () => ({ n: 7 }));
    const present = (data: { n: number }): ConfirmImpact => ({ counts: [{ label: "关联订单", value: data.n }], groups: [{ title: "订单", items }] });
    view = await mount(<ConfirmAction {...props({ load, present } as Partial<ConfirmActionProps>)} />);
    await settle();
    expect(q("[data-part='confirm-impact-counts']").textContent).toContain("7");
    expect(document.body.querySelectorAll("[data-part='confirm-impact-link']").length).toBe(CONFIRM_IMPACT_GROUP_LIMIT);
    expect(q("[data-part='confirm-impact-more'] [aria-hidden]").textContent).toBe("+2");
    expect(q("[data-part='confirm-impact-more'] .sr-only").textContent).toBe("另有 2 条");
    expect(q<HTMLAnchorElement>("[data-part='confirm-impact-link'] a").getAttribute("href")).toBe("/o/0");
    expect(confirmBtn().disabled).toBe(false);
  });

  it("impact.blocked 阻断确认", async () => {
    const onConfirm = vi.fn();
    const load = async (): Promise<ConfirmImpact> => ({ blocked: "仍有未完成订单" });
    view = await mount(<ConfirmAction {...props({ load, onConfirm })} />);
    await settle();
    expect(document.body.textContent).toContain("仍有未完成订单");
    await click(confirmBtn());
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("失败时显示错误与重试,重试后成功", async () => {
    let calls = 0;
    const load = vi.fn(async (): Promise<ConfirmImpact> => {
      calls += 1;
      if (calls === 1) throw new Error("boom");
      return { counts: [{ label: "关联", value: 1 }] };
    });
    view = await mount(<ConfirmAction {...props({ load })} />);
    await settle();
    expect(document.body.textContent).toContain("无法加载影响范围");
    await click(buttonByText("重试"));
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    expect(q("[data-part='confirm-impact-counts']")).toBeTruthy();
  });

  it("影响面各部分带稳定的 testId", async () => {
    const items = Array.from({ length: CONFIRM_IMPACT_GROUP_LIMIT + 1 }, (_, i) => ({ id: `o${i}`, label: `订单 ${i}` }));
    const load = async (): Promise<ConfirmImpact> => ({
      blocked: "仍有未完成订单",
      counts: [{ id: "orders", label: "关联订单", value: 6 }, { label: "附件", value: 2 }],
      groups: [{ id: "open", title: "进行中", items }],
      warning: "不可恢复",
    });
    view = await mount(<ConfirmAction {...props({ load, testId: "del" })} />);
    await settle();
    for (const id of ["del-impact", "del-impact-blocked", "del-impact-counts", "del-impact-count-orders", "del-impact-count-1", "del-impact-group-open", "del-impact-group-open-more", "del-impact-link-o0", "del-impact-warning"]) {
      expect(q(`[data-test-id='${id}']`)).toBeTruthy();
    }
  });

  it("计数按千分位显示", async () => {
    const load = async (): Promise<ConfirmImpact> => ({ counts: [{ id: "paras", label: "段落", value: 12345 }] });
    view = await mount(<ConfirmAction {...props({ load, testId: "bulk" })} />);
    await settle();
    expect(q("[data-test-id='bulk-impact-count-paras'] dd").textContent).toBe("12,345");
  });

  it("评估中与失败也有 testId;部件加载前就显示评估中占位", async () => {
    const pending = deferred<ConfirmImpact>();
    view = await mount(<ConfirmAction {...props({ load: () => pending.promise, testId: "del" })} />);
    expect(q("[data-test-id='del-impact-loading']").textContent).toBe("正在评估影响…");
    await view.unmount();
    view = await mount(<ConfirmAction {...props({ load: () => Promise.reject(new Error("boom")), testId: "del" })} />);
    await settle();
    expect(q("[data-test-id='del-impact-error']").textContent).toContain("无法加载影响范围");
  });

  it("重新打开回到评估中:上一次放行的结果不沿用,确认先被阻断", async () => {
    const onConfirm = vi.fn();
    const second = deferred<ConfirmImpact>();
    const load = vi.fn<() => Promise<ConfirmImpact>>().mockResolvedValueOnce({ counts: [{ label: "关联", value: 1 }] }).mockReturnValueOnce(second.promise);
    view = await mount(<ConfirmAction {...props({ load, onConfirm })} />);
    await settle();
    expect(confirmBtn().disabled).toBe(false);
    await view.rerender(<ConfirmAction {...props({ open: false, load, onConfirm })} />);
    await settle();
    await view.rerender(<ConfirmAction {...props({ open: true, load, onConfirm })} />);
    expect(confirmBtn().disabled || confirmBtn().getAttribute("aria-disabled") === "true").toBe(true);
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    expect(q("[data-part='confirm-impact-loading']")).toBeTruthy();
    await click(confirmBtn());
    expect(onConfirm).not.toHaveBeenCalled();
    second.resolve({ counts: [{ label: "关联", value: 2 }] });
    await settle();
    expect(confirmBtn().disabled).toBe(false);
  });

  it("没有 load 时不渲染影响面", async () => {
    view = await mount(<ConfirmAction {...props()} />);
    expect(document.body.querySelector("[data-part^='confirm-impact']")).toBeNull();
    expect(confirmBtn().disabled).toBe(false);
  });
});
