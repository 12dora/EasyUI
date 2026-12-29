// @vitest-environment happy-dom
/**
 * 用户风险:FieldTagInput 的上限在去重 / 规整之前就被 rc-select 按原始分词截掉,漏收合法新标签;
 * 宿主切换记录(外部换值)后,上一条记录的待改文字与超长错误留在框里、换回原值时复活。渲染真实 antd(不 mock)。
 */
import { Form, type FormInstance } from "antd";
import { act, createRef, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldTagInput, type FieldTagInputProps } from "./field-adapters-more-tag";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

type FormValues = { tags?: string[] };

async function mountTags(props: Partial<FieldTagInputProps>, tags: string[]) {
  const form = createRef<FormInstance<FormValues>>();
  const node: ReactNode = (
    <Form ref={form} initialValues={{ tags }}>
      <Form.Item name="tags">
        <FieldTagInput testId="tags" {...props} />
      </Form.Item>
    </Form>
  );
  view = await mount(node);
  return form;
}

function input(): HTMLInputElement {
  const el = view!.host.querySelector<HTMLInputElement>("input");
  if (!el) throw new Error("no input");
  return el;
}

/** 行内提示的各条(超长 / 满额可同时出现),用 " / " 连起来。 */
function message(): string {
  const parts = byTestId(view!.host, "tags-message").querySelectorAll("[data-part]");
  return Array.from(parts, (part) => part.textContent ?? "").join(" / ");
}

async function enter(text: string): Promise<void> {
  await fill(input(), text);
  await act(async () => {
    input().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
}

async function removeTag(index: number): Promise<void> {
  const close = byTestId(view!.host, `tags-tag-${index}`).querySelector(".ant-tag-close-icon");
  if (!close) throw new Error("no close icon");
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      close.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(30);
}

describe("FieldTagInput 上限在规整之后实施(真实控件,余量 1)", () => {
  it("先是已有值的重复项、后是合法新项:收下新项", async () => {
    const form = await mountTags({ max: 2 }, ["a"]);
    await fill(input(), "a,b,");
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "b"]);
    expect(message()).toBe("最多 2 个");
  });

  it("先是规整后与已有值重复的项、后是合法新项:收下新项", async () => {
    const form = await mountTags({ max: 2, normalize: (tag) => tag.toLowerCase() }, ["a"]);
    await fill(input(), "A,b,");
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "b"]);
  });

  it("先是超长项、后是合法新项:收下新项,超长文字留在框里并提示", async () => {
    const form = await mountTags({ max: 2, maxLength: 3 }, ["a"]);
    await fill(input(), "abcd,b,");
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "b"]);
    expect(input().value).toBe("abcd");
    expect(message()).toBe("单个不超过 3 字 / 最多 2 个");
  });

  it("满了:新输入不进框、分隔输入不收;删掉一个后又能加", async () => {
    const form = await mountTags({ max: 2 }, ["a", "b"]);
    await fill(input(), "c");
    expect(input().value).toBe("");
    await fill(input(), "c,");
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "b"]);
    await removeTag(1);
    await enter("c");
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "c"]);
  });
});

describe("FieldTagInput 外部换值清掉待改文字与超长提示", () => {
  it("setFieldsValue 换值清空;换回原值旧错误不复活", async () => {
    const form = await mountTags({ maxLength: 3 }, ["甲"]);
    await enter("一二三四");
    expect(input().value).toBe("一二三四");
    expect(message()).toBe("单个不超过 3 字");
    await act(async () => form.current?.setFieldsValue({ tags: ["乙"] }));
    expect(input().value).toBe("");
    expect(message()).toBe("");
    await act(async () => form.current?.setFieldsValue({ tags: ["甲"] }));
    expect(input().value).toBe("");
    expect(message()).toBe("");
  });

  it("自己的改动回传后拒收文字仍在框里可改", async () => {
    const form = await mountTags({ maxLength: 3 }, ["甲"]);
    await fill(input(), "一二三四,乙,");
    expect(form.current?.getFieldValue("tags")).toEqual(["甲", "乙"]);
    expect(input().value).toBe("一二三四");
    expect(message()).toBe("单个不超过 3 字");
    await fill(input(), "一二三");
    await act(async () => {
      input().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
    expect(form.current?.getFieldValue("tags")).toEqual(["甲", "乙", "一二三"]);
    expect(message()).toBe("");
  });

  it("resetFields 清掉待改文字与提示", async () => {
    const form = await mountTags({ maxLength: 3 }, ["甲"]);
    await enter("一二三四");
    await act(async () => form.current?.resetFields());
    expect(form.current?.getFieldValue("tags")).toEqual(["甲"]);
    expect(input().value).toBe("");
    expect(message()).toBe("");
  });

  it("受控 rerender 换成新记录(含历史超长标签)后增删,历史标签保留", async () => {
    const legacy = "六七八九十";
    let current: string[] = ["甲"];
    const node = (value: string[]) => (
      <FieldTagInput
        testId="tags"
        maxLength={3}
        value={value}
        onChange={(next) => {
          current = next;
          void view?.rerender(node(next));
        }}
      />
    );
    view = await mount(node(current));
    await enter("一二三四");
    expect(input().value).toBe("一二三四");
    current = [legacy, "安全"];
    await view.rerender(node(current));
    expect(input().value).toBe("");
    expect(message()).toBe("");
    await enter("培训");
    await settle(10);
    expect(current).toEqual([legacy, "安全", "培训"]);
    await removeTag(1);
    expect(current).toEqual([legacy, "培训"]);
  });
});

async function pressSelect(): Promise<void> {
  const select = view!.host.querySelector(".ant-select");
  if (!select) throw new Error("no select");
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      select.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(50);
}

async function enterKey(): Promise<void> {
  await act(async () => {
    input().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    input().dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", bubbles: true, cancelable: true }));
  });
  await settle(20);
}

/** 下拉里(含读屏用的隐藏列表)文字为 text 的选项。 */
function optionsNamed(text: string): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(".ant-select-item-option, [role='option']")).filter(
    (el) => (el.textContent ?? "").trim() === text || el.getAttribute("aria-label") === text,
  );
}

describe("FieldTagInput 满额时 antd 合成的搜索候选不可选", () => {
  it("候选模式:框里的拒收文字(含删短后)只出禁用候选,活动候选不是它,回车不加、文字留着;超长与满额两条提示都在", async () => {
    const form = await mountTags({ max: 2, maxLength: 3, suggestions: ["a", "b"] }, ["a"]);
    await fill(input(), "abcd,b,");
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "b"]);
    expect(input().value).toBe("abcd");
    expect(message()).toBe("单个不超过 3 字 / 最多 2 个");

    await act(async () => input().focus());
    await pressSelect();
    await fill(input(), "abc");
    expect(input().value).toBe("abc");
    const named = optionsNamed("abc");
    expect(named.length).toBeGreaterThan(0);
    for (const el of named) {
      expect(el.getAttribute("aria-disabled") === "true" || el.classList.contains("ant-select-item-option-disabled")).toBe(true);
    }
    const active = document.querySelector(".ant-select-item-option-active");
    expect(active === null || active.classList.contains("ant-select-item-option-disabled")).toBe(true);
    const activeId = input().getAttribute("aria-activedescendant");
    const activeOption = activeId ? document.getElementById(activeId) : null;
    expect(activeOption === null || activeOption.getAttribute("aria-disabled") === "true").toBe(true);

    await enterKey();
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "b"]);
    expect(input().value).toBe("abc");
    expect(message()).toBe("单个不超过 3 字 / 最多 2 个");
  });

  it("没有候选:满额时框里文字回车不加、文字留着;已选标签仍可删,删后能加", async () => {
    const form = await mountTags({ max: 2, maxLength: 3 }, ["a"]);
    await fill(input(), "abcd,b,");
    await fill(input(), "abc");
    await enterKey();
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "b"]);
    expect(input().value).toBe("abc");
    await removeTag(1);
    expect(input().value).toBe("abc");
    expect(message()).toBe("单个不超过 3 字");
    await enterKey();
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "abc"]);
    expect(input().value).toBe("");
  });

  it("满额时框里留着拒收文字再敲分隔符:文字与提示都留着,值不变", async () => {
    const form = await mountTags({ max: 2, maxLength: 3 }, ["a"]);
    await fill(input(), "abcd,b,");
    await fill(input(), "abcd,");
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "b"]);
    expect(input().value).toBe("abcd");
    expect(message()).toContain("单个不超过 3 字");
    await fill(input(), "abc");
    await fill(input(), "abc,");
    expect(form.current?.getFieldValue("tags")).toEqual(["a", "b"]);
    expect(input().value).toBe("abc");
  });
});

type Host = { node: (value: string[]) => ReactNode; current: () => string[] };

/** 受控宿主:onChange 时按 accept 决定回写什么(总是给新数组副本)。 */
function controlledHost(initial: string[], accept: (next: string[], prev: string[]) => string[]): Host {
  let current = initial;
  const node = (value: string[]): ReactNode => (
    <FieldTagInput
      testId="tags"
      maxLength={3}
      value={value}
      onChange={(next) => {
        current = [...accept(next, current)];
        void view?.rerender(node(current));
      }}
    />
  );
  return { node, current: () => current };
}

describe("FieldTagInput 回传只认紧接着的一次取值", () => {
  it("宿主拒收(写回旧值副本)后 echo 作废:之后外部载入恰好等于它的值,清掉待改文字", async () => {
    const host = controlledHost(["甲"], (_next, prev) => prev);
    view = await mount(host.node(host.current()));
    await fill(input(), "一二三四,乙,");
    expect(host.current()).toEqual(["甲"]);
    expect(input().value).toBe("一二三四");
    await view.rerender(host.node(["甲", "乙"]));
    expect(input().value).toBe("");
    expect(message()).toBe("");
  });

  it("父级每次渲染复制同内容数组:回传后拒收文字与提示保留", async () => {
    const host = controlledHost(["甲"], (next) => next);
    view = await mount(host.node(host.current()));
    await fill(input(), "一二三四,乙,");
    expect(host.current()).toEqual(["甲", "乙"]);
    for (let round = 0; round < 3; round += 1) await view.rerender(host.node([...host.current()]));
    expect(input().value).toBe("一二三四");
    expect(message()).toBe("单个不超过 3 字");
  });

  it("快速连续输入(其间父级复制数组重渲染)不清草稿", async () => {
    const host = controlledHost(["甲"], (next) => next);
    view = await mount(host.node(host.current()));
    await enter("一二三四");
    for (const text of ["一二三", "一二", "一二九"]) {
      await fill(input(), text);
      await view.rerender(host.node([...host.current()]));
      expect(input().value).toBe(text);
    }
    await enterKey();
    expect(host.current()).toEqual(["甲", "一二九"]);
  });
});

describe("FieldTagInput maxTagCount", () => {
  const tagTexts = () => Array.from(view!.host.querySelectorAll(".ant-select-content-item:not(.ant-select-content-item-rest) .ant-tag"), (el) => el.textContent);
  const rest = () => view!.host.querySelector(".ant-select-content-item-rest");

  it("数字:只显示前 N 个标签,其余收成「+N」,值不变", async () => {
    const form = await mountTags({ maxTagCount: 2 }, ["甲", "乙", "丙", "丁"]);
    await settle();
    expect(tagTexts()).toEqual(["甲", "乙"]);
    expect(rest()!.textContent).toBe("+2");
    expect(byTestId(view!.host, "tags-rest").textContent).toBe("+2");
    expect(form.current!.getFieldValue("tags")).toEqual(["甲", "乙", "丙", "丁"]);
  });

  it("不超过 N 个时没有折叠项;缺省全部显示", async () => {
    await mountTags({ maxTagCount: 3 }, ["甲", "乙"]);
    await settle();
    expect(tagTexts()).toEqual(["甲", "乙"]);
    expect(rest()).toBeNull();
    await view!.unmount();
    await mountTags({}, ["甲", "乙", "丙", "丁"]);
    await settle();
    expect(tagTexts()).toHaveLength(4);
    expect(rest()).toBeNull();
  });

  it("responsive:渲染「+N」折叠项占位(与 TreePicker 同一机制)", async () => {
    await mountTags({ maxTagCount: "responsive" }, ["甲", "乙", "丙"]);
    await settle();
    // happy-dom 没有布局宽度,具体收起几个不断言,只断言占位项存在且是「+N」。
    expect(rest()!.textContent).toMatch(/^\+\d+$/);
  });

  it("折叠时可见标签仍走自定义 tagRender:带 testId 与关闭按钮", async () => {
    await mountTags({ maxTagCount: 2 }, ["甲", "乙", "丙"]);
    await settle();
    expect(byTestId(view!.host, "tags-tag-1").querySelector(".ant-tag-close-icon")).not.toBeNull();
  });

  it("折叠后删除可见标签与新增标签仍走同一套规则", async () => {
    const form = await mountTags({ maxTagCount: 1, max: 4 }, ["甲", "乙", "丙"]);
    await settle();
    await enter("丁");
    expect(form.current!.getFieldValue("tags")).toEqual(["甲", "乙", "丙", "丁"]);
    await removeTag(0);
    expect(form.current!.getFieldValue("tags")).toEqual(["乙", "丙", "丁"]);
  });
});
