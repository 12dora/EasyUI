// @vitest-environment happy-dom
/**
 * 用户风险:表格里点「修改」弹出一块小表单、行变高,「修改」也不变成「保存」;Esc 把整个对话框关掉(输入丢了);
 * 保存失败后编辑态收起、错误看不见;一张表里同时开着几格编辑,Esc / 保存落错格。
 * 钉住:原位换成输入框 +「保存」「取消」,Enter 存、Esc 只取消这一格,失败留在编辑态且错误挂在输入框上,范围内同一时间只有一格。
 */
import { act, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, fill, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "../primitives/dialog";
import { InlineEditScope } from "../primitives/inline-edit-scope";
import { UnsavedChangesProvider, useLeaveConfirmation } from "../primitives/unsaved-changes";
import { InlineEditCell, type InlineEditCellProps } from "./inline-edit-cell";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function q(testId: string): HTMLElement | null {
  return document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
}

function inputOf(testId = "cell"): HTMLInputElement {
  return byTestId(document.body, `${testId}-input`) as HTMLInputElement;
}

async function key(target: EventTarget, name: string, init: KeyboardEventInit = {}): Promise<KeyboardEvent> {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init });
  await act(async () => {
    target.dispatchEvent(event);
  });
  return event;
}

/** 受控的一格:保存成功后把值写回(宿主刷新列表的样子)。 */
function Cell({ initial = "旧用途", onSave, ...rest }: Partial<InlineEditCellProps> & { initial?: string | null }) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <InlineEditCell
      value={value}
      label="用途"
      testId="cell"
      {...rest}
      onSave={async (next) => {
        await onSave?.(next);
        setValue(next);
      }}
    />
  );
}

describe("InlineEditCell — 读态", () => {
  it("值 + 行尾「修改」链接(读屏名带格名);空值显示「—」;不可改时没有入口", async () => {
    view = await mount(
      <>
        <InlineEditCell value="补录订单" label="用途" onSave={() => undefined} testId="a" />
        <InlineEditCell value={null} label="用途" onSave={() => undefined} labels={{ edit: "补填" }} testId="b" />
        <InlineEditCell value="别人的" label="用途" editable={false} onSave={() => undefined} testId="c" />
      </>,
    );
    expect(byTestId(view.host, "a-value").textContent).toBe("补录订单");
    const edit = byTestId(view.host, "a-edit");
    expect(edit.textContent).toBe("修改");
    expect(edit.getAttribute("aria-label")).toBe("修改用途");
    expect(byTestId(view.host, "b-value").querySelector("[data-part='cell-empty']")?.textContent).toBe("—");
    expect(byTestId(view.host, "b-edit").textContent).toBe("补填");
    expect(q("c-edit")).toBeNull();
    expect(q("a-input")).toBeNull();
  });
});

describe("InlineEditCell — 原位编辑", () => {
  it("点「修改」:同一位置换成输入框(聚焦、全选、读屏名=格名)+「保存」「取消」,不出现表单", async () => {
    view = await mount(<Cell />);
    await click(byTestId(view.host, "cell-edit"));
    const input = inputOf();
    expect(input.value).toBe("旧用途");
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
    expect(document.querySelector(`label[for='${input.id}']`)?.textContent).toContain("用途");
    expect(byTestId(view.host, "cell-save").textContent).toBe("保存");
    expect(byTestId(view.host, "cell-cancel").textContent).toBe("取消");
    expect(q("cell-edit")).toBeNull();
    expect(view.host.querySelector("form")).toBeNull();
    expect(byTestId(view.host, "cell").getAttribute("data-state")).toBe("edit");
  });

  it("Enter 保存输入框原文;成功后回到读态、焦点回到「修改」", async () => {
    const onSave = vi.fn(async () => undefined);
    view = await mount(<Cell onSave={onSave} />);
    await click(byTestId(view.host, "cell-edit"));
    await fill(inputOf(), " 新用途 ");
    const enter = await key(inputOf(), "Enter");
    expect(enter.defaultPrevented).toBe(true);
    expect(onSave).toHaveBeenCalledWith(" 新用途 ");
    expect(q("cell-input")).toBeNull();
    expect(byTestId(view.host, "cell-value").textContent).toBe(" 新用途 ");
    expect(document.activeElement).toBe(byTestId(view.host, "cell-edit"));
  });

  it("输入法组字中的 Enter 不保存;Enter 不提交外层表单", async () => {
    const onSave = vi.fn(async () => undefined);
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    view = await mount(
      <form onSubmit={onSubmit}>
        <Cell onSave={onSave} />
      </form>,
    );
    await click(byTestId(view.host, "cell-edit"));
    await key(inputOf(), "Enter", { isComposing: true });
    expect(onSave).not.toHaveBeenCalled();
    // Safari / iOS:上屏的回车在 compositionend 之后到,isComposing=false、keyCode=229。
    await key(inputOf(), "Enter", { keyCode: 229 });
    expect(onSave).not.toHaveBeenCalled();
    await key(inputOf(), "Enter");
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("失焦不保存", async () => {
    const onSave = vi.fn(async () => undefined);
    view = await mount(<Cell onSave={onSave} />);
    await click(byTestId(view.host, "cell-edit"));
    await fill(inputOf(), "改了");
    await act(async () => inputOf().blur());
    expect(onSave).not.toHaveBeenCalled();
    expect(q("cell-input")).not.toBeNull();
  });

  it("Esc 只取消这一格(输入丢弃),不关外层对话框;第二次 Esc 才关对话框", async () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    view = await mount(
      <Dialog open onClose={onClose} title="生成订单号" motion="none" testId="dlg">
        <Cell onSave={onSave} />
      </Dialog>,
    );
    await click(byTestId(document.body, "cell-edit"));
    await fill(inputOf(), "草稿");
    const first = await key(inputOf(), "Escape");
    expect(first.defaultPrevented).toBe(true);
    expect(q("cell-input")).toBeNull();
    expect(byTestId(document.body, "cell-value").textContent).toBe("旧用途");
    expect(onClose).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    await key(byTestId(document.body, "cell-edit"), "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("「取消」放弃输入,再打开是原值", async () => {
    view = await mount(<Cell />);
    await click(byTestId(view.host, "cell-edit"));
    await fill(inputOf(), "草稿");
    await click(byTestId(view.host, "cell-cancel"));
    expect(q("cell-input")).toBeNull();
    await click(byTestId(view.host, "cell-edit"));
    expect(inputOf().value).toBe("旧用途");
  });
});

describe("InlineEditCell — 保存中与失败", () => {
  it("保存中:输入框不可用、「保存」转圈,Esc 不取消;失败留在编辑态,错误挂在输入框上,改动即消", async () => {
    let reject: (cause: unknown) => void = () => undefined;
    const onSave = vi.fn(() => new Promise<void>((_, fail) => (reject = fail)));
    view = await mount(<Cell onSave={onSave} errorText={(cause) => `失败:${String((cause as Error).message)}`} />);
    await click(byTestId(view.host, "cell-edit"));
    await fill(inputOf(), "新用途");
    await click(byTestId(view.host, "cell-save"));
    expect(inputOf().disabled).toBe(true);
    expect(byTestId(view.host, "cell-save").getAttribute("aria-busy")).toBe("true");
    await key(document.body, "Escape");
    expect(q("cell-input")).not.toBeNull();

    await act(async () => reject(new Error("只有生成人可以修改用途")));
    const input = inputOf();
    expect(input.disabled).toBe(false);
    expect(input.value).toBe("新用途");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const error = view.host.querySelector("[data-part='field-error']");
    expect(error?.textContent).toBe("失败:只有生成人可以修改用途");
    expect(input.getAttribute("aria-describedby")).toContain(error?.id ?? "-");
    expect(document.activeElement).toBe(input);
    // 错误不进控件下方的消息行(行高不变)。
    expect(view.host.querySelector("[data-part='field-messages']")).toBeNull();

    await fill(input, "新用途2");
    expect(inputOf().getAttribute("aria-invalid")).not.toBe("true");
    expect(view.host.querySelector("[data-part='field-error']")).toBeNull();
  });

  it("没给 errorText 时写库的缺省失败文案", async () => {
    view = await mount(<Cell onSave={() => Promise.reject(new Error("x"))} />);
    await click(byTestId(view.host, "cell-edit"));
    await click(byTestId(view.host, "cell-save"));
    expect(view.host.querySelector("[data-part='field-error']")?.textContent).toBe("保存失败，请重试");
  });

  it("validate 返回错误:不调用 onSave,留在编辑态显示错误", async () => {
    const onSave = vi.fn();
    view = await mount(<Cell onSave={onSave} validate={(next) => (next.trim() ? null : "请填写用途")} maxLength={5} />);
    await click(byTestId(view.host, "cell-edit"));
    expect(inputOf().maxLength).toBe(5);
    await fill(inputOf(), "   ");
    await key(inputOf(), "Enter");
    expect(onSave).not.toHaveBeenCalled();
    expect(view.host.querySelector("[data-part='field-error']")?.textContent).toBe("请填写用途");
    expect(q("cell-input")).not.toBeNull();
  });
});

describe("InlineEditCell — 同一范围只有一格在编辑", () => {
  function Two({ scoped }: { scoped: boolean }) {
    const cells = (
      <>
        <InlineEditCell value="甲" label="用途" onSave={() => undefined} testId="a" />
        <InlineEditCell value="乙" label="用途" onSave={() => undefined} testId="b" />
      </>
    );
    return scoped ? <InlineEditScope>{cells}</InlineEditScope> : cells;
  }

  it("范围里一格在编辑:别的格的「修改」不可用、点了也打不开;收起后恢复", async () => {
    view = await mount(<Two scoped />);
    await click(byTestId(view.host, "a-edit"));
    const other = byTestId(view.host, "b-edit");
    expect(other.getAttribute("aria-disabled")).toBe("true");
    await click(other);
    expect(q("b-input")).toBeNull();
    expect(q("a-input")).not.toBeNull();
    await key(inputOf("a"), "Escape");
    expect(byTestId(view.host, "b-edit").getAttribute("aria-disabled")).not.toBe("true");
    await click(byTestId(view.host, "b-edit"));
    expect(q("b-input")).not.toBeNull();
  });

  it("不在范围里:各格独立", async () => {
    view = await mount(<Two scoped={false} />);
    await click(byTestId(view.host, "a-edit"));
    await click(byTestId(view.host, "b-edit"));
    expect(q("a-input")).not.toBeNull();
    expect(q("b-input")).not.toBeNull();
  });
});

describe("InlineEditCell — 重复提交与失败后的焦点", () => {
  it("连按两次 Enter / Enter 后马上点「保存」:只调用一次 onSave", async () => {
    let resolve: () => void = () => undefined;
    const onSave = vi.fn(() => new Promise<void>((done) => (resolve = done)));
    view = await mount(<InlineEditCell value="旧" label="用途" onSave={onSave} testId="cell" />);
    await click(byTestId(view.host, "cell-edit"));
    const input = inputOf();
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
    await click(byTestId(view.host, "cell-save"));
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => resolve());
    expect(q("cell-input")).toBeNull();
  });

  it("同一句校验错误连报两次:每次焦点都回到输入框", async () => {
    view = await mount(<Cell initial="" validate={(next) => (next.trim() ? null : "请填写用途")} />);
    await click(byTestId(view.host, "cell-edit"));
    const save = byTestId(view.host, "cell-save");
    for (let round = 0; round < 2; round += 1) {
      await act(async () => save.focus());
      await click(save);
      expect(document.activeElement).toBe(inputOf());
      expect(view.host.querySelector("[data-part='field-error']")?.textContent).toBe("请填写用途");
    }
  });
});

describe("InlineEditCell — 自定义控件与未保存守卫", () => {
  it("renderControl:拿到受控值 / disabled / testId;onChange 后立刻 save() 存的是新值", async () => {
    const onSave = vi.fn(async () => undefined);
    view = await mount(
      <Cell
        onSave={onSave}
        renderControl={(control) => (
          <select data-test-id={control.testId} value={control.value} disabled={control.disabled} onChange={(event) => { control.onChange(event.target.value); control.save(); }}>
            <option value="旧用途">旧用途</option>
            <option value="样品单">样品单</option>
          </select>
        )}
      />,
    );
    await click(byTestId(view.host, "cell-edit"));
    const select = byTestId(view.host, "cell-input") as HTMLSelectElement;
    expect(select.value).toBe("旧用途");
    expect(document.activeElement).toBe(select);
    await act(async () => {
      select.value = "样品单";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onSave).toHaveBeenCalledWith("样品单");
  });

  function Guarded({ children }: { children: ReactNode }) {
    return (
      <UnsavedChangesProvider historyGuard={false} linkGuard={false}>
        {children}
        <Dirty />
      </UnsavedChangesProvider>
    );
  }
  function Dirty() {
    return <span data-test-id="dirty">{useLeaveConfirmation().hasUnsavedChanges ? "yes" : "no"}</span>;
  }

  it("改过才登记未保存;取消 / 保存后注销;编辑中外部刷新了值、用户没动不算改过", async () => {
    function Host() {
      const [value, setValue] = useState("A");
      return (
        <Guarded>
          <button type="button" data-test-id="refresh" onClick={() => setValue("B")} />
          <InlineEditCell value={value} label="用途" onSave={() => undefined} testId="cell" />
        </Guarded>
      );
    }
    view = await mount(<Host />);
    const dirty = () => byTestId(document.body, "dirty").textContent;
    await click(byTestId(view.host, "cell-edit"));
    expect(dirty()).toBe("no");
    await click(byTestId(view.host, "refresh"));
    expect(dirty()).toBe("no");
    await fill(inputOf(), "改了");
    expect(dirty()).toBe("yes");
    await click(byTestId(view.host, "cell-cancel"));
    expect(dirty()).toBe("no");
    await click(byTestId(view.host, "cell-edit"));
    await fill(inputOf(), "再改");
    await key(inputOf(), "Enter");
    expect(dirty()).toBe("no");
  });

});

describe("InlineEditCell — 外部变化(不可编辑、卸载)", () => {
  it("编辑中被改成不可编辑:收起并让出范围,别的格能打开", async () => {
    function Host() {
      const [editable, setEditable] = useState(true);
      return (
        <InlineEditScope>
          <button type="button" data-test-id="lock" onClick={() => setEditable(false)} />
          <InlineEditCell value="甲" label="用途" editable={editable} onSave={() => undefined} testId="a" />
          <InlineEditCell value="乙" label="用途" onSave={() => undefined} testId="b" />
        </InlineEditScope>
      );
    }
    view = await mount(<Host />);
    await click(byTestId(view.host, "a-edit"));
    expect(byTestId(view.host, "b-edit").getAttribute("aria-disabled")).toBe("true");
    await click(byTestId(view.host, "lock"));
    expect(q("a-input")).toBeNull();
    expect(q("a-edit")).toBeNull();
    expect(byTestId(view.host, "b-edit").getAttribute("aria-disabled")).not.toBe("true");
    await click(byTestId(view.host, "b-edit"));
    expect(q("b-input")).not.toBeNull();
  });

  it("保存进行中卸载:不报错,范围解锁", async () => {
    let resolve: () => void = () => undefined;
    const onSave = vi.fn(() => new Promise<void>((done) => (resolve = done)));
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    function Host() {
      const [shown, setShown] = useState(true);
      return (
        <InlineEditScope>
          <button type="button" data-test-id="remove" onClick={() => setShown(false)} />
          {shown ? <InlineEditCell value="甲" label="用途" onSave={onSave} testId="a" /> : null}
          <InlineEditCell value="乙" label="用途" onSave={() => undefined} testId="b" />
        </InlineEditScope>
      );
    }
    view = await mount(<Host />);
    await click(byTestId(view.host, "a-edit"));
    await click(byTestId(view.host, "a-save"));
    await click(byTestId(view.host, "remove"));
    await act(async () => resolve());
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(byTestId(view.host, "b-edit").getAttribute("aria-disabled")).not.toBe("true");
    await click(byTestId(view.host, "b-edit"));
    expect(q("b-input")).not.toBeNull();
  });
});
