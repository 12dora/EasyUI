// @vitest-environment happy-dom
/** 用户风险:插入位置、固定项约束、判断次序或只读 / 高亮 / 紧凑态失效时,用户会改错流程或在只能查看时误编辑。 */
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { cleanup, flush, mount } from "../testing";
import { FlowTreeCanvas } from "./flow-tree-canvas";
import { controlEl, defaultInsert, itemEl, pressKey, q, sampleTree } from "./flow-tree-test-support";
import type { FlowTreeItemState, FlowTreeSlot, FlowTreeStep } from "./flow-tree-types";

afterEach(async () => {
  await cleanup();
});

describe("FlowTreeCanvas 插入槽索引、固定分支与只读/紧凑态", () => {
  it("各插入槽返回正确的 branchId 与 index,无障碍名称规范,终结步骤后无「⊕」且空列表隐藏「⊕」", async () => {
    const inserted: FlowTreeSlot[] = [];
    const view = await mount(
      <FlowTreeCanvas
        aria-label="审批流程"
        steps={sampleTree()}
        insertItems={(slot) => {
          if (slot.branchId === null && slot.index === 0) return [];
          return [{ key: "add", label: "添加", onSelect: () => inserted.push(slot) }];
        }}
      />,
    );

    expect(view.host.querySelector('[data-control-owner="start"][data-control-name="insert-before"]')).toBeNull();
    expect(view.host.querySelector('[data-control-owner="end"][data-control-name="insert"]')).toBeNull();

    const startAfter = controlEl(view.host, "start", "insert");
    const branchStart = controlEl(view.host, "b-1", "insert");
    const forkAfter = controlEl(view.host, "fork-1", "insert");
    expect(startAfter.getAttribute("aria-label")).toBe("在「发起申请」后添加");
    expect(branchStart.getAttribute("aria-label")).toBe("在「金额大于一万」开头添加");
    expect(forkAfter.getAttribute("aria-label")).toBe("在「条件分支」后添加");

    for (const btn of [startAfter, branchStart, controlEl(view.host, "s-2", "insert"), forkAfter]) {
      await act(async () => btn.click());
      await flush();
      await act(async () => q<HTMLElement>(document.body, '[role="menuitem"]').click());
      await flush();
    }
    expect(inserted).toEqual([
      { branchId: null, index: 1 },
      { branchId: "b-1", index: 0 },
      { branchId: "b-1", index: 2 },
      { branchId: null, index: 2 },
    ]);
  });

  it("固定分支无移位与删除按钮;紧邻固定分支的禁用方向保留可聚焦的 aria-disabled 且不可跨过", async () => {
    const onMoveBranch = vi.fn();
    const steps: FlowTreeStep[] = [
      {
        id: "f",
        label: "条件分支",
        pinned: true,
        branches: [
          { id: "p0", label: "固定首支", pinned: true, steps: [] },
          { id: "b1", label: "普通分支一", steps: [] },
          { id: "b2", label: "普通分支二", steps: [] },
          { id: "p3", label: "默认兜底", pinned: true, steps: [] },
        ],
      },
    ];
    const view = await mount(
      <FlowTreeCanvas
        aria-label="条件"
        steps={steps}
        onAddBranch={vi.fn()}
        onMoveBranch={onMoveBranch}
        onRemove={vi.fn()}
      />,
    );

    expect(view.host.querySelector('[data-control-owner="f"][data-control-name="add-branch"]')).not.toBeNull();
    expect(view.host.querySelector('[data-control-owner="f"][data-control-name="remove"]')).toBeNull();
    expect(view.host.querySelector('[data-control-owner="p0"][data-control-name="move-left"]')).toBeNull();
    expect(view.host.querySelector('[data-control-owner="p0"][data-control-name="remove"]')).toBeNull();
    expect(view.host.querySelector('[data-control-owner="p0"][data-control-name="collapse"]')).not.toBeNull();

    const b1Left = controlEl(view.host, "b1", "move-left") as HTMLButtonElement;
    const b1Right = controlEl(view.host, "b1", "move-right") as HTMLButtonElement;
    expect(b1Left.getAttribute("aria-disabled")).toBe("true");
    expect(b1Left.disabled).toBe(false);
    await act(async () => b1Left.click());
    await flush();
    expect(onMoveBranch).not.toHaveBeenCalled();

    expect(b1Right.getAttribute("aria-disabled")).toBeNull();
    await act(async () => b1Right.click());
    await flush();
    expect(onMoveBranch).toHaveBeenCalledWith("b1", 1);
    expect(q(view.host, '[data-part="flow-tree-live"]').textContent?.trim()).toBe("已移到第 3 位，共 4 位");
  });

  it("readOnly 与紧凑版式均隐藏全部编辑控件,但保留分叉标签、选中、折叠与缩放栏", async () => {
    const onSelect = vi.fn();
    for (const [readOnly, compact] of [[true, false], [false, true]] as const) {
      const view = await mount(
        <CompactLayoutProvider compact={compact}>
          <FlowTreeCanvas aria-label="审批流程" steps={sampleTree()} readOnly={readOnly} onSelect={onSelect} insertItems={defaultInsert(vi.fn())} onAddBranch={vi.fn()} onMoveBranch={vi.fn()} onRemove={vi.fn()} />
        </CompactLayoutProvider>,
      );
      expect(view.host.querySelector('[data-part="flow-tree-insert"]')).toBeNull();
      expect(view.host.querySelector('[data-control-name="remove"]')).toBeNull();
      expect(view.host.querySelector('[data-control-name="move-left"]')).toBeNull();
      expect(view.host.querySelector('[data-control-name="add-branch"]')).toBeNull();
      expect(itemEl(view.host, "fork-1")).not.toBeNull();
      expect(q(view.host, '[role="toolbar"]')).not.toBeNull();
      await act(async () => itemEl(view.host, "s-1").click());
      await flush();
      expect(onSelect).toHaveBeenCalledWith("s-1");
      await act(async () => controlEl(view.host, "b-1", "collapse").click());
      await flush();
      expect(controlEl(view.host, "b-1", "expand-body").textContent).toBe("展开 2 个步骤");
      await cleanup();
    }
  });
});

describe("FlowTreeCanvas 动态切换只读与高亮模式", () => {
  it("同一挂载实例在可编辑与只读之间反复切换不崩溃,且编辑控件随态显隐", async () => {
    function ToggleHost() {
      const [readOnly, setReadOnly] = useState(false);
      return (
        <div>
          <button type="button" data-test-id="toggle-ro" onClick={() => setReadOnly((v) => !v)}>
            切换
          </button>
          <FlowTreeCanvas
            aria-label="审批流程"
            steps={sampleTree()}
            readOnly={readOnly}
            insertItems={defaultInsert(vi.fn())}
            onAddBranch={vi.fn()}
            onMoveBranch={vi.fn()}
            onRemove={vi.fn()}
          />
        </div>
      );
    }

    const view = await mount(<ToggleHost />);
    const toggle = q<HTMLButtonElement>(view.host, '[data-test-id="toggle-ro"]');
    expect(view.host.querySelectorAll('[data-part="flow-tree-insert"]').length).toBeGreaterThan(0);

    await act(async () => toggle.click());
    await flush();
    expect(view.host.querySelector('[data-part="flow-tree-insert"]')).toBeNull();
    expect(view.host.querySelector('[data-control-name="remove"]')).toBeNull();

    await act(async () => toggle.click());
    await flush();
    expect(view.host.querySelectorAll('[data-part="flow-tree-insert"]').length).toBeGreaterThan(0);
    expect(view.host.querySelector('[data-control-name="add-branch"]')).not.toBeNull();
  });

  it("高亮模式(highlightedIds 非 null)隐藏全部编辑控件并同步传递 state.readOnly=true", async () => {
    const stepStates: FlowTreeItemState[] = [];
    const branchStates: FlowTreeItemState[] = [];
    const onRemove = vi.fn();
    const view = await mount(
      <FlowTreeCanvas
        aria-label="审批流程"
        steps={sampleTree()}
        renderStep={(_step, state) => {
          stepStates.push(state);
          return <span>说明</span>;
        }}
        renderBranch={(branch, state) => {
          branchStates.push(state);
          return <span>{branch.label}</span>;
        }}
        highlightedIds={new Set(["start", "b-1", "s-1"])}
        insertItems={defaultInsert(vi.fn())}
        onAddBranch={vi.fn()}
        onMoveBranch={vi.fn()}
        onRemove={onRemove}
      />,
    );

    expect(view.host.querySelector('[data-part="flow-tree-insert"]')).toBeNull();
    expect(view.host.querySelector('[data-control-name="remove"]')).toBeNull();
    expect(view.host.querySelector('[data-control-name="move-left"]')).toBeNull();
    expect(view.host.querySelector('[data-control-name="add-branch"]')).toBeNull();
    expect(stepStates.length).toBeGreaterThan(0);
    expect(stepStates.every((s) => s.readOnly)).toBe(true);
    expect(branchStates.length).toBeGreaterThan(0);
    expect(branchStates.every((s) => s.readOnly)).toBe(true);

    await act(async () => itemEl(view.host, "s-1").focus());
    await flush();
    await pressKey(itemEl(view.host, "s-1"), "Delete");
    expect(onRemove).not.toHaveBeenCalled();
  });
});

describe("FlowTreeCanvas 终结留白、分叉标签限宽与有序分支顺位号", () => {
  it("存在汇合轨时终结分支在展开与折叠态均保留至少 16px 底部留白,无汇合轨时不额外占位", async () => {
    const steps: FlowTreeStep[] = [
      {
        id: "f-join",
        label: "条件分支",
        branches: [
          { id: "b-join", label: "汇合分支", steps: [{ id: "s-j", label: "继续" }] },
          { id: "b-term", label: "终结分支", steps: [{ id: "s-t", label: "结束", terminal: true }] },
        ],
      },
      {
        id: "f-all-end",
        label: "全终结分叉",
        branches: [
          { id: "b-e1", label: "终结一", steps: [{ id: "s-e1", label: "完结一", terminal: true }] },
          { id: "b-e2", label: "终结二", steps: [{ id: "s-e2", label: "完结二", terminal: true }] },
        ],
      },
    ];
    const view = await mount(<FlowTreeCanvas aria-label="留白检查" steps={steps} />);

    const termCol = q(view.host, '[data-branch-id="b-term"]');
    const joinCol = q(view.host, '[data-branch-id="b-join"]');
    const noRailTermCol = q(view.host, '[data-branch-id="b-e1"]');
    expect(termCol.className).toContain("pb-4");
    expect(joinCol.className).not.toContain("pb-4");
    expect(noRailTermCol.className).not.toContain("pb-4");

    await act(async () => controlEl(view.host, "b-term", "collapse").click());
    await flush();
    expect(q(view.host, '[data-branch-id="b-term"]').className).toContain("pb-4");
  });

  it("分叉标签限宽 stepWidth - 88,添加按钮为右侧 12px 文字轮廓按钮,删除按钮与卡片共用角标控件", async () => {
    const view = await mount(
      <FlowTreeCanvas
        aria-label="分叉标签"
        steps={sampleTree()}
        stepWidth={260}
        onAddBranch={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    const tag = itemEl(view.host, "fork-1");
    expect(tag.style.maxWidth).toBe("172px");
    const addBtn = controlEl(view.host, "fork-1", "add-branch");
    expect(addBtn.getAttribute("aria-label")).toBe("添加分支");
    expect(addBtn.textContent).toBe("分支");
    expect(addBtn.parentElement!.className).toContain("pl-3");
    const removeWrap = controlEl(view.host, "fork-1", "remove").parentElement!;
    expect(removeWrap.className).toContain("-top-2.5");
    expect(removeWrap.className).toContain("-right-2.5");
    expect(removeWrap.className).toContain("opacity-0");
    expect(removeWrap.className).toContain("group-hover:opacity-100");
  });

  it("ordered 分叉的非固定分支显示顺位号,表头控件内缩 16px,且移位播报与显示的非固定顺位一致", async () => {
    const onMoveBranch = vi.fn();
    const steps: FlowTreeStep[] = [
      {
        id: "f-ordered",
        label: "条件分支",
        ordered: true,
        branches: [
          { id: "ob-pin0", label: "优先通道", pinned: true, steps: [] },
          { id: "ob-1", label: "高金额", steps: [] },
          { id: "ob-2", label: "中金额", steps: [] },
          { id: "ob-pin", label: "其他情况", pinned: true, steps: [] },
        ],
      },
      {
        id: "f-parallel",
        label: "并行分支",
        branches: [
          { id: "pb-1", label: "财务", steps: [] },
          { id: "pb-2", label: "行政", steps: [] },
        ],
      },
    ];
    const view = await mount(
      <FlowTreeCanvas aria-label="顺位" steps={steps} onMoveBranch={onMoveBranch} onRemove={vi.fn()} />,
    );

    const ob1 = itemEl(view.host, "ob-1");
    const ob2 = itemEl(view.host, "ob-2");
    const obPin = itemEl(view.host, "ob-pin");
    const pb1 = itemEl(view.host, "pb-1");

    expect(q(ob1, '[data-part="flow-tree-branch-order"]').textContent).toBe("1");
    expect(ob1.getAttribute("aria-label")).toBe("第 1 顺位 高金额");
    expect(ob1.getAttribute("aria-posinset")).toBe("2");
    expect(q(ob2, '[data-part="flow-tree-branch-order"]').textContent).toBe("2");
    expect(ob2.getAttribute("aria-label")).toBe("第 2 顺位 中金额");
    expect(obPin.querySelector('[data-part="flow-tree-branch-order"]')).toBeNull();
    expect(obPin.getAttribute("aria-label")).toBe("其他情况");
    expect(pb1.querySelector('[data-part="flow-tree-branch-order"]')).toBeNull();
    expect(pb1.getAttribute("aria-label")).toBe("财务");

    // 折叠与移动控件距表头右缘 16px,不落到右上角删除按钮之下
    expect(controlEl(view.host, "ob-1", "collapse").parentElement!.className).toContain("right-4");

    // 按钮与 Alt+← 移位均按非固定分支顺位播报(共 2 位,非物理 4 位)
    await act(async () => controlEl(view.host, "ob-1", "move-right").click());
    await flush();
    expect(onMoveBranch).toHaveBeenCalledWith("ob-1", 1);
    expect(q(view.host, '[data-part="flow-tree-live"]').textContent?.trim()).toBe("已移到第 2 位，共 2 位");

    await act(async () => ob2.focus());
    await flush();
    await pressKey(ob2, "ArrowLeft", { altKey: true });
    expect(q(view.host, '[data-part="flow-tree-live"]').textContent?.trim()).toBe("已移到第 1 位，共 2 位");

    await cleanup();
    const enView = await mount(<FlowTreeCanvas aria-label="Order" steps={steps} locale="en" />);
    expect(itemEl(enView.host, "ob-1").getAttribute("aria-label")).toBe("Priority 1 高金额");
  });
});
