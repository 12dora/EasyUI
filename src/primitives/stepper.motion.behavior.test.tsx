// @vitest-environment happy-dom
/**
 * 用户风险:向导走到下一步时标记与连接线颜色瞬间切换(生硬);或过渡动了宽度 / 位置、不跟动效档位。
 * 标记 / 连接线 / 标题只过渡颜色,时长来自 token(级别 none 时 CSS 统一清零)。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Stepper } from "./stepper";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const steps = [{ key: "a", title: "一" }, { key: "b", title: "二" }, { key: "c", title: "三" }];

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function parts(part: string): HTMLElement[] {
  return Array.from(view!.host.querySelectorAll<HTMLElement>(`[data-part="${part}"]`));
}

describe("Stepper 状态过渡", () => {
  it.each(["horizontal", "vertical"] as const)("%s:标记、连接线、标题用 token 时长过渡颜色", async (orientation) => {
    view = await mount(<Stepper steps={steps} current={1} orientation={orientation} />);
    for (const node of [...parts("marker"), ...parts("connector"), ...parts("title")]) {
      expect(node.className).toContain("transition-colors");
      expect(node.className).toContain("duration-[var(--duration-base)]");
      expect(node.className).toContain("motion-reduce:transition-none");
    }
    expect(parts("connector").length).toBeGreaterThan(0);
  });

  it("只过渡颜色:不出现 transition-all / 宽度 / 位移过渡", async () => {
    view = await mount(<Stepper steps={steps} current={1} />);
    const html = view.host.innerHTML;
    expect(html).not.toContain("transition-all");
    expect(html).not.toMatch(/transition-(\[[^\]]*(width|height|margin|left|top)|width|transform)/);
  });

  it("current 前进:同一批节点留在原位,只换状态与颜色类(过渡才有起点)", async () => {
    view = await mount(<Stepper steps={steps} current={0} />);
    const before = parts("marker");
    await view.rerender(<Stepper steps={steps} current={1} />);
    const after = parts("marker");
    expect(after).toHaveLength(before.length);
    after.forEach((node, index) => expect(node).toBe(before[index]));
    expect(after[0]!.className).toContain("text-ink-soft");
    expect(after[1]!.className).toContain("bg-action");
  });
});
