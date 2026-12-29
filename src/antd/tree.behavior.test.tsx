// @vitest-environment happy-dom
/**
 * 用户风险:树的勾选 / 选中 / 展开回调与受控值对不上、检索不展开命中节点或不标出命中、
 * 检索展开后用户折叠不生效、节点很多时全量渲染拖慢页面、无障碍名与 testId 落不到树元素上。
 * 渲染真实 antd Tree(不 mock)。
 */
import type { TreeDataNode } from "antd";
import { useState, type Key, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EasyAntdProviderZh } from "./provider-zh";
import { Tree, TREE_VIRTUAL_THRESHOLD, type TreeProps } from "./tree";
import { countTreeNodes, matchedAncestorKeys, parentKeysOf } from "./tree-filter";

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

/** rc-tree 另渲染一个 aria-hidden 的量缩进节点(同类名),数节点时排除。 */
function nodeCount(host: HTMLElement): number {
  return host.querySelectorAll(".ant-tree-treenode:not([aria-hidden])").length;
}

function renderTree(node: ReactNode): ReactNode {
  return <EasyAntdProviderZh layer={false}>{node}</EasyAntdProviderZh>;
}

describe("tree-filter", () => {
  it("统计节点数、父节点与命中节点的祖先", () => {
    expect(countTreeNodes(DATA)).toBe(6);
    expect(parentKeysOf(DATA)).toEqual(["hq", "fin", "sales"]);
    expect(matchedAncestorKeys(DATA, "应付")).toEqual(["fin", "hq"]);
    expect(matchedAncestorKeys(DATA, "  ")).toEqual([]);
    expect(matchedAncestorKeys(DATA, "不存在")).toEqual([]);
  });
});

describe("Tree", () => {
  it("无障碍名与 testId 落在 role=tree 的同一元素;缺省整行可点", async () => {
    view = await mount(renderTree(<Tree aria-label="部门" treeData={DATA} testId="org-tree" defaultExpandAll />));
    const tree = byTestId(view.host, "org-tree");
    expect(tree.getAttribute("role")).toBe("tree");
    expect(tree.getAttribute("aria-label")).toBe("部门");
    expect(view.host.querySelector(".ant-tree-block-node")).not.toBeNull();
    expect(titles(view.host)).toEqual(["总部", "人力资源", "财务部", "应付组", "销售中心", "华东区"]);
  });

  it("aria-labelledby 同样落到树元素上", async () => {
    view = await mount(renderTree(<Tree aria-labelledby="org-heading" treeData={DATA} testId="org-tree" />));
    expect(byTestId(view.host, "org-tree").getAttribute("aria-labelledby")).toBe("org-heading");
  });

  it("勾选:受控 checkedKeys 显示勾选态,点勾选框回调完整键集合与本次动作", async () => {
    const onCheck = vi.fn();
    view = await mount(renderTree(<Tree treeData={DATA} checkable defaultExpandAll checkedKeys={["hr"]} onCheck={onCheck} />));
    expect(row(view.host, "人力资源").querySelector(".ant-tree-checkbox-checked")).not.toBeNull();
    expect(row(view.host, "销售中心").querySelector(".ant-tree-checkbox-checked")).toBeNull();
    await click(row(view.host, "华东区").querySelector(".ant-tree-checkbox") as HTMLElement);
    expect(onCheck).toHaveBeenCalledTimes(1);
    const [keys, info] = onCheck.mock.calls[0] as [Key[], { checked: boolean }];
    // 华东区是销售中心的唯一子级:勾选后父级随之满选。
    expect(new Set(keys)).toEqual(new Set(["hr", "east", "sales"]));
    expect(info.checked).toBe(true);
  });

  it("选中:点标题回调 selectedKeys;受控值决定选中底色", async () => {
    const onSelect = vi.fn();
    view = await mount(renderTree(<Tree treeData={DATA} defaultExpandAll selectedKeys={["fin"]} onSelect={onSelect} />));
    expect(row(view.host, "财务部").className).toContain("ant-tree-treenode-selected");
    await click(row(view.host, "销售中心").querySelector(".ant-tree-node-content-wrapper") as HTMLElement);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect((onSelect.mock.calls[0] as [Key[]])[0]).toEqual(["sales"]);
  });

  it("展开:非受控按 defaultExpandedKeys 起步,点开关回调完整展开集合", async () => {
    const onExpand = vi.fn();
    view = await mount(renderTree(<Tree treeData={DATA} defaultExpandedKeys={["hq"]} onExpand={onExpand} />));
    expect(titles(view.host)).toEqual(["总部", "人力资源", "财务部", "销售中心"]);
    await click(row(view.host, "销售中心").querySelector(".ant-tree-switcher") as HTMLElement);
    expect((onExpand.mock.calls[0] as [Key[]])[0]).toEqual(["hq", "sales"]);
    await settle(20);
    expect(titles(view.host)).toContain("华东区");
  });

  it("展开:受控 expandedKeys 不被内部状态改写", async () => {
    view = await mount(renderTree(<Tree treeData={DATA} expandedKeys={["sales"]} />));
    await click(row(view.host, "总部").querySelector(".ant-tree-switcher") as HTMLElement);
    await settle(20);
    expect(titles(view.host)).not.toContain("人力资源");
    expect(titles(view.host)).toContain("华东区");
  });

  it("loadData:展开未加载节点时调用一次,宿主更新 treeData 后出现子级", async () => {
    const loadData = vi.fn(async () => undefined);
    const lazy: TreeDataNode[] = [{ key: "root", title: "根" }];
    view = await mount(renderTree(<Tree treeData={lazy} loadData={loadData} />));
    await click(row(view.host, "根").querySelector(".ant-tree-switcher") as HTMLElement);
    expect(loadData).toHaveBeenCalledTimes(1);
    expect((loadData.mock.calls[0] as unknown as [{ key: Key }])[0].key).toBe("root");
    await settle(20);
    expect(titles(view.host)).toEqual(["根"]);
    await view.rerender(renderTree(<Tree treeData={[{ key: "root", title: "根", children: [{ key: "leaf", title: "叶子" }] }]} loadData={loadData} />));
    await settle(20);
    expect(titles(view.host)).toEqual(["根", "叶子"]);
    expect(loadData).toHaveBeenCalledTimes(1);
  });

  it("属性收口:defaultCheckedKeys 照常生效;展开进来的 antd 属性(draggable)不转发", async () => {
    const outOfContract = { draggable: true } as Partial<TreeProps>;
    view = await mount(renderTree(<Tree treeData={DATA} checkable defaultCheckedKeys={["hr"]} defaultExpandAll {...outOfContract} />));
    expect(view.host.querySelector(".ant-tree-treenode-checkbox-checked")).not.toBeNull();
    expect(view.host.querySelector(".ant-tree-treenode-draggable")).toBeNull();
  });

  it("filterValue:命中节点的祖先自动展开、命中文字被标出;其余节点不隐藏", async () => {
    view = await mount(renderTree(<Tree treeData={DATA} filterValue="应付" />));
    expect(titles(view.host)).toEqual(["总部", "人力资源", "财务部", "应付组", "销售中心"]);
    const hits = view.host.querySelectorAll("mark[data-part='hit']");
    expect(hits).toHaveLength(1);
    expect(hits[0]?.textContent).toBe("应付");
  });

  it("filterValue:换关键字后按新结果展开", async () => {
    view = await mount(renderTree(<Tree treeData={DATA} filterValue="" />));
    expect(titles(view.host)).toEqual(["总部", "销售中心"]);
    await view.rerender(renderTree(<Tree treeData={DATA} filterValue="华东" />));
    await settle(20);
    expect(titles(view.host)).toContain("华东区");
    expect(titles(view.host)).not.toContain("人力资源");
  });

  it("filterValue:用户折叠检索展开的节点后保持折叠,不被检索拉回", async () => {
    function Host() {
      const [value, setValue] = useState("应付");
      return (
        <div>
          <button type="button" data-test-id="rerun" onClick={() => setValue("应付 ")} />
          <Tree treeData={DATA} filterValue={value} />
        </div>
      );
    }
    view = await mount(renderTree(<Host />));
    expect(titles(view.host)).toContain("应付组");
    await click(row(view.host, "财务部").querySelector(".ant-tree-switcher") as HTMLElement);
    await settle(20);
    expect(titles(view.host)).not.toContain("应付组");
    await click(byTestId(view.host, "rerun"));
    await settle(20);
    expect(titles(view.host)).not.toContain("应付组");
  });

  it("virtual 缺省 auto:节点数超过阈值且给了 height 才虚拟滚动", async () => {
    const many: TreeDataNode[] = Array.from({ length: TREE_VIRTUAL_THRESHOLD + 100 }, (_, index) => ({ key: `n${index}`, title: `节点${index}` }));
    view = await mount(renderTree(<Tree treeData={many} height={200} />));
    const virtualCount = nodeCount(view.host);
    expect(virtualCount).toBeGreaterThan(0);
    expect(virtualCount).toBeLessThan(many.length);
    await view.rerender(renderTree(<Tree treeData={many} />));
    expect(nodeCount(view.host)).toBe(many.length);
    await view.rerender(renderTree(<Tree treeData={many.slice(0, 20)} height={200} />));
    expect(nodeCount(view.host)).toBe(20);
  });

  it("virtual={false} 强制不虚拟", async () => {
    const many: TreeDataNode[] = Array.from({ length: TREE_VIRTUAL_THRESHOLD + 50 }, (_, index) => ({ key: `n${index}`, title: `节点${index}` }));
    view = await mount(renderTree(<Tree treeData={many} height={200} virtual={false} />));
    expect(nodeCount(view.host)).toBe(many.length);
  });
});
