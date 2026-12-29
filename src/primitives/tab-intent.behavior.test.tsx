// @vitest-environment happy-dom
/**
 * 用户风险:宿主想在指针移入 / 聚焦页签时预取该页签的内容,却只能自己包一层事件委托;
 * 或者库给了钩子,但同一次点按(触摸 pointerenter + 抬手 + 聚焦)回调好几次、选中的页签也去预取、
 * 链接页签收不到。去重规则与导航链接预取是同一套(intent-episode)。
 */
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { createIntentEpisodes } from "./intent-episode";
import { TabList, type TabDefinition } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function pointer(target: Element, type: "pointerover" | "pointerout", pointerType: string): void {
  // React 的 onPointerEnter / onPointerLeave 由冒泡的 pointerover / pointerout 合成。
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, relatedTarget: null }));
}

function focus(target: Element, type: "focusin" | "focusout"): void {
  target.dispatchEvent(new FocusEvent(type, { bubbles: true }));
}

const TABS: TabDefinition[] = [
  { key: "a", label: "甲", testId: "tab-a" },
  { key: "b", label: "乙", testId: "tab-b" },
  { key: "c", label: "丙", testId: "tab-c", disabled: true },
  { key: "d", label: "丁", testId: "tab-d", href: "/d" },
];

function Strip({ onTabIntent }: { onTabIntent?: (key: string) => void }) {
  const [active, setActive] = useState("a");
  return <TabList idBase="t" tabs={TABS} activeKey={active} onSelect={setActive} onTabIntent={onTabIntent} />;
}

async function mountStrip(onTabIntent?: (key: string) => void) {
  view = await mount(<Strip onTabIntent={onTabIntent} />);
  return view.host;
}

describe("TabList onTabIntent", () => {
  it("鼠标移入未选中的页签回调一次,随后的聚焦不重复;移开、失焦后再来算新的一次", async () => {
    const onTabIntent = vi.fn();
    const host = await mountStrip(onTabIntent);
    const b = byTestId(host, "tab-b");
    await act(async () => {
      pointer(b, "pointerover", "mouse");
      focus(b, "focusin");
    });
    expect(onTabIntent).toHaveBeenCalledTimes(1);
    expect(onTabIntent).toHaveBeenCalledWith("b");
    await act(async () => {
      pointer(b, "pointerout", "mouse");
      focus(b, "focusout");
      pointer(b, "pointerover", "mouse");
    });
    expect(onTabIntent).toHaveBeenCalledTimes(2);
  });

  it("触摸点按(pointerenter → 抬手 pointerleave → 聚焦)只回调一次", async () => {
    const onTabIntent = vi.fn();
    const host = await mountStrip(onTabIntent);
    const b = byTestId(host, "tab-b");
    await act(async () => {
      pointer(b, "pointerover", "touch");
      pointer(b, "pointerout", "touch");
      focus(b, "focusin");
    });
    expect(onTabIntent).toHaveBeenCalledTimes(1);
  });

  it("选中的页签与禁用的页签不回调;链接页签照常回调", async () => {
    const onTabIntent = vi.fn();
    const host = await mountStrip(onTabIntent);
    await act(async () => {
      pointer(byTestId(host, "tab-a"), "pointerover", "mouse");
      pointer(byTestId(host, "tab-a"), "pointerout", "mouse");
      pointer(byTestId(host, "tab-c"), "pointerover", "mouse");
      pointer(byTestId(host, "tab-c"), "pointerout", "mouse");
      pointer(byTestId(host, "tab-d"), "pointerover", "mouse");
    });
    expect(onTabIntent.mock.calls).toEqual([["d"]]);
  });

  it("换到另一个页签就是新的接触", async () => {
    const onTabIntent = vi.fn();
    const host = await mountStrip(onTabIntent);
    await act(async () => {
      pointer(byTestId(host, "tab-b"), "pointerover", "touch");
      pointer(byTestId(host, "tab-d"), "pointerover", "touch");
      pointer(byTestId(host, "tab-b"), "pointerover", "touch");
    });
    expect(onTabIntent.mock.calls).toEqual([["b"], ["d"], ["b"]]);
  });

  it("不给 onTabIntent 时不挂任何处理,移入 / 聚焦不报错", async () => {
    const host = await mountStrip();
    const b = byTestId(host, "tab-b");
    expect(() => {
      pointer(b, "pointerover", "mouse");
      focus(b, "focusin");
    }).not.toThrow();
  });
});

describe("createIntentEpisodes", () => {
  it("同一 key 的两个来源都离开后才结束接触", () => {
    const episodes = createIntentEpisodes();
    expect(episodes.begin("x", "pointer")).toBe(true);
    expect(episodes.begin("x", "focus")).toBe(false);
    episodes.end("x", "pointer");
    expect(episodes.begin("x", "pointer")).toBe(false);
    episodes.end("x", "pointer");
    episodes.end("x", "focus");
    expect(episodes.begin("x", "focus")).toBe(true);
  });

  it("结束别的 key 不影响当前接触", () => {
    const episodes = createIntentEpisodes();
    episodes.begin("x", "pointer");
    episodes.end("y", "pointer");
    expect(episodes.begin("x", "focus")).toBe(false);
    expect(episodes.begin("y", "focus")).toBe(true);
  });
});
