// @vitest-environment happy-dom
/**
 * 用户风险:卡片里点按钮打开对话框,对话框里的 Card 被当成「卡套卡」报错,对话框里的 FormFooter
 * 还按触发处的卡片贴边;真正的卡套卡仍要报。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card, useCardLayout } from "./card";
import { Dialog } from "./dialog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

function Probe() {
  const layout = useCardLayout();
  return <span data-test-id="probe" data-in-card={String(layout.inCard)} />;
}

describe("CardBoundary(浮层边界复位卡片版式)", () => {
  it("卡片里打开的对话框:里面的 Card 不报卡套卡,版式按「卡片之外」", async () => {
    installReducedMotion(true);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    view = await mount(
      <Card>
        <Dialog open onClose={() => undefined} title="编辑">
          <Card>
            <Probe />
          </Card>
          <Probe />
        </Dialog>
      </Card>,
    );
    const nested = error.mock.calls.filter((call) => String(call[0]).includes("嵌套在另一个"));
    expect(nested).toHaveLength(0);
    const probes = Array.from(document.querySelectorAll("[data-test-id='probe']"));
    expect(probes.map((node) => node.getAttribute("data-in-card"))).toEqual(["true", "false"]);
  });

  it("真正的卡套卡仍报一次", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    view = await mount(
      <Card>
        <Card testId="inner">x</Card>
      </Card>,
    );
    expect(byTestId(view.host, "inner")).toBeTruthy();
    expect(error.mock.calls.some((call) => String(call[0]).includes("嵌套在另一个"))).toBe(true);
  });
});
