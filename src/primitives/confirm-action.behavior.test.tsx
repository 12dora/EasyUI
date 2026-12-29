// @vitest-environment happy-dom
/**
 * 用户风险:危险操作的确认框一旦默认焦点落在「确认」上、或输入确认能被绕过、或失败后静默关闭,
 * 用户就会误删数据或以为操作已成功。这里逐条钉住:焦点、阻断、busy、成功/失败流程与重开清空。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, fill, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ConfirmAction, type ConfirmActionProps } from "./confirm-action";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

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
// ConfirmAction 不把 testId 交给 Dialog,Dialog 也不再输出固定的 app-dialog-* id:按结构取标题行 × 与遮罩。
const CLOSE_X = "[role='dialog'] button[aria-label='关闭']";
const OVERLAY = "[data-dialog-phase] > [class*='bg-overlay-scrim']";
const cancelBtn = () => buttonByText("取消");

async function pressEnter(el: HTMLElement) {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
}

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const typeToConfirm = { expected: "ACME", label: "输入客户名称以确认", placeholder: "ACME", mismatchReason: "名称不一致" };

describe("ConfirmAction — 结构", () => {
  it("size 与 Dialog.size 同一套,可取 lg / xl", async () => {
    view = await mount(<ConfirmAction {...props({ size: "xl" })} />);
    expect(q("[role='dialog']").className).toContain("max-w-5xl");
    await view.unmount();
    view = await mount(<ConfirmAction {...props()} />);
    expect(q("[role='dialog']").className).toContain("max-w-md");
  });

  it("渲染标题、说明与后果列表,testId 落在正文与确认按钮", async () => {
    view = await mount(
      <ConfirmAction {...props({ description: "删除后无法恢复", consequences: ["移除 3 条联系人", "撤销 2 个共享"], testId: "del" })} />,
    );
    expect(q("[role='dialog']").textContent).toContain("删除客户");
    expect(q("[data-part='confirm-description']").className).toContain("text-ink-soft");
    expect(q("[data-part='confirm-consequences']").className).toContain("space-y-1");
    expect(document.body.querySelectorAll("[data-part='confirm-consequence']")).toHaveLength(2);
    expect(q("[data-test-id='del']").getAttribute("data-part")).toBe("confirm-action");
    expect(q("[data-test-id='del-actions-submit']")).toBe(confirmBtn());
  });

  it("没有后果时不渲染列表", async () => {
    view = await mount(<ConfirmAction {...props()} />);
    expect(document.body.querySelector("[data-part='confirm-consequences']")).toBeNull();
    expect(document.body.querySelector("[data-part='confirm-text-input']")).toBeNull();
  });

  it("tone 默认 danger,可切换为 primary", async () => {
    view = await mount(<ConfirmAction {...props()} />);
    expect(confirmBtn().className).toContain("bg-[rgb(var(--signal-ink))]");
    await view.rerender(<ConfirmAction {...props({ tone: "primary" })} />);
    expect(confirmBtn().className).toContain("bg-action");
    expect(confirmBtn().className).not.toContain("--signal");
  });
});

describe("ConfirmAction — 确认流程", () => {
  it("同步 onConfirm:调用后立即关闭", async () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    view = await mount(<ConfirmAction {...props({ onConfirm, onClose })} />);
    await click(confirmBtn());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("异步 onConfirm:确认中 busy(关闭入口禁用),resolve 后关闭", async () => {
    const d = deferred();
    const onClose = vi.fn();
    view = await mount(<ConfirmAction {...props({ onConfirm: () => d.promise, onClose })} />);
    await click(confirmBtn());
    const closeX = q<HTMLButtonElement>(CLOSE_X);
    expect(closeX.disabled).toBe(false);
    expect(closeX.getAttribute("aria-disabled")).toBe("true");
    await click(closeX);
    expect(onClose).not.toHaveBeenCalled();
    expect(cancelBtn().disabled).toBe(false);
    expect(cancelBtn().getAttribute("aria-disabled")).toBe("true");
    expect(confirmBtn().getAttribute("aria-busy")).toBe("true");
    expect(confirmBtn().getAttribute("aria-disabled")).toBe("true");
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => d.resolve());
    await settle();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("异步失败:留在对话框,busy 解除,错误交给 onError", async () => {
    const d = deferred();
    const onClose = vi.fn();
    const onError = vi.fn();
    view = await mount(<ConfirmAction {...props({ onConfirm: () => d.promise, onClose, onError })} />);
    await click(confirmBtn());
    const error = new Error("权限不足");
    await act(async () => d.reject(error));
    await settle();
    expect(onClose).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(error);
    expect(confirmBtn().disabled).toBe(false);
    expect(q<HTMLButtonElement>(CLOSE_X).disabled).toBe(false);
  });

  it("同步抛错:不关闭,交给 onError", async () => {
    const onClose = vi.fn();
    const onError = vi.fn();
    view = await mount(
      <ConfirmAction
        {...props({
          onConfirm: () => {
            throw new Error("x");
          },
          onClose,
          onError,
        })}
      />,
    );
    await click(confirmBtn());
    expect(onClose).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("取消按钮调用 onClose", async () => {
    const onClose = vi.fn();
    view = await mount(<ConfirmAction {...props({ onClose })} />);
    await click(cancelBtn());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("ConfirmAction — 输入确认与阻断", () => {
  it("未匹配时阻断,匹配(去首尾空格)后放行,Enter 只在匹配时提交", async () => {
    const onConfirm = vi.fn();
    view = await mount(<ConfirmAction {...props({ onConfirm, confirmText: typeToConfirm })} />);
    const field = q<HTMLInputElement>("[data-part='confirm-text-input']");
    expect(field.getAttribute("placeholder")).toBe("ACME");
    expect(confirmBtn().getAttribute("aria-disabled")).toBe("true");
    await click(confirmBtn());
    await pressEnter(field);
    expect(onConfirm).not.toHaveBeenCalled();
    await fill(field, "  ACME ");
    expect(confirmBtn().getAttribute("aria-disabled")).toBeNull();
    await pressEnter(field);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("外部 blockedReason 优先,即便输入已匹配也阻断", async () => {
    const onConfirm = vi.fn();
    view = await mount(<ConfirmAction {...props({ onConfirm, confirmText: typeToConfirm, blockedReason: "无删除权限" })} />);
    await fill(q<HTMLInputElement>("[data-part='confirm-text-input']"), "ACME");
    expect(confirmBtn().getAttribute("aria-disabled")).toBe("true");
    await click(confirmBtn());
    await pressEnter(q("[data-part='confirm-text-input']"));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("重新打开时清空已输入文本", async () => {
    view = await mount(<ConfirmAction {...props({ confirmText: typeToConfirm })} />);
    await fill(q<HTMLInputElement>("[data-part='confirm-text-input']"), "ACME");
    await view.rerender(<ConfirmAction {...props({ open: false, confirmText: typeToConfirm })} />);
    await settle(400);
    await view.rerender(<ConfirmAction {...props({ confirmText: typeToConfirm })} />);
    await settle();
    expect(q<HTMLInputElement>("[data-part='confirm-text-input']").value).toBe("");
    expect(confirmBtn().getAttribute("aria-disabled")).toBe("true");
  });
});

describe("ConfirmAction — 初始焦点", () => {
  it("无输入确认时焦点落在取消,而不是危险的确认按钮", async () => {
    view = await mount(<ConfirmAction {...props()} />);
    await settle();
    expect(document.activeElement).toBe(cancelBtn());
  });

  it("有输入确认时焦点落在输入框", async () => {
    view = await mount(<ConfirmAction {...props({ confirmText: typeToConfirm })} />);
    await settle();
    expect(document.activeElement).toBe(q("[data-part='confirm-text-input']"));
  });
});

describe("ConfirmAction — 未传 onError 时不吞错", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("异步失败交给 reportError,对话框保持打开", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const d = deferred();
    const onClose = vi.fn();
    view = await mount(<ConfirmAction {...props({ onConfirm: () => d.promise, onClose })} />);
    await click(confirmBtn());
    const error = new Error("网络错误");
    await act(async () => d.reject(error));
    await settle();
    expect(reportError).toHaveBeenCalledWith(error);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("同步抛错同样交给 reportError", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const error = new Error("x");
    view = await mount(
      <ConfirmAction
        {...props({
          onConfirm: () => {
            throw error;
          },
        })}
      />,
    );
    await click(confirmBtn());
    expect(reportError).toHaveBeenCalledWith(error);
  });

  it("没有 reportError 时退回微任务重新抛出", async () => {
    vi.stubGlobal("reportError", undefined);
    // 转发给真实 queueMicrotask(React act 也依赖它),只把抛出的错误收集起来,避免测试进程未捕获异常。
    const original = globalThis.queueMicrotask.bind(globalThis);
    const thrown: unknown[] = [];
    vi.stubGlobal("queueMicrotask", (cb: () => void) =>
      original(() => {
        try {
          cb();
        } catch (e) {
          thrown.push(e);
        }
      }),
    );
    const error = new Error("y");
    view = await mount(
      <ConfirmAction
        {...props({
          onConfirm: () => {
            throw error;
          },
        })}
      />,
    );
    await click(confirmBtn());
    await settle();
    expect(thrown).toContain(error);
  });
});

describe("ConfirmAction — busy 时取消 / 确认保持可聚焦", () => {
  it("确认中取消仍是 tab 停靠点:焦点不掉,点击不关闭", async () => {
    const d = deferred();
    const onClose = vi.fn();
    view = await mount(<ConfirmAction {...props({ onConfirm: () => d.promise, onClose })} />);
    await settle();
    await click(confirmBtn());
    cancelBtn().focus();
    expect(document.activeElement).toBe(cancelBtn());
    await click(cancelBtn());
    expect(onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(cancelBtn());
    await act(async () => d.resolve());
    await settle();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("ConfirmAction — 失败后焦点留在对话框内", () => {
  it("失败后焦点回到确认按钮", async () => {
    const d = deferred();
    view = await mount(<ConfirmAction {...props({ onConfirm: () => d.promise, onError: () => undefined })} />);
    await settle();
    confirmBtn().focus();
    await click(confirmBtn());
    await act(async () => d.reject(new Error("z")));
    await settle();
    expect(document.activeElement).toBe(confirmBtn());
    expect(q("[role='dialog']").contains(document.activeElement)).toBe(true);
  });

  it("输入确认:Enter 提交失败后焦点回到输入框", async () => {
    const d = deferred();
    view = await mount(<ConfirmAction {...props({ onConfirm: () => d.promise, onError: () => undefined, confirmText: typeToConfirm })} />);
    await settle();
    const field = q<HTMLInputElement>("[data-part='confirm-text-input']");
    await fill(field, "ACME");
    field.focus();
    await pressEnter(field);
    expect(field.disabled).toBe(false);
    expect(field.readOnly).toBe(true);
    expect(document.activeElement).toBe(field);
    await act(async () => d.reject(new Error("z")));
    await settle();
    expect(document.activeElement).toBe(field);
  });
});

describe("ConfirmAction — dismissible", () => {
  it("dismissible={false}:无 ×,Esc / 遮罩不关闭,取消按钮仍可离开", async () => {
    const onClose = vi.fn();
    view = await mount(<ConfirmAction {...props({ onClose, dismissible: false })} />);
    expect(document.body.querySelector(CLOSE_X)).toBeNull();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    await act(async () => q(OVERLAY).click());
    expect(onClose).not.toHaveBeenCalled();
    await click(cancelBtn());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("缺省仍可关闭:有 ×,Esc 调用 onClose", async () => {
    const onClose = vi.fn();
    view = await mount(<ConfirmAction {...props({ onClose })} />);
    expect(document.body.querySelector(CLOSE_X)).not.toBeNull();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("ConfirmAction footerStart", () => {
  it("底栏左侧放宿主内容,动作按钮照常可用", async () => {
    view = await mount(<ConfirmAction {...props({ footerStart: <span data-test-id="queue-nav">剩余 3 条</span> })} />);
    const actions = q('[data-part="confirm-actions"]');
    expect(actions.querySelector('[data-test-id="queue-nav"]')?.textContent).toBe("剩余 3 条");
    expect(actions.firstElementChild?.contains(actions.querySelector('[data-test-id="queue-nav"]'))).toBe(true);
    expect(confirmBtn()).toBeTruthy();
  });

  it("不给时底栏结构不变", async () => {
    view = await mount(<ConfirmAction {...props()} />);
    expect(q('[data-part="confirm-actions"]').className).toBe("contents");
  });
});
