// @vitest-environment happy-dom
/**
 * 用户风险:FormField 里直接放 antd 选择器 / 日期 / 时间 / 级联,校验失败时没有红框。真实 antd Form,不 mock。
 * 认法的逐项核对见 form-field-status.test.ts;输入框见 form-field-required.behavior.test.tsx。
 */
import { Cascader, DatePicker, Select, TimePicker, TreeSelect } from "antd";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FormField } from "./form-field";
import { TestForm, validate, type FormRef } from "./form-field-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const required = [{ required: true }];

describe("FormField 给裸 antd 弹层控件补错误态", () => {
  it("Select / DatePicker / TimePicker / Cascader / TreeSelect 出错时带 status-error;自带 status 优先", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormField name="kind" label="类型" rules={required}>
          <Select data-test-id="kind" options={[{ value: "a", label: "甲" }]} />
        </FormField>
        <FormField name="day" label="日期" rules={required}>
          <DatePicker data-test-id="day" />
        </FormField>
        <FormField name="at" label="时间" rules={required}>
          <TimePicker data-test-id="at" />
        </FormField>
        <FormField name="area" label="地区" rules={required}>
          <Cascader data-test-id="area" options={[]} />
        </FormField>
        <FormField name="dept" label="部门" rules={required}>
          <TreeSelect data-test-id="dept" treeData={[]} />
        </FormField>
        <FormField name="level" label="级别" rules={required}>
          <Select data-test-id="level" status="warning" options={[]} />
        </FormField>
      </TestForm>,
    );
    expect(view.host.querySelector("[class*='-status-error']")).toBeNull();
    await validate(formRef);
    expect(view.host.querySelectorAll(".ant-select-status-error")).toHaveLength(3);
    expect(view.host.querySelectorAll(".ant-picker-status-error")).toHaveLength(2);
    expect(view.host.querySelector(".ant-select-status-warning")).not.toBeNull();
  });
});
