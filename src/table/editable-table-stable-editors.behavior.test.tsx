// @vitest-environment happy-dom
/**
 * 用户风险:宿主每次渲染给一份新的列数组(同 key、同闭包),明细表每次都重调全表 `editor()`,输入卡顿;
 * 换了闭包时输入框重挂、丢值丢焦点;只读内容(「客户型号 / 未登记」)走编辑器通道时贴在格顶,和同行 32px 输入框错开,
 * 或在服务端渲染 / 水合首帧行高翻倍再跳回。
 * 钉住:列对象换了但 `editor` 闭包没变时不重调 `editor()`;闭包变了只重渲染(输入框同一节点、值与焦点都在);
 * 按 key 增删的列正常挂卸;`cell: "display"` 的落位挂上编辑器后才是 32px 行盒并垂直居中,控件格保持顶对齐;
 * 手机编辑面板里显示格带列标题作标签。
 */
import { Form, type FormInstance } from "antd";
import { act, useState } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { byTestId, click, fill } from "../enterprise/behavior-test-utils";
import { FieldInput } from "../antd/field-adapter-input";
import { FormField } from "../antd/form-field";
import { EasyAntdProviderZh } from "../antd/provider-zh";
import { EditableTable } from "./editable-table";
import { COLUMNS, TWO, inputOf, mountView, render, setupEditableTableTests, type Line } from "./editable-table-test-support";
import type { EditableColumn } from "./editable-table-types";

setupEditableTableTests();

/** 按「版本」新建一份列:同 key,闭包里带版本号(placeholder 显示它),`withNote` 时多一列备注。 */
function columnsOf(version: number, withNote = false): EditableColumn<Line & { note?: string }>[] {
  const columns: EditableColumn<Line & { note?: string }>[] = [
    {
      key: "sku",
      title: "物料",
      editor: (field) => (
        <FormField name={[field.name, "sku"]} label="物料">
          <FieldInput placeholder={`v${version}`} testId={`sku-${field.name}`} />
        </FormField>
      ),
    },
    {
      key: "qty",
      title: "数量",
      editor: (field) => (
        <FormField name={[field.name, "qty"]} label="数量">
          <FieldInput testId={`qty-${field.name}`} />
        </FormField>
      ),
    },
  ];
  if (withNote) {
    columns.push({
      key: "note",
      title: "备注",
      editor: (field) => (
        <FormField name={[field.name, "note"]} label="备注">
          <FieldInput testId={`note-${field.name}`} />
        </FormField>
      ),
    });
  }
  return columns;
}

interface Controls {
  form: FormInstance | null;
  setColumns: (next: EditableColumn<Line & { note?: string }>[]) => void;
}

const controls: Controls = { form: null, setColumns: () => undefined };

function Host({ initial }: { initial: EditableColumn<Line & { note?: string }>[] }) {
  const [form] = Form.useForm();
  const [columns, setColumns] = useState(initial);
  controls.form = form;
  controls.setColumns = setColumns;
  return (
    <EasyAntdProviderZh layer={false}>
      <Form form={form} name="order" initialValues={{ lines: [{ sku: "A", qty: "1" }] }}>
        <EditableTable<Line & { note?: string }> name="lines" columns={columns} testId="lines" locale="zh-CN" />
      </Form>
    </EasyAntdProviderZh>
  );
}

async function swap(next: EditableColumn<Line & { note?: string }>[]) {
  await act(async () => controls.setColumns(next));
}

describe("EditableTable — 换列对象", () => {
  it("同 key、同 editor 闭包的新列对象:不重调 editor()", async () => {
    let calls = 0;
    const counted: EditableColumn<Line & { note?: string }> = {
      key: "sku",
      title: "物料",
      editor: (field) => {
        calls += 1;
        return (
          <FormField name={[field.name, "sku"]} label="物料">
            <FieldInput testId={`sku-${field.name}`} />
          </FormField>
        );
      },
    };
    await mountView(<Host initial={[counted]} />);
    const before = calls;
    await swap([{ ...counted, title: "物料编码" }]);
    expect(calls).toBe(before);
    await swap([{ ...counted, editor: (field, index) => counted.editor?.(field, index) }]);
    expect(calls).toBe(before + 1);
  });

  it("同 key 的新闭包:输入框还是同一个节点,值与焦点都在,新闭包生效", async () => {
    await mountView(<Host initial={columnsOf(1)} />);
    const sku = inputOf("sku-0");
    await fill(sku, "AB");
    sku.focus();
    await swap(columnsOf(2));
    expect(inputOf("sku-0")).toBe(sku);
    expect(sku.value).toBe("AB");
    expect(document.activeElement).toBe(sku);
    expect(sku.getAttribute("placeholder")).toBe("v2");
    expect(controls.form?.getFieldValue(["lines", 0, "sku"])).toBe("AB");
  });

  it("按 key 增删的列正常挂上 / 卸下,其它格不受影响", async () => {
    const host = await mountView(<Host initial={columnsOf(1)} />);
    const qty = inputOf("qty-0");
    await swap(columnsOf(2, true));
    expect(byTestId(host, "lines-row-0-cell-note").querySelector("input")).toBe(inputOf("note-0"));
    expect(inputOf("qty-0")).toBe(qty);
    await swap(columnsOf(3));
    expect(host.querySelector("[data-test-id='note-0']")).toBeNull();
    expect(inputOf("qty-0")).toBe(qty);
  });
});

describe("EditableTable — 显示格(cell: \"display\")", () => {
  const model: EditableColumn<Line & { note?: string }> = {
    key: "model",
    title: "客户型号",
    cell: "display",
    editor: (_field, index) => <span data-test-id={`model-${index}`}>未登记</span>,
  };

  it("显示格的落位是 32px 行盒并垂直居中;控件格保持顶对齐", async () => {
    const host = await mountView(<Host initial={[...columnsOf(1), model]} />);
    const slot = byTestId(host, "model-0").closest("[data-part=editable-slot]") as HTMLElement;
    expect(slot.closest("[data-test-id='lines-row-0-cell-model']")).toBeTruthy();
    expect(slot.className.split(" ")).toEqual(expect.arrayContaining(["flex", "min-h-8", "items-center"]));
    const control = inputOf("qty-0").closest("[data-part=editable-slot]") as HTMLElement;
    expect(control.className).toBe("min-w-0");
  });

  it("服务端渲染 / 水合首帧:空落位不加 32px 行盒,只有值行占高", () => {
    const box = document.createElement("div");
    box.innerHTML = renderToString(<Host initial={[...columnsOf(1), model]} />);
    const cell = byTestId(box, "lines-row-0-cell-model");
    expect((cell.querySelector("[data-part=editable-slot]") as HTMLElement).className).toBe("min-w-0");
    expect(cell.querySelector("[data-part=editable-cell-value]")).not.toBeNull();
  });

  it("手机编辑面板:显示格用列标题作字段标签与组名,控件格仍只有 FormField 自己的标签", async () => {
    const host = await render(TWO, { columns: [...COLUMNS, model as EditableColumn<Line>] }, { compact: true });
    await click(byTestId(host, "lines-row-0-edit"));
    const cell = byTestId(document.body, "lines-sheet-cell-model");
    const caption = cell.querySelector("[data-part=field-label]") as HTMLElement;
    expect(caption.textContent).toBe("客户型号");
    expect(cell.querySelector("[role=group]")?.getAttribute("aria-labelledby")).toBe(caption.id);
    expect(cell.querySelector("[data-test-id='model-0']")?.textContent).toBe("未登记");
    expect(byTestId(document.body, "lines-sheet-cell-sku").querySelectorAll("[data-part=field-label]")).toHaveLength(1);
  });

  it("右对齐的显示格靠右排", async () => {
    const host = await mountView(<Host initial={[...columnsOf(1), { ...model, align: "right" }]} />);
    const slot = byTestId(host, "model-0").closest("[data-part=editable-slot]") as HTMLElement;
    expect(slot.className.split(" ")).toContain("justify-end");
  });
});
