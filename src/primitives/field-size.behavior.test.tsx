// @vitest-environment happy-dom
/**
 * 用户风险:同一行控件高度不一(筛选栏 24px 里混进 32px 的输入框)、窄控件被 w-full 撑满、
 * 校验失败只有文字没有红框。这里钉住 Input / Select / Textarea 的 size / width / aria-invalid 口径。
 */
import { afterEach, describe, expect, it } from "vitest";

import { ControlSizeProvider } from "../control-size";
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input, Select, Textarea } from "./field";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function classesOf(element: Element): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/);
}

describe("原生字段 size", () => {
  it("缺省 md(32px,与 fieldBox 同盒)", async () => {
    view = await mount(<Input data-test-id="q" />);
    const input = byTestId(view.host, "q");
    expect(input.dataset.size).toBe("md");
    expect(classesOf(input)).toEqual(expect.arrayContaining(["h-8", "px-2.5", "text-body", "w-full"]));
  });

  it("显式 size 切换高度与字号(字号与 antd 同档:sm / md 14、lg 16)", async () => {
    view = await mount(
      <div>
        <Input data-test-id="sm" size="sm" />
        <Select data-test-id="lg" size="lg"><option>全部</option></Select>
      </div>,
    );
    expect(classesOf(byTestId(view.host, "sm"))).toEqual(expect.arrayContaining(["h-6", "text-body"]));
    expect(classesOf(byTestId(view.host, "sm"))).not.toContain("text-caption");
    expect(classesOf(byTestId(view.host, "lg"))).toEqual(expect.arrayContaining(["h-10", "text-body-plus"]));
  });

  it("读 ControlSizeProvider;控件自己的 size 优先", async () => {
    view = await mount(
      <ControlSizeProvider size="sm">
        <Input data-test-id="ctx" />
        <Textarea data-test-id="area" />
        <Input data-test-id="own" size="md" />
      </ControlSizeProvider>,
    );
    expect(byTestId(view.host, "ctx").dataset.size).toBe("sm");
    expect(byTestId(view.host, "area").dataset.size).toBe("sm");
    // 多行不给固定高度,只跟字号 / 内边距。
    expect(classesOf(byTestId(view.host, "area"))).not.toContain("h-6");
    expect(byTestId(view.host, "own").dataset.size).toBe("md");
  });
});

describe("原生字段 width", () => {
  it("auto 不占满;数字为固定像素宽并与 style 合并", async () => {
    view = await mount(
      <div>
        <Select data-test-id="auto" width="auto"><option>全部</option></Select>
        <Input data-test-id="px" width={160} style={{ color: "red" }} />
      </div>,
    );
    expect(classesOf(byTestId(view.host, "auto"))).toContain("w-auto");
    expect(classesOf(byTestId(view.host, "auto"))).not.toContain("w-full");
    const px = byTestId(view.host, "px");
    expect(classesOf(px)).not.toContain("w-full");
    expect(px.style.width).toBe("160px");
    expect(px.style.color).toBe("red");
  });
});

describe("原生字段校验失败外观", () => {
  it("Field 带 error 时控件 aria-invalid,并带 --signal 描边类", async () => {
    view = await mount(
      <Field label="名称" error="必填">
        <Input data-test-id="name" />
      </Field>,
    );
    const input = byTestId(view.host, "name");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(classesOf(input)).toEqual(
      expect.arrayContaining(["aria-[invalid=true]:border-[rgb(var(--signal))]", "aria-[invalid=true]:ring-1"]),
    );
  });
});
