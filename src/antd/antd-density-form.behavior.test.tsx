// @vitest-environment happy-dom
/**
 * 用户风险:用户把「行距」调成宽松后,原生表单项间距变成 20 / 10,antd Form 却还停在 16 / 8,同页两种表单上下错位;
 * antd 表头画一排列分隔竖线,表身却没有竖线。
 */
import { Form, Input, Table } from "antd";
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { RowSpacingProvider, useResolvedRowSpacing } from "../row-spacing";
import { EasyAntdProvider } from ".";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.documentElement.removeAttribute("data-ui-density");
});

function headText(): string {
  return (document.head.textContent ?? "").toLowerCase().replace(/\s+/g, "");
}

const FORM = (
  <Form layout="vertical">
    <Form.Item label="名称" name="name">
      <Input />
    </Form.Item>
  </Form>
);

describe("EasyAntdConfig × 行距偏好", () => {
  it("缺省紧凑:Form 项间 4、标签下距 4", async () => {
    view = await mount(<EasyAntdProvider locale="zh">{FORM}</EasyAntdProvider>);
    expect(headText()).toContain("--ant-form-item-margin-bottom:4px");
    expect(headText()).toContain("--ant-form-vertical-label-padding:004px");
  });

  it("适中(cozy):Form 项间 8、标签下距 4", async () => {
    view = await mount(
      <EasyAntdProvider locale="zh">
        <RowSpacingProvider value="cozy" onChange={() => undefined}>
          {FORM}
        </RowSpacingProvider>
      </EasyAntdProvider>,
    );
    expect(headText()).toContain("--ant-form-item-margin-bottom:8px");
    expect(headText()).toContain("--ant-form-vertical-label-padding:004px");
  });

  it("外壳里的 RowSpacingProvider 在 antd Provider 之下也生效(读 <html data-ui-density>):宽松 16 / 8", async () => {
    view = await mount(
      <EasyAntdProvider locale="zh">
        <RowSpacingProvider value="comfortable" onChange={() => undefined}>
          {FORM}
        </RowSpacingProvider>
      </EasyAntdProvider>,
    );
    expect(headText()).toContain("--ant-form-item-margin-bottom:16px");
    expect(headText()).toContain("--ant-form-vertical-label-padding:008px");
  });

  it("useResolvedRowSpacing:<html> 上的档位优先于上下文,属性变了即时重渲染", async () => {
    const seen: string[] = [];
    function Probe() {
      seen.push(useResolvedRowSpacing());
      return null;
    }
    view = await mount(<Probe />);
    expect(seen.at(-1)).toBe("compact");
    await act(async () => {
      document.documentElement.setAttribute("data-ui-density", "comfortable");
    });
    expect(seen.at(-1)).toBe("comfortable");
  });

  it("表头不画列分隔竖线(headerSplitColor 透明)", async () => {
    view = await mount(
      <EasyAntdProvider locale="zh">
        <Table dataSource={[]} columns={[{ title: "名称", dataIndex: "name", key: "name" }]} rowKey="id" />
      </EasyAntdProvider>,
    );
    expect(headText()).toContain("--ant-table-header-split-color:transparent");
  });

  it("表格单元格纵向内边距:small 4px(约 32px 行)、middle 8px", async () => {
    view = await mount(
      <EasyAntdProvider locale="zh">
        <Table dataSource={[]} columns={[{ title: "名称", dataIndex: "name", key: "name" }]} rowKey="id" />
      </EasyAntdProvider>,
    );
    expect(headText()).toContain("--ant-table-cell-padding-block-sm:4px");
    expect(headText()).toContain("--ant-table-cell-padding-block-md:8px");
  });
});
