// @vitest-environment happy-dom
/**
 * 用户风险:「毛重 − 皮重 = 净重」排成一行时,算子按偏移量对着标签或整格居中,某项报错后算子与邻项输入框被推歪;
 * 放进表单栅格后各项又被当成栅格格子拆开。
 * 钉住结构(几何在陈列站 `formula-row-alignment.spec.ts` 实测):整行一张栅格,项 / 算子交替占列,4 条行轨道(标签 / 间距 / 控件 / 消息);
 * 每个 Field 占自己的列、跨 4 行并用 subgrid 共享行轨道,标签在第 1 行、控件在第 3 行、消息在第 4 行;算子只在第 3 行(控件轨道)、aria-hidden;
 * 在 FormGrid 里整行、里面的字段不是栅格格子;标签在左的设置被收回到上方;控件里嵌套的 Field 不当算式项。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import { FormGrid } from "./form-grid";
import { FormLayout } from "./form-layout";
import { FormulaRow } from "./formula-row";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const classes = (element: Element) => element.className.split(/\s+/);

function Weigh({ tareError }: { tareError?: string }) {
  return (
    <FormulaRow operators={["−", "="]} aria-label="毛重 − 皮重 = 净重" testId="weigh">
      <Field label="毛重" testId="gross">
        <Input defaultValue="41200" />
      </Field>
      <Field label="皮重" error={tareError} testId="tare">
        <Input defaultValue="16200" />
      </Field>
      <Field label="净重" testId="net">
        <Input defaultValue="25000" disabled />
      </Field>
    </FormulaRow>
  );
}

describe("FormulaRow", () => {
  it("整组 role=group + 读屏名;算子 aria-hidden,只占控件轨道(第 3 行)与项之间的偶数列", async () => {
    view = await mount(<Weigh />);
    const root = byTestId(view.host, "weigh");
    expect(root.getAttribute("role")).toBe("group");
    expect(root.getAttribute("aria-label")).toBe("毛重 − 皮重 = 净重");
    expect(root.getAttribute("data-part")).toBe("formula-row");
    expect(classes(root)).toEqual(expect.arrayContaining(["grid", "min-w-0", "grid-rows-[auto_var(--ui-field-gap,8px)_auto_auto]"]));
    expect(root.style.gridTemplateColumns).toBe("minmax(0,1fr) auto minmax(0,1fr) auto minmax(0,1fr)");

    const operators = [byTestId(view.host, "weigh-op-0"), byTestId(view.host, "weigh-op-1")];
    expect(operators.map((op) => op.textContent)).toEqual(["−", "="]);
    operators.forEach((op, index) => {
      expect(op.getAttribute("aria-hidden")).toBe("true");
      expect(op.style.gridColumn).toBe(String(index * 2 + 2));
      expect(op.style.gridRow).toBe("3");
      expect(classes(op)).toEqual(expect.arrayContaining(["flex", "items-center", "justify-center"]));
    });
  });

  it("每项占自己的列、跨 4 行 subgrid;标签第 1 行、控件第 3 行、消息第 4 行(贴控件 4px,不用负外边距)", async () => {
    view = await mount(<Weigh tareError="皮重不能大于毛重" />);
    ["gross", "tare", "net"].forEach((id, index) => {
      const field = byTestId(view!.host, id);
      expect(field.getAttribute("data-part")).toBe("field");
      expect(field.style.gridColumn).toBe(String(index * 2 + 1));
      expect(field.style.gridRow).toBe("1 / span 4");
      // subgrid 共享行轨道;不支持 subgrid 时回落到同一组显式轨道
      expect(classes(field)).toEqual(expect.arrayContaining(["grid", "grid-rows-[1.5rem_var(--ui-field-gap,8px)_auto_auto]", "supports-[grid-template-rows:subgrid]:grid-rows-subgrid"]));
      expect(classes(field)).not.toContain("flex-col");
      const label = field.querySelector("[data-part='field-label']")!;
      expect(classes(label.parentElement!)).toContain("row-start-1");
      expect(classes(field.querySelector("[data-part='field-control']")!)).toContain("row-start-3");
    });
    const messages = byTestId(view.host, "tare").querySelector("[data-part='field-messages']")!;
    expect(classes(messages)).toEqual(expect.arrayContaining(["row-start-4", "mt-1"]));
    expect(messages.className).not.toContain("-mt-");
    expect(messages.textContent).toBe("皮重不能大于毛重");
    // 没报错的项没有消息槽,不占高
    expect(byTestId(view.host, "gross").querySelector("[data-part='field-messages']")).toBeNull();
  });

  it("在 FormGrid 里整行;里面的字段不是栅格格子(没有跨度类 / 空标签带)", async () => {
    view = await mount(
      <FormGrid testId="grid">
        <Weigh />
      </FormGrid>,
    );
    const root = byTestId(view.host, "weigh");
    expect(root.getAttribute("data-form-span")).toBe("full");
    for (const id of ["gross", "tare", "net"]) expect(byTestId(view.host, id).hasAttribute("data-form-span")).toBe(false);
  });

  it("FormLayout 标签在左时,算式项的标签仍在上方", async () => {
    view = await mount(
      <FormLayout labelPlacement="start">
        <Weigh />
      </FormLayout>,
    );
    const gross = byTestId(view.host, "gross");
    expect(gross.getAttribute("data-label-placement")).not.toBe("start");
    expect(gross.style.gridColumn).toBe("1");
  });

  it("控件里嵌套的 Field 不当算式项", async () => {
    view = await mount(
      <FormulaRow operators={["+"]} testId="sum">
        <Field label="甲" testId="outer">
          <div>
            <Field label="内层" testId="inner">
              <Input />
            </Field>
          </div>
        </Field>
        <Field label="乙" testId="b">
          <Input />
        </Field>
      </FormulaRow>,
    );
    expect(byTestId(view.host, "outer").style.gridColumn).toBe("1");
    expect(byTestId(view.host, "inner").style.gridColumn).toBe("");
    expect(byTestId(view.host, "b").style.gridColumn).toBe("3");
  });

  it("hidden 的项(只登记取值的 FormField)与 null 不占列;标签只给读屏时 ? 仍在标签带里", async () => {
    function Registered(_props: { hidden?: boolean }) {
      return null;
    }
    view = await mount(
      <FormulaRow operators={["−"]} testId="skip">
        <Registered hidden />
        {null}
        <Field label="毛重" testId="g">
          <Input />
        </Field>
        <Field label="皮重" labelPlacement="hidden" help="空车过磅的重量" testId="t">
          <Input />
        </Field>
      </FormulaRow>,
    );
    expect(byTestId(view.host, "g").style.gridColumn).toBe("1");
    expect(byTestId(view.host, "t").style.gridColumn).toBe("3");
    expect(byTestId(view.host, "skip").style.gridTemplateColumns).toBe("minmax(0,1fr) auto minmax(0,1fr)");
    expect(view.host.querySelector("[data-test-id='t-help']")).not.toBeNull();
  });
});
