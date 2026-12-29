/**
 * 用户风险:建议列表常是搜索收窄或截断后的一部分;按本页的下级去拆分已勾的集团,会把不在本页的分厂悄悄丢掉,
 * 整个客户筛选被清空。这里守住:已勾上级下的行不可改、上级优先于自身判断、勾上级只去掉本页已知的下级。
 */
import { describe, expect, it } from "vitest";

import { rowStateOf, suggestTreeOf, toggledIds } from "./search-suggest-tree";

interface Item {
  id: string;
  parent?: string;
}

const treeOf = (items: Item[]) => suggestTreeOf(items, (item) => item.parent ?? null);

describe("search-suggest-tree 勾选规则", () => {
  it("搜索收窄只剩 [G, B2] 时,G 已勾:点 B2 不改 URL(不按本页拆分 G)", () => {
    const tree = treeOf([{ id: "G" }, { id: "B2", parent: "G" }]);
    expect(rowStateOf("B2", new Set(["G"]), tree)).toBe("implied");
    expect(toggledIds(["G"], "B2", tree)).toEqual(["G"]);
  });

  it("上级与下级都在 URL 里:下级按已含显示,点它不变", () => {
    const tree = treeOf([{ id: "G" }, { id: "B1", parent: "G" }, { id: "B2", parent: "G" }]);
    expect(rowStateOf("B1", new Set(["B1", "G"]), tree)).toBe("implied");
    expect(toggledIds(["B1", "G"], "B1", tree)).toEqual(["B1", "G"]);
  });

  it("勾上级去掉本页已知的已勾下级,不在本页的 id 保留;再点上级取消", () => {
    const tree = treeOf([{ id: "G" }, { id: "B1", parent: "G" }]);
    expect(toggledIds(["B1", "X"], "G", tree)).toEqual(["X", "G"]);
    expect(toggledIds(["X", "G"], "G", tree)).toEqual(["X"]);
    expect(rowStateOf("G", new Set(["B1"]), tree)).toBe("mixed");
  });

  it("多层:祖先勾着时孙级也按已含", () => {
    const tree = treeOf([{ id: "G" }, { id: "H", parent: "G" }, { id: "X", parent: "H" }]);
    expect(rowStateOf("X", new Set(["G"]), tree)).toBe("implied");
    expect(toggledIds(["G"], "X", tree)).toEqual(["G"]);
  });
});
