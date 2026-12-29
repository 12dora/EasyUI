// @vitest-environment happy-dom
/**
 * 用户风险:明细表放在外层 Form.List 里(分组 × 明细)时,按相对路径算错 —— 取消写回到别的组、保存校验了整张表、
 * 汇总漏列、服务端报错 `groups[1].lines[0].qty` 落不到格子上。钉住列表绝对路径(rc `prefixName`)的各条用法。
 */
import { Form, type FormInstance } from "antd";
import { act } from "react";
import { describe, expect, it } from "vitest";

import { byTestId, click, fill, settle } from "../enterprise/behavior-test-utils";
import { useServerErrors, type ServerErrorsController } from "../antd/form-field-server-errors";
import { EasyAntdProviderZh } from "../antd/provider-zh";
import { EditableTable } from "./editable-table";
import { COLUMNS, errorIn, mountView, setupEditableTableTests, submit, type Line } from "./editable-table-test-support";
import type { EditableTableMode } from "./editable-table-types";

setupEditableTableTests();

interface Group {
  title: string;
  lines: Line[];
}

const GROUPS: Group[] = [
  { title: "一组", lines: [{ sku: "A", qty: "1" }] },
  { title: "二组", lines: [{ sku: "B", qty: "2" }, { sku: "", qty: "3" }] },
];

let form: FormInstance | null = null;
let server: ServerErrorsController | null = null;

function Nested({ mode }: { mode: EditableTableMode }) {
  const [instance] = Form.useForm();
  form = instance;
  server = useServerErrors(instance, { focus: false });
  return (
    <EasyAntdProviderZh layer={false}>
      <Form form={instance} name="nested" initialValues={{ groups: GROUPS }}>
        <Form.List name="groups">
          {(fields) =>
            fields.map((field) => (
              <EditableTable<Line> key={field.key} name={[field.name, "lines"]} columns={COLUMNS} mode={mode} testId={`g${field.name}`} locale="zh-CN" />
            ))
          }
        </Form.List>
      </Form>
    </EasyAntdProviderZh>
  );
}

const groupLines = (index: number) => form?.getFieldValue(["groups", index, "lines"]) as Line[];

describe("EditableTable — 外层 Form.List 里", () => {
  it("行模式取消写回本组本行;保存只校验本行", async () => {
    const host = await mountView(<Nested mode="row" />);
    await click(byTestId(host, "g1-row-0-edit"));
    await fill(byTestId(byTestId(host, "g1-row-0-cell-sku"), "sku-0") as HTMLInputElement, "X");
    expect(groupLines(1)[0].sku).toBe("X");
    await click(byTestId(host, "g1-row-0-cancel"));
    expect(groupLines(1)[0].sku).toBe("B");
    expect(groupLines(0)[0].sku).toBe("A");

    await click(byTestId(host, "g1-row-0-edit"));
    await click(byTestId(host, "g1-row-0-save"));
    await settle(20);
    // 二组第 2 行的物料为空,但只校验打开的这一行:保存通过、收起。
    expect(host.querySelector("[data-test-id='g1-row-0-save']")).toBeNull();
    expect(form?.getFieldError(["groups", 1, "lines", 1, "sku"])).toEqual([]);
  });

  it("提交后汇总只列本组的行;服务端报错落到本组的格子", async () => {
    const host = await mountView(<Nested mode="cell" />);
    await submit(host);
    expect(byTestId(host, "g1-errors").textContent).toContain("第 2 行：物料为必填项");
    expect(host.querySelector("[data-test-id='g0-errors']")).toBeNull();
    await act(async () => {
      server?.setErrors({ "groups[0].lines[0].qty": "超出库存" });
    });
    expect(errorIn(byTestId(host, "g0-row-0-cell-qty"))).toBe("超出库存");
    expect(errorIn(byTestId(host, "g1-row-0-cell-qty"))).toBeNull();
  });
});
