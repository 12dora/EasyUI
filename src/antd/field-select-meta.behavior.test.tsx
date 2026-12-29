// @vitest-environment happy-dom
/**
 * 用户风险:下拉里要让人看到「这个模型适合什么 / 正确率多少」,宿主只能把指标塞进标签里 ——
 * 已选值框跟着变长、折行,违反「已选值永远一行」。钉住 `FieldSelect` 的 `description`(标签下方第二行)与 `meta`(右对齐附注槽):
 * 只出现在下拉里,已选值框与 `title` 仍只有 label;没有说明 / 附注的选项和旧写法渲染不变;
 * 搜索缺省同时匹配 label 与说明文字,宿主给了 `optionFilterProp` / `filterOption` / `optionRender` 以宿主为准。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldSelect } from "./field-adapter-select";
import type { FieldSelectOption } from "./field-select-meta";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const metric = (text: string): ReactNode => <span data-part="metric">{text}</span>;

const MODELS: FieldSelectOption[] = [
  { value: "model-a", label: "Model A", description: "本地部署", meta: metric("95.0%") },
  { value: "model-b", label: "Model B", description: "云端托管", meta: metric("98.0%") },
  { value: "plain", label: "无说明项" },
];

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

function searchInput(): HTMLInputElement {
  const el = view?.host.querySelector<HTMLInputElement>("input");
  if (!el) throw new Error("missing input");
  return el;
}

async function openSelect(): Promise<void> {
  await act(async () => {
    root().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
}

async function typeSearch(text: string): Promise<void> {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(searchInput(), text);
  await act(async () => {
    searchInput().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

function optionNodes(): HTMLElement[] {
  return Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option"));
}

function optionTexts(): string[] {
  return optionNodes().map((node) => node.textContent ?? "");
}

describe("FieldSelect — description / meta(下拉里的第二行与附注槽)", () => {
  it("下拉里:label 一行、description 在其下、meta 右侧;无说明的选项只有 label", async () => {
    view = await mount(<FieldSelect options={MODELS} />);
    await openSelect();
    const [modelA, modelB, plain] = optionNodes();
    expect(modelA?.querySelector("[data-part='option-description']")?.textContent).toBe("本地部署");
    expect(modelA?.querySelector("[data-part='option-meta']")?.textContent).toBe("95.0%");
    expect(modelB?.querySelector("[data-part='option-description']")?.textContent).toBe("云端托管");
    expect(plain?.querySelector("[data-part='option-description']")).toBeNull();
    expect(plain?.querySelector("[data-part='option-meta']")).toBeNull();
    expect(plain?.textContent).toBe("无说明项");
  });

  it("已选值框只有 label:不含说明与附注,title 是 label(单行规则不变)", async () => {
    view = await mount(<FieldSelect options={MODELS} value="model-a" />);
    const content = root().querySelector<HTMLElement>(".ant-select-content") as HTMLElement;
    expect(content.textContent).toBe("Model A");
    expect(root().querySelector("[data-part='option-description']")).toBeNull();
    expect(root().querySelector("[data-part='option-meta']")).toBeNull();
    const titled = root().querySelector<HTMLElement>(".ant-select-content[title], .ant-select-content-value[title]");
    expect(titled?.getAttribute("title")).toBe("Model A");
    await openSelect();
    // 打开下拉后已选值框仍不带说明。
    expect(root().querySelector("[data-part='option-description']")).toBeNull();
  });

  it("选项标签是元素时,已选值框的 title 仍是纯文字全文(1 列截断时悬停看全文);宿主给的 title 优先", async () => {
    const options = [{ value: "a", label: <span><b>上海</b>某某国际贸易有限公司</span> }];
    view = await mount(<FieldSelect options={options} value="a" />);
    expect(root().querySelector(".ant-select-content")?.getAttribute("title")).toBe("上海某某国际贸易有限公司");
    await view.rerender(<FieldSelect options={options} value="a" title="自定" />);
    expect(root().querySelector(".ant-select-content")?.getAttribute("title")).toBe("自定");
  });

  it("给了 optionLabelProp 时,title 取已选值框里的名字(该属性),不是下拉里的 label", async () => {
    const options = [{ value: "CNSHA", label: "上海港(CNSHA,中国)", short: <span><b>上海</b>港</span> }];
    view = await mount(<FieldSelect options={options} value="CNSHA" optionLabelProp="short" />);
    expect(root().querySelector(".ant-select-content")?.getAttribute("title")).toBe("上海港");
  });

  it("选中后 onChange 照旧(值 + 选项对象,选项对象带 description / meta)", async () => {
    const onChange = vi.fn();
    view = await mount(<FieldSelect options={MODELS} onChange={onChange} />);
    await openSelect();
    await click(optionNodes()[1] as HTMLElement);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[0]).toBe("model-b");
    expect(onChange.mock.calls[0]?.[1]).toMatchObject({ value: "model-b", label: "Model B", description: "云端托管" });
  });

  it("键盘:打开后回车选中当前高亮项(带说明的选项同样可选)", async () => {
    const onChange = vi.fn();
    view = await mount(<FieldSelect options={MODELS} onChange={onChange} />);
    await openSelect();
    await act(async () => {
      searchInput().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true } as KeyboardEventInit));
    });
    await settle();
    expect(onChange.mock.calls[0]?.[0]).toBe("model-a");
  });

  it("停用的选项仍显示说明且不可选", async () => {
    const onChange = vi.fn();
    view = await mount(<FieldSelect options={[{ ...MODELS[0], disabled: true } as FieldSelectOption]} onChange={onChange} />);
    await openSelect();
    const [only] = optionNodes();
    expect(only?.classList.contains("ant-select-item-option-disabled")).toBe(true);
    expect(only?.querySelector("[data-part='option-description']")?.textContent).toBe("本地部署");
    await click(only as HTMLElement);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("没有任何选项带说明 / 附注:下拉渲染与原来一致(不包行盒)", async () => {
    view = await mount(<FieldSelect options={[{ value: "a", label: "甲" }, { value: "b", label: "乙" }]} />);
    await openSelect();
    expect(optionTexts()).toEqual(["甲", "乙"]);
    expect(document.body.querySelector("[data-part='option-description'], [data-part='option-meta']")).toBeNull();
  });

  it("宿主自己给了 optionRender:以宿主为准", async () => {
    view = await mount(<FieldSelect options={MODELS} optionRender={(option) => <b data-part="own">{String(option.label)}</b>} />);
    await openSelect();
    expect(document.body.querySelectorAll("[data-part='own']")).toHaveLength(3);
    expect(document.body.querySelector("[data-part='option-description']")).toBeNull();
  });
});

describe("FieldSelect — description 与搜索", () => {
  it("缺省搜索同时匹配 label 与字符串说明", async () => {
    view = await mount(<FieldSelect showSearch options={MODELS} />);
    await openSelect();
    await typeSearch("model b");
    expect(optionTexts()).toEqual(["Model B云端托管98.0%"]);
    await typeSearch("本地");
    expect(optionTexts()).toEqual(["Model A本地部署95.0%"]);
    await typeSearch("不存在的词");
    expect(optionNodes()).toHaveLength(0);
  });

  it("宿主给了 optionFilterProp:按它,说明文字不再参与", async () => {
    view = await mount(<FieldSelect showSearch optionFilterProp="label" options={MODELS} />);
    await openSelect();
    await typeSearch("本地");
    expect(optionNodes()).toHaveLength(0);
    await typeSearch("model a");
    expect(optionNodes()).toHaveLength(1);
  });

  it("宿主给了 filterOption:以宿主为准", async () => {
    view = await mount(<FieldSelect showSearch filterOption={(_input, option) => option?.value === "plain"} options={MODELS} />);
    await openSelect();
    await typeSearch("zzz");
    expect(optionTexts()).toEqual(["无说明项"]);
  });

  it("说明是非字符串节点时不参与搜索,但照常显示", async () => {
    const options: FieldSelectOption[] = [{ value: "a", label: "甲", description: <em data-part="rich">富文本说明</em> }];
    view = await mount(<FieldSelect showSearch options={options} />);
    await openSelect();
    expect(document.body.querySelector("[data-part='option-description'] [data-part='rich']")).not.toBeNull();
    await typeSearch("富文本");
    expect(optionNodes()).toHaveLength(0);
    await typeSearch("甲");
    expect(optionNodes()).toHaveLength(1);
  });
});
