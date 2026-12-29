// @vitest-environment happy-dom
/**
 * 用户风险:异步到达的整树不展开、隐藏式检索把命中节点的祖先或子树藏掉、自定义标题搜不到或丢高亮、
 * 图标 / 开关图标 / 右键回调没落到节点上。渲染真实 antd Tree(不 mock)。
 */
import type { TreeDataNode } from "antd";
import { act, startTransition, Suspense, useState, type Key, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { ChineseQuerySubject } from "../search/chinese-query";
import { EasyAntdProviderZh } from "./provider-zh";
import { Tree } from "./tree";
import { filterTreeData, matchedAncestorKeys } from "./tree-filter";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const DATA: TreeDataNode[] = [
  {
    key: "hq",
    title: "总部",
    children: [
      { key: "hr", title: "人力资源" },
      { key: "fin", title: "财务部", children: [{ key: "ap", title: "应付组" }] },
    ],
  },
  { key: "sales", title: "销售中心", children: [{ key: "east", title: "华东区" }] },
];

function titles(host: HTMLElement): string[] {
  return Array.from(host.querySelectorAll(".ant-tree-title")).map((node) => node.textContent ?? "");
}

function row(host: HTMLElement, title: string): HTMLElement {
  const found = Array.from(host.querySelectorAll<HTMLElement>(".ant-tree-treenode")).find((node) => node.querySelector(".ant-tree-title")?.textContent === title);
  if (!found) throw new Error(`no node ${title}`);
  return found;
}

function renderTree(node: ReactNode): ReactNode {
  return <EasyAntdProviderZh layer={false}>{node}</EasyAntdProviderZh>;
}

function keysOf(nodes: readonly TreeDataNode[]): string[] {
  return nodes.flatMap((node) => [String(node.key), ...keysOf(node.children ?? [])]);
}

describe("tree-filter 隐藏式检索", () => {
  it("filterTreeData:命中节点保留整棵子树,未命中但有命中后代的节点只留命中支,空查询原样", () => {
    expect(keysOf(filterTreeData(DATA, "应付"))).toEqual(["hq", "fin", "ap"]);
    expect(keysOf(filterTreeData(DATA, "财务"))).toEqual(["hq", "fin", "ap"]);
    expect(keysOf(filterTreeData(DATA, "总部"))).toEqual(["hq", "hr", "fin", "ap"]);
    expect(keysOf(filterTreeData(DATA, "不存在"))).toEqual([]);
    expect(filterTreeData(DATA, "  ")).toEqual(DATA);
  });

  it("getSubject:自定义标题按给出的文字检索", () => {
    const custom: TreeDataNode[] = [{ key: "a", title: <b>甲</b>, children: [{ key: "b", title: <i>乙</i> }] }];
    const subject = (node: TreeDataNode): string => (node.key === "a" ? "甲" : "乙");
    expect(matchedAncestorKeys(custom, "乙")).toEqual([]);
    expect(matchedAncestorKeys(custom, "乙", subject)).toEqual(["a"]);
    expect(keysOf(filterTreeData(custom, "乙", subject))).toEqual(["a", "b"]);
  });
});

describe("Tree defaultExpandAll 随异步数据", () => {
  it("空 → 有数据后全部展开;用户展开 / 折叠过一次后不再跟着数据走", async () => {
    view = await mount(renderTree(<Tree treeData={[]} defaultExpandAll />));
    expect(titles(view.host)).toEqual([]);
    await view.rerender(renderTree(<Tree treeData={DATA} defaultExpandAll />));
    await settle(20);
    expect(titles(view.host)).toEqual(["总部", "人力资源", "财务部", "应付组", "销售中心", "华东区"]);
    await click(row(view.host, "总部").querySelector(".ant-tree-switcher") as HTMLElement);
    await settle(20);
    expect(titles(view.host)).toEqual(["总部", "销售中心", "华东区"]);
    const grown: TreeDataNode[] = [...DATA, { key: "new", title: "新增分类", children: [{ key: "new-1", title: "新增子项" }] }];
    await view.rerender(renderTree(<Tree treeData={grown} defaultExpandAll />));
    await settle(20);
    expect(titles(view.host)).toEqual(["总部", "销售中心", "华东区", "新增分类"]);
  });

  it("父节点集合变大(先只有叶子、后来有子级)时也展开", async () => {
    view = await mount(renderTree(<Tree treeData={[{ key: "root", title: "根" }]} defaultExpandAll />));
    await view.rerender(renderTree(<Tree treeData={[{ key: "root", title: "根", children: [{ key: "leaf", title: "叶子" }] }]} defaultExpandAll />));
    await settle(20);
    expect(titles(view.host)).toEqual(["根", "叶子"]);
  });

  it("defaultExpandAll 只取挂载时的值:之后改成 false 不会折叠", async () => {
    view = await mount(renderTree(<Tree treeData={DATA} defaultExpandAll />));
    await view.rerender(renderTree(<Tree treeData={DATA} defaultExpandAll={false} />));
    await settle(20);
    expect(titles(view.host)).toEqual(["总部", "人力资源", "财务部", "应付组", "销售中心", "华东区"]);
  });

  it("受控 expandedKeys 不被 defaultExpandAll 改写", async () => {
    view = await mount(renderTree(<Tree treeData={[]} defaultExpandAll expandedKeys={[]} />));
    await view.rerender(renderTree(<Tree treeData={DATA} defaultExpandAll expandedKeys={[]} />));
    await settle(20);
    expect(titles(view.host)).toEqual(["总部", "销售中心"]);
  });
});

describe("Tree filterMode", () => {
  it("hide:隐藏未命中节点,保留命中节点的祖先", async () => {
    view = await mount(renderTree(<Tree treeData={DATA} filterValue="应付" filterMode="hide" />));
    expect(titles(view.host)).toEqual(["总部", "财务部", "应付组"]);
    expect(view.host.querySelectorAll("mark[data-part='hit']")).toHaveLength(1);
  });

  it("hide:命中的父节点保留整棵子树(展开后可见)", async () => {
    view = await mount(renderTree(<Tree treeData={DATA} filterValue="财务" filterMode="hide" />));
    expect(titles(view.host)).toEqual(["总部", "财务部"]);
    await click(row(view.host, "财务部").querySelector(".ant-tree-switcher") as HTMLElement);
    await settle(20);
    expect(titles(view.host)).toEqual(["总部", "财务部", "应付组"]);
  });

  it("hide:清空关键字后恢复整棵树;无命中时为空", async () => {
    view = await mount(renderTree(<Tree treeData={DATA} filterValue="不存在" filterMode="hide" />));
    expect(titles(view.host)).toEqual([]);
    await view.rerender(renderTree(<Tree treeData={DATA} filterValue="" filterMode="hide" />));
    await settle(20);
    expect(titles(view.host)).toEqual(["总部", "销售中心"]);
  });

  it("缺省 highlight:不隐藏其余节点", async () => {
    view = await mount(renderTree(<Tree treeData={DATA} filterValue="应付" />));
    expect(titles(view.host)).toContain("销售中心");
  });

  it("getSubject:ReactNode 标题按给出的文字被检索与隐藏", async () => {
    const labels: Record<string, string> = { hq: "总部", fin: "财务部", sales: "销售中心" };
    const custom: TreeDataNode[] = [
      { key: "hq", title: <span>总部</span>, children: [{ key: "fin", title: <span>财务部</span> }] },
      { key: "sales", title: <span>销售中心</span> },
    ];
    const getSubject = (node: TreeDataNode): string => labels[String(node.key)] ?? "";
    view = await mount(renderTree(<Tree treeData={custom} filterValue="财务" filterMode="hide" getSubject={getSubject} />));
    expect(titles(view.host)).toEqual(["总部", "财务部"]);
    await view.rerender(renderTree(<Tree treeData={custom} filterValue="财务" filterMode="hide" />));
    await settle(20);
    expect(titles(view.host)).toEqual([]);
  });

  it("getSubject 返回拼音列:连写拼音 / 首字母都能命中(按 `cai wu bu` 的分音节写法)", async () => {
    const custom: TreeDataNode[] = [
      { key: "fin", title: <span>财务部</span> },
      { key: "hr", title: <span>人力资源</span> },
    ];
    const getSubject = (node: TreeDataNode): ChineseQuerySubject =>
      node.key === "fin" ? { name: "财务部", namePinyin: "cai wu bu", namePinyinInitials: "cwb" } : { name: "人力资源", namePinyin: "ren li zi yuan", namePinyinInitials: "rlzy" };
    view = await mount(renderTree(<Tree treeData={custom} filterValue="caiwu" filterMode="hide" getSubject={getSubject} />));
    expect(titles(view.host)).toEqual(["财务部"]);
    await view.rerender(renderTree(<Tree treeData={custom} filterValue="rlzy" filterMode="hide" getSubject={getSubject} />));
    await settle(20);
    expect(titles(view.host)).toEqual(["人力资源"]);
  });
});

const PAIRS: TreeDataNode[] = [
  {
    key: "hq",
    title: "总部",
    children: [
      { key: "hr", title: "人力资源" },
      {
        key: "fin",
        title: "财务部",
        children: [
          { key: "ap", title: "应付组" },
          { key: "ar", title: "应收组" },
        ],
      },
    ],
  },
];

function isChecked(host: HTMLElement, title: string): boolean {
  return row(host, title).querySelector(".ant-tree-checkbox-checked") !== null;
}

function isIndeterminate(host: HTMLElement, title: string): boolean {
  return row(host, title).querySelector(".ant-tree-checkbox-indeterminate") !== null;
}

async function toggleCheck(host: HTMLElement, title: string): Promise<void> {
  await click(row(host, title).querySelector(".ant-tree-checkbox") as HTMLElement);
  await settle(20);
}

describe("Tree hide + checkable", () => {
  it("勾选 → 检索隐藏 → 清空:被隐藏的已勾选节点保留", async () => {
    const tree = (value: string): ReactNode => renderTree(<Tree treeData={DATA} checkable defaultExpandAll filterMode="hide" filterValue={value} />);
    view = await mount(tree(""));
    await toggleCheck(view.host, "人力资源");
    expect(isChecked(view.host, "人力资源")).toBe(true);
    await view.rerender(tree("华东"));
    await settle(20);
    expect(titles(view.host)).toEqual(["销售中心", "华东区"]);
    await view.rerender(tree(""));
    await settle(20);
    expect(isChecked(view.host, "人力资源")).toBe(true);
    expect(isChecked(view.host, "华东区")).toBe(false);
  });

  it("兄弟节点被隐藏时,勾选唯一可见的子节点不会把父节点标成全选", async () => {
    const onCheck = vi.fn();
    const tree = (value: string): ReactNode => renderTree(<Tree treeData={PAIRS} checkable defaultExpandAll filterMode="hide" filterValue={value} onCheck={onCheck} />);
    view = await mount(tree("应付"));
    expect(titles(view.host)).toEqual(["总部", "财务部", "应付组"]);
    await toggleCheck(view.host, "应付组");
    expect(isChecked(view.host, "财务部")).toBe(false);
    expect(isIndeterminate(view.host, "财务部")).toBe(true);
    expect((onCheck.mock.calls[0] as [Key[]])[0]).toEqual(["ap"]);
    await view.rerender(tree(""));
    await settle(20);
    expect(isChecked(view.host, "应付组")).toBe(true);
    expect(isChecked(view.host, "应收组")).toBe(false);
    expect(isChecked(view.host, "财务部")).toBe(false);
    expect(isIndeterminate(view.host, "财务部")).toBe(true);
  });

  it("全部可见子节点勾满后父节点才全选;受控 checkedKeys 按完整树传导", async () => {
    view = await mount(renderTree(<Tree treeData={PAIRS} checkable defaultExpandAll filterMode="hide" filterValue="应付" checkedKeys={["ap", "ar"]} />));
    expect(isChecked(view.host, "财务部")).toBe(true);
    expect(isChecked(view.host, "总部")).toBe(false);
    expect(isIndeterminate(view.host, "总部")).toBe(true);
  });
});

describe("Tree titleRender", () => {
  it("函数型节点标题:先求值,再交给 titleRender 包装", async () => {
    const fnTitle: TreeDataNode[] = [{ key: "f", title: () => "函数标题" }];
    const render = (_node: TreeDataNode, title: ReactNode): ReactNode => <em data-test-id="wrapped">{title}</em>;
    view = await mount(renderTree(<Tree treeData={fnTitle} titleRender={render} />));
    expect(byTestId(view.host, "wrapped").textContent).toBe("函数标题");
  });

  it("第二个参数是默认标题:无检索时是原标题,检索时带高亮", async () => {
    const titleRender = (node: TreeDataNode, title: ReactNode): ReactNode => <span data-test-id={`t-${String(node.key)}`}>{title}</span>;
    view = await mount(renderTree(<Tree treeData={DATA} defaultExpandAll titleRender={titleRender} />));
    expect(byTestId(view.host, "t-hq").textContent).toBe("总部");
    expect(view.host.querySelector("mark[data-part='hit']")).toBeNull();
    await view.rerender(renderTree(<Tree treeData={DATA} defaultExpandAll filterValue="应付" titleRender={titleRender} />));
    await settle(20);
    expect(byTestId(view.host, "t-ap").querySelector("mark[data-part='hit']")?.textContent).toBe("应付");
  });

  it("第一个参数是节点数据,可按节点自定义标题", async () => {
    const render = (node: TreeDataNode, title: ReactNode): ReactNode => (node.key === "sales" ? <em data-test-id="special">{title}</em> : title);
    view = await mount(renderTree(<Tree treeData={DATA} titleRender={render} />));
    expect(byTestId(view.host, "special").textContent).toBe("销售中心");
    expect(titles(view.host)).toEqual(["总部", "销售中心"]);
  });

  it("宿主每次渲染给新的内联 titleRender:不重建树数据,新标题照样生效", async () => {
    const seen: TreeDataNode[] = [];
    const inline = (mark: string) => (node: TreeDataNode, title: ReactNode): ReactNode => {
      if (node.key === "hq") seen.push(node);
      return <span data-test-id={`${mark}-${String(node.key)}`}>{title}</span>;
    };
    view = await mount(renderTree(<Tree treeData={DATA} defaultExpandAll titleRender={inline("a")} />));
    expect(byTestId(view.host, "a-hq").textContent).toBe("总部");
    await view.rerender(renderTree(<Tree treeData={DATA} defaultExpandAll titleRender={inline("b")} />));
    await settle(20);
    expect(byTestId(view.host, "b-hq").textContent).toBe("总部");
    expect(view.host.querySelector("[data-test-id='a-hq']")).toBeNull();
    // antd 把 treeData 里的节点对象原样交给 titleRender:前后是同一个对象 = 树数据没有重新映射。
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.every((node) => node === seen[0])).toBe(true);
  });

  it("函数型标题 + 新的内联 titleRender:输出跟着换", async () => {
    const fnTitle: TreeDataNode[] = [{ key: "f", title: () => "函数标题" }];
    const inline = (mark: string) => (_node: TreeDataNode, title: ReactNode): ReactNode => <em data-test-id={mark}>{title}</em>;
    view = await mount(renderTree(<Tree treeData={fnTitle} titleRender={inline("first")} />));
    expect(byTestId(view.host, "first").textContent).toBe("函数标题");
    await view.rerender(renderTree(<Tree treeData={fnTitle} titleRender={inline("second")} />));
    await settle(20);
    expect(byTestId(view.host, "second").textContent).toBe("函数标题");
  });

  it("titleRender 的更新挂起(transition 未提交)时选中节点:标题仍用已提交的 titleRender", async () => {
    let resolveGate: () => void = () => undefined;
    let gateOpen = false;
    const gate = new Promise<void>((resolve) => {
      resolveGate = () => {
        gateOpen = true;
        resolve();
      };
    });
    let switchRender: () => void = () => undefined;
    const inline = (mark: string) => (node: TreeDataNode, title: ReactNode): ReactNode => <span data-test-id={`${mark}-${String(node.key)}`}>{title}</span>;
    function Gate({ pending }: { pending: boolean }) {
      if (pending && !gateOpen) throw gate;
      return null;
    }
    function Host() {
      const [state, setState] = useState({ pending: false, mark: "a" });
      switchRender = () => startTransition(() => setState({ pending: true, mark: "b" }));
      return (
        <Suspense fallback={<p data-test-id="fallback" />}>
          <Gate pending={state.pending} />
          <Tree treeData={DATA} defaultExpandAll titleRender={inline(state.mark)} />
        </Suspense>
      );
    }
    view = await mount(renderTree(<Host />));
    await act(async () => switchRender());
    await settle(20);
    expect(view.host.querySelector("[data-test-id='fallback']")).toBeNull();
    const hq = row(view.host, "总部");
    const content = hq.querySelector<HTMLElement>(".ant-tree-node-content-wrapper");
    if (!content) throw new Error("no node content");
    await click(content);
    expect(row(view.host, "总部").classList.contains("ant-tree-treenode-selected")).toBe(true);
    expect(view.host.querySelector("[data-test-id='a-hq']")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='b-hq']")).toBeNull();
    await act(async () => {
      resolveGate();
      await gate;
    });
    await settle(20);
    expect(view.host.querySelector("[data-test-id='b-hq']")).not.toBeNull();
  });
});

describe("Tree 图标与右键", () => {
  it("showIcon:节点的 icon 字段显示在标题前;缺省不显示", async () => {
    const withIcon: TreeDataNode[] = [{ key: "a", title: "甲", icon: <span data-test-id="node-icon" /> }];
    view = await mount(renderTree(<Tree treeData={withIcon} showIcon />));
    expect(byTestId(view.host, "node-icon")).not.toBeNull();
    await view.rerender(renderTree(<Tree treeData={withIcon} />));
    expect(view.host.querySelector("[data-test-id='node-icon']")).toBeNull();
  });

  it("icon:统一图标(函数形态可按节点区分)", async () => {
    const icon = (props: { eventKey: string }): ReactNode => <span data-test-id={`ic-${props.eventKey}`} />;
    view = await mount(renderTree(<Tree treeData={DATA} showIcon icon={icon} />));
    expect(view.host.querySelector("[data-test-id='ic-hq']")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='ic-sales']")).not.toBeNull();
  });

  it("switcherIcon:替换展开开关图标", async () => {
    view = await mount(renderTree(<Tree treeData={DATA} switcherIcon={<span data-test-id="sw" />} />));
    expect(view.host.querySelectorAll("[data-test-id='sw']").length).toBeGreaterThan(0);
  });

  it("onRightClick:右键节点回调该节点", async () => {
    const onRightClick = vi.fn();
    view = await mount(renderTree(<Tree treeData={DATA} onRightClick={onRightClick} />));
    const target = row(view.host, "销售中心").querySelector(".ant-tree-node-content-wrapper") as HTMLElement;
    await act(async () => {
      target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    });
    expect(onRightClick).toHaveBeenCalledTimes(1);
    expect((onRightClick.mock.calls[0] as [{ node: { key: string } }])[0].node.key).toBe("sales");
  });

  it("仍不转发 draggable", async () => {
    const outOfContract = { draggable: true } as Record<string, unknown>;
    view = await mount(renderTree(<Tree treeData={DATA} {...outOfContract} />));
    expect(view.host.querySelector(".ant-tree-treenode-draggable")).toBeNull();
  });
});
