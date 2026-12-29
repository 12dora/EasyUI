// @vitest-environment happy-dom
/**
 * 省 → 市选择。用户风险:选了直辖市还要再选一遍「市」或存成空;换省后留着上一个省的市;
 * 搜不到简称;城市下拉里列出别的省的市;值里的代码被当文字露出来;label 指不到输入框。渲染真实 antd Select。
 */
import { Form } from "antd";
import { act, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { RegionCascader, type RegionValue } from "./region-cascader";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 区县数据是懒加载的模块:先加载好,用例里的动态 import 才在几个微任务内完成。
beforeAll(async () => {
  await import("./region-counties");
});

let view: MountedView | null = null;
let seen: string[] | null | undefined;

beforeEach(() => {
  installReducedMotion();
  seen = undefined;
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

type Part = "province" | "city" | "county";
const part = (name: Part) => view?.host.querySelector<HTMLElement>(`[data-test-id="rc-${name}"]`) ?? null;
const shown = (name: Part) => part(name)?.querySelector(".ant-select-content-has-value")?.textContent ?? "";
/** antd 关闭后保留旧下拉的 DOM:当前操作的是最后打开(最后创建)的那一个。 */
const optionNodes = () => Array.from(document.body.querySelectorAll(".ant-select-dropdown")).at(-1)?.querySelectorAll(".ant-select-item-option") ?? [];
const optionTexts = () => Array.from(optionNodes()).map((el) => el.textContent ?? "");

async function open(name: Part) {
  await act(async () => {
    part(name)?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
}

async function type(name: Part, text: string) {
  const input = part(name)?.querySelector("input");
  if (!input) throw new Error(`no input in ${name}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  await act(async () => {
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

async function choose(text: string) {
  const option = Array.from(optionNodes()).find((el) => el.textContent === text);
  if (!option) throw new Error(`no option ${text}: ${optionTexts().join(",")}`);
  await act(async () => {
    for (const name of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) option.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true }));
  });
  await settle();
}

function Harness({ initial = null, ...rest }: { initial?: RegionValue | null; nameStyle?: "full" | "short"; locale?: "en"; levels?: 2 | 3 }) {
  const [value, setValue] = useState<RegionValue | null>(initial);
  return <RegionCascader {...rest} value={value} onChange={(next) => { seen = next; setValue(next); }} testId="rc" />;
}

describe("RegionCascader · province then city", () => {
  it("picks a province, then lists only that province's cities and returns codes", async () => {
    view = await mount(<Harness />);
    expect(part("city")?.className).toContain("ant-select-disabled");
    await open("province");
    await choose("江苏省");
    expect(seen).toEqual(["320000"]);
    expect(part("city")?.className).not.toContain("ant-select-disabled");
    await open("city");
    const cities = optionTexts();
    expect(cities).toContain("南京市");
    expect(cities).not.toContain("深圳市");
    expect(cities).toHaveLength(13);
    await choose("南京市");
    expect(seen).toEqual(["320000", "320100"]);
    expect(shown("province")).toBe("江苏省");
    expect(shown("city")).toBe("南京市");
  });

  it("clears the city when the province changes, and everything when the province is cleared", async () => {
    view = await mount(<Harness initial={["320000", "320100"]} />);
    await open("province");
    await choose("广东省");
    expect(seen).toEqual(["440000"]);
    expect(shown("city")).toBe("");
    const clear = part("province")?.querySelector<HTMLElement>(".ant-select-clear");
    await act(async () => {
      clear?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      clear?.click();
    });
    await settle();
    expect(seen).toBeNull();
  });

  it("clearing the city keeps the province", async () => {
    view = await mount(<Harness initial={["320000", "320100"]} />);
    const clear = part("city")?.querySelector<HTMLElement>(".ant-select-clear");
    await act(async () => {
      clear?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      clear?.click();
    });
    await settle();
    expect(seen).toEqual(["320000"]);
  });

  it("searches by short name and by code", async () => {
    view = await mount(<Harness initial={["320000"]} />);
    await open("province");
    await type("province", "内蒙");
    expect(optionTexts()).toEqual(["内蒙古自治区"]);
    await type("province", "44");
    expect(optionTexts()).toEqual(["广东省"]);
    await open("city");
    await type("city", "南京");
    expect(optionTexts()).toEqual(["南京市"]);
    await type("city", "不存在的地方");
    expect(optionTexts()).toEqual([]);
    expect(document.body.textContent).toContain("无匹配地区");
  });

  it("shows short names with nameStyle=short, and English copy with locale=en", async () => {
    view = await mount(<Harness initial={["320000", "320100"]} nameStyle="short" />);
    expect(shown("province")).toBe("江苏");
    expect(shown("city")).toBe("南京");
    await view.unmount();
    view = await mount(<Harness locale="en" />);
    expect(view.host.querySelector(".ant-select-placeholder")?.textContent).toBe("Select a province");
  });

  it("lists province-administered county-level cities under their province", async () => {
    view = await mount(<Harness initial={["410000"]} />);
    await open("city");
    expect(optionTexts()).toContain("济源市");
  });
});

describe("RegionCascader · single-level regions", () => {
  it.each([
    ["北京市", "110000"],
    ["天津市", "120000"],
    ["上海市", "310000"],
    ["重庆市", "500000"],
    ["香港特别行政区", "810000"],
    ["澳门特别行政区", "820000"],
    ["台湾省", "710000"],
  ])("choosing %s sets the city to itself and disables the city control", async (name, code) => {
    view = await mount(<Harness />);
    await open("province");
    await choose(name);
    expect(seen).toEqual([code, code]);
    expect(part("city")?.className).toContain("ant-select-disabled");
    expect(shown("city")).toBe(name);
    expect(part("city")?.querySelector(".ant-select-clear")).toBeNull();
  });

  it("shows the city of a single-level value that only has the province code", async () => {
    view = await mount(<Harness initial={["310000"]} />);
    expect(shown("province")).toBe("上海市");
    expect(shown("city")).toBe("上海市");
    expect(part("city")?.className).toContain("ant-select-disabled");
  });

  it("moving from a municipality to a normal province re-enables the city control with no city", async () => {
    view = await mount(<Harness initial={["310000", "310000"]} />);
    await open("province");
    await choose("浙江省");
    expect(seen).toEqual(["330000"]);
    expect(shown("city")).toBe("");
    expect(part("city")?.className).not.toContain("ant-select-disabled");
  });
});

describe("RegionCascader · odd values and wiring", () => {
  it("treats unknown codes and a city of another province as not chosen (no raw code shown)", async () => {
    view = await mount(<Harness initial={["999999"]} />);
    expect(shown("province")).toBe("");
    await view.unmount();
    view = await mount(<Harness initial={["330000", "320500"]} />);
    expect(shown("province")).toBe("浙江省");
    expect(shown("city")).toBe("");
    expect(view.host.textContent).not.toContain("320500");
  });

  it("is fully disabled when disabled", async () => {
    view = await mount(<RegionCascader value={["320000", "320100"]} disabled testId="rc" />);
    expect(part("province")?.className).toContain("ant-select-disabled");
    expect(part("city")?.className).toContain("ant-select-disabled");
  });

  it("wires into Field: the label points at the province input, error state lands on it, onChange is optional", async () => {
    view = await mount(
      <Field label="所在地区" error="必填">
        <RegionCascader onChange={vi.fn()} testId="rc" />
      </Field>,
    );
    const input = view.host.querySelector("input");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(input?.id);
    expect(input?.getAttribute("aria-invalid")).toBe("true");
    expect(part("province")?.querySelector("input")?.getAttribute("aria-label")).toBe("省份");
    expect(part("city")?.querySelector("input")?.getAttribute("aria-label")).toBe("城市");
  });

  it("root is a labelled group: aria-labelledby points at the Field label", async () => {
    view = await mount(
      <Field label="所在地区">
        <RegionCascader testId="rc" />
      </Field>,
    );
    const group = view.host.querySelector<HTMLElement>('[data-test-id="rc"]');
    expect(group?.getAttribute("role")).toBe("group");
    const labelId = group?.getAttribute("aria-labelledby") ?? "";
    expect(document.getElementById(labelId)?.textContent).toContain("所在地区");
  });

  it("follows Form disabled when `disabled` is not given", async () => {
    view = await mount(
      <Form disabled>
        <RegionCascader value={["320000", "320100"]} testId="rc" />
      </Form>,
    );
    expect(part("province")?.className).toContain("ant-select-disabled");
    expect(part("city")?.className).toContain("ant-select-disabled");
  });
});

const placeholderOf = (name: Part) => part(name)?.querySelector(".ant-select-placeholder")?.textContent;
const disabled = (name: Part) => part(name)?.className.includes("ant-select-disabled");

describe("RegionCascader · levels=3 (optional county)", () => {
  it("has no county select at levels=2 (default)", async () => {
    view = await mount(<Harness initial={["320000", "320100"]} />);
    expect(part("county")).toBeNull();
  });

  it("enables the county select once a city is chosen, lists only that city's counties, and county is optional", async () => {
    view = await mount(<Harness levels={3} />);
    await settle();
    expect(disabled("county")).toBe(true);
    expect(placeholderOf("county")).toBe("请先选择城市");
    await open("province");
    await choose("江苏省");
    await open("city");
    await choose("南京市");
    expect(seen).toEqual(["320000", "320100"]);
    expect(disabled("county")).toBe(false);
    expect(placeholderOf("county")).toBe("区县");
    await open("county");
    expect(optionTexts()).toEqual(["玄武区", "秦淮区", "建邺区", "鼓楼区", "浦口区", "栖霞区", "雨花台区", "江宁区", "六合区", "溧水区", "高淳区"]);
    await choose("秦淮区");
    expect(seen).toEqual(["320000", "320100", "320104"]);
    expect(shown("county")).toBe("秦淮区");
  });

  it("clears the county when the city or province changes, and clearing the county keeps province and city", async () => {
    view = await mount(<Harness levels={3} initial={["320000", "320100", "320104"]} />);
    await settle();
    expect(shown("county")).toBe("秦淮区");
    const clear = part("county")?.querySelector<HTMLElement>(".ant-select-clear");
    await act(async () => {
      clear?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      clear?.click();
    });
    await settle();
    expect(seen).toEqual(["320000", "320100"]);
    await open("county");
    await choose("玄武区");
    await open("city");
    await choose("苏州市");
    expect(seen).toEqual(["320000", "320500"]);
    expect(shown("county")).toBe("");
    await open("province");
    await choose("广东省");
    expect(seen).toEqual(["440000"]);
    expect(disabled("county")).toBe(true);
  });

  it("municipality: the auto city stays disabled and the districts are the county level", async () => {
    view = await mount(<Harness levels={3} />);
    await open("province");
    await choose("上海市");
    expect(seen).toEqual(["310000", "310000"]);
    expect(disabled("city")).toBe(true);
    expect(shown("city")).toBe("上海市");
    expect(disabled("county")).toBe(false);
    await open("county");
    expect(optionTexts()).toHaveLength(16);
    await choose("浦东新区");
    expect(seen).toEqual(["310000", "310000", "310115"]);
    expect(disabled("city")).toBe(true);
  });

  it("Chongqing lists its districts and counties together", async () => {
    view = await mount(<Harness levels={3} initial={["500000"]} />);
    await settle();
    await open("county");
    expect(optionTexts()).toHaveLength(38);
    expect(optionTexts()).toEqual(expect.arrayContaining(["万州区", "城口县"]));
  });

  it("disables the county select with an explanation for cities without counties and county-level cities", async () => {
    view = await mount(<Harness levels={3} initial={["440000", "441900"]} />);
    await settle();
    expect(disabled("county")).toBe(true);
    expect(placeholderOf("county")).toBe("无区县可选");
    await view.unmount();
    view = await mount(<Harness levels={3} initial={["410000", "419001"]} />);
    await settle();
    expect(disabled("county")).toBe(true);
    expect(placeholderOf("county")).toBe("无区县可选");
    await view.unmount();
    view = await mount(<Harness levels={3} initial={["810000"]} />);
    await settle();
    expect(disabled("county")).toBe(true);
  });

  it("searches counties by name / short name, shows short names, ignores a county of another city, and has English copy", async () => {
    view = await mount(<Harness levels={3} initial={["320000", "320100"]} />);
    await settle();
    await open("county");
    await type("county", "玄武");
    expect(optionTexts()).toEqual(["玄武区"]);
    await view.unmount();
    view = await mount(<Harness levels={3} nameStyle="short" initial={["320000", "320100", "320102"]} />);
    await settle();
    expect(shown("county")).toBe("玄武");
    await view.unmount();
    view = await mount(<Harness levels={3} initial={["320000", "320100", "320506"]} />);
    await settle();
    expect(shown("county")).toBe("");
    expect(view.host.textContent).not.toContain("320506");
    await view.unmount();
    view = await mount(<Harness levels={3} locale="en" initial={["320000", "320100"]} />);
    await settle();
    expect(placeholderOf("county")).toBe("County");
    expect(part("county")?.querySelector("input")?.getAttribute("aria-label")).toBe("County");
  });

  it("is fully disabled when disabled, and drops the county from the value at levels=2", async () => {
    view = await mount(<RegionCascader levels={3} value={["320000", "320100", "320104"]} disabled testId="rc" />);
    await settle();
    expect(disabled("county")).toBe(true);
    await view.unmount();
    view = await mount(<Harness initial={["320000", "320100", "320104"]} />);
    await open("city");
    await choose("苏州市");
    expect(seen).toEqual(["320000", "320500"]);
  });
});
