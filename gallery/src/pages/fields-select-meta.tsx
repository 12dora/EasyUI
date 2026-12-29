import { Field } from "@easy-enterprise/ui";
import { FieldSelect, type FieldSelectOption } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 选项说明与附注:`description` = 标签下方的第二行,`meta` = 右对齐附注槽(宿主渲染,如指标值);只在下拉里显示,已选值框仍是单行 label。 */

const PLANS: FieldSelectOption[] = [
  { value: "fast", label: "快速方案", description: "单据 · 秒级返回", meta: <span className="tabular-nums">92.4%</span> },
  { value: "balanced", label: "均衡方案", description: "单据 + 附件 · 约 10 秒", meta: <span className="tabular-nums">96.1%</span> },
  { value: "careful", label: "严谨方案(逐项复核后再提交,适合金额较大的单据)", description: "逐项复核 · 约 1 分钟", meta: <span className="tabular-nums">98.7%</span> },
  { value: "legacy", label: "旧方案", description: "已停用", disabled: true },
  { value: "manual", label: "人工处理" },
];

export function SelectMetaDemo() {
  const [plan, setPlan] = useState<string | undefined>("careful");
  return (
    <Demo
      title="选项说明与附注"
      description="下拉里:标签一行,说明在其下(淡色),附注靠右;没有说明的选项(「人工处理」)只有一行。已选值框只显示标签,长名字截断成「…」,不被说明撑高。带搜索时输入「复核」「秒级」也能找到(匹配标签与说明文字)。"
      testId="select-meta"
    >
      <StateGrid columns={2}>
        <Variant label="单选">
          {/* 故意演示已选长名字截断(窄宽时),悬停看全文(FieldSelect 的 title):不让巡检把它当缺陷。 */}
          <div data-align-ignore="control-text-truncated">
            <Field label="选用方案">
              <FieldSelect options={PLANS} value={plan} onChange={setPlan} testId="select-meta-single" />
            </Field>
          </div>
        </Variant>
        <Variant label="带搜索">
          <Field label="选用方案">
            <FieldSelect showSearch options={PLANS} placeholder="搜索标签或说明" testId="select-meta-search" />
          </Field>
        </Variant>
      </StateGrid>
    </Demo>
  );
}
