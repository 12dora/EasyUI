// @vitest-environment happy-dom
/**
 * 用户风险:表格单元格里要上下叠放两个小设置(「5 小时 [80] %」/「每周 [90] %」),宿主只能手写 flex + 裸 antd:
 * 控件仍是 32px、两行把表格行撑成 64px;标签没关联控件,读屏只念「80」;校验错误在控件下方多出一行。
 * 钉住 FieldStack:行与控件半高(2xs,区内不必逐个传 size)、行标签是控件的 `<label for>`(直接放 / 包在 Field / FormField 里都成立)、
 * 只读文字行同一半高、错误浮出不占行、放进 antd 表格单元格照样成立。几何像素由陈列站巡检在真实浏览器里量。
 */
import { Table, type TableColumnsType } from "antd";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { FieldInput } from "../antd/field-adapter-input";
import { FieldInputNumber } from "../antd/field-adapter-number";
import { HALF_HEIGHT_CLASS } from "../antd/field-half-height";
import { FormField } from "../antd/form-field";
import { TestForm, type FormRef } from "../antd/form-field-test-support";
import { useControlSize } from "../control-size";
import { EasyUIProvider } from "../easy-ui-provider";
import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Button } from "./button";
import { Field, Input } from "./field";
import { FieldStack, FieldStackRow } from "./field-stack";
import { SegmentedToggle } from "./segmented-toggle";
import { Toolbar } from "./toolbar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function labelOf(row: string): HTMLElement {
  const label = byTestId(view!.host, `${row}-label`).parentElement;
  if (!label) throw new Error(`no label for ${row}`);
  return label;
}

function SizeProbe() {
  return <span data-test-id="probe">{useControlSize()}</span>;
}

describe("FieldStack 行与尺寸", () => {
  it("渲染成一组三列行:标签 | 控件 | 单位,根是带读屏名的 group,区内尺寸为 2xs", async () => {
    view = await mount(
      <FieldStack aria-label="用量上限" testId="caps">
        <FieldStackRow label="5 小时" unit="%" testId="window">
          <Input defaultValue="80" testId="window-input" />
        </FieldStackRow>
        <FieldStackRow label="每周" unit="%" testId="week">
          <Input defaultValue="90" testId="week-input" />
        </FieldStackRow>
        <SizeProbe />
      </FieldStack>,
    );
    const root = byTestId(view.host, "caps");
    expect(root.getAttribute("role")).toBe("group");
    expect(root.getAttribute("aria-label")).toBe("用量上限");
    expect(root.getAttribute("data-size")).toBe("2xs");
    expect(root.className).toContain("grid-cols-[auto_minmax(0,1fr)_auto]");
    expect(root.querySelectorAll("[data-part='field-stack-row']")).toHaveLength(2);
    const row = byTestId(view.host, "window");
    expect(row.className.split(" ")).toEqual(expect.arrayContaining(["grid-cols-subgrid", "h-4", "pointer-coarse:h-6"]));
    expect(byTestId(view.host, "window-unit").textContent).toBe("%");
    expect(byTestId(view.host, "probe").textContent).toBe("2xs");
    const input = byTestId(view.host, "window-input");
    expect(input.getAttribute("data-size")).toBe("2xs");
    expect(input.className.split(" ")).toEqual(expect.arrayContaining(["h-4", "text-micro", "py-0"]));
  });

  it("antd 数字框取半高根类、不显示增减按钮;控件显式给别的 antd 尺寸即退出半高", async () => {
    view = await mount(
      <FieldStack>
        <FieldStackRow label="5 小时" unit="%">
          <FieldInputNumber defaultValue={80} testId="half" />
        </FieldStackRow>
        <FieldStackRow label="每周" unit="%">
          <FieldInputNumber defaultValue={90} size="md" testId="own" />
        </FieldStackRow>
      </FieldStack>,
    );
    const half = byTestId(view.host, "half").closest(".ant-input-number");
    expect(half?.classList.contains(HALF_HEIGHT_CLASS)).toBe(true);
    expect(half?.classList.contains("ant-input-number-without-controls")).toBe(true);
    const own = byTestId(view.host, "own").closest(".ant-input-number");
    expect(own?.classList.contains(HALF_HEIGHT_CLASS)).toBe(false);
  });

  it("不原生支持半高的组件按 sm:区内 Button 不会变成 16px", async () => {
    view = await mount(
      <FieldStack>
        <FieldStackRow label="操作">
          <Button testId="action">重置</Button>
        </FieldStackRow>
      </FieldStack>,
    );
    expect(byTestId(view.host, "action").className).toContain("h-6");
  });

  it("只读文字行:同一半高行、micro 字号;没有可关联的控件,标签画成纯文字", async () => {
    view = await mount(
      <FieldStack aria-label="当前用量">
        <FieldStackRow label="5 小时" testId="usage-window">
          40% · 12:00 重置
        </FieldStackRow>
        <FieldStackRow label="每周" testId="usage-week">
          10% · 01-01 重置
        </FieldStackRow>
      </FieldStack>,
    );
    const value = byTestId(view.host, "usage-window").querySelector("[data-part='field-stack-value'] > span");
    expect(value?.textContent).toBe("40% · 12:00 重置");
    expect(value?.className).toContain("text-micro");
    expect(labelOf("usage-window").tagName).toBe("SPAN");
    expect(view.host.querySelector("label")).toBeNull();
  });
});

describe("FieldStack 标签关联", () => {
  it("控件直接放在行里:行标签指向控件", async () => {
    view = await mount(
      <FieldStack>
        <FieldStackRow label="5 小时" testId="row">
          <FieldInputNumber defaultValue={80} testId="cap" />
        </FieldStackRow>
      </FieldStack>,
    );
    const input = byTestId(view.host, "cap");
    const label = labelOf("row");
    expect(label.tagName).toBe("LABEL");
    expect(input.id).not.toBe("");
    expect(label.getAttribute("for")).toBe(input.id);
  });

  it("包在无标签的 Field 里:控件 id 报给行,行标签指向它;错误浮出,不新增一行", async () => {
    view = await mount(
      <FieldStack>
        <FieldStackRow label="每周" unit="%" testId="row">
          <Field error="须在 1–100 之间" testId="field">
            <Input defaultValue="0" testId="cap" />
          </Field>
        </FieldStackRow>
      </FieldStack>,
    );
    const input = byTestId(view.host, "cap");
    const field = byTestId(view.host, "field");
    expect(labelOf("row").getAttribute("for")).toBe(input.id);
    expect(field.getAttribute("data-label-placement")).toBe("hidden");
    expect(field.querySelector("[data-part='field-messages']")).toBeNull();
    expect(field.querySelector("[data-part='field-error']")?.className).toBe("sr-only");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(describedBy)?.textContent).toBe("须在 1–100 之间");
  });

  it("包在 FormField 里(真实 antd Form):行标签指向 antd 字段 id", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef} name="caps">
        <FieldStack>
          <FieldStackRow label="5 小时" unit="%" testId="row">
            <FormField name="capWindow" initialValue={80}>
              <FieldInputNumber testId="cap" />
            </FormField>
          </FieldStackRow>
        </FieldStack>
      </TestForm>,
    );
    const input = byTestId(view.host, "cap");
    expect(input.id).toContain("capWindow");
    expect(labelOf("row").getAttribute("for")).toBe(input.id);
    expect(input.closest(".ant-input-number")?.classList.contains(HALF_HEIGHT_CLASS)).toBe(true);
  });

  it("各行各连各的:两行的标签分别指向本行控件", async () => {
    view = await mount(
      <FieldStack>
        <FieldStackRow label="5 小时" testId="a">
          <Input testId="a-input" />
        </FieldStackRow>
        <FieldStackRow label="每周" testId="b">
          <Input testId="b-input" />
        </FieldStackRow>
      </FieldStack>,
    );
    const a = byTestId(view.host, "a-input");
    const b = byTestId(view.host, "b-input");
    expect(a.id).not.toBe(b.id);
    expect(labelOf("a").getAttribute("for")).toBe(a.id);
    expect(labelOf("b").getAttribute("for")).toBe(b.id);
  });
});

interface EngineRow {
  id: string;
  engine: string;
}

describe("FieldStack 放进 antd 表格单元格", () => {
  it("单元格里两行半高控件,标签各自关联", async () => {
    const columns: TableColumnsType<EngineRow> = [
      { title: "引擎", dataIndex: "engine", key: "engine" },
      {
        title: "用量上限",
        key: "caps",
        render: (_: unknown, row: EngineRow) => (
          <FieldStack aria-label={`${row.engine} 用量上限`} testId={`caps-${row.id}`}>
            <FieldStackRow label="5 小时" unit="%" testId={`${row.id}-window`}>
              <FieldInputNumber defaultValue={80} testId={`${row.id}-window-input`} />
            </FieldStackRow>
            <FieldStackRow label="每周" unit="%" testId={`${row.id}-week`}>
              <FieldInputNumber defaultValue={90} testId={`${row.id}-week-input`} />
            </FieldStackRow>
          </FieldStack>
        ),
      },
    ];
    view = await mount(<Table<EngineRow> rowKey="id" columns={columns} dataSource={[{ id: "gemini", engine: "Gemini" }]} pagination={false} />);
    const stack = byTestId(view.host, "caps-gemini");
    expect(stack.closest("td")).not.toBeNull();
    expect(stack.querySelectorAll(`.${HALF_HEIGHT_CLASS}`)).toHaveLength(2);
    expect(labelOf("gemini-week").getAttribute("for")).toBe(byTestId(view.host, "gemini-week-input").id);
  });
});

describe("FieldStack 边界情形", () => {
  it("插值拼出的只读文字(数组 / Fragment)仍是文字行:micro 字号、标签是纯文字", async () => {
    const pct = 40;
    const reset = "12:00 重置";
    view = await mount(
      <FieldStack>
        <FieldStackRow label="5 小时" testId="array">
          {pct}% · {reset}
        </FieldStackRow>
        <FieldStackRow label="每周" testId="fragment">
          <>
            {10}% · {"01-01 重置"}
          </>
        </FieldStackRow>
      </FieldStack>,
    );
    for (const row of ["array", "fragment"]) {
      const value = byTestId(view.host, row).querySelector("[data-part='field-stack-value'] > span");
      expect(value?.className).toContain("text-micro");
      expect(labelOf(row).tagName).toBe("SPAN");
    }
    expect(byTestId(view.host, "array").textContent).toContain("40% · 12:00 重置");
    expect(view.host.querySelector("label")).toBeNull();
  });

  it("Field 里包原生 <input>(不登记 id):行标签指向 Field 写给它的 id", async () => {
    view = await mount(
      <FieldStack>
        <FieldStackRow label="5 小时" testId="row">
          <Field>
            <input data-test-id="raw" />
          </Field>
        </FieldStackRow>
      </FieldStack>,
    );
    const raw = byTestId(view.host, "raw");
    expect(raw.id).not.toBe("");
    expect(labelOf("row").getAttribute("for")).toBe(raw.id);
  });

  it("FieldInput 的前后置标签组与 FieldInput.Password 同样取半高根类", async () => {
    view = await mount(
      <FieldStack>
        <FieldStackRow label="比例">
          <FieldInput addonAfter="%" testId="addon" />
        </FieldStackRow>
        <FieldStackRow label="口令">
          <FieldInput.Password testId="pw" />
        </FieldStackRow>
      </FieldStack>,
    );
    expect(byTestId(view.host, "addon").closest(".ant-input-group-wrapper")?.classList.contains(HALF_HEIGHT_CLASS)).toBe(true);
    expect(byTestId(view.host, "pw").closest(".ant-input-affix-wrapper")?.classList.contains(HALF_HEIGHT_CLASS)).toBe(true);
  });

  it("size 属性照旧接受 2xs,在组件边界按 sm:分段切换 / 工具栏 / 应用级尺寸", async () => {
    view = await mount(
      <EasyUIProvider size="2xs">
        <SizeProbe />
        <SegmentedToggle aria-label="视图" value="a" onChange={() => undefined} options={[{ value: "a", label: "甲" }]} size="2xs" testId="seg" />
        <Toolbar size="2xs" testId="bar">
          <span />
        </Toolbar>
      </EasyUIProvider>,
    );
    expect(byTestId(view.host, "probe").textContent).toBe("sm");
    expect(byTestId(view.host, "seg").getAttribute("data-size")).toBe("sm");
    expect(byTestId(view.host, "bar").getAttribute("data-size")).toBe("sm");
  });
});
