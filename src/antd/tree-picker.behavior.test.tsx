// @vitest-environment happy-dom
/**
 * 用户风险:部门树加载失败被当成空树(用户以为没有部门);拼音搜不到子部门;数据晚到第一层不展开;
 * 勾大类没有整组选中;单选「全公司」把内部根 id 当部门 id 回传;label 的 htmlFor 指不到输入框。渲染真实 antd TreeSelect。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { TreePicker, type TreePickerLoad } from "./tree-picker";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Dept {
  id: string;
  name: string;
  pinyin?: string;
  children?: Dept[];
}

const TREE: Dept[] = [
  { id: "sales", name: "销售部", pinyin: "xiaoshoubu", children: [{ id: "east", name: "华东区", pinyin: "huadongqu" }] },
  { id: "rd", name: "研发部", pinyin: "yanfabu", children: [{ id: "fe", name: "前端组", pinyin: "qianduanzu" }] },
];

const getLabel = (d: Dept) => d.name;
const getSubject = (d: Dept) => ({ name: d.name, namePinyin: d.pinyin });

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function select(): HTMLElement {
  const el = view?.host.querySelector<HTMLElement>(".ant-select");
  if (!el) throw new Error("missing .ant-select");
  return el;
}

async function open() {
  await act(async () => {
    select().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
}

async function type(text: string) {
  const el = select().querySelector<HTMLInputElement>("input");
  if (!el) throw new Error("missing input");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, text);
  await act(async () => {
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

const ROOT = { id: "all", label: "全公司" };

async function clickNode(selector: string, label: string) {
  const node = Array.from(document.body.querySelectorAll(".ant-select-tree-treenode")).find((n) => n.querySelector(".ant-select-tree-title")?.textContent === label);
  await act(async () => {
    node?.querySelector(selector)?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await settle();
}

function selectedTitles(): string[] {
  return Array.from(document.body.querySelectorAll(".ant-select-tree-node-selected .ant-select-tree-title")).map((el) => el.textContent ?? "");
}

function checkedTitles(): string[] {
  return Array.from(document.body.querySelectorAll(".ant-select-tree-treenode-checkbox-checked .ant-select-tree-title")).map((el) => el.textContent ?? "");
}

function titles(): string[] {
  return Array.from(document.body.querySelectorAll(".ant-select-tree-title")).map((el) => el.textContent ?? "");
}

describe("TreePicker", () => {
  it("shows an error notice instead of an empty tree, and retry reloads", async () => {
    const load = vi.fn<TreePickerLoad<Dept>>().mockRejectedValueOnce(new Error("x")).mockResolvedValue(TREE);
    view = await mount(<TreePicker<Dept> load={load} getLabel={getLabel} onChange={() => {}} testId="dept" />);
    await settle();
    const notice = view.host.querySelector<HTMLElement>("[data-test-id='dept-failed']");
    expect(notice?.textContent).toContain("加载失败");
    expect(view.host.querySelector(".ant-select")).toBeNull();
    expect(notice?.textContent).not.toContain("请重试");
    const retry = view.host.querySelector<HTMLButtonElement>("[data-test-id='dept-retry']");
    expect(retry?.className).toContain("border-hairline-strong"); // 提示动作一律描边
    await act(async () => {
      retry?.click();
    });
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    expect(view.host.querySelector(".ant-select")).not.toBeNull();
  });

  it("expands the first level once data arrives", async () => {
    let resolve: (v: readonly Dept[]) => void = () => {};
    const load: TreePickerLoad<Dept> = () => new Promise((r) => (resolve = r));
    view = await mount(<TreePicker<Dept> load={load} getLabel={getLabel} onChange={() => {}} />);
    await open();
    await act(async () => resolve(TREE));
    await settle();
    expect(titles()).toEqual(expect.arrayContaining(["销售部", "华东区", "研发部", "前端组"]));
  });

  it("matches a child by pinyin", async () => {
    view = await mount(<TreePicker<Dept> data={TREE} defaultExpandLevel={0} getLabel={getLabel} getSubject={getSubject} onChange={() => {}} />);
    await open();
    await type("qianduan");
    expect(titles()).toContain("前端组");
    expect(titles()).not.toContain("华东区");
  });

  it("marks the pinyin hit in the matching node title", async () => {
    view = await mount(<TreePicker<Dept> data={TREE} defaultExpandLevel={0} getLabel={getLabel} getSubject={getSubject} onChange={() => {}} />);
    await open();
    await type("qianduan");
    const marks = Array.from(document.body.querySelectorAll(".ant-select-tree-title mark[data-part='hit']")).map((el) => el.textContent);
    expect(marks).toEqual(["前端"]);
    expect(document.body.querySelector(".ant-select-tree-title mark")?.className).toContain("text-amber");
  });

  it("selected label stays plain text, so the truncated value keeps its title tooltip", async () => {
    // 多选 responsive 标签在 happy-dom 里零宽全收进「+N」,机制相同(同一个 treeTitleRender),只断言单选
    view = await mount(<TreePicker<Dept> data={TREE} getLabel={getLabel} getSubject={getSubject} value="sales" onChange={() => {}} />);
    const content = view.host.querySelector(".ant-select-content");
    expect(content?.getAttribute("title")).toBe("销售部");
    expect(content?.querySelector("[data-part='highlight-text']")).toBeNull();
  });

  it("checkable selects the whole group as the parent id", async () => {
    const onChange = vi.fn();
    view = await mount(<TreePicker<Dept> multiple checkable data={TREE} getLabel={getLabel} value={[]} onChange={onChange} />);
    await open();
    const parent = Array.from(document.body.querySelectorAll(".ant-select-tree-treenode")).find((n) => n.textContent?.includes("销售部"));
    const box = parent?.querySelector(".ant-select-tree-checkbox");
    await act(async () => {
      box?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
    expect(onChange).toHaveBeenLastCalledWith(["sales"], [TREE[0]]);
  });

  it("puts id on the combobox and renders the root slot", async () => {
    view = await mount(<TreePicker<Dept> id="dept" multiple data={TREE} root={{ id: "all", label: "全公司" }} getLabel={getLabel} onChange={() => {}} />);
    expect(view.host.querySelector("#dept")?.getAttribute("role")).toBe("combobox");
    await open();
    expect(titles()).toContain("全公司");
  });

});

describe("TreePicker · root (all)", () => {
  it("multi-select root: checking the root emits [] (all), never every top-level id", async () => {
    const onChange = vi.fn();
    view = await mount(<TreePicker<Dept> multiple checkable root={ROOT} data={TREE} getLabel={getLabel} value={["sales"]} onChange={onChange} />);
    await open();
    await clickNode(".ant-select-tree-checkbox", "全公司");
    expect(onChange).toHaveBeenLastCalledWith([], []);
    expect(onChange.mock.calls.flat(2)).not.toContain("all");
  });

  it("multi-select root: [] shows the root and hides clear; picking a node while all keeps only that node", async () => {
    const onChange = vi.fn();
    view = await mount(<TreePicker<Dept> multiple root={ROOT} data={TREE} getLabel={getLabel} value={[]} onChange={onChange} />);
    expect(view.host.querySelector(".ant-select-clear")).toBeNull();
    await open();
    expect(selectedTitles()).toEqual(["全公司"]);
    await clickNode(".ant-select-tree-node-content-wrapper", "研发部");
    expect(onChange).toHaveBeenLastCalledWith(["rd"], [TREE[1]]);
    await view.rerender(<TreePicker<Dept> multiple root={ROOT} data={TREE} getLabel={getLabel} value={["rd"]} onChange={onChange} />);
    expect(selectedTitles()).toEqual(["研发部"]);
    expect(view.host.querySelector(".ant-select-clear")).not.toBeNull();
    await clickNode(".ant-select-tree-node-content-wrapper", "全公司");
    expect(onChange).toHaveBeenLastCalledWith([], []);
  });

  it("multi-select checkable root: all ([]) checks only the root; checking a node picks exactly it; unchecking the last returns to all", async () => {
    const onChange = vi.fn();
    view = await mount(<TreePicker<Dept> multiple checkable root={ROOT} data={TREE} getLabel={getLabel} value={[]} onChange={onChange} />);
    await open();
    expect(checkedTitles()).toEqual(["全公司"]);
    await clickNode(".ant-select-tree-checkbox", "研发部");
    expect(onChange).toHaveBeenLastCalledWith(["rd"], [TREE[1]]);
    await view.rerender(<TreePicker<Dept> multiple checkable root={ROOT} data={TREE} getLabel={getLabel} value={["rd"]} onChange={onChange} />);
    expect(checkedTitles()).toEqual(["研发部"]);
    await clickNode(".ant-select-tree-checkbox", "研发部");
    expect(onChange).toHaveBeenLastCalledWith([], []);
  });

  it("single-select root: null highlights only the root", async () => {
    view = await mount(<TreePicker<Dept> root={ROOT} data={TREE} getLabel={getLabel} value={null} onChange={() => {}} />);
    await open();
    expect(selectedTitles()).toEqual(["全公司"]);
  });

});

describe("TreePicker · loading, open and labels", () => {
  it("multi-select collapses tags responsively", async () => {
    view = await mount(<TreePicker<Dept> multiple testId="dept" data={TREE} getLabel={getLabel} value={["sales", "rd"]} onChange={() => {}} />);
    // 响应式收起:渲染「+N」占位项(非响应式且没有 maxTagCount 时没有),与 FieldTagInput 共用同一个样子与 `${testId}-rest`。
    expect(view.host.querySelector(".ant-select-content-item-rest")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='dept-rest']")!.textContent).toMatch(/^\+\d+$/);
  });

  it("loading: host-fed data shows the loading state and hides raw ids", async () => {
    view = await mount(<TreePicker<Dept> data={[]} loading value="rd" getLabel={getLabel} onChange={() => {}} />);
    expect(view.host.textContent).toContain("正在加载");
    expect(view.host.textContent).not.toContain("rd");
    await view.rerender(<TreePicker<Dept> data={TREE} value="rd" getLabel={getLabel} onChange={() => {}} />);
    expect(view.host.textContent).toContain("研发部");
  });

  it("open / onOpenChange: controlled open renders the panel; user toggles are reported", async () => {
    const onOpenChange = vi.fn();
    view = await mount(<TreePicker<Dept> data={TREE} open getLabel={getLabel} onChange={() => {}} onOpenChange={onOpenChange} />);
    await settle();
    expect(titles()).toContain("销售部");
    await view.rerender(<TreePicker<Dept> data={TREE} getLabel={getLabel} onChange={() => {}} onOpenChange={onOpenChange} />);
    await open();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  it("Escape closes the open panel through the layer stack", async () => {
    const onOpenChange = vi.fn();
    view = await mount(<TreePicker<Dept> data={TREE} open getLabel={getLabel} onChange={() => {}} onOpenChange={onOpenChange} />);
    await settle();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("does not show the raw id while loading", async () => {
    const load: TreePickerLoad<Dept> = () => new Promise(() => {});
    view = await mount(<TreePicker<Dept> load={load} value="rd-fe" getLabel={getLabel} onChange={() => {}} />);
    await settle();
    expect(view.host.textContent).not.toContain("rd-fe");
    expect(view.host.textContent).toContain("正在加载");
  });

  it("single-select root: null shows the root, picking the root emits null (all), a node emits its id", async () => {
    const onChange = vi.fn();
    const root = { id: "all", label: "全公司" };
    view = await mount(<TreePicker<Dept> data={TREE} root={root} value={null} getLabel={getLabel} onChange={onChange} />);
    expect(view.host.textContent).toContain("全公司");
    await open();
    const pick = async (label: string) => {
      const node = Array.from(document.body.querySelectorAll(".ant-select-tree-node-content-wrapper")).find((n) => n.textContent === label);
      await act(async () => {
        node?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      await settle();
    };
    await pick("销售部");
    expect(onChange).toHaveBeenLastCalledWith("sales", [TREE[0]]);
    await view.rerender(<TreePicker<Dept> data={TREE} root={root} value="sales" getLabel={getLabel} onChange={onChange} />);
    await open();
    await pick("全公司");
    expect(onChange).toHaveBeenLastCalledWith(null, []);
    expect(onChange.mock.calls.flat()).not.toContain("all");
  });

  it("single-select root: no clear button while the value is all (null); a picked node is clearable", async () => {
    const root = { id: "all", label: "全公司" };
    view = await mount(<TreePicker<Dept> data={TREE} root={root} value={null} getLabel={getLabel} onChange={() => {}} />);
    expect(view.host.querySelector(".ant-select-clear")).toBeNull();
    await view.rerender(<TreePicker<Dept> data={TREE} root={root} value="sales" getLabel={getLabel} onChange={() => {}} />);
    expect(view.host.querySelector(".ant-select-clear")).not.toBeNull();
  });

  it("single-select without root: null stays empty (placeholder)", async () => {
    view = await mount(<TreePicker<Dept> data={TREE} value={null} getLabel={getLabel} onChange={() => {}} />);
    expect(view.host.textContent).toContain("选择");
    expect(view.host.textContent).not.toContain("全公司");
  });

  it("uses English labels", async () => {
    view = await mount(<TreePicker<Dept> data={TREE} locale="en" getLabel={getLabel} onChange={() => {}} />);
    expect(view.host.textContent).toContain("Select");
  });
});
