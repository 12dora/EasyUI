// @vitest-environment happy-dom
/**
 * 用户风险:同一列里一行是下拉、一行是固定文字,文字顶在格子上沿,比同行控件高度矮、起点也不齐。
 * 钉住 ControlText:最小高度取控件档(含 2xs 粗指针回退)、垂直居中、水平内边距 = antd 适配件控件内文字起点、
 * size 解析顺序(自身 → Field → ControlSizeProvider → md)、truncate 走 TruncatedText、放进 Toolbar 行 / antd 表格单元格照样成立。
 */
import { Table } from "antd";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ControlSizeProvider, type ControlSize } from "../control-size";
import { CONTROL_SIZE_CLASS, CONTROL_TEXT_INSET_PX } from "../control-tokens";
import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ControlText } from "./control-text";
import { Field } from "./field";
import { Toolbar, ToolbarField } from "./toolbar";
import { TruncatedText } from "./truncated-text";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const classes = (element: HTMLElement) => element.className.split(" ");

describe("ControlText 尺寸与垂直居中", () => {
  it("缺省 md:控件高(min-h-8)、flex 居中、data-part / data-size / data-test-id", async () => {
    view = await mount(<ControlText testId="text">折算</ControlText>);
    const text = byTestId(view.host, "text");
    expect(text.getAttribute("data-part")).toBe("control-text");
    expect(text.getAttribute("data-size")).toBe("md");
    expect(text.textContent).toBe("折算");
    expect(classes(text)).toEqual(expect.arrayContaining(["flex", "items-center", "min-h-8", "text-body"]));
  });

  it.each([
    ["2xs", ["min-h-4", "pointer-coarse:min-h-6", "text-micro"]],
    ["sm", ["min-h-6", "text-body"]],
    ["md", ["min-h-8", "text-body"]],
    ["lg", ["min-h-10", "text-body-plus"]],
  ] as const)("size=%s 取该档控件高度", async (size, expected) => {
    view = await mount(
      <ControlText size={size} testId="text">
        折算
      </ControlText>,
    );
    expect(classes(byTestId(view.host, "text"))).toEqual(expect.arrayContaining([...expected]));
  });

  it("水平内边距 = antd 适配件控件内文字起点(md / lg 12、sm 8、2xs 5 含描边,粗指针回到 sm)", async () => {
    // antd 起点 = controlPaddingHorizontal(md / lg 12,sm 8)= 内边距 + 1px 描边
    const expected: Record<ControlSize, string[]> = {
      "2xs": ["px-[5px]", "pointer-coarse:px-2"],
      sm: ["px-2"],
      md: ["px-3"],
      lg: ["px-3"],
    };
    for (const size of ["2xs", "sm", "md", "lg"] as const) {
      view = await mount(
        <ControlText size={size} testId="text">
          折算
        </ControlText>,
      );
      expect(classes(byTestId(view.host, "text"))).toEqual(expect.arrayContaining(expected[size]));
      await view.unmount();
      view = null;
    }
    expect(CONTROL_TEXT_INSET_PX).toEqual({ "2xs": 5, sm: 8, md: 12, lg: 12 });
    // 原生字段内边距 + 描边比 antd 起点少 1px(md / sm / lg),这是单独给文字一档的原因
    expect(CONTROL_SIZE_CLASS.md.field).toContain("px-2.5");
  });

  it("size 解析顺序:自身 → Field → ControlSizeProvider → md", async () => {
    view = await mount(
      <ControlSizeProvider size="sm">
        <ControlText testId="provider">一</ControlText>
        <Field label="折算" size="lg">
          <ControlText testId="field">二</ControlText>
        </Field>
        <Field label="折算" size="lg">
          <ControlText size="md" testId="own">
            三
          </ControlText>
        </Field>
      </ControlSizeProvider>,
    );
    expect(byTestId(view.host, "provider").getAttribute("data-size")).toBe("sm");
    expect(byTestId(view.host, "field").getAttribute("data-size")).toBe("lg");
    expect(byTestId(view.host, "own").getAttribute("data-size")).toBe("md");
  });

  it("Toolbar 行里跟随工具栏尺寸", async () => {
    view = await mount(
      <Toolbar size="sm">
        <ToolbarField label="折算">
          <ControlText testId="text">折算</ControlText>
        </ToolbarField>
      </Toolbar>,
    );
    expect(byTestId(view.host, "text").getAttribute("data-size")).toBe("sm");
  });
});

describe("ControlText 长文字", () => {
  it("里面放 TruncatedText:单行省略,文字在根节点内,根节点可收缩(min-w-0)", async () => {
    view = await mount(
      <ControlText testId="text">
        <TruncatedText testId="inner">折算</TruncatedText>
      </ControlText>,
    );
    const inner = byTestId(view.host, "inner");
    expect(inner.textContent).toBe("折算");
    expect(classes(inner)).toContain("truncate");
    expect(byTestId(view.host, "text").contains(inner)).toBe(true);
    expect(classes(byTestId(view.host, "text"))).toContain("min-w-0");
  });
});

describe("ControlText 放进 antd 表格单元格", () => {
  it("与同列文字并存,渲染为单元格内的 control-text", async () => {
    view = await mount(
      <Table
        pagination={false}
        rowKey="key"
        dataSource={[{ key: "a" }, { key: "b" }]}
        columns={[{ title: "包装", dataIndex: "key", render: (value: string) => <ControlText testId={`cell-${value}`}>折算</ControlText> }]}
      />,
    );
    expect(byTestId(view.host, "cell-a").closest("td")).not.toBeNull();
    expect(byTestId(view.host, "cell-b").getAttribute("data-part")).toBe("control-text");
  });
});
