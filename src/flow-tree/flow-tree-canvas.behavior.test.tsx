// @vitest-environment happy-dom
/** 用户风险:画布的 Tab 游走与键盘操作失效时,用户只能用鼠标编辑,或误改受保护的分支。 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { cleanup, flush, mount } from "../testing";
import { FlowTreeCanvas } from "./flow-tree-canvas";
import { controlEl, defaultInsert, itemEl, pressKey, q, sampleTree } from "./flow-tree-test-support";
import type { FlowTreeStep } from "./flow-tree-types";

afterEach(async () => {
  await cleanup();
});

describe("FlowTreeCanvas 游走 Tab 顺序与 ARIA 树语义", () => {
  it("仅活动条目及其归属控件处于 Tab 序列,「⊕」按规则归属前一项或首项", async () => {
    const view = await mount(
      <FlowTreeCanvas
        aria-label="审批流程"
        steps={sampleTree()}
        insertItems={defaultInsert(vi.fn())}
        onAddBranch={vi.fn()}
        onMoveBranch={vi.fn()}
        onRemove={vi.fn()}
        testId="flow"
      />,
    );

    const tree = q(view.host, '[role="tree"]');
    expect(tree.getAttribute("aria-label")).toBe("审批流程");
    expect(itemEl(view.host, "start").getAttribute("aria-level")).toBe("1");
    expect(itemEl(view.host, "start").getAttribute("aria-setsize")).toBe("3");
    expect(itemEl(view.host, "start").getAttribute("aria-posinset")).toBe("1");
    expect(itemEl(view.host, "b-1").getAttribute("aria-level")).toBe("2");
    expect(itemEl(view.host, "b-1").getAttribute("aria-expanded")).toBe("true");
    expect(itemEl(view.host, "s-1").getAttribute("aria-level")).toBe("3");

    const tabbable = Array.from(tree.querySelectorAll<HTMLElement>('[tabindex="0"]'));
    expect(tabbable).toContain(itemEl(view.host, "start"));
    expect(tabbable).toContain(controlEl(view.host, "start", "insert-before"));
    expect(tabbable).toContain(controlEl(view.host, "start", "insert"));
    expect(tabbable).toHaveLength(3);

    await act(async () => itemEl(view.host, "fork-1").focus());
    await flush();
    const forkTabbable = Array.from(tree.querySelectorAll<HTMLElement>('[tabindex="0"]'));
    expect(forkTabbable).toContain(itemEl(view.host, "fork-1"));
    expect(forkTabbable).toContain(controlEl(view.host, "fork-1", "add-branch"));
    expect(forkTabbable).toContain(controlEl(view.host, "fork-1", "remove"));
    expect(forkTabbable).toContain(controlEl(view.host, "fork-1", "insert"));
    expect(forkTabbable).toHaveLength(4);

    await act(async () => itemEl(view.host, "b-1").focus());
    await flush();
    expect(controlEl(view.host, "b-1", "insert").tabIndex).toBe(0);
    expect(controlEl(view.host, "b-1", "collapse").tabIndex).toBe(0);
    expect(controlEl(view.host, "fork-1", "add-branch").tabIndex).toBe(-1);
  });
});

describe("FlowTreeCanvas 键盘导航、编辑与不劫持控件", () => {
  it("支持 ↑↓←→、Home/End、Enter/Space、Delete/Backspace、Alt+←/→;Escape 与内部子元素按键不劫持", async () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    const onMoveBranch = vi.fn();
    const view = await mount(
      <FlowTreeCanvas
        aria-label="审批流程"
        steps={sampleTree()}
        insertItems={defaultInsert(vi.fn())}
        onSelect={onSelect}
        onRemove={onRemove}
        onMoveBranch={onMoveBranch}
      />,
    );

    const start = itemEl(view.host, "start");
    await act(async () => start.focus());
    await flush();

    for (const expected of ["fork-1", "b-1", "s-1", "s-2", "end"]) {
      await pressKey(document.activeElement as HTMLElement, "ArrowDown");
      expect(document.activeElement).toBe(itemEl(view.host, expected));
    }

    await pressKey(document.activeElement as HTMLElement, "ArrowUp");
    expect(document.activeElement).toBe(itemEl(view.host, "fork-1"));
    await pressKey(document.activeElement as HTMLElement, "End");
    expect(document.activeElement).toBe(itemEl(view.host, "end"));
    await pressKey(document.activeElement as HTMLElement, "Home");
    expect(document.activeElement).toBe(itemEl(view.host, "start"));

    await pressKey(start, "Enter");
    expect(onSelect).toHaveBeenCalledWith("start");
    await pressKey(start, "Delete");
    expect(onRemove).not.toHaveBeenCalled();

    await act(async () => itemEl(view.host, "s-1").focus());
    await flush();
    await pressKey(itemEl(view.host, "s-1"), "ArrowRight");
    expect(document.activeElement).toBe(itemEl(view.host, "b-2"));
    await pressKey(itemEl(view.host, "b-2"), " ");
    expect(onSelect).toHaveBeenLastCalledWith("b-2");
    await pressKey(itemEl(view.host, "b-2"), "ArrowLeft");
    expect(document.activeElement).toBe(itemEl(view.host, "b-1"));

    await pressKey(itemEl(view.host, "b-1"), "ArrowRight", { altKey: true });
    expect(onMoveBranch).toHaveBeenCalledWith("b-1", 1);
    expect(q(view.host, '[data-part="flow-tree-live"]').textContent?.trim()).toBe("已移到第 2 位，共 2 位");

    await pressKey(itemEl(view.host, "b-1"), "Backspace");
    expect(onRemove).toHaveBeenCalledWith("b-1");

    // 控件上按方向键与 Escape 均不被树拦截(Escape 归菜单与外层对话框)。
    const collapseBtn = controlEl(view.host, "b-1", "collapse");
    await act(async () => collapseBtn.focus());
    await flush();
    await pressKey(collapseBtn, "ArrowDown");
    expect(document.activeElement).toBe(collapseBtn);
    const escEvent = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    await act(async () => {
      collapseBtn.dispatchEvent(escEvent);
    });
    await flush();
    expect(escEvent.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(collapseBtn);
  });

  it("仅当事件目标为 treeitem 自身时响应键盘,卡片或表头内部子元素按键不触发删改或导航", async () => {
    const onRemove = vi.fn();
    const view = await mount(
      <FlowTreeCanvas
        aria-label="审批流程"
        steps={sampleTree()}
        renderStep={(step) => <span data-inner-step={step.id}>审批说明</span>}
        renderBranch={(branch) => <span data-inner-branch={branch.id}>{branch.label}</span>}
        onRemove={onRemove}
      />,
    );

    const innerBranch = q(view.host, '[data-inner-branch="b-1"]');
    await pressKey(innerBranch, "Backspace");
    await pressKey(innerBranch, "ArrowDown");
    const innerStep = q(view.host, '[data-inner-step="s-1"]');
    await pressKey(innerStep, "Delete");
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("可编辑分支上无法移动的方向按 Alt+←/→ 仍阻止默认浏览器快捷键", async () => {
    const onMoveBranch = vi.fn();
    const view = await mount(
      <FlowTreeCanvas
        aria-label="审批流程"
        steps={sampleTree()}
        onMoveBranch={onMoveBranch}
      />,
    );

    const firstBranch = itemEl(view.host, "b-1");
    await act(async () => firstBranch.focus());
    await flush();
    const blockedLeft = new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true, bubbles: true, cancelable: true });
    await act(async () => {
      firstBranch.dispatchEvent(blockedLeft);
    });
    await flush();
    expect(blockedLeft.defaultPrevented).toBe(true);
    expect(onMoveBranch).not.toHaveBeenCalled();
  });

  it("在「⊕」按钮上按 ↓ 打开菜单而不移动树焦点,菜单内按键不被树劫持", async () => {
    const view = await mount(
      <FlowTreeCanvas
        aria-label="审批流程"
        steps={sampleTree()}
        insertItems={defaultInsert(vi.fn())}
      />,
    );

    const insertBtn = controlEl(view.host, "start", "insert");
    await act(async () => insertBtn.focus());
    await flush();
    await pressKey(insertBtn, "ArrowDown");

    const menu = document.body.querySelector<HTMLElement>('[role="menu"]');
    expect(menu).not.toBeNull();
    expect(menu!.contains(document.activeElement)).toBe(true);
    await pressKey(document.activeElement as HTMLElement, "ArrowDown");
    expect(menu!.contains(document.activeElement)).toBe(true);
  });
});

describe("FlowTreeCanvas 卡片两区结构、终点标记与低倍率隐藏「⊕」", () => {
  it("卡片由库绘制标题区(图标、名称、类型)与可选正文;无正文时不画分隔线与空白,问题条仍置底", async () => {
    const steps: FlowTreeStep[] = [
      { id: "with-body", label: "部门审批", icon: "userCheck", typeLabel: "审批" },
      { id: "empty-body", label: "自动归档", typeLabel: "系统" },
    ];
    const view = await mount(
      <FlowTreeCanvas
        aria-label="卡片结构"
        steps={steps}
        renderStep={(step) => (step.id === "with-body" ? <span>王小明</span> : null)}
        issues={{ "empty-body": { tone: "warning", message: "未配置规则" } }}
      />,
    );

    const cardWithBody = itemEl(view.host, "with-body");
    expect(cardWithBody.className).toContain("rounded-[var(--radius-surface)]");
    const title = q(cardWithBody, '[data-part="flow-tree-card-title"]');
    expect(title.className).toContain("bg-paper-subtle");
    const icon = q(title, '[data-icon="userCheck"]');
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(icon.getAttribute("width")).toBe("16");
    const label = q(title, '[data-part="flow-tree-card-label"]');
    expect(label.textContent).toBe("部门审批");
    expect(label.className).toContain("text-body");
    expect(label.className).toContain("min-w-1/2");
    expect(label.className).toContain("truncate");
    const typeLabel = q(title, '[data-part="flow-tree-card-type"]');
    expect(typeLabel.textContent).toBe("审批");
    expect(typeLabel.className).toContain("text-caption");
    expect(typeLabel.className).toContain("text-ink-soft");

    const body = q(cardWithBody, '[data-part="flow-tree-card-body"]');
    expect(body.textContent).toBe("王小明");
    expect(body.className).toContain("border-t");
    expect(body.className).toContain("border-hairline");
    expect(body.className).toContain("bg-paper");
    expect(body.className).toContain("p-3");

    const cardEmpty = itemEl(view.host, "empty-body");
    expect(q(cardEmpty, '[data-part="flow-tree-card-label"]').textContent).toBe("自动归档");
    expect(cardEmpty.querySelector('[data-part="flow-tree-card-body"]')).toBeNull();
    expect(q(cardEmpty, '[data-part="flow-tree-issue"]').textContent).toContain("未配置规则");
  });

  it("endLabel 在主干末尾、终结卡片与折叠终结分支下绘制不可聚焦终点标记并随进线高亮", async () => {
    const steps: FlowTreeStep[] = [
      { id: "start", label: "发起申请", pinned: true },
      {
        id: "fork-1",
        label: "条件分支",
        branches: [
          { id: "b-join", label: "正常审批", steps: [{ id: "s-1", label: "审批" }] },
          { id: "b-term", label: "直接驳回", steps: [{ id: "s-stop", label: "驳回", terminal: true }] },
        ],
      },
    ];
    const noEnd = await mount(<FlowTreeCanvas aria-label="无终点" steps={steps} />);
    expect(noEnd.host.querySelector('[data-part="flow-tree-end"]')).toBeNull();
    await cleanup();

    const view = await mount(
      <FlowTreeCanvas
        aria-label="带终点"
        steps={steps}
        endLabel="结束"
        highlightedIds={new Set(["start", "b-term", "s-stop"])}
      />,
    );

    const marks = Array.from(view.host.querySelectorAll<HTMLElement>('[data-part="flow-tree-end"]'));
    expect(marks).toHaveLength(2);
    for (const mark of marks) {
      expect(mark.textContent).toBe("结束");
      expect(mark.getAttribute("role")).toBeNull();
      expect(mark.getAttribute("tabindex")).toBeNull();
    }
    const termBranch = q(view.host, '[data-branch-id="b-term"]');
    expect(q(termBranch, '[data-part="flow-tree-end"]').getAttribute("data-highlighted")).toBe("true");
    expect(termBranch.className).toContain("pb-4");
    expect(marks[1]!.getAttribute("data-highlighted")).toBeNull();

    // 折叠终结分支后终点标记移至展开按钮下方,仍保持高亮与 16px 汇合留白
    await act(async () => controlEl(view.host, "b-term", "collapse").click());
    await flush();
    const collapsedBranch = q(view.host, '[data-branch-id="b-term"]');
    expect(q(collapsedBranch, '[data-part="flow-tree-end"]').getAttribute("data-highlighted")).toBe("true");
    expect(collapsedBranch.className).toContain("pb-4");
  });

  it("「⊕」默认低调且命中区 ≥ 24px;缩放低于 60% 时全部不可见并移出 Tab 顺序,不移除节点", async () => {
    const view = await mount(
      <FlowTreeCanvas
        aria-label="缩放隐藏插入"
        steps={sampleTree()}
        insertItems={defaultInsert(vi.fn())}
        testId="flow"
      />,
    );

    const inserts = () => Array.from(view.host.querySelectorAll<HTMLButtonElement>('[data-part="flow-tree-insert"]'));
    const initialCount = inserts().length;
    expect(initialCount).toBeGreaterThan(0);
    const firstInsert = controlEl(view.host, "start", "insert");
    expect(firstInsert.className).toContain("size-5");
    expect(firstInsert.className).toContain("border-hairline");
    expect(firstInsert.className).toContain("text-ink-faint");
    expect(firstInsert.className).toContain("easy-hit");
    expect(firstInsert.tabIndex).toBe(0);

    // 100 -> 90 -> 75 -> 67 -> 50 (< 60%)
    const zoomOut = q<HTMLButtonElement>(view.host, '[data-test-id="flow-zoom-zoom-out"]');
    for (let i = 0; i < 4; i++) {
      await act(async () => zoomOut.click());
      await flush();
    }
    expect(inserts()).toHaveLength(initialCount);
    for (const btn of inserts()) {
      expect(btn.className).toContain("invisible");
      expect(btn.getAttribute("aria-hidden")).toBe("true");
      expect(btn.tabIndex).toBe(-1);
    }

    // 50 -> 67 (>= 60%) 恢复可见与 Tab 顺序
    await act(async () => q<HTMLButtonElement>(view.host, '[data-test-id="flow-zoom-zoom-in"]').click());
    await flush();
    expect(controlEl(view.host, "start", "insert").className).not.toContain("invisible");
    expect(controlEl(view.host, "start", "insert").tabIndex).toBe(0);
  });
});
