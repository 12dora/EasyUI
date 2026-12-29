// @vitest-environment happy-dom
/**
 * 用户风险:分步表单各步各管各的,宿主手拼 Steps + 多个 Form:下一步不校验就走、换步后焦点掉到 body、
 * 进行中重复提交、改了一半离开不提示。这里渲染真实 antd Form,钉住 StepsForm 的步骤流转:
 * 每步校验后才前进、步骤 onFinish 返回 false 停留且期间 busy 不重入、换步焦点、面板语义、合并值提交、
 * 受控 current、紧凑头部与中英文文案、未保存守卫。服务端报错与跨步校验见 steps-form-errors.behavior.test.tsx。
 */
import { act, useState } from "react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { UnsavedChangesProvider, useLeaveConfirmation, type LeaveConfirmation } from "../primitives/unsaved-changes";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { STEPS_FORM_LABEL_CATALOG } from "./steps-form-labels";
import { back, current, inputOf, next, panelOf, stepState, submitForm, toLastStep, Wizard } from "./steps-form.test-harness";
import { drainHistoryGuard } from "../primitives/unsaved-changes-history-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

// 脏 Provider 卸载后守卫还有两段延迟计时,等它们在 window 还在时走完,别落到测试环境拆除之后。
afterAll(drainHistoryGuard);

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("StepsForm 校验与前进", () => {
  it("下一步先校验本步:失败停留并出本步错误汇总、Stepper 标 error;填好后前进", async () => {
    const stepOneFinish = vi.fn();
    view = await mount(<Wizard stepOneFinish={stepOneFinish} />);
    const host = view.host;
    expect(current(host)).toBe("base");
    expect(stepState(host, "base")).toBe("current");

    await next(host);
    expect(current(host)).toBe("base");
    expect(stepOneFinish).not.toHaveBeenCalled();
    expect(byTestId(host, "wizard-step-base-errors").textContent).toContain("编码为必填项");
    expect(stepState(host, "base")).toBe("error");

    await fill(inputOf(host, "code"), "R-01");
    await settle(30);
    // 改对后汇总条目随之消失
    expect(host.querySelector("[data-test-id='wizard-step-base-errors']")).toBeNull();
    await next(host);
    expect(stepOneFinish).toHaveBeenCalledWith({ code: "R-01" }, expect.objectContaining({ setErrors: expect.any(Function) }));
    expect(current(host)).toBe("contact");
    expect(stepState(host, "base")).toBe("done");
    expect(panelOf(host, "base").hidden).toBe(true);
  });

});

describe("StepsForm 面板语义与焦点", () => {
  it("面板是带步骤标题可及名的 group,不是 tabpanel,不进 Tab 序列;未到达的步骤也已挂上(隐藏 + inert)", async () => {
    view = await mount(<Wizard />);
    const host = view.host;
    const panel = panelOf(host, "base");
    expect(panel.getAttribute("role")).toBe("group");
    expect(panel.getAttribute("tabindex")).toBe("-1");
    expect(document.getElementById(panel.getAttribute("aria-labelledby") ?? "")?.textContent).toBe("基本信息");
    expect(host.querySelector("[role='tabpanel']")).toBeNull();
    const later = panelOf(host, "confirm");
    expect(later.hidden).toBe(true);
    expect(later.hasAttribute("inert")).toBe(true);
  });

  it("步骤 onFinish 进行中按钮 busy、上一步禁用、重复点击 / 回车不重入;返回 false 停在本步", async () => {
    let resolve: (value: boolean) => void = () => undefined;
    const stepTwoFinish = vi.fn(() => new Promise<boolean>((done) => (resolve = done)));
    view = await mount(<Wizard stepTwoFinish={stepTwoFinish} />);
    const host = view.host;
    await fill(inputOf(host, "code"), "R-01");
    await next(host);
    await next(host);
    expect(byTestId(host, "wizard-next").getAttribute("aria-busy")).toBe("true");
    expect(byTestId(host, "wizard-prev").hasAttribute("disabled")).toBe(true);
    await next(host);
    await submitForm(host, "contact");
    expect(stepTwoFinish).toHaveBeenCalledTimes(1);
    await act(async () => resolve(false));
    await settle(30);
    expect(current(host)).toBe("contact");
    expect(byTestId(host, "wizard-next").getAttribute("aria-busy")).toBeNull();
  });

  it("换步后焦点落到新步骤面板:上一步(按钮随之卸载)与回车隐式提交都不掉到 body", async () => {
    view = await mount(<Wizard />);
    const host = view.host;
    await fill(inputOf(host, "code"), "R-01");
    await act(async () => inputOf(host, "code").focus());
    await submitForm(host, "base");
    expect(current(host)).toBe("contact");
    expect(document.activeElement).toBe(panelOf(host, "contact"));
    await act(async () => byTestId(host, "wizard-prev").focus());
    await back(host);
    expect(current(host)).toBe("base");
    expect(document.activeElement).toBe(panelOf(host, "base"));
  });

  it("换步动效复用 TabSwitch 入场类:前进 forward、后退 backward;减少动态不播", async () => {
    installReducedMotion(false);
    view = await mount(<Wizard />);
    const host = view.host;
    expect(panelOf(host, "base").className).not.toContain("easy-tab-switch-enter");
    await fill(inputOf(host, "code"), "R-01");
    await next(host);
    expect(panelOf(host, "contact").className).toContain("easy-tab-switch-enter-forward");
    await back(host);
    expect(panelOf(host, "base").className).toContain("easy-tab-switch-enter-backward");
    expect(panelOf(host, "contact").className).not.toContain("easy-tab-switch-enter");
    await view.unmount();
    installReducedMotion(true);
    view = await mount(<Wizard />);
    await fill(inputOf(view.host, "code"), "R-01");
    await next(view.host);
    expect(panelOf(view.host, "contact").className).not.toContain("easy-tab-switch-enter");
  });

  it("首屏不抢焦点", async () => {
    view = await mount(<Wizard />);
    expect(document.activeElement).toBe(document.body);
  });

});

describe("StepsForm 值与当前步", () => {
  it("上一步不校验并保留已填值与校验错误;提交时以各步合并值调用 onFinish", async () => {
    const onFinish = vi.fn();
    view = await mount(<Wizard onFinish={onFinish} />);
    const host = view.host;
    await fill(inputOf(host, "code"), "R-01");
    await next(host);
    await fill(inputOf(host, "contact"), "");
    await next(host);
    expect(byTestId(host, "contact-field").textContent).toContain("联系人为必填项");
    await back(host);
    expect(current(host)).toBe("base");
    expect(inputOf(host, "code").value).toBe("R-01");
    await next(host);
    // 隐藏期间保留了规则报错
    expect(byTestId(host, "contact-field").textContent).toContain("联系人为必填项");
    await fill(inputOf(host, "contact"), "李四");
    await next(host);
    expect(byTestId(host, "wizard-submit").textContent).toBe("提交");
    await fill(inputOf(host, "note"), "加急");
    await next(host, "submit");
    expect(onFinish).toHaveBeenCalledWith({ code: "R-01", contact: "李四", note: "加急" }, expect.anything());
  });

  it("受控 current:只发 onCurrentChange,宿主拒绝则不换步、接受或外部设置则换步", async () => {
    const onCurrentChange = vi.fn();
    let setFromOutside: (index: number) => void = () => undefined;
    function Controlled({ max }: { max: number }) {
      const [step, setStep] = useState(0);
      setFromOutside = setStep;
      return <Wizard current={step} onCurrentChange={(index) => (onCurrentChange(index), index <= max && setStep(index))} />;
    }
    view = await mount(<Controlled max={0} />);
    const host = view.host;
    await fill(inputOf(host, "code"), "R-01");
    await next(host);
    expect(onCurrentChange).toHaveBeenCalledWith(1);
    expect(current(host)).toBe("base");
    await view.rerender(<Controlled max={2} />);
    await next(host);
    expect(current(host)).toBe("contact");
    await act(async () => setFromOutside(2));
    expect(current(host)).toBe("confirm");
    expect(panelOf(host, "confirm").hidden).toBe(false);
  });

});

describe("StepsForm 头部、文案与未保存守卫", () => {
  it("紧凑版式换成一行步序 + 标题;英文文案", async () => {
    view = await mount(
      <CompactLayoutProvider compact>
        <Wizard locale="en" />
      </CompactLayoutProvider>,
    );
    const host = view.host;
    expect(byTestId(host, "wizard-header").textContent).toBe("Step 1 of 3基本信息");
    expect(host.querySelector("[data-part='stepper']")).toBeNull();
    expect(byTestId(host, "wizard-next").textContent).toBe("Next");
  });

  it("任一步有改动即登记未保存;最终提交成功后解除", async () => {
    const gate: { current: LeaveConfirmation | null } = { current: null };
    function Probe() {
      gate.current = useLeaveConfirmation();
      return null;
    }
    view = await mount(
      <UnsavedChangesProvider>
        <Wizard />
        <Probe />
      </UnsavedChangesProvider>,
    );
    const host = view.host;
    expect(gate.current?.hasUnsavedChanges).toBe(false);
    await toLastStep(host);
    expect(gate.current?.hasUnsavedChanges).toBe(true);
    await next(host, "submit");
    expect(gate.current?.hasUnsavedChanges).toBe(false);
  });

  it("最终提交进行中又改了字段:提交成功后仍保留未保存", async () => {
    let resolve: () => void = () => undefined;
    const onFinish = vi.fn(() => new Promise<void>((done) => (resolve = done)));
    const gate: { current: LeaveConfirmation | null } = { current: null };
    function Probe() {
      gate.current = useLeaveConfirmation();
      return null;
    }
    view = await mount(
      <UnsavedChangesProvider>
        <Wizard onFinish={onFinish} />
        <Probe />
      </UnsavedChangesProvider>,
    );
    const host = view.host;
    await toLastStep(host);
    await next(host, "submit");
    await fill(inputOf(host, "note"), "晚到的改动");
    await act(async () => resolve());
    await settle(30);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(gate.current?.hasUnsavedChanges).toBe(true);
  });

  it("文案目录中英键一致", () => {
    expect(Object.keys(STEPS_FORM_LABEL_CATALOG.en).sort()).toEqual(Object.keys(STEPS_FORM_LABEL_CATALOG["zh-CN"]).sort());
  });
});
