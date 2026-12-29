"use client";

import { Button, Input } from "@easy-enterprise/ui";
import { Button as AntButton, Input as AntInput, Select as AntSelect } from "antd";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * 级联层探针(tests/layers.spec.ts 在真实浏览器里量):
 * 工具类压过 @layer antd;antd 输入框不吃原生 reset;键盘焦点环只落在 EasyUI 原生控件上。
 * DOM 顺序即 Tab 顺序:起点 → antd 输入框 → antd 选择器 → EasyUI 按钮,不要调换。
 */

const OPTIONS = [
  { value: "east", label: "华东" },
  { value: "north", label: "华北" },
];

export default function LayersProbePage() {
  return (
    <Demo title="级联层" description="层序:theme, base, antd, components, utilities。">
      <div tabIndex={-1} data-test-id="layers-start" className="sr-only">
        起点
      </div>
      <StateGrid columns={3}>
        <Variant label="工具类覆盖 antd">
          <AntButton type="primary" className="bg-signal text-paper" data-test-id="layers-antd-button">
            删除
          </AntButton>
        </Variant>
        <Variant label="antd 主按钮(无工具类)">
          <AntButton type="primary" data-test-id="layers-antd-primary">
            提交
          </AntButton>
        </Variant>
        <Variant label="antd 输入框">
          <AntInput placeholder="客户名称" data-test-id="layers-antd-input" />
        </Variant>
        <Variant label="antd 选择器">
          <AntSelect className="w-full" options={OPTIONS} placeholder="区域" showSearch data-test-id="layers-antd-select" />
        </Variant>
        <Variant label="EasyUI 按钮">
          <Button variant="outline" testId="layers-easy-button">
            保存
          </Button>
        </Variant>
        <Variant label="EasyUI 输入框">
          <Input placeholder="客户名称" data-test-id="layers-native-input" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}
