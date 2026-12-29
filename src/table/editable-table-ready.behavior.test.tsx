// @vitest-environment happy-dom
/**
 * 用户风险:服务端渲染 / 水合首帧单元格一片空白、行高跳动;宿主挂载时的 effect(`setFields` 回填服务端报错)
 * 早于编辑器注册,报错丢失。
 */
import { Form } from "antd";
import { useEffect } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { byTestId } from "../enterprise/behavior-test-utils";
import { EasyAntdProviderZh } from "../antd/provider-zh";
import { EditableTable } from "./editable-table";
import { COLUMNS, errorIn, mountView, setupEditableTableTests, TWO, type Line } from "./editable-table-test-support";

setupEditableTableTests();

function Page({ onMount }: { onMount?: (form: ReturnType<typeof Form.useForm>[0]) => void }) {
  const [form] = Form.useForm();
  useEffect(() => onMount?.(form), [form, onMount]);
  return (
    <EasyAntdProviderZh layer={false}>
      <Form form={form} name="order" initialValues={{ lines: TWO }}>
        <EditableTable<Line> name="lines" columns={COLUMNS} testId="lines" locale="zh-CN" />
      </Form>
    </EasyAntdProviderZh>
  );
}

describe("EditableTable — 编辑器挂上的时机", () => {
  it("服务端渲染:单元格显示值,不是空白", () => {
    const html = renderToString(<Page />);
    const box = document.createElement("div");
    box.innerHTML = html;
    expect(byTestId(box, "lines-row-0-cell-sku").textContent).toBe("A");
    expect(byTestId(box, "lines-row-1-cell-qty").textContent).toBe("2");
  });

  it("客户端首个提交里编辑器已注册:宿主挂载 effect 里 setFields 的报错显示在格内", async () => {
    const host = await mountView(
      <Page
        onMount={(form) => {
          form.setFields([{ name: ["lines", 1, "sku"], errors: ["物料已停用"] }]);
        }}
      />,
    );
    expect(errorIn(byTestId(host, "lines-row-1-cell-sku"))).toBe("物料已停用");
    expect(byTestId(host, "lines-row-0-cell-sku").querySelector("input")).not.toBeNull();
  });
});
