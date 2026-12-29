// @vitest-environment happy-dom
/**
 * 用户风险:取值是编码 / id 的选择框(账期 `cash_before_delivery`、港口 `CNSHA`、UUID),选项还在加载时
 * 可编辑态先画出原始取值(英文 / 一串 id),过一会儿才变成中文名。渲染真实 antd Select(不 mock),
 * 检查已选值框里实际显示的文字。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldSelect } from "./field-adapter-select";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CASH = { value: "cash_before_delivery", label: "款到发货" };
const NET30 = { value: "invoice_30_acceptance", label: "票到 30 天" };

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function root(): HTMLElement {
  const el = view?.host.querySelector<HTMLElement>(".ant-select");
  if (!el) throw new Error("missing .ant-select");
  return el;
}

/** 已选值框里的文字(去掉读屏播报区)。 */
function shown(): string {
  const clone = root().cloneNode(true) as HTMLElement;
  clone.querySelectorAll("[aria-live]").forEach((el) => el.remove());
  return clone.textContent ?? "";
}

/** 多选的各个已选标签文字。 */
function tags(): string[] {
  return Array.from(root().querySelectorAll<HTMLElement>(".ant-select-selection-item-content")).map((el) => el.textContent ?? "");
}

describe("FieldSelect — 可编辑态已选值不露原始取值", () => {
  it("没有选项、正在加载 → 「正在加载」,不显示编码", async () => {
    view = await mount(<FieldSelect value={CASH.value} options={[]} loading />);
    expect(shown()).toContain("正在加载");
    expect(shown()).not.toContain(CASH.value);
  });

  it("没给 loading、一个选项都没有(异步选项还没到)→ 也按「正在加载」", async () => {
    view = await mount(<FieldSelect value={CASH.value} options={[]} />);
    expect(shown()).toContain("正在加载");
    expect(shown()).not.toContain(CASH.value);
  });

  it("明确 loading={false} 且没有选项,或有选项却不含该值 → 「已删除或无权限」", async () => {
    view = await mount(<FieldSelect value={CASH.value} options={[]} loading={false} />);
    expect(shown()).toContain("已删除或无权限");
    await view.rerender(<FieldSelect value={CASH.value} options={[NET30]} />);
    expect(shown()).toContain("已删除或无权限");
    expect(shown()).not.toContain(CASH.value);
  });

  it("optionLabelProp:已选值框显示选项上的那个属性(可编辑与只读一样)", async () => {
    const options = [{ value: "CNSHA", label: "上海港(CNSHA,中国)", short: "上海" }];
    view = await mount(<FieldSelect value="CNSHA" options={options} optionLabelProp="short" />);
    expect(shown()).toContain("上海");
    expect(shown()).not.toContain("中国");
    await view.rerender(<FieldSelect value="CNSHA" options={options} optionLabelProp="short" readOnly />);
    expect(shown()).toContain("上海");
    expect(shown()).not.toContain("中国");
  });

  it("valueLabel 在选项到达前显示;选项到达后以选项名字为准", async () => {
    view = await mount(<FieldSelect value={CASH.value} options={[]} loading valueLabel="款到发货(快照)" />);
    expect(shown()).toContain("款到发货(快照)");
    expect(shown()).not.toContain("正在加载");
    await view.rerender(<FieldSelect value={CASH.value} options={[CASH, NET30]} valueLabel="款到发货(快照)" />);
    expect(shown()).toContain(CASH.label);
    expect(shown()).not.toContain("快照");
  });

  it("选项后来被换掉:仍显示见过的名字", async () => {
    view = await mount(<FieldSelect value={CASH.value} options={[CASH]} />);
    expect(shown()).toContain(CASH.label);
    await view.rerender(<FieldSelect value={CASH.value} options={[NET30]} />);
    expect(shown()).toContain(CASH.label);
    expect(shown()).not.toContain(CASH.value);
  });

  it("多选:缺名字的项显示「正在加载」,valueLabel 函数按值给名字", async () => {
    view = await mount(
      <FieldSelect
        mode="multiple"
        maxTagCount={10}
        value={[CASH.value, NET30.value]}
        options={[]}
        loading
        valueLabel={(value) => (value === NET30.value ? NET30.label : undefined)}
      />,
    );
    expect(tags()).toContain("正在加载");
    expect(tags()).toContain(NET30.label);
    expect(shown()).not.toContain(CASH.value);
    await view.rerender(<FieldSelect mode="multiple" maxTagCount={10} value={[CASH.value, NET30.value]} options={[CASH, NET30]} />);
    expect(shown()).toContain(CASH.label);
    expect(shown()).toContain(NET30.label);
  });

  it("多选:单个 valueLabel 不套到每一项", async () => {
    view = await mount(<FieldSelect mode="multiple" maxTagCount={10} value={[CASH.value]} options={[]} loading={false} valueLabel="款到发货" />);
    expect(shown()).toContain("已删除或无权限");
  });

  it("tags 模式:取值是自由文字,照常显示", async () => {
    view = await mount(<FieldSelect mode="tags" maxTagCount={10} value={["加急", CASH.value]} options={[CASH]} />);
    expect(shown()).toContain("加急");
    expect(shown()).toContain(CASH.label);
    expect(shown()).not.toContain("已删除或无权限");
  });

  it("readOnly 不变:正在加载 →「正在加载」,查无 →「已删除或无权限」,valueLabel 同样生效", async () => {
    view = await mount(<FieldSelect value={CASH.value} options={[]} loading readOnly />);
    expect(shown()).toContain("正在加载");
    await view.rerender(<FieldSelect value={CASH.value} options={[NET30]} readOnly />);
    expect(shown()).toContain("已删除或无权限");
    await view.rerender(<FieldSelect value={CASH.value} options={[]} readOnly valueLabel="款到发货" />);
    expect(shown()).toContain("款到发货");
    expect(shown()).not.toContain(CASH.value);
  });

  it("宿主自己给 labelRender 时以宿主为准", async () => {
    view = await mount(<FieldSelect value={CASH.value} options={[]} labelRender={() => "宿主名字"} />);
    expect(shown()).toContain("宿主名字");
  });

  it("没有值时显示占位,不显示「已删除或无权限」", async () => {
    view = await mount(<FieldSelect value={null} options={[]} />);
    expect(shown()).toContain("请选择");
    expect(shown()).not.toContain("已删除或无权限");
  });
});
