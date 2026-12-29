// @vitest-environment happy-dom
/**
 * 用户风险:清除一个条件胶囊时它瞬间消失、同一行其余胶囊跳位;或为了播退场而延迟了清除(数据晚变),
 * 退场中的胶囊还能被聚焦 / 点到,焦点移交落到正在消失的胶囊上而掉到 body。
 * onClear 照常立即调用;胶囊留在行里收起(inert)后再卸载,焦点交给仍在的胶囊。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_PRESETS } from "../motion-policy";
import { FilterBar } from "./filter-bar";
import { clearChip } from "./filter-bar-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const exitMs = Math.round(MOTION_PRESETS.default.exit.duration * 1000);
let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

let clears: string[] = [];

function Harness({ initial = ["a", "b", "c"] }: { initial?: string[] }) {
  const [keys, setKeys] = useState(initial);
  const chips = keys.map((key) => ({
    key,
    label: key,
    testId: `chip-${key}`,
    onClear: () => {
      clears.push(key);
      setKeys((current) => current.filter((other) => other !== key));
    },
  }));
  return <FilterBar chips={chips} labels={{ clearChip: (label) => `移除 ${label}` }} onClearAll={() => setKeys([])} testId="fb" />;
}

const slots = (host: ParentNode): (string | undefined)[] =>
  Array.from(host.querySelectorAll<HTMLElement>("[data-chip-key]")).map((node) => node.dataset.chipKey);

describe("FilterBar 胶囊退场", () => {
  beforeEach(() => {
    clears = [];
  });

  it("清除后 onClear 立即调用;被清除的胶囊先收起(inert、不再可聚焦)再卸载,其余留在原位", async () => {
    view = await mount(<Harness />);
    await clearChip(view.host, "b");
    expect(clears).toEqual(["b"]);
    expect(slots(view.host)).toEqual(["a", "b", "c"]);
    const leaving = view.host.querySelector<HTMLElement>("[data-chip-key='b']");
    expect(leaving?.dataset.exiting).toBe("true");
    expect(leaving?.querySelector(".easy-collapse")?.hasAttribute("inert")).toBe(true);
    await settle(exitMs + 40);
    expect(slots(view.host)).toEqual(["a", "c"]);
  });

  it("静止布局中性:FilterChip 在 flex 内层里,不进行内盒(避免 strut 把胶囊行撑高)", async () => {
    view = await mount(<Harness />);
    const chip = view.host.querySelector<HTMLElement>("[data-chip-key='a'] [data-part='filter-chip']");
    expect(chip?.parentElement?.className.split(/\s+/)).toContain("flex");
    expect(chip?.parentElement?.parentElement?.className).toContain("easy-collapse-inner");
  });

  it("焦点交给后一个仍在的胶囊,不落在退场中的胶囊上", async () => {
    view = await mount(<Harness />);
    await clearChip(view.host, "a");
    const next = view.host.querySelector<HTMLElement>("[data-chip-key='b'] [data-part='filter-chip-clear']");
    expect(document.activeElement).toBe(next);
    const leaving = view.host.querySelector<HTMLElement>("[data-chip-key='a']");
    expect(leaving?.contains(document.activeElement)).toBe(false);
  });

  it("清掉最后一个胶囊:行留到退场结束;「清除全部」按数据判断,不为退场项出现", async () => {
    view = await mount(<Harness initial={["a"]} />);
    await clearChip(view.host, "a");
    expect(slots(view.host)).toEqual(["a"]);
    expect(view.host.querySelector("[data-part='filter-clear-all']")).toBeNull();
    // 失焦后根节点也不能先于退场卸载。
    await act(async () => (document.activeElement as HTMLElement | null)?.blur());
    expect(slots(view.host)).toEqual(["a"]);
    await settle(exitMs + 40);
    expect(slots(view.host)).toEqual([]);
    expect(view.host.querySelector("[data-part='filter-bar']")).toBeNull();
  });

  it("减少动态:立即卸载,不留退场项", async () => {
    installReducedMotion(true);
    view = await mount(<Harness />);
    await clearChip(view.host, "b");
    expect(slots(view.host)).toEqual(["a", "c"]);
  });
});
