// @vitest-environment happy-dom
/**
 * 用户风险:Field 只认直接子元素时,控件外面多包一层 div、或换成宿主自写 / antd 控件,
 * label 点了不聚焦、读屏念不出提示与错误、出错没有红框;多列表单里一个字段标签换行或没标签,
 * 同一行的输入框就上下错开。这里钉住:任何层级的控件经 FieldControlContext 连线,标签带固定。
 */
import { afterEach, describe, expect, it } from "vitest";

import { ControlSizeProvider } from "../control-size";
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input, Select } from "./field";
import { FieldControlProvider, useFieldControl, fieldAriaProps } from "./field-context";
import { FormGrid } from "./form-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

/** 宿主自写控件:只调 useFieldControl,不需要任何静态标记。 */
function HostControl({ testId }: { testId: string }) {
  const field = useFieldControl();
  return <button type="button" data-test-id={testId} data-size={field.size} {...fieldAriaProps(field)} />;
}

describe("FieldControlContext 连线", () => {
  it("控件外多包一层也能关联 label / 提示 / 必填", async () => {
    view = await mount(
      <Field label="客户" hint="按名称或编码搜索" required>
        <div className="flex gap-2">
          <Input data-test-id="q" />
        </div>
      </Field>,
    );
    const input = byTestId(view.host, "q");
    const label = view.host.querySelector("label") as HTMLLabelElement;
    const hint = view.host.querySelector("[id$='-hint']") as HTMLElement;

    expect(input.id).not.toBe("");
    expect(label.getAttribute("for")).toBe(input.id);
    expect(input.getAttribute("aria-describedby")).toBe(hint.id);
    expect(input.getAttribute("aria-required")).toBe("true");
  });

  it("嵌套控件自带 id 时 label 指向控件自己的 id", async () => {
    view = await mount(
      <Field label="编码">
        <div>
          <Input id="own-code" data-test-id="q" />
        </div>
      </Field>,
    );
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe("own-code");
  });

  it("错误:aria-invalid=true + 描述指向错误节点;自身 aria-describedby 保留在前", async () => {
    view = await mount(
      <Field label="区域" error="请选择区域">
        <Select aria-describedby="region-note" data-test-id="s">
          <option>华东</option>
        </Select>
      </Field>,
    );
    const select = byTestId(view.host, "s");
    const error = view.host.querySelector("[id$='-error']") as HTMLElement;

    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(select.getAttribute("aria-describedby")).toBe(`region-note ${error.id}`);
  });

  it("宿主自写控件经 useFieldControl 接入,无需 __isFieldControl", async () => {
    view = await mount(
      <Field label="负责人" error="必填">
        <HostControl testId="c" />
      </Field>,
    );
    const control = byTestId(view.host, "c");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(control.id);
    expect(control.getAttribute("aria-invalid")).toBe("true");
  });

  it("FieldControlProvider value={null} 切断连线(组合控件的次要输入框)", async () => {
    view = await mount(
      <Field label="金额区间">
        <div>
          <Input data-test-id="min" />
          <FieldControlProvider value={null}>
            <Input data-test-id="max" aria-label="上限" />
          </FieldControlProvider>
        </div>
      </Field>,
    );
    const min = byTestId(view.host, "min");
    const max = byTestId(view.host, "max");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(min.id);
    expect(max.hasAttribute("id")).toBe(false);
  });

  it("不在 Field 内时控件不带多余 aria", async () => {
    view = await mount(<Input data-test-id="bare" aria-label="关键字" />);
    const input = byTestId(view.host, "bare");
    expect(input.hasAttribute("id")).toBe(false);
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });

  it("只读内容(非控件)不生成悬空的 label for", async () => {
    view = await mount(
      <Field label="生效日期">
        <span>2026-10-01</span>
      </Field>,
    );
    expect(view.host.querySelector("label")?.hasAttribute("for")).toBe(false);
  });
});

describe("Field size", () => {
  it("Field size 下发给区内控件,控件自身 size 优先", async () => {
    view = await mount(
      <Field label="编码" size="sm">
        <div>
          <Input data-test-id="inherit" />
          <HostControl testId="host" />
        </div>
      </Field>,
    );
    expect(byTestId(view.host, "inherit").dataset.size).toBe("sm");
    expect(byTestId(view.host, "host").dataset.size).toBe("sm");
  });

  it("start 标签带与控件槽高度随尺寸:sm 24 / lg 40;未给时跟随 ControlSizeProvider", async () => {
    view = await mount(
      <>
        <Field label="小" labelPlacement="start" size="sm"><Input data-test-id="sm" /></Field>
        <Field label="大" labelPlacement="start" size="lg"><Input data-test-id="lg" /></Field>
        <ControlSizeProvider size="sm">
          <Field label="上下文" labelPlacement="start"><Input data-test-id="ctx" /></Field>
        </ControlSizeProvider>
      </>,
    );
    const host = view.host;
    const field = (id: string) => byTestId(host, id).closest("[data-part='field']");
    const band = (id: string) => field(id)?.querySelector("[data-part='field-label']") as HTMLElement;
    const slot = (id: string) => field(id)?.querySelector("[data-part='field-control']") as HTMLElement;
    expect(band("sm").className).toContain("field-cols:min-h-6");
    expect(band("lg").className).toContain("field-cols:min-h-10");
    expect(band("ctx").className).toContain("field-cols:min-h-6");
    // 控件槽最小高与标签带同尺寸:控件在槽里垂直居中。
    expect(slot("sm").className).toContain("min-h-6");
    expect(slot("lg").className).toContain("min-h-10");
    expect(slot("ctx").className).toContain("min-h-6");
    expect(byTestId(view.host, "ctx").dataset.size).toBe("sm");
  });
});

describe("栅格里的标签带与控件槽", () => {
  it("栅格里:标签固定一行高并截断(悬停看全文),无标签留同高空位", async () => {
    const long = "华东区域重点客户季度经营分析负责人";
    view = await mount(
      <FormGrid>
        <Field label={long}><Input data-test-id="long" /></Field>
        <Field><Input data-test-id="bare" aria-label="无标签" /></Field>
      </FormGrid>,
    );
    const host = view.host;
    const rootOf = (id: string) => byTestId(host, id).closest("[data-part='field']") as HTMLElement;
    const labelRow = rootOf("long").querySelector("[data-part='field-label']") as HTMLElement;
    const label = labelRow.querySelector("label") as HTMLLabelElement;
    const placeholder = rootOf("bare").querySelector("[data-part='field-label-band']") as HTMLElement;

    expect(labelRow.className).toContain("h-6");
    expect(labelRow.className).not.toContain("min-h-6");
    expect(label.className).toContain("truncate");
    expect(label.getAttribute("title")).toBe(long);
    expect(placeholder.className).toContain("h-6");
    expect(placeholder.getAttribute("aria-hidden")).toBe("true");
  });

  it("栅格外:标签同样单行截断,但无标签不占位", async () => {
    view = await mount(
      <>
        <Field label="名称"><Input data-test-id="outside" /></Field>
        <Field><Input data-test-id="bare" aria-label="b" /></Field>
      </>,
    );
    const host = view.host;
    const rootOf = (id: string) => byTestId(host, id).closest("[data-part='field']") as HTMLElement;
    expect(rootOf("bare").querySelector("[data-part='field-label-band']")).toBeNull();
    expect((rootOf("outside").firstElementChild as HTMLElement).className).toBe("flex h-6 min-w-0 items-center gap-1");
  });
});
