// @vitest-environment happy-dom
/**
 * 用户风险:有分区永远不渲染时整页每次滚动都同步查 DOM;滚动容器被换掉后目录还听着旧容器、当前项冻住。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useSectionNodes, watchPending, type SectionNodes } from "./scroll-spy-nodes";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

function scrollRoot(...ids: string[]): HTMLElement {
  const main = document.createElement("main");
  main.style.overflowY = "auto";
  for (const id of ids) {
    const section = document.createElement("section");
    section.id = id;
    main.appendChild(section);
  }
  document.body.appendChild(main);
  return main;
}

describe("watchPending", () => {
  it("throttles document-wide capture scrolls to one refresh per frame; stops after cleanup", () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    const refresh = vi.fn();
    const stop = watchPending(false, refresh);
    const inner = scrollRoot();
    for (let i = 0; i < 3; i += 1) inner.dispatchEvent(new Event("scroll"));
    expect(refresh).not.toHaveBeenCalled();
    expect(frames).toHaveLength(1);
    frames[0]!(0);
    expect(refresh).toHaveBeenCalledTimes(1);
    stop();
    inner.dispatchEvent(new Event("scroll"));
    expect(frames).toHaveLength(1);
  });

  it("complete: attaches nothing", () => {
    const add = vi.spyOn(document, "addEventListener");
    watchPending(true, vi.fn())();
    expect(add).not.toHaveBeenCalledWith("scroll", expect.anything(), expect.anything());
    add.mockRestore();
  });
});

describe("useSectionNodes", () => {
  it("a swapped scroll root (sections still connected) counts as stale and is re-collected", async () => {
    const oldRoot = scrollRoot("a", "b");
    const box: { current: SectionNodes | null } = { current: null };
    function Harness() {
      box.current = useSectionNodes("a\nb");
      return null;
    }
    view = await mount(<Harness />);
    act(() => { box.current!.sync(); });
    expect(box.current!.rootRef.current).toBe(oldRoot);
    const newRoot = document.createElement("main");
    newRoot.style.overflowY = "auto";
    document.body.appendChild(newRoot);
    for (const section of Array.from(oldRoot.children)) newRoot.appendChild(section);
    oldRoot.remove();
    let refreshed = false;
    act(() => { refreshed = box.current!.refresh(); });
    expect(refreshed).toBe(true);
    expect(box.current!.rootRef.current).toBe(newRoot);
  });
});
