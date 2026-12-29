// @vitest-environment happy-dom
/**
 * 用户风险:标签输入收进空白 / 重复 / 超长标签、超上限没有提示;时间选择进出不是 "HH:mm";
 * 滑块标签没关联到手柄;颜色选择回写的不是 hex。渲染真实 antd(不 mock)。
 */
import { Form } from "antd";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { FieldColorPicker, FieldSlider, FieldTagInput, FieldTimePicker, normalizeTags, parseTimeString, toTimeString } from "./field-adapters-more";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("normalizeTags", () => {
  it("去空白、丢空、去重、超长标记、截到上限", () => {
    expect(normalizeTags([" a ", "", "a", "b"], {})).toEqual({ tags: ["a", "b"], rejected: null });
    expect(normalizeTags(["abc", "d"], { maxLength: 2 })).toEqual({ tags: ["d"], rejected: "abc" });
    expect(normalizeTags(["a", "b", "c"], { max: 2 }).tags).toEqual(["a", "b"]);
    expect(normalizeTags(["Ab"], { normalize: (tag) => tag.toLowerCase() }).tags).toEqual(["ab"]);
  });

  it("当前值里的标签原样保留:不规整、不查超长、超量不截断;新项照常拒收 / 受上限", () => {
    const legacy = "一二三四五";
    expect(normalizeTags([legacy, " 乙", "丙"], { existing: [legacy, " 乙"], maxLength: 3, normalize: (tag) => tag.toUpperCase() })).toEqual({
      tags: [legacy, " 乙", "丙"],
      rejected: null,
    });
    expect(normalizeTags(["甲", "一二三四"], { existing: ["甲"], maxLength: 3 })).toEqual({ tags: ["甲"], rejected: "一二三四" });
    expect(normalizeTags(["a", "b", "c", "d"], { existing: ["a", "b", "c"], max: 2 }).tags).toEqual(["a", "b", "c"]);
    expect(normalizeTags(["a", "b", "c"], { existing: ["a"], max: 2 }).tags).toEqual(["a", "b"]);
  });
});

describe("FieldTagInput", () => {
  it("每个标签带 testId,缺省占位文案,达到上限给行内提示", async () => {
    view = await mount(<FieldTagInput testId="tags" value={["甲", "乙"]} max={2} aria-label="标签" />);
    expect(byTestId(view.host, "tags-tag-0").textContent).toContain("甲");
    expect(byTestId(view.host, "tags-tag-1").textContent).toContain("乙");
    expect(byTestId(view.host, "tags-message").textContent).toBe("最多 2 个");
  });

  it("英文文案;未达上限不提示", async () => {
    view = await mount(<FieldTagInput testId="tags" locale="en" value={[]} max={2} />);
    expect(view.host.textContent).toContain("Press Enter to add");
    expect(byTestId(view.host, "tags-message").textContent).toBe("");
  });

  it("在 Field 里取 aria-invalid", async () => {
    view = await mount(
      <Field label="标签" error="必填">
        <FieldTagInput testId="tags" value={[]} />
      </Field>,
    );
    expect(view.host.querySelector("input")?.getAttribute("aria-invalid")).toBe("true");
  });
});

describe("FieldTimePicker", () => {
  it("HH:mm 换算", () => {
    expect(toTimeString(parseTimeString("09:05"))).toBe("09:05");
    expect(parseTimeString("25:00")).toBeNull();
    expect(parseTimeString("")).toBeNull();
    expect(toTimeString(null)).toBeNull();
    expect(toTimeString(parseTimeString("09:30:00"))).toBe("09:30");
  });

  it("显示 HH:mm,Field 的 id 落到输入框", async () => {
    view = await mount(
      <Field label="开始时间" htmlFor="start">
        <FieldTimePicker testId="time" value="09:30" />
      </Field>,
    );
    const input = view.host.querySelector("input") as HTMLInputElement;
    expect(input.value).toBe("09:30");
    expect(input.id).toBe("start");
    expect(view.host.querySelector("[data-test-id='time']")).not.toBeNull();
  });
});

describe("FieldSlider", () => {
  it("Field 标签经 aria-labelledby 关联到手柄;withInput 带输入框", async () => {
    view = await mount(
      <Field label="折扣">
        <FieldSlider testId="slider" value={30} withInput />
      </Field>,
    );
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    const labelledBy = handle.getAttribute("aria-labelledby") ?? "";
    expect(labelledBy).not.toBe("");
    expect(document.getElementById(labelledBy)?.textContent).toContain("折扣");
    expect((byTestId(view.host, "slider-input").querySelector("input") ?? byTestId(view.host, "slider-input")).getAttribute("value")).toBe("30");
  });

  it("aria-label 与 formatter 落到手柄", async () => {
    view = await mount(<FieldSlider aria-label="音量" value={40} formatter={(v) => `${v}%`} />);
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    expect(handle.getAttribute("aria-label")).toBe("音量");
    expect(handle.getAttribute("aria-valuetext")).toBe("40%");
  });

  it("Form disabled 时显式 disabled={false} 仍禁用", async () => {
    view = await mount(
      <Form disabled>
        <FieldSlider testId="slider" disabled={false} withInput />
      </Form>,
    );
    expect(view.host.querySelector(".ant-slider-disabled")).not.toBeNull();
    expect(view.host.querySelector(".ant-input-number-disabled")).not.toBeNull();
  });
});

describe("FieldSlider 在裸 antd Form.Item 里的可访问名称", () => {
  it("没有库 Field 也没有 aria-label:按控件 id 反查 Form.Item 的 label,手柄 aria-labelledby 指向它(补 id)", async () => {
    view = await mount(
      <Form name="bare">
        <Form.Item label="折扣" name="discount">
          <FieldSlider withInput />
        </Form.Item>
      </Form>,
    );
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    const labelledBy = handle.getAttribute("aria-labelledby") ?? "";
    expect(labelledBy).not.toBe("");
    const label = document.getElementById(labelledBy) as HTMLLabelElement;
    expect(label.tagName).toBe("LABEL");
    expect(label.textContent).toContain("折扣");
    expect(label.htmlFor).toBe("bare_discount");
    // 数字输入框用同一个标签。
    expect(view.host.querySelector("input[aria-labelledby]")?.getAttribute("aria-labelledby")).toBe(labelledBy);
  });

  it("补的 label id 在重渲染后保持稳定(antd 不会抹掉它)", async () => {
    const tree = (title: string) => (
      <Form name="bare2">
        <Form.Item label={title} name="volume">
          <FieldSlider />
        </Form.Item>
      </Form>
    );
    view = await mount(tree("音量"));
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    const first = handle.getAttribute("aria-labelledby");
    await view.rerender(tree("音量(%)"));
    const label = view.host.querySelector("label") as HTMLLabelElement;
    expect(label.id).toBe(first);
    expect(handle.getAttribute("aria-labelledby")).toBe(first);
    expect(label.textContent).toContain("音量(%)");
  });

  it("自己给了 aria-label 就用它:不反查、不改 label", async () => {
    view = await mount(
      <Form name="bare3">
        <Form.Item label="折扣" name="discount">
          <FieldSlider aria-label="折扣比例" />
        </Form.Item>
      </Form>,
    );
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    expect(handle.getAttribute("aria-label")).toBe("折扣比例");
    expect(handle.getAttribute("aria-labelledby")).toBeNull();
    expect((view.host.querySelector("label") as HTMLLabelElement).id).toBe("");
  });

  it("Form.Item 没有 label 又没有 aria-label:手柄没有名称(须自己给 aria-label)", async () => {
    view = await mount(
      <Form name="bare4">
        <Form.Item name="discount">
          <FieldSlider />
        </Form.Item>
      </Form>,
    );
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    expect(handle.getAttribute("aria-labelledby")).toBeNull();
    expect(handle.getAttribute("aria-label")).toBeNull();
  });

  it("label 从无到有:手柄随之获得名称;移除后清掉旧 id,重新出现再补", async () => {
    const tree = (label?: string) => (
      <Form name="bare5">
        <Form.Item label={label} name="discount">
          <FieldSlider />
        </Form.Item>
      </Form>
    );
    view = await mount(tree());
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    expect(handle.getAttribute("aria-labelledby")).toBeNull();
    await view.rerender(tree("折扣"));
    await act(async () => { await Promise.resolve(); });
    const first = handle.getAttribute("aria-labelledby") ?? "";
    expect(document.getElementById(first)?.textContent).toContain("折扣");
    await view.rerender(tree());
    await act(async () => { await Promise.resolve(); });
    expect(handle.getAttribute("aria-labelledby")).toBeNull();
    await view.rerender(tree("折扣2"));
    await act(async () => { await Promise.resolve(); });
    const again = handle.getAttribute("aria-labelledby") ?? "";
    expect(document.getElementById(again)?.textContent).toContain("折扣2");
  });

  it("库 Field 的标签优先于反查", async () => {
    view = await mount(
      <Field label="折扣" htmlFor="x">
        <FieldSlider />
      </Field>,
    );
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    expect(document.getElementById(handle.getAttribute("aria-labelledby") ?? "")?.textContent).toContain("折扣");
  });
});

describe("FieldSlider testId", () => {
  it("testId 落在外层容器上:同时包含手柄与 `${testId}-input`", async () => {
    view = await mount(<FieldSlider aria-label="折扣" testId="slider" value={30} withInput />);
    const wrapper = byTestId(view.host, "slider");
    expect(wrapper.querySelector("[role='slider']")).not.toBeNull();
    expect(wrapper.querySelector("[data-test-id='slider-input']")).not.toBeNull();
  });
});

describe("FieldSlider unit / marks", () => {
  it("unit:数字输入框后缀 + 缺省 aria-valuetext 为「值+单位」", async () => {
    view = await mount(<FieldSlider aria-label="折扣" testId="slider" value={30} unit="%" withInput />);
    const handle = view.host.querySelector("[role='slider']") as HTMLElement;
    expect(handle.getAttribute("aria-valuetext")).toBe("30%");
    expect(view.host.querySelector(".ant-input-number-suffix")?.textContent).toBe("%");
  });

  it("formatter 优先于 unit;没有 unit 也没有 formatter 时无后缀、无 valuetext 覆盖", async () => {
    view = await mount(<FieldSlider aria-label="折扣" testId="slider" value={30} unit="%" formatter={(v) => `${v} 折`} withInput />);
    expect((view.host.querySelector("[role='slider']") as HTMLElement).getAttribute("aria-valuetext")).toBe("30 折");
    await view.rerender(<FieldSlider aria-label="折扣" testId="slider" value={30} withInput />);
    expect(view.host.querySelector(".ant-input-number-suffix")).toBeNull();
    expect((view.host.querySelector("[role='slider']") as HTMLElement).getAttribute("aria-valuetext")).not.toBe("30%");
  });

  it("marks:两端刻度文字「稀」/「密」", async () => {
    view = await mount(<FieldSlider aria-label="密度" value={50} marks={{ 0: "稀", 100: "密" }} />);
    const marks = Array.from(view.host.querySelectorAll(".ant-slider-mark-text"), (el) => el.textContent);
    expect(marks).toEqual(["稀", "密"]);
  });
});

describe("FieldColorPicker", () => {
  it("显示 hex 文字,testId 落到触发器", async () => {
    view = await mount(<FieldColorPicker testId="color" value="#1F5EFF" />);
    await act(async () => undefined);
    expect(byTestId(view.host, "color").textContent?.toUpperCase()).toContain("1F5EFF");
  });
});
