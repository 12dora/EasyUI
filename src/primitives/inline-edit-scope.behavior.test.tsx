// @vitest-environment happy-dom
/**
 * 用户风险:一个界面里同时开着两格编辑,Esc / 保存落到另一格;一格保存进行中又打开另一格,保存结果写错地方;
 * 编辑中的那一行被移出列表后,范围一直以为有格在编辑,别的格全都打不开。
 * 钉住:范围内同一时间只有一格(打开另一格即关上一格);保存中锁住范围;卸载即让出;不在范围里各格独立。
 */
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { InlineEditScope, useInlineEdit } from "./inline-edit-scope";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function Cell({ name, busy = false }: { name: string; busy?: boolean }) {
  const edit = useInlineEdit(name, busy);
  return (
    <span data-test-id={name} data-editing={edit.editing ? "true" : "false"} data-others={edit.othersEditing ? "true" : "false"}>
      <button type="button" disabled={edit.blocked} data-test-id={`${name}-open`} onClick={edit.open}>
        修改
      </button>
      <button type="button" data-test-id={`${name}-close`} onClick={edit.close}>
        取消
      </button>
    </span>
  );
}

function Panel({ scoped = true }: { scoped?: boolean }) {
  const [busyA, setBusyA] = useState(false);
  const [showA, setShowA] = useState(true);
  const cells = (
    <>
      {showA ? <Cell name="a" busy={busyA} /> : null}
      <Cell name="b" />
    </>
  );
  return (
    <>
      <button type="button" data-test-id="toggle-busy" onClick={() => setBusyA((value) => !value)} />
      <button type="button" data-test-id="remove-a" onClick={() => setShowA(false)} />
      {scoped ? <InlineEditScope>{cells}</InlineEditScope> : cells}
    </>
  );
}

const editing = (host: ParentNode, name: string) => byTestId(host, name).getAttribute("data-editing") === "true";

describe("InlineEditScope", () => {
  it("打开 B 即关上 A;othersEditing 标出别的格在编辑", async () => {
    view = await mount(<Panel />);
    await click(byTestId(view.host, "a-open"));
    expect(editing(view.host, "a")).toBe(true);
    expect(byTestId(view.host, "b").getAttribute("data-others")).toBe("true");
    await click(byTestId(view.host, "b-open"));
    expect(editing(view.host, "a")).toBe(false);
    expect(editing(view.host, "b")).toBe(true);
    await click(byTestId(view.host, "b-close"));
    expect(editing(view.host, "b")).toBe(false);
    expect(byTestId(view.host, "a").getAttribute("data-others")).toBe("false");
  });

  it("一格保存中:别的格 blocked、打不开;保存结束解锁", async () => {
    view = await mount(<Panel />);
    await click(byTestId(view.host, "a-open"));
    await click(byTestId(view.host, "toggle-busy"));
    expect((byTestId(view.host, "b-open") as HTMLButtonElement).disabled).toBe(true);
    await click(byTestId(view.host, "toggle-busy"));
    expect((byTestId(view.host, "b-open") as HTMLButtonElement).disabled).toBe(false);
  });

  it("编辑中的格卸载即让出范围", async () => {
    view = await mount(<Panel />);
    await click(byTestId(view.host, "a-open"));
    await click(byTestId(view.host, "remove-a"));
    expect(byTestId(view.host, "b").getAttribute("data-others")).toBe("false");
  });

  it("不在范围里:各格独立", async () => {
    view = await mount(<Panel scoped={false} />);
    await click(byTestId(view.host, "a-open"));
    await click(byTestId(view.host, "b-open"));
    expect(editing(view.host, "a")).toBe(true);
    expect(editing(view.host, "b")).toBe(true);
  });
});

describe("InlineEditScope — 嵌套", () => {
  it("格子只认最近的范围:内层一格在编辑不影响外层的格", async () => {
    view = await mount(
      <InlineEditScope>
        <Cell name="outer" />
        <InlineEditScope>
          <Cell name="inner-a" />
          <Cell name="inner-b" />
        </InlineEditScope>
      </InlineEditScope>,
    );
    await click(byTestId(view.host, "inner-a-open"));
    expect(byTestId(view.host, "inner-b").getAttribute("data-others")).toBe("true");
    expect(byTestId(view.host, "outer").getAttribute("data-others")).toBe("false");
    await click(byTestId(view.host, "outer-open"));
    expect(editing(view.host, "outer")).toBe(true);
    expect(editing(view.host, "inner-a")).toBe(true);
  });
});
