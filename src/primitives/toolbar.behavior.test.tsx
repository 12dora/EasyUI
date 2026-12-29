// @vitest-environment happy-dom
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ControlSizeProvider } from "../control-size";
import { BUTTON_LABEL_CAP_CLASS } from "./button-classes";
import { Input } from "./field";
import { focusToolbarStart, Toolbar, ToolbarField } from "./toolbar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("Toolbar", () => {
  it("wraps its row and marks the part", async () => {
    view = await mount(<Toolbar testId="tb">x</Toolbar>);
    const root = byTestId(view.host, "tb");
    expect(root.getAttribute("data-part")).toBe("toolbar");
    expect(root.className).toContain("flex-wrap");
    expect(root.className).toContain("gap-2");
    expect(root.className.split(/\s+/)).toContain(BUTTON_LABEL_CAP_CLASS);
  });

  it("forwards ref to the root element", async () => {
    const ref = createRef<HTMLDivElement>();
    view = await mount(<Toolbar ref={ref} testId="tb">x</Toolbar>);
    expect(ref.current).toBe(byTestId(view.host, "tb"));
  });

  it("defaults to the context control size (md without a provider, sm under a sm provider)", async () => {
    view = await mount(<Toolbar testId="tb">x</Toolbar>);
    expect(byTestId(view.host, "tb").getAttribute("data-size")).toBe("md");
    await view.unmount();
    view = await mount(
      <ControlSizeProvider size="sm">
        <Toolbar testId="tb">
          <ToolbarField label="状态" htmlFor="tb-status" testId="f">
            <Input id="tb-status" />
          </ToolbarField>
        </Toolbar>
      </ControlSizeProvider>,
    );
    expect(byTestId(view.host, "tb").getAttribute("data-size")).toBe("sm");
    expect(byTestId(view.host, "f").className).toContain("min-h-6");
    const label = byTestId(view.host, "f").querySelector("label");
    expect(label?.getAttribute("for")).toBe("tb-status");
    expect(label?.className).toContain("text-caption");
    expect(label?.className).toContain("text-ink-soft");
    await view.unmount();
    view = await mount(
      <Toolbar size="md">
        <ToolbarField label="状态" htmlFor="tb-status-md" testId="f">
          <Input id="tb-status-md" />
        </ToolbarField>
      </Toolbar>,
    );
    expect(byTestId(view.host, "f").className).toContain("min-h-8");
  });

  it("uses a span label without htmlFor", async () => {
    view = await mount(<ToolbarField label="范围" testId="f">x</ToolbarField>);
    const field = byTestId(view.host, "f");
    expect(field.querySelector("label")).toBeNull();
    expect(field.querySelector("[data-part=toolbar-label]")?.tagName).toBe("SPAN");
  });

  it("focusToolbarStart focuses the first enabled input", async () => {
    view = await mount(
      <Toolbar testId="tb">
        <input aria-label="a" disabled />
        <input aria-label="b" />
      </Toolbar>,
    );
    focusToolbarStart(byTestId(view.host, "tb"));
    expect(document.activeElement?.getAttribute("aria-label")).toBe("b");
    focusToolbarStart(null);
  });
});
