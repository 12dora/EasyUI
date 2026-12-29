/** 流程画布行为测试的共用样例与操作。 */
import { act } from "react";
import { vi } from "vitest";

import { flush } from "../testing";
import type { FlowTreeSlot, FlowTreeStep } from "./flow-tree-types";

export function q<T extends HTMLElement = HTMLElement>(host: ParentNode, selector: string): T {
  const el = host.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

export const itemEl = (host: ParentNode, id: string) => q(host, `[role="treeitem"][data-item-id="${id}"]`);
export const controlEl = (host: ParentNode, ownerId: string, name: string) =>
  q(host, `[data-control-owner="${ownerId}"][data-control-name="${name}"]`);

export async function pressKey(target: HTMLElement, key: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
  });
  await flush();
}

export function sampleTree(): FlowTreeStep[] {
  return [
    { id: "start", label: "发起申请", pinned: true },
    {
      id: "fork-1",
      label: "条件分支",
      branches: [
        {
          id: "b-1",
          label: "金额大于一万",
          steps: [
            { id: "s-1", label: "部门审批" },
            { id: "s-2", label: "财务复核" },
          ],
        },
        { id: "b-2", label: "默认路径", steps: [{ id: "s-3", label: "直属审批" }] },
      ],
    },
    { id: "end", label: "归档结束", terminal: true },
  ];
}

export function domRect(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, right: left + width, bottom: top + height, width, height, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

export function stubZoomGeometry(isVisible: () => boolean = () => true): () => void {
  const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (!isVisible()) return domRect(0, 0, 0, 0);
    const part = this.getAttribute("data-part");
    if (part === "canvas-zoom-content") return domRect(0, 0, 1200, 900);
    if (part === "canvas-zoom-viewport") return domRect(0, 0, 400, 300);
    if (this.getAttribute("data-item-id") === "end") return domRect(480, 620, 220, 60);
    return domRect(0, 0, 0, 0);
  });
  const cwSpy = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return isVisible() && this.getAttribute("data-part") === "canvas-zoom-viewport" ? 400 : 0;
  });
  const chSpy = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return isVisible() && this.getAttribute("data-part") === "canvas-zoom-viewport" ? 300 : 0;
  });
  const owSpy = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return isVisible() && this.getAttribute("data-part") === "canvas-zoom-content" ? 1200 : 0;
  });
  const ohSpy = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return isVisible() && this.getAttribute("data-part") === "canvas-zoom-content" ? 900 : 0;
  });
  return () => {
    rectSpy.mockRestore();
    cwSpy.mockRestore();
    chSpy.mockRestore();
    owSpy.mockRestore();
    ohSpy.mockRestore();
  };
}

export const defaultInsert = (onInsert: (slot: FlowTreeSlot) => void) => (slot: FlowTreeSlot) => [
  { key: "add-approval", label: "添加审批", onSelect: () => onInsert(slot) },
];

export function pruneStep(list: readonly FlowTreeStep[], targetId: string): FlowTreeStep[] {
  return list
    .filter((s) => s.id !== targetId)
    .map((s) =>
      s.branches
        ? {
            ...s,
            branches: s.branches
              .filter((b) => b.id !== targetId)
              .map((b) => ({ ...b, steps: pruneStep(b.steps, targetId) })),
          }
        : s,
    );
}

export function reorderBranch(list: readonly FlowTreeStep[], branchId: string, delta: -1 | 1): FlowTreeStep[] {
  return list.map((s) => {
    if (!s.branches) return s;
    const idx = s.branches.findIndex((b) => b.id === branchId);
    if (idx < 0) return s;
    const next = [...s.branches];
    const [moved] = next.splice(idx, 1);
    next.splice(idx + delta, 0, moved!);
    return { ...s, branches: next };
  });
}
