import { Field, FieldLabelPlacementProvider, FormGrid, FormLayout, Input } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 标签只给读屏:表头已是标签的地方(表格单元格)用 labelPlacement="hidden";容器经 Provider 统一换版式。 */

/** 标签在左的字段在栅格里一律整行(设置行):写了 1 / 2 也按整行排,控件列不被标签列挤成 0。 */
function StartLabelGrid() {
  return (
    <FormGrid testId="demo-start-grid">
      <Field label="并发数" labelPlacement="start" testId="demo-start-1">
        <Input type="number" defaultValue="4" />
      </Field>
      <Field label="联系电话" span={2} labelPlacement="start" testId="demo-start-2">
        <Input defaultValue="021-5555 0100" />
      </Field>
      <Field label="备注" span="full" labelPlacement="start" testId="demo-start-full">
        <Input placeholder="请输入备注" />
      </Field>
    </FormGrid>
  );
}

export function LabelPlacementDemo() {
  const [qty, setQty] = useState("12");
  const [lot, setLot] = useState("");
  return (
    <Demo
      title="隐藏标签"
      description="标签不显示，读屏软件仍可读取。"
    >
      <StateGrid columns={2}>
        <Variant label="单个字段">
          <Field label="数量" required help="按最小包装取整。" labelPlacement="hidden" testId="demo-hidden-qty">
            <Input value={qty} onChange={(event) => setQty(event.target.value)} />
          </Field>
        </Variant>
        <Variant label="区域覆盖与嵌套">
          <FieldLabelPlacementProvider value="hidden">
            <Field label="单价" testId="demo-hidden-price">
              <Input defaultValue="8.50" />
            </Field>
            <FormLayout labelPlacement="start" testId="demo-hidden-nested">
              <Field label="批次" testId="demo-hidden-lot">
                <Input value={lot} onChange={(event) => setLot(event.target.value)} placeholder="选择批次" />
              </Field>
            </FormLayout>
          </FieldLabelPlacementProvider>
        </Variant>
      </StateGrid>
      <Variant label="标签在左整行排布">
        <StartLabelGrid />
      </Variant>
    </Demo>
  );
}
