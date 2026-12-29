// @vitest-environment happy-dom
/**
 * 用户风险:人员 / 客户这类静态下拉里,用户习惯敲首字母(「wxm」)找「王小明」;选项文字里没有拼音,
 * 缺省的 label 匹配一个也找不到,用户以为没有这个人。钉住 `FieldSelectOption.subject`:带了就按它过滤
 * (拼音 / 首字母)并把更相关的排前,宿主自己定了过滤方式时照旧按宿主的来,不带 `subject` 的旧写法不变。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldSelect } from "./field-adapter-select";
import type { FieldSelectOption } from "./field-select-meta";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PEOPLE: FieldSelectOption[] = [
  { value: "u2", label: "王小明明", subject: { name: "王小明明", namePinyin: "wangxiaomingming", namePinyinInitials: "wxmm" } },
  { value: "u1", label: "王小明", subject: { name: "王小明", namePinyin: "wangxiaoming", namePinyinInitials: "wxm" } },
  { value: "u3", label: "张三", subject: { name: "张三", namePinyin: "zhangsan", namePinyinInitials: "zs" } },
];

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function searchInput(): HTMLInputElement {
  const el = view?.host.querySelector<HTMLInputElement>("input");
  if (!el) throw new Error("missing input");
  return el;
}

async function openSelect(): Promise<void> {
  const root = view?.host.querySelector<HTMLElement>(".ant-select");
  if (!root) throw new Error("missing .ant-select");
  await act(async () => {
    root.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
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

function optionTexts(): string[] {
  return Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).map((node) => node.textContent ?? "");
}

describe("FieldSelect — 选项 subject(拼音 / 首字母检索)", () => {
  it("首字母 / 全拼按 subject 命中;没命中的不列", async () => {
    view = await mount(<FieldSelect showSearch options={PEOPLE} />);
    await openSelect();
    await typeSearch("zs");
    expect(optionTexts()).toEqual(["张三"]);
    await typeSearch("wangxiaoming");
    expect(optionTexts()).toEqual(["王小明明", "王小明"]);
  });

  it("按相关度排序:完全相同排在名称前缀命中之前,同档保持原顺序", async () => {
    view = await mount(<FieldSelect showSearch options={PEOPLE} />);
    await openSelect();
    await typeSearch("王小明");
    expect(optionTexts()).toEqual(["王小明", "王小明明"]);
    await typeSearch("wxm");
    expect(optionTexts()).toEqual(["王小明明", "王小明"]);
  });

  it("不带 subject 的选项仍按 label / 取值匹配", async () => {
    const mixed: FieldSelectOption[] = [...PEOPLE, { value: "guest", label: "访客" }];
    view = await mount(<FieldSelect showSearch options={mixed} />);
    await openSelect();
    await typeSearch("访");
    expect(optionTexts()).toEqual(["访客"]);
    await typeSearch("guest");
    expect(optionTexts()).toEqual(["访客"]);
  });

  it("宿主给了 optionFilterProp:按它,subject 不参与", async () => {
    view = await mount(<FieldSelect showSearch optionFilterProp="label" options={PEOPLE} />);
    await openSelect();
    await typeSearch("wxm");
    expect(optionTexts()).toEqual([]);
    await typeSearch("张");
    expect(optionTexts()).toEqual(["张三"]);
  });
});
