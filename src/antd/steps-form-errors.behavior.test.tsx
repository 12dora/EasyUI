// @vitest-environment happy-dom
/**
 * 用户风险:服务端在最后一步说「第一步的编码已存在」时错误落不到第一步、焦点不知去向;
 * 从中间一步恢复草稿时前面步骤的值与校验被漏掉;同一对象分几步填时合并丢字段。
 * 这里钉住 StepsForm 的服务端报错分派、跨步校验、深合并与异常处理。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { FieldInput } from "./field-adapter-input";
import { FormField } from "./form-field";
import { EasyAntdProviderZh } from "./provider-zh";
import { StepsForm, type StepsFormHelpers } from "./steps-form";
import { back, current, inputOf, next, panelOf, stepState, toLastStep, Wizard, type Values } from "./steps-form.test-harness";
import { deepMergeValues } from "./steps-form-values";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const summaryTitle = (host: HTMLElement, key: string) => byTestId(host, `wizard-step-${key}-errors`).querySelector("[data-part='title']");

describe("StepsForm 服务端报错", () => {
  it("最后提交的报错按字段回到所属步骤:跳回第一步、字段与汇总显示、焦点落到汇总标题,未知字段作为 unmatched 返回", async () => {
    let unmatched: unknown[] = [];
    const onFinish = vi.fn((_values: Values, helpers: StepsFormHelpers) => {
      unmatched = helpers.setErrors({ code: "编码已存在", approver: "审批人已停用" }).unmatched;
      return false;
    });
    view = await mount(<Wizard onFinish={onFinish} />);
    const host = view.host;
    await toLastStep(host);
    await next(host, "submit");
    expect(current(host)).toBe("base");
    expect(byTestId(host, "code-field").textContent).toContain("编码已存在");
    expect(byTestId(host, "wizard-step-base-errors").textContent).toContain("编码已存在");
    expect(stepState(host, "base")).toBe("error");
    expect(document.activeElement).toBe(summaryTitle(host, "base"));
    expect(unmatched).toEqual([{ field: "approver", message: "审批人已停用" }]);
    // 汇总条目与 useFormErrorSummary 同一套:点一项滚到并聚焦字段。
    await act(async () => inputOf(host, "code").blur());
    await click(byTestId(host, "wizard-step-base-errors").querySelector("[data-part='link']") as Element);
    expect(document.activeElement).toBe(inputOf(host, "code"));
  });

  it("隐藏字段的服务端报错只进本步汇总(纯文字、不是点不到的按钮),不再出现在 unmatched", async () => {
    let unmatched: unknown[] = [];
    const onFinish = (_values: Values, helpers: StepsFormHelpers) => {
      unmatched = helpers.setErrors({ token: "令牌已吊销", approver: "审批人已停用" }).unmatched;
      return false;
    };
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <StepsForm<Values> testId="wizard" footerSticky={false} onFinish={onFinish}>
          <StepsForm.Step<Values> name="base" title="基本信息">
            <FormField hidden name="token" label="访问令牌" />
            <FormField name="code" label="编码" testId="code-field">
              <FieldInput testId="code" />
            </FormField>
          </StepsForm.Step>
          <StepsForm.Step<Values> name="confirm" title="确认">
            <FormField name="note" label="备注">
              <FieldInput testId="note" />
            </FormField>
          </StepsForm.Step>
        </StepsForm>
      </EasyAntdProviderZh>,
    );
    const host = view.host;
    await next(host);
    await next(host, "submit");
    expect(current(host)).toBe("base");
    expect(unmatched).toEqual([{ field: "approver", message: "审批人已停用" }]);
    const summary = byTestId(host, "wizard-step-base-errors");
    expect(summary.textContent).toContain("访问令牌 令牌已吊销");
    expect(summary.querySelector("button")).toBeNull();
    expect(document.activeElement).toBe(summaryTitle(host, "base"));
  });

  it("报错跨两步:跳到最靠前的一步,两步都标 error;紧凑版式提示其余有错的步骤", async () => {
    const onFinish = (_values: Values, helpers: StepsFormHelpers) => (helpers.setErrors({ contact: "联系人已离职", code: "编码已存在" }), false);
    const at = (compact: boolean) => (
      <CompactLayoutProvider compact={compact}>
        <Wizard onFinish={onFinish} />
      </CompactLayoutProvider>
    );
    view = await mount(at(false));
    const host = view.host;
    await toLastStep(host);
    await next(host, "submit");
    expect(current(host)).toBe("base");
    expect(stepState(host, "base")).toBe("error");
    expect(stepState(host, "contact")).toBe("error");
    await view.rerender(at(true));
    expect(byTestId(view.host, "wizard-other-errors").textContent).toBe("另有 1 步待修正");
  });

  it("步骤自己的 onFinish 里 setErrors:停在本步并显示;报错在隐藏期间保留", async () => {
    const stepTwoFinish = (_values: Values, helpers: StepsFormHelpers) => (helpers.setErrors({ contact: "联系人已离职" }), false);
    view = await mount(<Wizard stepTwoFinish={stepTwoFinish} />);
    const host = view.host;
    await fill(inputOf(host, "code"), "R-01");
    await next(host);
    await next(host);
    expect(current(host)).toBe("contact");
    expect(byTestId(host, "contact-field").textContent).toContain("联系人已离职");
    expect(document.activeElement).toBe(summaryTitle(host, "contact"));
    await back(host);
    await next(host);
    expect(byTestId(host, "contact-field").textContent).toContain("联系人已离职");
  });

  it("受控 current 由宿主异步更新:目标步出现后焦点落到其错误汇总", async () => {
    function AsyncHost() {
      const [step, setStep] = useState(0);
      const onFinish = (_values: Values, helpers: StepsFormHelpers) => (helpers.setErrors({ code: "编码已存在" }), false);
      return <Wizard current={step} onCurrentChange={(index) => void Promise.resolve().then(() => setStep(index))} onFinish={onFinish} />;
    }
    view = await mount(<AsyncHost />);
    const host = view.host;
    await toLastStep(host);
    await next(host, "submit");
    expect(current(host)).toBe("base");
    expect(document.activeElement).toBe(summaryTitle(host, "base"));
  });
});

describe("StepsForm 跨步校验、合并值与异常", () => {
  it("从最后一步开始(defaultCurrent):提交先校验前面步骤,跳到出错步;值含各步 initialValues", async () => {
    const onFinish = vi.fn();
    view = await mount(<Wizard defaultCurrent={2} onFinish={onFinish} />);
    const host = view.host;
    await next(host, "submit");
    expect(onFinish).not.toHaveBeenCalled();
    expect(current(host)).toBe("base");
    expect(byTestId(host, "code-field").textContent).toContain("编码为必填项");
    await fill(inputOf(host, "code"), "R-01");
    await next(host);
    await next(host);
    await next(host, "submit");
    expect(onFinish).toHaveBeenCalledWith({ code: "R-01", contact: "张三" }, expect.anything());
  });

  it("从中间一步开始:服务端报错也能回到从未到达过的第一步", async () => {
    const onFinish = (_values: Values, helpers: StepsFormHelpers) => (helpers.setErrors({ code: "编码已存在" }), false);
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <StepsForm testId="wizard" footerSticky={false} defaultCurrent={1} onFinish={onFinish}>
          <StepsForm.Step name="base" title="基本信息" initialValues={{ code: "PRJ-001" }}>
            <FormField name="code" label="编码" testId="code-field">
              <FieldInput testId="code" />
            </FormField>
          </StepsForm.Step>
          <StepsForm.Step name="contact" title="联系人">
            <FormField name="contact" label="联系人" testId="contact-field">
              <FieldInput testId="contact" />
            </FormField>
          </StepsForm.Step>
        </StepsForm>
      </EasyAntdProviderZh>,
    );
    const host = view.host;
    await next(host, "submit");
    expect(current(host)).toBe("base");
    expect(panelOf(host, "base").hidden).toBe(false);
    expect(byTestId(host, "code-field").textContent).toContain("编码已存在");
  });

  it("同一对象分在两步里填:合并值是深合并,两个字段都在", async () => {
    const onFinish = vi.fn();
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <StepsForm testId="wizard" footerSticky={false} onFinish={onFinish}>
          <StepsForm.Step name="base" title="姓名" initialValues={{ contact: { name: "张三" } }}>
            <FormField name={["contact", "name"]} label="姓名">
              <FieldInput testId="name" />
            </FormField>
          </StepsForm.Step>
          <StepsForm.Step name="phone" title="电话" initialValues={{ contact: { phone: "13800000000" } }}>
            <FormField name={["contact", "phone"]} label="电话">
              <FieldInput testId="phone" />
            </FormField>
          </StepsForm.Step>
        </StepsForm>
      </EasyAntdProviderZh>,
    );
    const host = view.host;
    await next(host);
    await next(host, "submit");
    expect(onFinish).toHaveBeenCalledWith({ contact: { name: "张三", phone: "13800000000" } }, expect.anything());
  });

  it("deepMergeValues 只递归普通对象,数组整体替换", () => {
    expect(deepMergeValues({ a: { x: 1 }, list: [1, 2] }, { a: { y: 2 }, list: [3] })).toEqual({ a: { x: 1, y: 2 }, list: [3] });
  });

  it("onFinish 抛异常:停在本步、交给 onError,busy 解除", async () => {
    const onError = vi.fn();
    const stepOneFinish = () => Promise.reject(new Error("网络错误"));
    view = await mount(<Wizard stepOneFinish={stepOneFinish} onError={onError} />);
    const host = view.host;
    await fill(inputOf(host, "code"), "R-01");
    await next(host);
    await settle(10);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "网络错误" }));
    expect(current(host)).toBe("base");
    expect(byTestId(host, "wizard-next").getAttribute("aria-busy")).toBeNull();
  });
});
