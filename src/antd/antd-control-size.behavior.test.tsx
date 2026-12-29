// @vitest-environment happy-dom
/**
 * 用户风险:筛选栏是 28px,里面宿主自己放的 antd Select / EntityPicker 却还是 36px,
 * 一行两种高度。这里钉住:ControlSize → antd size,以及 FilterBar 经尺寸桥把 antd 控件压到 small。
 */
import { Select } from "antd";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ControlSizeProvider } from "../control-size";
import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SizedControls } from "../primitives/control-size-bridge";
import { Field } from "../primitives/field";
import { Dialog } from "../primitives/dialog";
import { FilterBar } from "../primitives/filter-bar";
import { AntdControlSizeScope } from "./antd-control-size";
import { EntityPicker, type EntityPickerLabels } from "./entity-picker";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: EntityPickerLabels = { placeholder: "选择客户", loading: "搜索中", empty: "无匹配客户", failed: "加载失败", unknown: "已删除或无权限" };

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function Picker({ testId, size }: { testId: string; size?: "sm" | "md" | "lg" }) {
  return (
    <EntityPicker<{ id: string }>
      testId={testId}
      size={size}
      load={vi.fn(async () => [])}
      getLabel={(item) => item.id}
      labels={LABELS}
      onChange={() => undefined}
    />
  );
}

describe("EntityPicker size", () => {
  it("缺省 md(antd middle,不带 -sm / -lg)", async () => {
    view = await mount(<Picker testId="p" />);
    const root = byTestId(view.host, "p");
    expect(root.dataset.size).toBe("md");
    expect(root.querySelector(".ant-select-sm, .ant-select-lg")).toBeNull();
  });

  it("显式 size / Field size 映射到 antd size;ControlSizeProvider 经尺寸桥生效,不再强塞 antd size", async () => {
    view = await mount(
      <div>
        <Picker testId="lg" size="lg" />
        <Field label="客户" size="sm">
          <Picker testId="field" />
        </Field>
        <ControlSizeProvider size="sm">
          <Picker testId="ctx" />
        </ControlSizeProvider>
        <AntdControlSizeScope>
          <SizedControls size="sm">
            <Picker testId="bridged" />
          </SizedControls>
        </AntdControlSizeScope>
      </div>,
    );
    expect(byTestId(view.host, "lg").querySelector(".ant-select-lg")).not.toBeNull();
    expect(byTestId(view.host, "field").querySelector(".ant-select-sm")).not.toBeNull();
    // 没注册尺寸桥:EasyUI 侧记为 sm,antd 侧交给 ConfigProvider(缺省 middle)。
    expect(byTestId(view.host, "ctx").dataset.size).toBe("sm");
    expect(byTestId(view.host, "ctx").querySelector(".ant-select-sm")).toBeNull();
    expect(byTestId(view.host, "bridged").querySelector(".ant-select-sm")).not.toBeNull();
  });
});

describe("AntdControlSizeScope + FilterBar", () => {
  it("FilterBar 控件行里宿主自己的 antd Select 也变成 small", async () => {
    view = await mount(
      <AntdControlSizeScope>
        <FilterBar testId="fb">
          <Select data-test-id="raw" options={[{ value: "a", label: "A" }]} aria-label="状态" />
        </FilterBar>
      </AntdControlSizeScope>,
    );
    expect(byTestId(view.host, "fb").querySelector(".ant-select-sm")).not.toBeNull();
  });

  it("没注册尺寸桥时 antd 控件不受影响(根入口不引 antd)", async () => {
    view = await mount(
      <FilterBar testId="fb">
        <Select options={[{ value: "a", label: "A" }]} aria-label="状态" />
      </FilterBar>,
    );
    expect(byTestId(view.host, "fb").querySelector(".ant-select-sm")).toBeNull();
  });
});

describe("浮层边界复位 antd 尺寸", () => {
  it("筛选栏里打开的 Dialog:antd 控件回到应用级(middle),筛选栏自己的仍是 small", async () => {
    view = await mount(
      <AntdControlSizeScope>
        <FilterBar testId="fb">
          <Select data-test-id="raw" options={[{ value: "a", label: "A" }]} aria-label="状态" />
          <Dialog open onClose={() => undefined} title="高级筛选">
            <div data-test-id="dialog-body">
              <Select options={[{ value: "a", label: "A" }]} aria-label="负责人" />
            </div>
          </Dialog>
        </FilterBar>
      </AntdControlSizeScope>,
    );
    expect(byTestId(view.host, "fb").querySelector(".ant-select-sm")).not.toBeNull();
    const body = byTestId(document.body, "dialog-body");
    expect(body.querySelector(".ant-select")).not.toBeNull();
    expect(body.querySelector(".ant-select-sm")).toBeNull();
  });
});
