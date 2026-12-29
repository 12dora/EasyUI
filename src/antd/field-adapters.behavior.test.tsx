// @vitest-environment happy-dom
/**
 * 用户风险:antd 控件放进 Field 后 label 不关联、读屏念不出错误,宿主只好逐个手写
 * `aria-label` 和 `status={error ? "error" : undefined}`(业务表单页面每个字段各写一遍)。
 * 这里渲染真实 antd(不 mock),钉住适配件从 Field 取 id / aria / 错误态 / 尺寸。
 */
import { Cascader, Input } from "antd";
import { createRef, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { EntityPicker } from "./entity-picker";
import { FieldDatePicker, FieldRangePicker } from "./field-adapter-date";
import { FieldInput, FieldTextArea } from "./field-adapter-input";
import { FieldInputNumber } from "./field-adapter-number";
import { FieldSelect } from "./field-adapter-select";
import { useAntdFieldProps, withField } from "./field-adapters";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function labelFor(host: HTMLElement): string | null {
  return host.querySelector("label")?.getAttribute("for") ?? null;
}

describe("FieldInput", () => {
  it("label 关联、错误描述与错误态都来自 Field", async () => {
    view = await mount(
      <Field label="版本名称" error="名称已存在" required>
        <FieldInput data-test-id="name" />
      </Field>,
    );
    const input = byTestId(view.host, "name") as HTMLInputElement;
    const error = view.host.querySelector("[id$='-error']") as HTMLElement;

    expect(input.tagName).toBe("INPUT");
    expect(labelFor(view.host)).toBe(input.id);
    expect(input.getAttribute("aria-describedby")).toBe(error.id);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(view.host.querySelector(".ant-input-status-error")).not.toBeNull();
  });

  it("不在 Field 内时与 antd Input 一致", async () => {
    view = await mount(<FieldInput data-test-id="bare" aria-label="关键字" />);
    const input = byTestId(view.host, "bare");
    expect(input.hasAttribute("id")).toBe(false);
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(view.host.querySelector(".ant-input-status-error")).toBeNull();
  });

  it("自身 id / status 优先", async () => {
    view = await mount(
      <Field label="编码" error="格式不对">
        <FieldInput id="own" status="warning" data-test-id="code" />
      </Field>,
    );
    const input = byTestId(view.host, "code");
    expect(input.id).toBe("own");
    expect(labelFor(view.host)).toBe("own");
    expect(view.host.querySelector(".ant-input-status-warning")).not.toBeNull();
  });

  it("Field size=sm → antd small;未给时不强加 size", async () => {
    view = await mount(
      <>
        <Field label="小" size="sm"><FieldInput data-test-id="sm" /></Field>
        <Field label="默认"><FieldInput data-test-id="md" /></Field>
      </>,
    );
    expect(byTestId(view.host, "sm").className).toContain("ant-input-sm");
    expect(byTestId(view.host, "md").className).not.toContain("ant-input-sm");
    expect(byTestId(view.host, "md").className).not.toContain("ant-input-lg");
  });
});

describe("其余适配件", () => {
  it("TextArea / InputNumber:id 与错误态", async () => {
    view = await mount(
      <>
        <Field label="变更说明" error="必填"><FieldTextArea data-test-id="note" /></Field>
        <Field label="数量" error="必须大于 0"><FieldInputNumber data-test-id="qty" /></Field>
      </>,
    );
    const labels = view.host.querySelectorAll("label");
    const note = view.host.querySelector("textarea") as HTMLTextAreaElement;
    const qty = view.host.querySelector(".ant-input-number input") as HTMLInputElement;

    expect(labels[0]?.getAttribute("for")).toBe(note.id);
    expect(note.getAttribute("aria-invalid")).toBe("true");
    expect(labels[1]?.getAttribute("for")).toBe(qty.id);
    expect(view.host.querySelector(".ant-input-number-status-error")).not.toBeNull();
  });

  it("Select:id 落在搜索输入框上,错误态与描述", async () => {
    view = await mount(
      <Field label="区域" error="请选择区域">
        <FieldSelect options={[{ value: "east", label: "华东" }]} />
      </Field>,
    );
    const input = view.host.querySelector(".ant-select input") as HTMLInputElement;
    const error = view.host.querySelector("[id$='-error']") as HTMLElement;

    expect(labelFor(view.host)).toBe(input.id);
    expect(input.getAttribute("aria-describedby")).toBe(error.id);
    expect(view.host.querySelector(".ant-select-status-error")).not.toBeNull();
  });

  it("DatePicker / RangePicker:label 指向(开始)输入框,错误态", async () => {
    view = await mount(
      <>
        <Field label="生效日期" error="必填"><FieldDatePicker /></Field>
        <Field label="统计区间" error="必填"><FieldRangePicker /></Field>
      </>,
    );
    const labels = view.host.querySelectorAll("label");
    const inputs = view.host.querySelectorAll<HTMLInputElement>(".ant-picker input");

    expect(labels[0]?.getAttribute("for")).toBe(inputs[0]?.id);
    expect(labels[1]?.getAttribute("for")).toBe(inputs[1]?.id);
    expect(view.host.querySelectorAll(".ant-picker-status-error")).toHaveLength(2);
  });

  it("withField 包任意 antd 控件", async () => {
    const FieldCascader = withField<ComponentProps<typeof Cascader>>(Cascader, "FieldCascader");
    view = await mount(
      <Field label="所在地区" error="必填">
        <FieldCascader options={[{ value: "sh", label: "上海" }]} />
      </Field>,
    );
    expect(view.host.querySelector(".ant-select-status-error, .ant-cascader-status-error")).not.toBeNull();
  });

  it("withField 不写类型参数时保留原控件类型,并带上静态成员", async () => {
    const FieldCascader = withField(Cascader, "FieldCascader");
    view = await mount(
      <Field label="所在地区" error="必填">
        <FieldCascader options={[{ value: "sh", label: "上海" }]} />
      </Field>,
    );
    expect(view.host.querySelector(".ant-select-status-error, .ant-cascader-status-error")).not.toBeNull();
    expect((FieldCascader as { displayName?: string }).displayName).toBe("FieldCascader");
  });

  it("组件型静态成员也接入 Field(FieldInput.Password / FieldDatePicker.RangePicker)", async () => {
    view = await mount(
      <>
        <Field label="密码" error="必填"><FieldInput.Password /></Field>
        <Field label="区间" error="必填"><FieldDatePicker.RangePicker /></Field>
      </>,
    );
    const labels = view.host.querySelectorAll("label");
    const password = view.host.querySelector<HTMLInputElement>(".ant-input-password input");
    const rangeStart = view.host.querySelector<HTMLInputElement>(".ant-picker input");
    expect(password?.id).toBeTruthy();
    expect(labels[0]?.getAttribute("for")).toBe(password?.id);
    expect(password?.getAttribute("aria-invalid")).toBe("true");
    expect(view.host.querySelector(".ant-input-password .ant-input-status-error, .ant-input-password.ant-input-status-error, .ant-input-affix-wrapper-status-error")).not.toBeNull();
    expect(rangeStart?.id).toBeTruthy();
    expect(labels[1]?.getAttribute("for")).toBe(rangeStart?.id);
    expect(view.host.querySelector(".ant-picker-status-error")).not.toBeNull();
  });

  it("FieldSelect.Option / OptGroup 作为 children 仍被识别为选项", async () => {
    view = await mount(
      <FieldSelect open value="a" data-test-id="opt">
        <FieldSelect.OptGroup label="组">
          <FieldSelect.Option value="a">甲</FieldSelect.Option>
        </FieldSelect.OptGroup>
      </FieldSelect>,
    );
    expect(document.body.querySelector(".ant-select-item-group")?.textContent).toBe("组");
    expect(document.body.querySelector(".ant-select-item-option")?.textContent).toBe("甲");
    expect((FieldSelect.OptGroup as unknown as { isSelectOptGroup?: boolean }).isSelectOptGroup).toBe(true);
  });
});

describe("EntityPicker 接入 Field", () => {
  it("包在 div 里也能经上下文取到 id / 必填 / 错误(取代 __isFieldControl 静态标记)", async () => {
    view = await mount(
      <Field label="客户" error="请选择客户" required>
        <div>
          <EntityPicker<{ id: string }>
            load={vi.fn(async () => [])}
            getLabel={(item) => item.id}
            labels={{ placeholder: "选择客户", loading: "搜索中", empty: "无匹配客户", failed: "加载失败" }}
            onChange={() => undefined}
          />
        </div>
      </Field>,
    );
    const input = view.host.querySelector(".ant-select input") as HTMLInputElement;
    const error = view.host.querySelector("[id$='-error']") as HTMLElement;

    expect(labelFor(view.host)).toBe(input.id);
    expect(input.getAttribute("aria-describedby")).toBe(error.id);
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(view.host.querySelector(".ant-select-status-error")).not.toBeNull();
  });
});

describe("FieldInputNumber 单位与宽度", () => {
  const rootOf = (host: HTMLElement) => host.querySelector(".ant-input-number") as HTMLElement;

  it("unit 显示为输入框后缀(不写进标签);suffix 也给时以 suffix 为准", async () => {
    view = await mount(
      <>
        <Field label="单次请求最短间隔"><FieldInputNumber unit="ms" testId="gap" /></Field>
        <Field label="占比"><FieldInputNumber unit="%" suffix="‰" testId="share" /></Field>
      </>,
    );
    const suffixes = Array.from(view.host.querySelectorAll(".ant-input-number-suffix")).map((node) => node.textContent);
    expect(suffixes).toEqual(["ms", "‰"]);
    expect(view.host.querySelector("label")?.textContent).toBe("单次请求最短间隔");
  });

  it("unit 不会落成无效的 DOM 属性", async () => {
    view = await mount(<FieldInputNumber unit="ms" />);
    expect(view.host.querySelector("[unit]")).toBeNull();
  });

  it("在 Field 里一律铺满控件槽(w-full,宽度只由字段跨度决定);不在 Field 里保持 antd 缺省宽", async () => {
    view = await mount(
      <>
        <Field label="铺满" testId="fill"><FieldInputNumber /></Field>
        <Field label="宿主类" testId="host"><FieldInputNumber className="tabular-nums" /></Field>
        <div data-test-id="bare"><FieldInputNumber /></div>
      </>,
    );
    const root = (id: string) => rootOf(byTestId(view!.host, id));
    expect(root("fill").className.split(" ")).toContain("w-full");
    expect(root("host").className.split(" ")).toEqual(expect.arrayContaining(["tabular-nums", "w-full"]));
    expect(root("bare").className.split(" ")).not.toContain("w-full");
  });
});

describe("适配件转发 testId", () => {
  it("testId 转成 data-test-id 落到控件上,不再成为无效的 DOM 属性", async () => {
    view = await mount(
      <Field label="名称">
        <FieldInput testId="name" />
      </Field>,
    );
    const input = byTestId(view.host, "name");

    expect(input.tagName).toBe("INPUT");
    expect(input.hasAttribute("testid")).toBe(false);
    expect(input.hasAttribute("testId")).toBe(false);
  });

  it("同时写了 data-test-id 时以 data-test-id 为准", async () => {
    view = await mount(<FieldInput testId="ignored" data-test-id="explicit" />);

    expect(byTestId(view.host, "explicit").tagName).toBe("INPUT");
    expect(view.host.querySelector("[data-test-id='ignored']")).toBeNull();
  });

  it("文本域 / 数字 / 选择 / 日期适配件都能按 testId 定位", async () => {
    view = await mount(
      <>
        <FieldTextArea testId="note" />
        <FieldInputNumber testId="qty" />
        <FieldSelect testId="kind" options={[{ value: "a", label: "甲" }]} />
        <FieldDatePicker testId="day" />
        <FieldInput.Password testId="pw" />
      </>,
    );
    const { host } = view;
    const tagsOf = (id: string) => Array.from(host.querySelectorAll(`[data-test-id='${id}']`)).map((el) => el.tagName);
    expect(tagsOf("note")).toEqual(["TEXTAREA"]);
    expect(tagsOf("qty")).toEqual(["INPUT"]);
    expect(tagsOf("kind")).toEqual(["DIV"]);
    expect(tagsOf("day")).toEqual(["INPUT"]);
    expect(tagsOf("pw")).toEqual(["INPUT"]);
    expect(host.querySelector("[testid]")).toBeNull();
  });

  it("区间选择器:两个输入框各有自己的锚点(-start / -end),不重复", async () => {
    view = await mount(
      <>
        <FieldRangePicker testId="span" />
        <FieldDatePicker.RangePicker testId="span2" />
      </>,
    );
    const { host } = view;
    const tagsOf = (id: string) => Array.from(host.querySelectorAll(`[data-test-id='${id}']`)).map((el) => el.tagName);

    expect(tagsOf("span-start")).toEqual(["INPUT"]);
    expect(tagsOf("span-end")).toEqual(["INPUT"]);
    expect(tagsOf("span2-start")).toEqual(["INPUT"]);
    expect(tagsOf("span2-end")).toEqual(["INPUT"]);
    expect(host.querySelector("[data-test-id='span']")).toBeNull();
    expect(host.querySelector("[testid]")).toBeNull();
  });

  it("区间选择器的 ref 照常转交给宿主", async () => {
    const ref = createRef<unknown>();
    view = await mount(<FieldRangePicker testId="span" ref={ref as never} />);

    expect(ref.current).not.toBeNull();
  });

  it("公开的 withField 不处理 testId:宿主组件自己渲染 data-test-id", async () => {
    const received: Array<Record<string, unknown>> = [];
    const Probe = withField((props: { testId?: string }) => {
      received.push(props);
      return <input data-test-id={props.testId} aria-label="probe" />;
    });
    view = await mount(<Probe testId="probe" />);

    expect(byTestId(view.host, "probe").tagName).toBe("INPUT");
    expect(received[0]).toHaveProperty("testId", "probe");
    expect(received[0]).not.toHaveProperty("data-test-id");
  });

  it("useAntdFieldProps:testId 转成 data-test-id(自写组合控件用)", async () => {
    function Composed(props: { testId: string }) {
      const wired = useAntdFieldProps(props);
      return <Input {...wired} />;
    }
    view = await mount(<Composed testId="composed" />);

    expect(byTestId(view.host, "composed").tagName).toBe("INPUT");
  });
});
