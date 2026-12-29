// @vitest-environment happy-dom
/**
 * 用户风险:级联搜索只会英文子串(全角 / 大小写搜不到)、命中不高亮、宿主的 filter / limit / render / sort 被忽略;
 * 多选回填策略与已选值框显示不可控。渲染真实 antd Cascader(不 mock)。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldCascader, type FieldCascaderDisplayOption, type FieldCascaderOption } from "./field-adapter-cascader";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const TREE: FieldCascaderOption[] = [
  {
    value: "zj",
    label: "浙江",
    children: [
      { value: "hz", label: "杭州" },
      { value: "nb", label: "宁波" },
    ],
  },
  { value: "js", label: "江苏", children: [{ value: "nj", label: "南京" }] },
];

const PINYIN_TREE: FieldCascaderOption[] = [
  {
    value: "zj",
    label: "浙江",
    subject: { name: "浙江", namePinyin: "zhejiang", namePinyinInitials: "zj" },
    children: [
      { value: "hz", label: "杭州", subject: { name: "杭州", namePinyin: "hangzhou", namePinyinInitials: "hz" } },
      { value: "nb", label: "宁波", subject: { name: "宁波", namePinyin: "ningbo", namePinyinInitials: "nb" } },
    ],
  },
];

/** 只有叶子带 subject;祖先只有标签。 */
const LEAF_ONLY_TREE: FieldCascaderOption[] = [
  {
    value: "zj",
    label: "浙江",
    children: [
      { value: "hz", label: "杭州", subject: { name: "杭州", namePinyin: "hangzhou", namePinyinInitials: "hz" } },
      { value: "nb", label: "宁波" },
    ],
  },
];

/** 只有祖先带 subject。 */
const ANCESTOR_ONLY_TREE: FieldCascaderOption[] = [
  {
    value: "zj",
    label: "浙江",
    subject: { name: "浙江", namePinyin: "zhejiang", namePinyinInitials: "zj" },
    children: [
      { value: "hz", label: "杭州" },
      { value: "nb", label: "宁波" },
    ],
  },
  { value: "js", label: "江苏", children: [{ value: "nj", label: "南京" }] },
];

const LATIN: FieldCascaderOption[] = [{ value: "a", label: "Alpha", children: [{ value: "b", label: "Beta" }] }];

/** rc-trigger 在 mousedown 判定:发完整指针序列。 */
async function press(element: Element): Promise<void> {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(50);
}

function root(host: HTMLElement): HTMLElement {
  const node = host.querySelector<HTMLElement>(".ant-select");
  if (!node) throw new Error("no cascader");
  return node;
}

/** 在搜索框里输入(下拉须已展开)。 */
async function type(host: HTMLElement, text: string): Promise<void> {
  const box = host.querySelector<HTMLInputElement>(".ant-select input");
  if (!box) throw new Error("no search input");
  await fill(box, text);
  await settle(50);
}

/** 展开下拉并输入。 */
async function search(host: HTMLElement, text: string): Promise<void> {
  await press(root(host));
  await type(host, text);
}

function results(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(".ant-cascader-menu-item"));
}

function resultTexts(): (string | null)[] {
  return results().map((item) => item.textContent);
}

describe("FieldCascader 搜索", () => {
  it("showSearch:按连起来的路径标签匹配,命中处高亮", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={TREE} showSearch />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "杭");
    expect(resultTexts()).toEqual(["浙江 / 杭州"]);
    expect(results()[0]?.querySelector("mark[data-part='hit']")?.textContent).toBe("杭");
    await type(view.host, "江");
    expect(resultTexts()).toEqual(["浙江 / 杭州", "浙江 / 宁波", "江苏 / 南京"]);
  });

  it("全角与大小写折叠后匹配", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={LATIN} showSearch />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "ＡLPHA");
    expect(resultTexts()).toEqual(["Alpha / Beta"]);
    await type(view.host, "bETA");
    expect(resultTexts()).toEqual(["Alpha / Beta"]);
  });

  it("节点带 subject:全拼与首字母都能搜到并高亮对应的字", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={PINYIN_TREE} showSearch />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "hangzhou");
    expect(resultTexts()).toEqual(["浙江 / 杭州"]);
    expect(results()[0]?.querySelector("mark[data-part='hit']")?.textContent).toBe("杭州");
    await type(view.host, "nb");
    expect(resultTexts()).toEqual(["浙江 / 宁波"]);
    expect(results()[0]?.querySelector("mark[data-part='hit']")?.textContent).toBe("宁波");
  });

  it("只有叶子带 subject:全拼与首字母也能搜到", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={LEAF_ONLY_TREE} showSearch />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "hangzhou");
    expect(resultTexts()).toEqual(["浙江 / 杭州"]);
    expect(results()[0]?.querySelector("mark[data-part='hit']")?.textContent).toBe("杭州");
    await type(view.host, "hz");
    expect(resultTexts()).toEqual(["浙江 / 杭州"]);
  });

  it("拼音 / 首字母不跨级拼接:jh(浙江 zj + 杭州 hz 的接缝)搜不到", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={PINYIN_TREE} showSearch />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "jh");
    expect(resultTexts().join("")).not.toContain("杭州");
    expect(results().some((item) => item.querySelector("mark"))).toBe(false);
  });

  it("只有祖先带 subject:按祖先拼音搜到其下所有路径", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={ANCESTOR_ONLY_TREE} showSearch />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "zhejiang");
    expect(resultTexts()).toEqual(["浙江 / 杭州", "浙江 / 宁波"]);
    expect(results()[0]?.querySelector("mark[data-part='hit']")?.textContent).toBe("浙江");
  });

  it("同一节点出现在很多条路径里:每个查询只按它的 subject 匹配一次", async () => {
    let reads = 0;
    const shared: FieldCascaderOption = {
      value: "zj",
      label: "浙江",
      subject: {
        name: "浙江",
        get namePinyin() {
          reads += 1;
          return "zhejiang";
        },
        namePinyinInitials: "zj",
      },
      children: Array.from({ length: 30 }, (_, index) => ({ value: `c${index}`, label: `城市${index}` })),
    };
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={[shared]} showSearch />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "qqq");
    expect(results().some((item) => item.querySelector("mark"))).toBe(false);
    expect(reads).toBe(1);
    await type(view.host, "zhejiang");
    expect(results()).toHaveLength(30);
  });

});

describe("FieldCascader 搜索:无 subject、选中与对象形式", () => {
  it("宿主换 options(复用节点对象、改了拼音),查询不变:按新的 subject 重新匹配", async () => {
    const node: FieldCascaderOption = {
      value: "zj",
      label: "浙江",
      subject: { name: "浙江", namePinyin: "zhejiang", namePinyinInitials: "zj" },
      children: [{ value: "hz", label: "杭州" }],
    };
    const first = [node];
    const tree = (options: FieldCascaderOption[]) => (
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={options} showSearch />
      </EasyAntdProviderZh>
    );
    view = await mount(tree(first));
    await search(view.host, "zheshi");
    expect(resultTexts().join("")).not.toContain("杭州");
    node.subject = { name: "浙江", namePinyin: "zheshi", namePinyinInitials: "zs" };
    await view.rerender(tree([...first]));
    await settle(50);
    expect(resultTexts()).toEqual(["浙江 / 杭州"]);
  });

  it("节点不带 subject:拼音搜不到(只按标签)", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={TREE} showSearch />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "hangzhou");
    // 无结果时下拉里只剩空状态文案,没有任何路径候选。
    expect(resultTexts().join("")).not.toContain("杭州");
    expect(results().some((item) => item.querySelector("mark"))).toBe(false);
  });

  it("选中搜索结果:回调完整路径", async () => {
    const onChange = vi.fn();
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={TREE} showSearch onChange={onChange} />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "南");
    const hit = results()[0];
    if (!hit) throw new Error("no result");
    await click(hit);
    expect(onChange).toHaveBeenCalledWith(["js", "nj"], expect.anything());
  });

  it("对象形式:limit 限制条数", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={TREE} showSearch={{ limit: 1 }} />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "江");
    expect(results()).toHaveLength(1);
  });

  it("对象形式:filter 换掉匹配,render 换掉显示,sort 决定顺序", async () => {
    const filter = vi.fn((_input: string, path: FieldCascaderOption[]) => path[path.length - 1]?.value !== "nb");
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader
          options={TREE}
          showSearch={{
            filter,
            render: (_input, path) => `>${path.map((option) => option.value).join(".")}`,
            sort: (left, right) => String(right[right.length - 1]?.value).localeCompare(String(left[left.length - 1]?.value)),
          }}
        />
      </EasyAntdProviderZh>,
    );
    await search(view.host, "x");
    // 回调收到 antd 的原生参数:输入、路径、fieldNames。
    expect(filter).toHaveBeenCalledWith("x", expect.arrayContaining([expect.objectContaining({ value: "zj" })]), expect.objectContaining({ label: "label" }));
    expect(resultTexts()).toEqual([">js.nj", ">zj.hz"]);
  });
});

describe("FieldCascader 回填策略与显示", () => {
  const FULL = [
    ["zj", "hz"],
    ["zj", "nb"],
  ];

  it("多选缺省 child:子级全选仍逐个显示叶子", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader multiple options={TREE} value={FULL} />
      </EasyAntdProviderZh>,
    );
    const text = root(view.host).textContent ?? "";
    expect(text).toContain("杭州");
    expect(text).toContain("宁波");
  });

  it("多选 parent:子级全选折成父节点", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader multiple options={TREE} value={FULL} showCheckedStrategy="parent" />
      </EasyAntdProviderZh>,
    );
    const text = root(view.host).textContent ?? "";
    expect(text).toContain("浙江");
    expect(text).not.toContain("杭州");
  });

  it("displayRender:改写已选值框的显示", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={TREE} value={["zj", "hz"]} displayRender={(labels) => labels.join(" > ")} />
      </EasyAntdProviderZh>,
    );
    expect(root(view.host).textContent).toContain("浙江 > 杭州");
  });

  it("displayRender:路径比已加载的选项深时标签退为 value、节点为空,不抛错", async () => {
    const render = (labels: ReactNode[], options?: FieldCascaderDisplayOption[]) => labels.map((label, index) => `${String(label)}:${String(options?.[index]?.value ?? "-")}`).join(" > ");
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <FieldCascader options={[{ value: "zj", label: "浙江" }]} value={["zj", 7]} displayRender={render} />
        <FieldCascader options={[]} value={[1, 2]} displayRender={render} />
      </EasyAntdProviderZh>,
    );
    const texts = Array.from(view.host.querySelectorAll(".ant-select"), (node) => node.textContent);
    expect(texts[0]).toContain("浙江:zj > 7:-");
    expect(texts[1]).toContain("1:- > 2:-");
  });
});
