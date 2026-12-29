// @vitest-environment happy-dom
/**
 * User risk(0.51.1):表单正文里最后一个输入框和下面的「取消 / 保存」贴在一起 —— 宿主忘了给表单加 `ui-stack` 时没有任何东西留这段间距。
 * 动作行自己带「紧跟字段 / 栅格 / 分区时留行距」的类(零特异性,宿主的 `mt-*` 仍能覆盖),并带稳定的 `data-part="action-row"` 供巡检定位;
 * 页脚里的动作行(不是字段的兄弟)靠选择器本身不命中,类不变、布局类也不变。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖,不构成运行时的层级反向引用)。
import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ActionRow, DialogFormActions } from "./action-row";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STACK = "[:where(form:not(.ant-form-inline)>:is([data-part=field],[data-part=form-grid],[data-part=form-section],[data-part=form-layout])+&)]:mt-[var(--ui-gap-lg,16px)]";

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const rowOf = (host: ParentNode) => {
  const row = host.querySelector<HTMLElement>('[data-part="action-row"]');
  if (!row) throw new Error("Missing action row");
  return row;
};

describe("ActionRow 的表单内行距", () => {
  it("根节点带 data-part 与「紧跟字段时留行距」的类;选择器整体在 :where() 里,只用字段行距变量", async () => {
    view = await mount(<ActionRow testId="row"><button type="button">保存</button></ActionRow>);
    const row = rowOf(view.host);
    expect(row.getAttribute("data-test-id")).toBe("row");
    expect(row.className.split(/\s+/)).toContain(STACK);
    // 零特异性:变体的选择器从头到尾包在 :where() 里;间距只有这一处 margin-top。
    expect(STACK.startsWith("[:where(") && STACK.includes("+&)]:mt-[var(--ui-gap-lg,16px)]")).toBe(true);
    expect(row.className.split(/\s+/).filter((name) => /(^|:)m[ty]-/.test(name))).toEqual([STACK]);
  });

  it("DialogFormActions 复用同一个根:同样的类与 data-part,测试 id 不变", async () => {
    view = await mount(<DialogFormActions testId="edit" cancelLabel="取消" submitLabel="保存" onCancel={() => undefined} onSubmit={() => undefined} />);
    const row = rowOf(view.host);
    expect(row.getAttribute("data-test-id")).toBe("edit");
    expect(row.className.split(/\s+/)).toContain(STACK);
    expect(row.querySelector('[data-test-id="edit-cancel"]')).not.toBeNull();
    expect(row.querySelector('[data-test-id="edit-submit"]')).not.toBeNull();
  });

  it("布局类不变(页脚里的动作行外观照旧),宿主 className 仍排在最后", async () => {
    view = await mount(<ActionRow align="between" className="mt-0" left={<span>共 3 项</span>}><button type="button">保存</button></ActionRow>);
    const names = rowOf(view.host).className.split(/\s+/).filter(Boolean);
    expect(names).toEqual(["flex", "flex-wrap", "items-center", "gap-2", "ws-sm:flex-nowrap", STACK, "justify-between", "mt-0"]);
  });
});

describe("DialogFormActions busy", () => {
  it("busy 时取消保持可聚焦(aria-disabled,非原生 disabled),点击被忽略,提交转圈", async () => {
    const onCancel = vi.fn();
    const onSubmit = vi.fn();
    view = await mount(<DialogFormActions testId="edit" cancelLabel="取消" submitLabel="保存" onCancel={onCancel} onSubmit={onSubmit} busy />);
    const cancel = byTestId(view.host, "edit-cancel") as HTMLButtonElement;
    expect(cancel.disabled).toBe(false);
    expect(cancel.getAttribute("aria-disabled")).toBe("true");
    expect(byTestId(view.host, "edit-submit").getAttribute("aria-busy")).toBe("true");
    cancel.focus();
    await click(cancel);
    await click(byTestId(view.host, "edit-submit"));
    expect(onCancel).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(cancel);
  });

  it("非 busy 时取消照常触发;cancelDisabled 仍是原生 disabled", async () => {
    const onCancel = vi.fn();
    view = await mount(<DialogFormActions testId="edit" cancelLabel="取消" submitLabel="保存" onCancel={onCancel} onSubmit={() => undefined} />);
    await click(byTestId(view.host, "edit-cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await view.rerender(<DialogFormActions testId="edit" cancelLabel="取消" submitLabel="保存" onCancel={onCancel} onSubmit={() => undefined} cancelDisabled />);
    expect((byTestId(view.host, "edit-cancel") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("DialogFormActions error", () => {
  const actions = (error?: ReactNode) => (
    <DialogFormActions testId="edit" cancelLabel="取消" submitLabel="保存" onCancel={() => undefined} onSubmit={() => undefined} error={error} />
  );

  it("没有 error 时不渲染提示;有 error 时 role=alert,排在按钮之前,testId 为 -error", async () => {
    view = await mount(actions());
    expect(view.host.querySelector('[role="alert"]')).toBeNull();
    await view.rerender(actions("提交失败,请重试"));
    const alert = byTestId(view.host, "edit-error");
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toBe("提交失败,请重试");
    const row = rowOf(view.host);
    expect(row.firstElementChild).toBe(alert);
    expect(alert.nextElementSibling).toBe(byTestId(view.host, "edit-cancel"));
  });

  it("窄屏独占一行、≥ ws-sm 占满左侧余宽;图标不进读屏", async () => {
    view = await mount(actions("提交失败"));
    const alert = byTestId(view.host, "edit-error");
    const names = alert.className.split(/\s+/);
    expect(names).toContain("basis-full");
    expect(names).toContain("ws-sm:flex-1");
    expect(names).toContain("min-w-0");
    expect(alert.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("有 error 时动作行占满页脚整行(提示才能填满左侧),无 error 时保持内容宽", async () => {
    view = await mount(actions());
    expect(rowOf(view.host).className.split(/\s+/)).not.toContain("w-full");
    await view.rerender(actions("保存失败"));
    expect(rowOf(view.host).className.split(/\s+/)).toContain("w-full");
  });

  it("error 按 hasContent 判定:0 照常显示;true / 空数组 / 空串 / false 不渲染", async () => {
    view = await mount(actions(0));
    expect(byTestId(view.host, "edit-error").textContent).toBe("0");
    for (const empty of [true, [], "", false]) {
      await view.rerender(actions(empty));
      expect(view.host.querySelector('[role="alert"]')).toBeNull();
      expect(rowOf(view.host).className.split(/\s+/)).not.toContain("w-full");
    }
  });

  it("error 清空后提示消失,按钮不受影响", async () => {
    const onSubmit = vi.fn();
    view = await mount(<DialogFormActions testId="edit" cancelLabel="取消" submitLabel="保存" onCancel={() => undefined} onSubmit={onSubmit} error="失败" />);
    await view.rerender(<DialogFormActions testId="edit" cancelLabel="取消" submitLabel="保存" onCancel={() => undefined} onSubmit={onSubmit} error={null} />);
    expect(view.host.querySelector('[role="alert"]')).toBeNull();
    await click(byTestId(view.host, "edit-submit"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("提交按钮用 aria-describedby 指向失败提示;无提示时不带,宿主自带的描述保留", async () => {
    view = await mount(<DialogFormActions testId="edit" cancelLabel="取消" submitLabel="保存" onCancel={() => undefined} onSubmit={() => undefined} error="失败" />);
    const errorId = byTestId(view.host, "edit-error").id;
    expect(errorId).not.toBe("");
    expect(byTestId(view.host, "edit-submit").getAttribute("aria-describedby")).toBe(errorId);
    await view.rerender(<DialogFormActions testId="edit" cancelLabel="取消" submitLabel="保存" onCancel={() => undefined} onSubmit={() => undefined} error={null} />);
    expect(byTestId(view.host, "edit-submit").hasAttribute("aria-describedby")).toBe(false);
    await view.rerender(
      <DialogFormActions testId="edit" cancelLabel="取消" submitLabel="保存" onCancel={() => undefined} onSubmit={() => undefined} error="失败" submitButtonProps={{ "aria-describedby": "hint" }} />,
    );
    expect(byTestId(view.host, "edit-submit").getAttribute("aria-describedby")).toBe(`hint ${byTestId(view.host, "edit-error").id}`);
  });
});
