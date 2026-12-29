// @vitest-environment happy-dom
/**
 * 用户风险:库的 SegmentedToggle / Switch 放进 antd `Form.Item` 后取不到值、改了不回写表单、
 * 不跟随 `Form disabled`,或者只能按内容宽度排在一排输入框里;宿主于是退回 antd Segmented / Switch。
 * 这里渲染真实 antd Form(不 mock)。
 */
import { Form, type FormInstance } from "antd";
import { act, createRef } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { FieldChoiceList, FieldSegmented, FieldSwitch } from "./field-adapters-choice";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

type Values = { direction?: "in" | "out"; enabled?: boolean };

const OPTIONS = [
  { value: "in", label: "进口" },
  { value: "out", label: "出口" },
] as const;

function optionButton(host: HTMLElement, label: string): HTMLButtonElement {
  const button = [...host.querySelectorAll("button")].find((node) => node.textContent === label);
  if (!button) throw new Error(`no option ${label}`);
  return button;
}

async function mountForm(props: { disabled?: boolean; initialValues?: Values; block?: boolean; ownDisabled?: boolean }) {
  const form = createRef<FormInstance<Values>>();
  view = await mount(
    <Form ref={form} disabled={props.disabled} initialValues={props.initialValues}>
      <Form.Item name="direction" label="方向">
        <FieldSegmented aria-label="方向" options={OPTIONS} block={props.block} testId="direction" disabled={props.ownDisabled} />
      </Form.Item>
      <Form.Item name="enabled" label="启用">
        <FieldSwitch testId="enabled" />
      </Form.Item>
      <Form.Item name="enabled" label="启用(checked)" valuePropName="checked">
        <FieldSwitch testId="enabled-checked" />
      </Form.Item>
    </Form>,
  );
  return form;
}

describe("FieldSegmented", () => {
  it("Form.Item 必填未选:提交后根节点 aria-invalid / aria-describedby 指向错误文字,选中后恢复", async () => {
    const form = createRef<FormInstance<Values>>();
    view = await mount(
      <Form ref={form}>
        <Form.Item name="direction" label="方向" rules={[{ required: true, message: "请选择方向" }]}>
          <FieldSegmented aria-label="方向" options={OPTIONS} testId="direction" />
        </Form.Item>
      </Form>,
    );
    await act(async () => {
      await form.current?.validateFields().catch(() => undefined);
    });
    const root = byTestId(view.host, "direction");
    expect(root.getAttribute("aria-invalid")).toBe("true");
    expect(root.hasAttribute("aria-required")).toBe(false);
    const describedBy = root.getAttribute("aria-describedby") ?? "";
    expect(describedBy).not.toBe("");
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(describedBy.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join("")).toContain("请选择方向");
    expect(root.querySelector("[data-part='segmented-track']")?.getAttribute("aria-invalid")).toBe("true");
    await click(optionButton(view.host, "出口"));
    await act(async () => {
      await form.current?.validateFields().catch(() => undefined);
    });
    expect(byTestId(view.host, "direction").getAttribute("aria-invalid")).not.toBe("true");
  });

  it("在库 Field 里取 id / 错误描述", async () => {
    view = await mount(
      <Field label="方向" error="请选择方向" required>
        <FieldSegmented aria-label="方向" options={OPTIONS} testId="seg" />
      </Field>,
    );
    const root = byTestId(view.host, "seg");
    expect(root.getAttribute("aria-invalid")).toBe("true");
    expect(root.hasAttribute("aria-required")).toBe(false);
    expect(root.getAttribute("aria-describedby")).toContain("-error");
  });

  it("取 Form.Item 的值,点选回写表单", async () => {
    const form = await mountForm({ initialValues: { direction: "in" } });
    expect(optionButton(view!.host, "进口").getAttribute("aria-pressed")).toBe("true");
    await click(optionButton(view!.host, "出口"));
    expect(form.current?.getFieldValue("direction")).toBe("out");
    expect(optionButton(view!.host, "出口").getAttribute("aria-pressed")).toBe("true");
  });

  it("尚未取值时没有选中项", async () => {
    await mountForm({});
    expect(view!.host.querySelectorAll("[aria-pressed='true']")).toHaveLength(0);
  });

  it("跟随 Form disabled:选项全部禁用,点击不改值", async () => {
    const form = await mountForm({ disabled: true, initialValues: { direction: "in" } });
    const root = byTestId(view!.host, "direction");
    expect(root.getAttribute("aria-disabled")).toBe("true");
    expect(optionButton(view!.host, "出口").disabled).toBe(true);
    await click(optionButton(view!.host, "出口"));
    expect(form.current?.getFieldValue("direction")).toBe("in");
  });

  it("自身 disabled={false} 优先于 Form disabled", async () => {
    await mountForm({ disabled: true, ownDisabled: false });
    expect(optionButton(view!.host, "出口").disabled).toBe(false);
  });

  it("block 撑满一行、选项等分;尺寸缺省 md;Form.Item 的 id 落到根节点", async () => {
    await mountForm({ block: true });
    const root = byTestId(view!.host, "direction");
    expect(root.getAttribute("data-block")).toBe("true");
    expect(root.className).toContain("w-full");
    expect(root.className).not.toContain("inline-flex");
    expect(optionButton(view!.host, "进口").className).toContain("flex-1");
    expect(root.getAttribute("data-size")).toBe("md");
    expect(root.id).toBe("direction");
  });
});

describe("FieldSwitch", () => {
  it("缺省 valuePropName(value)与 checked 两种写法都取值、回写", async () => {
    const form = await mountForm({ initialValues: { enabled: true } });
    const plain = byTestId(view!.host, "enabled");
    const checked = byTestId(view!.host, "enabled-checked");
    expect(plain.getAttribute("aria-checked")).toBe("true");
    expect(checked.getAttribute("aria-checked")).toBe("true");
    await click(plain);
    expect(form.current?.getFieldValue("enabled")).toBe(false);
    expect(checked.getAttribute("aria-checked")).toBe("false");
  });

  it("尚未取值时为关", async () => {
    await mountForm({});
    expect(byTestId(view!.host, "enabled").getAttribute("aria-checked")).toBe("false");
  });

  it("跟随 Form disabled", async () => {
    const form = await mountForm({ disabled: true, initialValues: { enabled: false } });
    const button = byTestId(view!.host, "enabled") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await click(button);
    expect(form.current?.getFieldValue("enabled")).toBe(false);
  });

  it("在库 Field 里取 id / 错误描述", async () => {
    view = await mount(
      <Field label="启用" error="必须开启" required>
        <FieldSwitch testId="sw" />
      </Field>,
    );
    const button = byTestId(view.host, "sw");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(button.id);
    expect(button.getAttribute("aria-invalid")).toBe("true");
    expect(button.getAttribute("aria-describedby")).toContain("-error");
  });
});

describe("FieldSwitch 状态文字(缺省不显示)", () => {
  const stateOf = (host: HTMLElement) => host.querySelector("[data-part='switch-state']")?.textContent;

  it("缺省不渲染状态文字(开关旁已有字段标签);showState 才在右侧跟「开启 / 关闭」并随表单值切换", async () => {
    view = await mount(
      <>
        <div data-test-id="plain-row">
          <FieldSwitch value testId="plain" />
        </div>
        <div data-test-id="shown-row">
          <FieldSwitch value={false} showState testId="shown" />
        </div>
      </>,
    );
    expect(byTestId(view.host, "plain-row").querySelector("[data-part='switch-state']")).toBeNull();
    expect(byTestId(view.host, "shown-row").querySelector("[data-part='switch-state']")?.textContent).toBe("关闭");
    expect(view.host.querySelectorAll("[data-part='switch-state']")).toHaveLength(1);
  });

  it("showState 的状态文字随表单值切换", async () => {
    const form = createRef<FormInstance<Values>>();
    view = await mount(
      <Form ref={form} initialValues={{ enabled: false }}>
        <Form.Item name="enabled" label="启用">
          <FieldSwitch showState testId="enabled" />
        </Form.Item>
      </Form>,
    );
    const row = byTestId(view.host, "enabled").parentElement as HTMLElement;
    expect(row.querySelector("[data-part='switch-state']")?.textContent).toBe("关闭");
    await click(byTestId(view.host, "enabled"));
    expect(form.current?.getFieldValue("enabled")).toBe(true);
    expect(row.querySelector("[data-part='switch-state']")?.textContent).toBe("开启");
  });

  it("英文环境为 On / Off;labels 逐键覆盖", async () => {
    view = await mount(
      <>
        <FieldSwitch value showState locale="en" testId="en" />
        <FieldSwitch value={false} showState labels={{ switchOff: "已暂停" }} testId="custom" />
      </>,
    );
    const stateNear = (id: string) => byTestId(view!.host, id).parentElement?.querySelector("[data-part='switch-state']")?.textContent;
    expect(stateNear("en")).toBe("On");
    expect(stateNear("custom")).toBe("已暂停");
    expect(stateOf(view.host)).toBe("On");
  });

  it("保存型的是/否项:FormField label + 不带文字的开关,开关在与输入框同高的控件槽里", async () => {
    view = await mount(
      <Field label="仅工作日" testId="weekday">
        <FieldSwitch value testId="sw" />
      </Field>,
    );
    const slot = view.host.querySelector("[data-part='field-control']") as HTMLElement;
    expect(slot.className).toContain("min-h-8");
    expect(slot.className).toContain("items-center");
    expect(slot.contains(byTestId(view.host, "sw"))).toBe(true);
    expect(slot.textContent).toBe("");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(byTestId(view.host, "sw").id);
  });
});

describe("FieldChoiceList", () => {
  const CHOICES = [
    { value: "a", title: "按月" },
    { value: "b", title: "按年" },
  ];

  it("Form.Item 取值 / 回写 / 校验 aria-invalid / 跟随 Form disabled", async () => {
    const form = createRef<FormInstance<{ plan?: string }>>();
    view = await mount(
      <Form ref={form}>
        <Form.Item name="plan" label="周期" rules={[{ required: true, message: "请选择" }]}>
          <FieldChoiceList aria-label="周期" options={CHOICES} testId="plan" />
        </Form.Item>
      </Form>,
    );
    expect(view.host.querySelectorAll("input:checked")).toHaveLength(0);
    await act(async () => {
      await form.current?.validateFields().catch(() => undefined);
    });
    expect(byTestId(view.host, "plan").getAttribute("aria-invalid")).toBe("true");
    await click(byTestId(view.host, "plan-b"));
    expect(form.current?.getFieldValue("plan")).toBe("b");
  });

  it("Form disabled 时整组禁用", async () => {
    view = await mount(
      <Form disabled>
        <Form.Item name="plan" label="周期">
          <FieldChoiceList aria-label="周期" options={CHOICES} testId="plan" />
        </Form.Item>
      </Form>,
    );
    expect((byTestId(view.host, "plan-a") as HTMLInputElement).disabled).toBe(true);
  });

  it("在库 Field 里取 id / 错误描述", async () => {
    view = await mount(
      <Field label="周期" error="请选择">
        <FieldChoiceList options={CHOICES} testId="plan" />
      </Field>,
    );
    const root = byTestId(view.host, "plan");
    expect(root.getAttribute("aria-invalid")).toBe("true");
    expect(root.getAttribute("aria-describedby")).toContain("-error");
  });
});
