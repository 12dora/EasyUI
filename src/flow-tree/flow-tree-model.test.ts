import { describe, expect, it } from "vitest";

import { FLOW_TREE_LABEL_CATALOG } from "./flow-tree-labels";
import {
  ancestorBranchIds,
  BRANCH_GAP,
  branchNestedIssueTone,
  branchOrderPosition,
  buildFlowTreeNav,
  canMoveBranch,
  computeFlowTreeLayout,
  countBranchCards,
  DEFAULT_STEP_WIDTH,
  fallbackItemId,
  isBranchTerminal,
  isConnectorHighlighted,
  isStepTerminal,
} from "./flow-tree-model";
import type { FlowTreeBranch, FlowTreeIssue, FlowTreeStep } from "./flow-tree-types";

function card(id: string, extra?: Partial<FlowTreeStep>): FlowTreeStep {
  return { id, label: id, ...extra };
}

function branch(id: string, steps: FlowTreeStep[], extra?: Partial<FlowTreeBranch>): FlowTreeBranch {
  return { id, label: id, steps, ...extra };
}

function fork(id: string, branches: FlowTreeBranch[], extra?: Partial<FlowTreeStep>): FlowTreeStep {
  return { id, label: id, branches, ...extra };
}

describe("flow-tree-model 布局与横轨计算", () => {
  it("嵌套分叉按纯数学累计宽度与各分支中心坐标,且折叠后分支收回为 stepWidth", () => {
    const inner = fork("inner", [branch("ib1", [card("x1")]), branch("ib2", [card("x2")])]);
    const outer = fork("outer", [branch("b1", [inner]), branch("b2", [card("y1")])]);
    const steps = [card("start"), outer, card("end")];

    const layout = computeFlowTreeLayout(steps);
    const innerWidth = DEFAULT_STEP_WIDTH * 2 + BRANCH_GAP; // 472
    const outerWidth = innerWidth + BRANCH_GAP + DEFAULT_STEP_WIDTH; // 724
    expect(layout.width).toBe(outerWidth);

    const outerFork = layout.steps[1]!.fork!;
    expect(outerFork.width).toBe(outerWidth);
    expect(outerFork.centerX).toBe(outerWidth / 2); // 362
    expect(outerFork.branches[0]!.width).toBe(innerWidth);
    expect(outerFork.branches[0]!.centerX).toBe(innerWidth / 2); // 236
    expect(outerFork.branches[1]!.width).toBe(DEFAULT_STEP_WIDTH);
    expect(outerFork.branches[1]!.left).toBe(innerWidth + BRANCH_GAP); // 504
    expect(outerFork.branches[1]!.centerX).toBe(innerWidth + BRANCH_GAP + DEFAULT_STEP_WIDTH / 2); // 614

    // 分叉横轨从第一条分支中心到最后一条分支中心
    expect(outerFork.splitRail).toEqual({ left: 236, right: 614, width: 378, highlight: null });
    expect(outerFork.joinRail).toEqual({ left: 236, right: 614, width: 378, highlight: null });

    // 折叠含嵌套分叉的分支后,宽度收回为等宽两列
    const collapsed = computeFlowTreeLayout(steps, { collapsedBranchIds: new Set(["b1"]) });
    expect(collapsed.width).toBe(DEFAULT_STEP_WIDTH * 2 + BRANCH_GAP);
    expect(collapsed.steps[1]!.fork!.splitRail).toEqual({ left: 110, right: 362, width: 252, highlight: null });
  });

  it("终结分支不参与汇合轨;全分支终结的分叉视同终结且无汇合轨", () => {
    const allEnded = fork("f-end", [
      branch("b1", [card("a1", { terminal: true })]),
      branch("b2", [
        fork("nested-end", [
          branch("nb1", [card("n1", { terminal: true })]),
          branch("nb2", [card("n2", { terminal: true })]),
        ]),
      ]),
    ]);
    expect(isStepTerminal(allEnded)).toBe(true);
    expect(isBranchTerminal(allEnded.branches![1]!)).toBe(true);

    const endedLayout = computeFlowTreeLayout([allEnded]);
    const endedFork = endedLayout.steps[0]!.fork!;
    expect(endedFork.joins).toBe(false);
    expect(endedFork.joinRail).toBeNull();
    expect(endedLayout.steps[0]!.terminal).toBe(true);

    // 三条不等宽分支:仅最左分支汇合,汇合轨须连通分支中心与分叉中轴
    const wide = fork("wide", [branch("w1", [card("w1a")]), branch("w2", [card("w2a")])]);
    const partial = fork("f-partial", [
      branch("p1", [card("s1")]),
      branch("p2", [card("s2", { terminal: true })]),
      branch("p3", [wide, card("s3", { terminal: true })]),
    ]);
    const partialLayout = computeFlowTreeLayout([partial]).steps[0]!.fork!;
    expect(partialLayout.joins).toBe(true);
    // p1 宽 220 (center 110), p2 宽 220 (left 252), p3 宽 472 (left 504..976), 总宽 976, 中轴 488
    expect(partialLayout.centerX).toBe(488);
    expect(partialLayout.joinRail).toEqual({ left: 110, right: 488, width: 378, highlight: null });
  });

  it("对称三分支仅中间分支汇合时,汇合纵线直通中轴且无需水平汇合轨", () => {
    const middleOnly = fork("mid", [
      branch("m1", [card("c1", { terminal: true })]),
      branch("m2", [card("c2")]),
      branch("m3", [card("c3", { terminal: true })]),
    ]);
    const midFork = computeFlowTreeLayout([middleOnly]).steps[0]!.fork!;
    expect(midFork.joins).toBe(true);
    expect(midFork.joinRail).toBeNull();
  });
});

describe("flow-tree-model 高亮路径规则", () => {
  it("横轨高亮段覆盖分叉中轴与全部高亮分支中心(含分布在中心两侧的两条分支)", () => {
    // 4 条等宽分支:中心分别为 110, 362, 614, 866;总宽 976,分叉中心 488
    const fourWay = fork("f4", [
      branch("b1", [card("s1")]),
      branch("b2", [card("s2")]),
      branch("b3", [card("s3")]),
      branch("b4", []),
    ]);
    const steps = [card("start"), fourWay, card("after")];

    // 中心两侧的两条分支(b1=110 与 b4=866)同时高亮:空分支 b4 出口随分支自身高亮
    const bothSides = new Set(["start", "b1", "s1", "b4", "after"]);
    const layoutBoth = computeFlowTreeLayout(steps, { highlightedIds: bothSides });
    const f4Both = layoutBoth.steps[1]!.fork!;
    expect(f4Both.highlighted).toBe(true);
    expect(f4Both.splitRail!.highlight).toEqual({ left: 110, width: 756 });
    expect(f4Both.joinRail!.highlight).toEqual({ left: 110, width: 756 });
    expect(isConnectorHighlighted(fourWay, steps[2]!, bothSides)).toBe(true);

    // 仅左侧两条分支(b1=110 与 b2=362)高亮:高亮段须从 110 延伸到分叉中轴 488
    const leftSide = new Set(["b1", "s1", "b2"]);
    const layoutLeft = computeFlowTreeLayout(steps, { highlightedIds: leftSide });
    const f4Left = layoutLeft.steps[1]!.fork!;
    expect(f4Left.splitRail!.highlight).toEqual({ left: 110, width: 378 });
    // b2 末步 s2 未高亮,故仅 b1 出口高亮:汇合轨从 110 到 488
    expect(f4Left.joinRail!.highlight).toEqual({ left: 110, width: 378 });
    // 后续节点 after 未高亮:分叉后的连线不高亮;若分叉位于末尾无后续节点则高亮
    expect(isConnectorHighlighted(fourWay, steps[2]!, leftSide)).toBe(false);
    expect(isConnectorHighlighted(fourWay, null, leftSide)).toBe(true);
  });

  it("终结分支虽高亮但无出口,不会点亮汇合轨与分叉后连线", () => {
    const f = fork("f", [
      branch("b1", [card("stop", { terminal: true })]),
      branch("b2", [card("cont")]),
    ]);
    const steps = [f, card("after")];
    const hl = new Set(["b1", "stop", "after"]);
    const fLayout = computeFlowTreeLayout(steps, { highlightedIds: hl }).steps[0]!.fork!;
    expect(fLayout.splitRail!.highlight).toEqual({ left: 110, width: 126 });
    expect(fLayout.joinRail!.highlight).toBeNull();
    expect(isConnectorHighlighted(f, steps[1]!, hl)).toBe(false);
  });
});

describe("flow-tree-model 键盘导航顺序与焦点回退", () => {
  it("上下左右与首尾顺序严格符合流程走向(分支末步↓到分叉后,分叉后↑回分叉标签,折叠/空分支跳过内容)", () => {
    const inner = fork("inner", [branch("ib1", [card("i1")]), branch("ib2", [])]);
    const outer = fork("outer", [
      branch("b1", [card("a1"), inner]),
      branch("b2", [card("c1"), card("c2")]),
      branch("b3", []),
    ]);
    const emptyFork = fork("empty-fork", []);
    const steps = [card("start"), outer, emptyFork, card("end")];

    const nav = buildFlowTreeNav(steps, new Set(["b2"]));
    expect(nav.order).toEqual(["start", "outer", "b1", "a1", "inner", "ib1", "i1", "ib2", "b2", "b3", "empty-fork", "end"]);

    expect(nav.nodes.get("start")!.nextId).toBe("outer");
    expect(nav.nodes.get("outer")!.nextId).toBe("b1");
    expect(nav.nodes.get("outer")!.prevId).toBe("start");
    expect(nav.nodes.get("i1")!.nextId).toBe("empty-fork");
    expect(nav.nodes.get("ib2")!.nextId).toBe("empty-fork");
    expect(nav.nodes.get("b2")!.nextId).toBe("empty-fork");
    expect(nav.nodes.get("b3")!.nextId).toBe("empty-fork");
    expect(nav.nodes.get("empty-fork")!.nextId).toBe("end");
    expect(nav.nodes.get("empty-fork")!.prevId).toBe("outer");
    expect(nav.nodes.get("end")!.prevId).toBe("empty-fork");
    expect(nav.nodes.get("b1")!.prevId).toBe("outer");
    expect(nav.nodes.get("b3")!.prevId).toBe("outer");
    expect(nav.nodes.get("i1")!.rightBranchId).toBe("ib2");
    expect(nav.nodes.get("i1")!.leftBranchId).toBeNull();
    expect(nav.nodes.get("a1")!.rightBranchId).toBe("b2");
    expect(nav.nodes.get("inner")!.rightBranchId).toBe("b2");
    expect(nav.nodes.get("b2")!.leftBranchId).toBe("b1");
    expect(nav.nodes.get("b2")!.rightBranchId).toBe("b3");
  });

  it("外部选中项定位外层折叠分支,删除后焦点回退至前序最近存活项或首项", () => {
    const steps = [
      card("s0"),
      fork("f1", [
        branch("b1", [fork("f2", [branch("b2", [card("target")])])]),
      ]),
    ];
    expect(ancestorBranchIds(steps, "target")).toEqual(["b1", "b2"]);
    expect(ancestorBranchIds(steps, "b2")).toEqual(["b1"]);
    expect(ancestorBranchIds(steps, "s0")).toEqual([]);

    expect(fallbackItemId(["a", "b", "c", "d"], ["a", "d"], "c")).toBe("a");
    expect(fallbackItemId(["a", "b", "c"], ["b", "c"], "a")).toBe("b");
    expect(fallbackItemId(["a"], [], "a")).toBeNull();
  });
});

describe("flow-tree-model 计数、问题汇总、固定分支与文案", () => {
  it("递归统计分支内各层级卡片数(不计分叉标签本身)并汇总最严重问题语气", () => {
    const deepBranch = branch("b", [
      card("s1"),
      fork("f1", [
        branch("b1", [card("s2"), card("s3")]),
        branch("b2", [
          card("s4"),
          fork("f2", [branch("b21", [card("s5")]), branch("b22", [card("s6")])]),
        ]),
      ]),
    ]);
    expect(countBranchCards(deepBranch)).toBe(6);

    const warnOnly: Record<string, FlowTreeIssue> = { s5: { tone: "warning", message: "待确认" } };
    expect(branchNestedIssueTone(deepBranch, warnOnly)).toBe("warning");
    const withError: Record<string, FlowTreeIssue> = {
      ...warnOnly,
      b21: { tone: "error", message: "缺少条件" },
    };
    expect(branchNestedIssueTone(deepBranch, withError)).toBe("error");
    expect(branchNestedIssueTone(deepBranch, {})).toBeNull();
  });

  it("固定分支不可移动,相邻分支也不可跨过固定分支", () => {
    const branches = [
      branch("p0", [], { pinned: true }),
      branch("b1", []),
      branch("b2", []),
      branch("p3", [], { pinned: true }),
    ];
    expect(canMoveBranch(branches, 0, 1)).toBe(false);
    expect(canMoveBranch(branches, 1, -1)).toBe(false);
    expect(canMoveBranch(branches, 1, 1)).toBe(true);
    expect(canMoveBranch(branches, 2, -1)).toBe(true);
    expect(canMoveBranch(branches, 2, 1)).toBe(false);
    expect(canMoveBranch(branches, 3, -1)).toBe(false);
  });

  it("双语默认文案目录键一致且名称为 flowTree", () => {
    expect(FLOW_TREE_LABEL_CATALOG.name).toBe("flowTree");
    expect(Object.keys(FLOW_TREE_LABEL_CATALOG["zh-CN"]).sort()).toEqual(
      Object.keys(FLOW_TREE_LABEL_CATALOG.en).sort(),
    );
    expect(FLOW_TREE_LABEL_CATALOG["zh-CN"].expandSteps(6)).toBe("展开 6 个步骤");
    expect(FLOW_TREE_LABEL_CATALOG["zh-CN"].branchMoved(2, 4)).toBe("已移到第 2 位，共 4 位");
    expect(FLOW_TREE_LABEL_CATALOG["zh-CN"].branchOrder(1)).toBe("第 1 顺位");
    expect(FLOW_TREE_LABEL_CATALOG.en.branchOrder(2)).toBe("Priority 2");
    expect(FLOW_TREE_LABEL_CATALOG["zh-CN"].insertAfter("发起人")).toBe("在「发起人」后添加");
    expect(FLOW_TREE_LABEL_CATALOG["zh-CN"].insertBranchStart("默认分支")).toBe("在「默认分支」开头添加");
    expect(FLOW_TREE_LABEL_CATALOG["zh-CN"].addBranchShort).toBe("分支");
    expect(FLOW_TREE_LABEL_CATALOG.en.addBranchShort).toBe("Branch");
  });
});

describe("flow-tree-model 终点标记与有序顺位", () => {
  it("纯模型判定终点标记归属与高亮:主干末步、终结卡片、折叠终结分支与空主干", () => {
    expect(computeFlowTreeLayout([]).endMark).toBe(false);

    // 主干以非终结卡片收尾:序列自身带终点标记并随末步高亮
    const openRoot = computeFlowTreeLayout([card("a"), card("b")], { highlightedIds: new Set(["a", "b"]) });
    expect(openRoot.endMark).toBe(true);
    expect(openRoot.endMarkHighlighted).toBe(true);
    expect(openRoot.steps[1]!.endMark).toBe(false);

    // 主干以终结卡片收尾:仅卡片自身带终点标记,不与主干重复
    const termRoot = computeFlowTreeLayout([card("a"), card("end", { terminal: true })]);
    expect(termRoot.endMark).toBe(false);
    expect(termRoot.steps[1]!.endMark).toBe(true);

    // 部分汇合分叉收尾:汇合分支走主干终点,终结分支在展开/折叠态分别归卡片或分支自身
    const partial = fork("f", [
      branch("b-join", [card("j1")]),
      branch("b-term", [card("t1", { terminal: true })]),
    ]);
    const expanded = computeFlowTreeLayout([partial], { highlightedIds: new Set(["b-term", "t1"]) });
    expect(expanded.endMark).toBe(true);
    expect(expanded.endMarkHighlighted).toBe(false);
    expect(expanded.steps[0]!.fork!.branches[1]!.endMark).toBe(false);
    expect(expanded.steps[0]!.fork!.branches[1]!.sequence.steps[0]!.endMark).toBe(true);

    const collapsed = computeFlowTreeLayout([partial], {
      collapsedBranchIds: new Set(["b-join", "b-term"]),
      highlightedIds: new Set(["b-term", "t1"]),
    });
    expect(collapsed.steps[0]!.fork!.branches[0]!.endMark).toBe(false);
    expect(collapsed.steps[0]!.fork!.branches[1]!.endMark).toBe(true);
    expect(collapsed.steps[0]!.fork!.branches[1]!.endMarkHighlighted).toBe(true);
    expect(collapsed.steps[0]!.fork!.branches[1]!.exitHighlighted).toBe(false);

    // 全终结分叉不产生悬空的主干终点标记
    const allTerm = fork("ft", [branch("bt1", [card("x1", { terminal: true })])]);
    expect(computeFlowTreeLayout([allTerm]).endMark).toBe(false);
  });

  it("branchOrderPosition 在有序分叉下仅计非固定分支,无序分叉按物理序计数", () => {
    const branches = [branch("p0", [], { pinned: true }), branch("a", []), branch("b", []), branch("p3", [], { pinned: true })];
    expect(branchOrderPosition(branches, 0, true)).toBeNull();
    expect(branchOrderPosition(branches, 1, true)).toEqual({ position: 1, total: 2 });
    expect(branchOrderPosition(branches, 2, true)).toEqual({ position: 2, total: 2 });
    expect(branchOrderPosition(branches, 3, true)).toBeNull();
    expect(branchOrderPosition(branches, 1, false)).toEqual({ position: 2, total: 4 });
  });
});
