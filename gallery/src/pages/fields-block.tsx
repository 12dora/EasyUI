import { EntityPicker, FieldAutoComplete, FieldSelect, PlateInput } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo } from "../demo";

/* 选择类字段直接放在普通块容器里,其中两行本身就是 `ui-stack-sm`(控件是第一行):聚焦、输入、清空时位置与行高都不变。 */

const OPTIONS = [{ value: "sea", label: "海运" }, { value: "road", label: "公路" }];
const VESSELS = ["EXAMPLE STAR", "EXAMPLE OCEAN"];
const SITES = [{ id: "s1", name: "示例仓库" }];

export function FieldBlockDemo() {
  const [vessel, setVessel] = useState("");
  const [plate, setPlate] = useState("京A00001/京A0001挂");
  return (
    <Demo title="块容器里的选择类字段" description="不进 Field、直接放在块容器里:控件是块级盒,聚焦前后位置与行高不变。" testId="field-block">
      <div className="ui-stack-sm w-40">
        <div className="ui-stack-sm" data-test-id="block-auto"><FieldAutoComplete testId="block-auto-input" value={vessel} onChange={setVessel} options={VESSELS} placeholder="船名" aria-label="船名" /></div>
        <div className="ui-stack-sm" data-test-id="block-select"><FieldSelect testId="block-select-input" options={OPTIONS} showSearch placeholder="运输方式" aria-label="运输方式" /></div>
        <div data-test-id="block-entity">
          <EntityPicker<{ id: string; name: string }> testId="block-entity-input" value={null} onChange={() => undefined} load={() => Promise.resolve(SITES)} getLabel={(site) => site.name} />
        </div>
        <div data-test-id="block-plate"><PlateInput testId="block-plate-input" value={plate} onChange={setPlate} aria-label="车牌" /></div>
      </div>
    </Demo>
  );
}
