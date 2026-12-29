// @vitest-environment happy-dom
/**
 * 用户风险:影响面评估部件的分包加载失败(部署后旧分包 404 / 断网)时,确认框永远停在「正在评估影响…」,
 * 看不出失败也没有重试入口;确认必须保持阻断(不能在没看到影响面时放行)。
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { ConfirmActionProps } from "./confirm-action";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 评估部件的分包:`section.fail` 为真时 import 的结果读取即失败(模拟 chunk 404),否则给真实部件。
const section = vi.hoisted(() => ({ fail: true, reads: 0 }));
vi.mock("./confirm-impact-section", async () => {
  const actual = await vi.importActual<typeof import("./confirm-impact-section")>("./confirm-impact-section");
  return {
    get default() {
      section.reads += 1;
      if (section.fail) throw new Error("chunk 404");
      return actual.default;
    },
  };
});

/** 每个用例一份全新的 ConfirmAction 模块:lazyPart 的失败 / 重试计数不跨用例。 */
async function loadConfirmAction() {
  vi.resetModules();
  await import("./confirm-impact-section");
  const { ConfirmAction } = await import("./confirm-action");
  // 阻断提示走全新模块图里的 toast,监听也要取这一份
  const { toast } = await import("../toast");
  return { ConfirmAction, toast };
}

/** 条件等待:每轮在 act 里让出一次,直到条件成立;期限只是防卡死的上限,不是时序假设。 */
async function until(ready: () => boolean, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!ready()) {
    if (Date.now() > deadline) throw new Error("until: condition not met in time");
    await settle(5);
  }
}

/** 全套并行时冷编译慢:先把评估部件与 ConfirmAction 的模块图转译好,用例里的重新导入只走缓存。 */
beforeAll(async () => {
  await loadConfirmAction();
}, 60_000);

let view: MountedView | null = null;

beforeEach(() => {
  section.fail = true;
  section.reads = 0;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

const labels = { confirm: "删除", cancel: "取消", close: "关闭" };

function props(overrides: Partial<ConfirmActionProps> = {}): ConfirmActionProps {
  return { open: true, onClose: () => undefined, title: "删除客户", labels, onConfirm: () => undefined, load: async () => ({}), testId: "del", ...overrides };
}

const errorShown = () => q("[data-test-id='del-impact-error']") !== null;
const q = (selector: string) => document.body.querySelector<HTMLElement>(selector);

function buttonByText(text: string): HTMLButtonElement {
  const found = Array.from(document.body.querySelectorAll("button")).find((button) => button.textContent?.trim() === text);
  if (!found) throw new Error(`缺少按钮 ${text}`);
  return found;
}

describe("ConfirmAction — 影响面部件加载失败", { timeout: 30_000 }, () => {
  it("显示失败与重试(不停在评估中),确认保持阻断且阻断原因是「无法加载影响范围」", async () => {
    const onConfirm = vi.fn();
    const { ConfirmAction, toast } = await loadConfirmAction();
    const warn = vi.spyOn(toast, "warning").mockImplementation(() => undefined as never);
    view = await mount(<ConfirmAction {...props({ onConfirm })} />);
    await until(errorShown);
    expect(q("[data-test-id='del-impact-error']")?.textContent).toContain("无法加载影响范围");
    expect(q("[data-test-id='del-impact-loading']")).toBeNull();
    await click(buttonByText("删除"));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("无法加载影响范围");
  });

  it("点击重试且这次加载成功:换成真实影响面,失败提示消失,确认放行", async () => {
    const onConfirm = vi.fn();
    const { ConfirmAction } = await loadConfirmAction();
    view = await mount(<ConfirmAction {...props({ onConfirm, load: async () => ({ counts: [{ id: "orders", label: "关联订单", value: 3 }] }) })} />);
    await until(errorShown);
    section.fail = false;
    await click(buttonByText("重试"));
    await until(() => q("[data-test-id='del-impact-count-orders']") !== null);
    expect(q("[data-test-id='del-impact-error']")).toBeNull();
    expect(q("[data-test-id='del-impact-count-orders']")?.textContent).toContain("3");
    await click(buttonByText("删除"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("重试仍失败:回到失败态,确认仍被阻断", async () => {
    const onConfirm = vi.fn();
    const { ConfirmAction, toast } = await loadConfirmAction();
    const warn = vi.spyOn(toast, "warning").mockImplementation(() => undefined as never);
    view = await mount(<ConfirmAction {...props({ onConfirm })} />);
    await until(errorShown);
    const readsBefore = section.reads;
    await click(buttonByText("重试"));
    // 重试真的又读了一次分包,且结果回到失败态
    await until(() => section.reads > readsBefore && errorShown());
    expect(q("[data-test-id='del-impact-error']")).not.toBeNull();
    await click(buttonByText("删除"));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("无法加载影响范围");
  });
});
