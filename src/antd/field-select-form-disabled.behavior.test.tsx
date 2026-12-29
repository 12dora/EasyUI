// @vitest-environment happy-dom
/**
 * 用户风险:`Form disabled`(保存中 / 只读)时,依赖父值的下拉仍把唯一候选自动写进字段,
 * 或在表单变为忙碌后才到达的请求结果写进字段。渲染真实 antd Form + Select 逐条守住。
 */
import { Form } from "antd";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityPicker } from "./entity-picker";
import { FieldSelect } from "./field-adapter-select";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Site {
  id: string;
  name: string;
}

const ONLY: Site = { id: "s1", name: "上海仓库" };

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("FieldSelect — Form disabled 时不自动选中", () => {
  it("禁用的表单:父值有效、唯一选项、值为空,也不提交", async () => {
    const spy = vi.fn();
    view = await mount(
      <Form disabled>
        <FieldSelect parentValue="a" options={[{ value: "a", label: "甲" }]} onChange={spy} />
      </Form>,
    );
    await settle();
    expect(spy).not.toHaveBeenCalled();
  });

  it("表单恢复可用后才自动选中", async () => {
    const spy = vi.fn();
    function Toggle() {
      const [busy, setBusy] = useState(true);
      return (
        <Form disabled={busy}>
          <button type="button" data-test-id="free" onClick={() => setBusy(false)} />
          <FieldSelect parentValue="a" options={[{ value: "a", label: "甲" }]} onChange={spy} />
        </Form>
      );
    }
    view = await mount(<Toggle />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
    await click(byTestId(view.host, "free"));
    await settle();
    expect(spy).toHaveBeenCalledWith("a", expect.anything(), { source: "auto" });
  });
});

describe("EntityPicker — Form disabled 时不自动选中", () => {
  it("禁用的表单:不加载、不提交", async () => {
    const spy = vi.fn();
    const load = vi.fn(async () => [ONLY]);
    view = await mount(
      <Form disabled>
        <EntityPicker<Site> load={load} getLabel={(site) => site.name} parentValue="a" value={null} onChange={spy} />
      </Form>,
    );
    await settle();
    expect(load).not.toHaveBeenCalled();
    expect(spy).not.toHaveBeenCalled();
  });

  it("请求在途时表单变为忙碌:结果到达也不写值", async () => {
    const spy = vi.fn();
    let release: (items: Site[]) => void = () => undefined;
    const load = vi.fn(() => new Promise<Site[]>((resolve) => (release = resolve)));
    function Busy() {
      const [busy, setBusy] = useState(false);
      return (
        <Form disabled={busy}>
          <button type="button" data-test-id="busy" onClick={() => setBusy(true)} />
          <EntityPicker<Site> load={load} getLabel={(site) => site.name} parentValue="a" value={null} onChange={spy} />
        </Form>
      );
    }
    view = await mount(<Busy />);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "busy"));
    release([ONLY]);
    await settle();
    expect(spy).not.toHaveBeenCalled();
  });
});
