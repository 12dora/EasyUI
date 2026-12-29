// @vitest-environment happy-dom
/**
 * 用户风险:删除已存筛选时胶囊瞬间消失;或为了播退场而延迟了 onRemove;退场中的胶囊还能被点到、
 * 焦点移交落在它身上。onRemove 照常立即调用,胶囊收起(inert)后再卸载,焦点交给仍在的相邻胶囊。
 */
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_PRESETS } from "../motion-policy";
import { toastBus } from "../toast";
import { SavedFilterBar } from "./saved-filters";
import type { SavedFilter } from "./saved-filters-store";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const exitMs = Math.round(MOTION_PRESETS.default.exit.duration * 1000);
let view: MountedView | null = null;
beforeEach(() => {
  installReducedMotion(false);
  toastBus.clear();
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

type Item = SavedFilter<{ q: string }>;
const make = (n: number): Item[] => Array.from({ length: n }, (_, i) => ({ id: `f${i}`, label: `筛选${i}`, query: { q: `${i}` } }));

describe("SavedFilterBar 胶囊退场", () => {
  it("onRemove 立即调用;胶囊先收起(inert)再卸载;焦点交给下一枚而不是退场中的这枚", async () => {
    const onRemove = vi.fn();
    view = await mount(<SavedFilterBar items={make(3)} onApply={vi.fn()} onRemove={onRemove} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f1-remove"));
    expect(onRemove).toHaveBeenCalledTimes(1);
    const collapse = byTestId(view.host, "sf-chip-f1-collapse");
    expect(collapse.getAttribute("data-open")).toBe("false");
    expect(collapse.hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(byTestId(view.host, "sf-chip-f2-body"));
    await settle(exitMs + 40);
    expect(view.host.querySelector("[data-test-id='sf-chip-f1']")).toBeNull();
  });

  it("减少动态:立即卸载", async () => {
    installReducedMotion(true);
    view = await mount(<SavedFilterBar items={make(2)} onApply={vi.fn()} onRemove={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    expect(view.host.querySelector("[data-test-id='sf-chip-f0']")).toBeNull();
  });

  it("「+N」浮层里删除:onRemove 立即调用,浮层里的胶囊收起后卸载,焦点交给相邻胶囊", async () => {
    const onRemove = vi.fn();
    view = await mount(<SavedFilterBar items={make(5)} visibleCount={2} onApply={vi.fn()} onRemove={onRemove} testId="sf" />);
    await click(byTestId(view.host, "sf-more"));
    await settle();
    await click(byTestId(document.body, "sf-chip-f3-remove"));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(byTestId(document.body, "sf-chip-f3-collapse").hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(byTestId(document.body, "sf-chip-f4-body"));
    await settle(exitMs + 40);
    expect(document.body.querySelector("[data-test-id='sf-chip-f3']")).toBeNull();
  });

  it("没有「保存」动作时删掉最后一枚:整条留到退场结束再卸载", async () => {
    view = await mount(<SavedFilterBar items={make(1)} onApply={vi.fn()} onRemove={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    expect(byTestId(view.host, "sf")).toBeTruthy();
    expect(byTestId(view.host, "sf-chip-f0-collapse").hasAttribute("inert")).toBe(true);
    await settle(exitMs + 40);
    expect(view.host.querySelector("[data-test-id='sf']")).toBeNull();
  });

  it("删掉「+N」浮层里唯一的胶囊:浮层与胶囊留到退场结束(触发器隐形、不可聚焦),不立即卸载", async () => {
    view = await mount(<SavedFilterBar items={make(3)} visibleCount={2} onApply={vi.fn()} onRemove={vi.fn()} onSave={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-more"));
    await settle();
    await click(byTestId(document.body, "sf-chip-f2-remove"));
    const more = byTestId(view.host, "sf-more");
    expect(more.className).toContain("invisible");
    expect(more.getAttribute("tabindex")).toBe("-1");
    expect(byTestId(document.body, "sf-chip-f2-collapse").hasAttribute("inert")).toBe(true);
    await settle(exitMs + 40);
    expect(view.host.querySelector("[data-test-id='sf-more']")).toBeNull();
    expect(document.body.querySelector("[data-test-id='sf-chip-f2']")).toBeNull();
  });

  it("浮层没开时删掉唯一的溢出胶囊:「+N」立即消失,不留「+0」", async () => {
    view = await mount(<SavedFilterBar items={make(3)} visibleCount={2} onApply={vi.fn()} onRemove={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f1-remove"));
    expect(view.host.querySelector("[data-test-id='sf-more']")).toBeNull();
  });

  it("浮层没开时行内删除:被顶进行内的溢出项不留退场占位,打开浮层没有 inert 胶囊也没有重复 test id", async () => {
    view = await mount(<Harness n={5} />);
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    await settle(exitMs + 40);
    await click(byTestId(view.host, "sf-more"));
    await settle();
    expect(document.body.querySelectorAll("[inert]")).toHaveLength(0);
    for (const id of ["f3", "f4"]) expect(document.body.querySelectorAll(`[data-test-id='sf-chip-${id}']`)).toHaveLength(1);
  });

  it("行内 ↔「+N」挪动不是删除:应用溢出里的一项,被挤进「+N」的行内胶囊不播收起", async () => {
    view = await mount(<SavedFilterBar items={make(5)} visibleCount={3} activeId="f0" onApply={vi.fn()} onRemove={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-more"));
    await settle();
    await view.rerender(<SavedFilterBar items={make(5)} visibleCount={3} activeId="f4" onApply={vi.fn()} onRemove={vi.fn()} testId="sf" />);
    // f2 离开行内进入 +N:行内不留 f2 的退场项
    expect(view.host.querySelector("[data-test-id='sf-chip-f2-collapse'][data-open='false']")).toBeNull();
    expect(view.host.querySelector("[inert]")).toBeNull();
    expect(document.body.querySelectorAll("[data-test-id='sf-chip-f4']")).toHaveLength(1);
  });
});

function Harness({ n }: { n: number }) {
  const [items, setItems] = useState(() => make(n));
  return <SavedFilterBar items={items} visibleCount={3} onApply={vi.fn()} onRemove={(item) => setItems((current) => current.filter((other) => other.id !== item.id))} testId="sf" />;
}
