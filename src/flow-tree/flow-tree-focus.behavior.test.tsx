// @vitest-environment happy-dom
/** 用户风险:外部选中不展开、删改或弹窗确认后焦点丢失、问题只靠颜色表达时,键盘与读屏用户会失去位置或看不到原因。 */
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { installResizeStub } from "../primitives/canvas-zoom-test-support";
import { ConfirmAction } from "../primitives/confirm-action";
import { cleanup, flush, mount } from "../testing";
import { FlowTreeCanvas } from "./flow-tree-canvas";
import { EMPTY_CANVAS_OWNER_ID } from "./flow-tree-focus";
import { controlEl, itemEl, pressKey, pruneStep, q, reorderBranch, sampleTree, stubZoomGeometry } from "./flow-tree-test-support";
import type { FlowTreeIssue, FlowTreeStep } from "./flow-tree-types";

afterEach(async () => {
  await cleanup();
});

describe("FlowTreeCanvas 外部选中展开、焦点恢复、问题可读与画布清空选中", () => {
  it("外部 selectedId 指向折叠分支内部节点时自动展开且不抢夺外部焦点,点击空白画布清空选中", async () => {
    const onSelect = vi.fn();
    function Host() {
      const [selectedId, setSelectedId] = useState<string | null>(null);
      return (
        <div>
          <button type="button" data-test-id="jump-btn" onClick={() => setSelectedId("s-2")}>
            跳到财务复核
          </button>
          <FlowTreeCanvas
            aria-label="审批流程"
            steps={sampleTree()}
            selectedId={selectedId}
            onSelect={(id) => {
              onSelect(id);
              setSelectedId(id);
            }}
          />
        </div>
      );
    }

    const view = await mount(<Host />);
    await act(async () => controlEl(view.host, "b-1", "collapse").click());
    await flush();
    expect(view.host.querySelector('[data-item-id="s-2"]')).toBeNull();

    const jumpBtn = q<HTMLButtonElement>(view.host, '[data-test-id="jump-btn"]');
    await act(async () => {
      jumpBtn.focus();
      jumpBtn.click();
    });
    await flush();

    expect(itemEl(view.host, "b-1").getAttribute("aria-expanded")).toBe("true");
    const s2 = itemEl(view.host, "s-2");
    expect(s2.getAttribute("aria-selected")).toBe("true");
    expect(s2.tabIndex).toBe(0);
    expect(document.activeElement).toBe(jumpBtn);

    await act(async () => q(view.host, '[data-part="flow-tree"]').click());
    await flush();
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it("删除当前节点后焦点落到前序最近存活项;移动分支与折叠按钮消失后焦点均正确归位", async () => {
    function EditableHost() {
      const [steps, setSteps] = useState<FlowTreeStep[]>(sampleTree);
      return (
        <FlowTreeCanvas
          aria-label="审批流程"
          steps={steps}
          onRemove={(id) => setSteps((prev) => pruneStep(prev, id))}
          onMoveBranch={(id, delta) => setSteps((prev) => reorderBranch(prev, id, delta))}
        />
      );
    }

    const view = await mount(<EditableHost />);
    await act(async () => itemEl(view.host, "s-2").focus());
    await flush();
    await pressKey(itemEl(view.host, "s-2"), "Delete");
    expect(document.activeElement).toBe(itemEl(view.host, "s-1"));

    const moveRight = controlEl(view.host, "b-1", "move-right");
    act(() => {
      moveRight.focus();
      moveRight.click();
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await flush();
    expect(document.activeElement).toBe(controlEl(view.host, "b-1", "move-right"));

    await act(async () => controlEl(view.host, "b-1", "collapse").click());
    await flush();
    const expandBody = controlEl(view.host, "b-1", "expand-body");
    await act(async () => {
      expandBody.focus();
      expandBody.click();
    });
    await flush();
    expect(document.activeElement).toBe(itemEl(view.host, "b-1"));
  });

  it("问题以图标和文字双通道可读,折叠分支透出内部问题,高亮路径附带读屏文本", async () => {
    const issues: Record<string, FlowTreeIssue> = {
      "s-1": { tone: "error", message: "缺少审批人" },
      "fork-1": { tone: "warning", message: "建议补充兜底条件" },
      "b-2": { tone: "warning", message: "条件表达式为空" },
    };
    const view = await mount(
      <FlowTreeCanvas
        aria-label="审批流程"
        steps={sampleTree()}
        issues={issues}
        highlightedIds={new Set(["start", "b-1", "s-1"])}
      />,
    );

    expect(itemEl(view.host, "s-1").textContent).toContain("错误：缺少审批人");
    expect(itemEl(view.host, "fork-1").textContent).toContain("警告：建议补充兜底条件");
    expect(itemEl(view.host, "b-2").textContent).toContain("警告：条件表达式为空");
    expect(itemEl(view.host, "s-1").textContent).toContain("在当前路径上");
    expect(itemEl(view.host, "s-3").getAttribute("data-dimmed")).toBe("true");

    await act(async () => controlEl(view.host, "b-1", "collapse").click());
    await flush();
    expect(itemEl(view.host, "b-1").textContent).toContain("分支内存在错误");
  });
});

describe("FlowTreeCanvas 折叠合并告警、空画布焦点交接、失焦不抢回与延迟选中显露", () => {
  it("折叠分支自身有警告且后代有错误时,提升为错误级别并同时呈现内部错误与自身警告文案", async () => {
    const issues: Record<string, FlowTreeIssue> = {
      "b-1": { tone: "warning", message: "条件区间未设上限" },
      "s-2": { tone: "error", message: "缺少核准人" },
    };
    const view = await mount(
      <FlowTreeCanvas aria-label="审批流程" steps={sampleTree()} issues={issues} />,
    );

    const b1 = itemEl(view.host, "b-1");
    expect(q(b1, '[data-part="flow-tree-issue"]').getAttribute("data-tone")).toBe("warning");

    await act(async () => controlEl(view.host, "b-1", "collapse").click());
    await flush();
    const banner = q(b1, '[data-part="flow-tree-issue"]');
    expect(banner.getAttribute("data-tone")).toBe("error");
    expect(banner.textContent).toContain("分支内存在错误");
    expect(banner.textContent).toContain("条件区间未设上限");
    expect(b1.getAttribute("aria-describedby")).toContain(banner.id);
  });

  it("空画布「⊕」参与焦点恢复:删空最后一个节点落到「⊕」,首次插入后落到首个条目", async () => {
    function EmptyTransitionHost() {
      const [steps, setSteps] = useState<FlowTreeStep[]>([{ id: "only", label: "唯一节点" }]);
      return (
        <FlowTreeCanvas
          aria-label="审批流程"
          steps={steps}
          insertItems={(slot) =>
            slot.branchId === null && slot.index === 0 && steps.length === 0
              ? [{ key: "add", label: "添加首步", onSelect: () => setSteps([{ id: "first", label: "首步" }]) }]
              : []
          }
          onRemove={(id) => setSteps((prev) => pruneStep(prev, id))}
        />
      );
    }

    const view = await mount(<EmptyTransitionHost />);
    await act(async () => itemEl(view.host, "only").focus());
    await flush();
    await pressKey(itemEl(view.host, "only"), "Delete");

    const emptyInsert = controlEl(view.host, EMPTY_CANVAS_OWNER_ID, "insert-before");
    expect(document.activeElement).toBe(emptyInsert);

    await act(async () => emptyInsert.click());
    await flush();
    await act(async () => q<HTMLElement>(document.body, '[role="menuitem"]').click());
    await flush();
    expect(document.activeElement).toBe(itemEl(view.host, "first"));
  });

  it("用户将焦点移出画布后,后续 steps 刷新或缩放变化都不会把焦点抢回画布", async () => {
    function OutsideBlurHost() {
      const [steps, setSteps] = useState<FlowTreeStep[]>(sampleTree);
      return (
        <div>
          <button type="button" data-test-id="refresh-steps" onClick={() => setSteps((prev) => [...prev])}>
            刷新
          </button>
          <FlowTreeCanvas aria-label="审批流程" steps={steps} testId="flow" />
        </div>
      );
    }

    const view = await mount(<OutsideBlurHost />);
    const card = itemEl(view.host, "s-1");
    await act(async () => card.focus());
    await flush();
    await act(async () => card.blur());
    await flush(2);
    expect(document.activeElement).toBe(document.body);

    // 刷新 steps 不应抢回焦点
    await act(async () => {
      q<HTMLButtonElement>(view.host, '[data-test-id="refresh-steps"]').click();
    });
    await flush();
    expect(document.activeElement).toBe(document.body);

    // 即使在微任务清键之前发生缩放变化,缩放本身也不触发结构恢复抢焦
    await act(async () => card.focus());
    await flush();
    act(() => {
      card.blur();
      q<HTMLButtonElement>(view.host, '[data-test-id="flow-zoom-zoom-in"]').click();
    });
    await flush();
    expect(document.activeElement).toBe(document.body);
  });

  it("初始 steps 为空但已传 selectedId 时,待 steps 加载后仍会激活并显露目标节点", async () => {
    const restore = stubZoomGeometry();

    function AsyncLoadHost() {
      const [steps, setSteps] = useState<FlowTreeStep[]>([]);
      return (
        <div>
          <button type="button" data-test-id="load-steps" onClick={() => setSteps(sampleTree())}>
            加载
          </button>
          <FlowTreeCanvas aria-label="审批流程" steps={steps} selectedId="end" />
        </div>
      );
    }

    try {
      const view = await mount(<AsyncLoadHost />);
      await act(async () => q<HTMLButtonElement>(view.host, '[data-test-id="load-steps"]').click());
      await flush(2);

      const endItem = itemEl(view.host, "end");
      expect(endItem.tabIndex).toBe(0);
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      expect(viewport.scrollTop).toBe(404);
      expect(viewport.scrollLeft).toBe(526);
    } finally {
      restore();
    }
  });
});

describe("FlowTreeCanvas preventScroll、首帧与延迟选中显露、确认弹窗与 editable 焦点恢复", () => {
  it("树内点击、方向键与删后归位均传入 preventScroll: true", async () => {
    const focusCalls: Array<FocusOptions | undefined> = [];
    const origFocus = HTMLElement.prototype.focus;
    const focusSpy = vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (this: HTMLElement, opts?: FocusOptions) {
      focusCalls.push(opts);
      return origFocus.call(this, opts);
    });

    function Host() {
      const [steps, setSteps] = useState<FlowTreeStep[]>(sampleTree);
      return (
        <FlowTreeCanvas
          aria-label="审批流程"
          steps={steps}
          onRemove={(id) => setSteps((prev) => pruneStep(prev, id))}
        />
      );
    }

    try {
      const view = await mount(<Host />);
      focusCalls.length = 0;
      await act(async () => itemEl(view.host, "s-1").click());
      await flush();
      await pressKey(itemEl(view.host, "s-1"), "ArrowDown");
      await act(async () => origFocus.call(itemEl(view.host, "s-2")));
      await flush();
      await pressKey(itemEl(view.host, "s-2"), "Delete");

      expect(focusCalls.length).toBeGreaterThanOrEqual(3);
      expect(focusCalls.every((opts) => opts?.preventScroll === true)).toBe(true);
    } finally {
      focusSpy.mockRestore();
    }
  });

  it("挂载时已带 selectedId 会在首帧显露该项,不被画布首次居中覆盖", async () => {
    const restore = stubZoomGeometry();

    try {
      const view = await mount(<FlowTreeCanvas aria-label="审批流程" steps={sampleTree()} selectedId="end" />);
      await flush(2);
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      expect(viewport.scrollTop).toBe(404);
      expect(viewport.scrollLeft).toBe(526);
    } finally {
      restore();
    }
  });
});

describe("FlowTreeCanvas 延迟显露重建/取消与 editable 焦点恢复", () => {
  it("隐藏面板中选中项被移位重建仍能在显露后滚入视野;若期间清空选区则不再滚动", async () => {
    let visible = false;
    const restore = stubZoomGeometry(() => visible);
    const resize = installResizeStub();
    let mutate!: () => void;

    function DeferredHost({ clearBeforeShow }: { clearBeforeShow: boolean }) {
      const [steps, setSteps] = useState<FlowTreeStep[]>(sampleTree);
      const [selectedId, setSelectedId] = useState<string | null>("end");
      mutate = () => {
        if (clearBeforeShow) setSelectedId(null);
        else setSteps(([s, f, e]) => [s!, { ...f!, branches: f!.branches!.map((b, i) => (i === 1 ? { ...b, steps: [...b.steps, e!] } : b)) }]);
      };
      return <FlowTreeCanvas aria-label="延迟显露" steps={steps} selectedId={selectedId} />;
    }

    const revealPane = async (host: ParentNode) => {
      visible = true;
      await resize.notify(q(host, '[data-part="canvas-zoom-viewport"]'), 400, 300);
      await resize.notify(q(host, '[data-part="canvas-zoom-content"]'), 1200, 900);
      await flush(2);
    };

    try {
      const replaced = await mount(<DeferredHost clearBeforeShow={false} />);
      const oldEl = itemEl(replaced.host, "end");
      await act(async () => mutate());
      await flush();
      expect(itemEl(replaced.host, "end")).not.toBe(oldEl);
      await revealPane(replaced.host);
      expect(q(replaced.host, '[data-part="canvas-zoom-viewport"]').scrollTop).toBe(404);
      await cleanup();

      visible = false;
      const cleared = await mount(<DeferredHost clearBeforeShow={true} />);
      await act(async () => mutate());
      await flush();
      await revealPane(cleared.host);
      expect(q(cleared.host, '[data-part="canvas-zoom-viewport"]').scrollTop).toBe(0);
    } finally {
      resize.restore();
      restore();
    }
  });

  it("editable 变化隐藏已聚焦编辑控件(如开启高亮模式)时焦点回到其归属条目,不落回 body", async () => {
    let setHighlight!: (hl: ReadonlySet<string> | null) => void;
    function HighlightToggleHost() {
      const [steps] = useState<FlowTreeStep[]>(sampleTree);
      const [hl, setHl] = useState<ReadonlySet<string> | null>(null);
      setHighlight = setHl;
      return <FlowTreeCanvas aria-label="高亮切焦点" steps={steps} highlightedIds={hl} onMoveBranch={vi.fn()} />;
    }

    const view = await mount(<HighlightToggleHost />);
    const moveRight = controlEl(view.host, "b-1", "move-right");
    await act(async () => moveRight.focus());
    await flush();
    await act(async () => setHighlight(new Set(["start", "b-1"])));
    await flush();
    expect(view.host.querySelector('[data-control-owner="b-1"][data-control-name="move-right"]')).toBeNull();
    expect(document.activeElement).toBe(itemEl(view.host, "b-1"));
  });

  it("通过 ConfirmAction 确认删除并在同一更新里关闭弹窗和修改 steps 后,焦点落到回退节点而非 body", async () => {
    function ConfirmHost() {
      const [steps, setSteps] = useState<FlowTreeStep[]>(sampleTree);
      const [pendingId, setPendingId] = useState<string | null>(null);
      return (
        <>
          <FlowTreeCanvas aria-label="审批流程" steps={steps} onRemove={setPendingId} />
          <ConfirmAction
            open={pendingId !== null}
            onClose={() => setPendingId(null)}
            title="删除步骤"
            onConfirm={() => pendingId && setSteps((prev) => pruneStep(prev, pendingId))}
            testId="confirm-remove"
          />
        </>
      );
    }

    const view = await mount(<ConfirmHost />);
    await act(async () => itemEl(view.host, "s-2").focus());
    await flush();
    await pressKey(itemEl(view.host, "s-2"), "Delete");
    const submitBtn = q<HTMLButtonElement>(document.body, '[data-test-id="confirm-remove-actions-submit"]');
    expect(document.body.querySelector('[role="dialog"]')?.contains(document.activeElement)).toBe(true);

    await act(async () => submitBtn.click());
    await flush(2);
    expect(document.activeElement).toBe(itemEl(view.host, "s-1"));
  });
});
