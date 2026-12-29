import { ActionRow, Button, Checkbox, Field, FormGrid, Input, Select, SlideOver, Textarea } from "@easy-enterprise/ui";
import { useState } from "react";

/*
 * 侧滑里的短表单:等宽列栅格,字段缺省 1 列,备注 span="full"。
 * 自带文字的勾选框:Field 不写 label,栅格里留一行空标签带、控件槽垂直居中,与同行输入框一条中线 ——
 * 紧跟在选择器下整行一个(span="full"),或末行并排两个(缺省 1 列)。
 * 栅格宽 = 面板 − 3rem 内边距:md(36rem → 33rem)两列;sm(28rem → 25rem)窄于 30rem,单列 —— sm 只放 ≤ 3 个字段的短表单。
 */
export function SlideOverFormDemo({ size }: { size: "sm" | "md" }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{size === "sm" ? "小号短表单" : "中号短表单"}</Button>
      <SlideOver
        open={open}
        onClose={close}
        size={size}
        title="登记临时额度"
        footer={
          <ActionRow>
            <Button onClick={close}>取消</Button>
            <Button variant="primary" onClick={close}>
              保存
            </Button>
          </ActionRow>
        }
        testId={`gallery-slide-over-form-${size}`}
      >
        <FormGrid testId={`gallery-slide-over-form-${size}-grid`}>
          <Field label="额度" required>
            <Input inputMode="decimal" defaultValue="200,000.00" className="tabular-nums" />
          </Field>
          <Field label="生效日期">
            <Input type="date" defaultValue="2026-10-28" />
          </Field>
          <Field label="到期日期">
            <Input type="date" defaultValue="2026-12-31" />
          </Field>
          <Field label="原因">
            <Select defaultValue="season">
              <option value="season">旺季备货</option>
              <option value="project">项目订单</option>
            </Select>
          </Field>
          <Field label="关联合同" span="full">
            <Select defaultValue="">
              <option value="">请选择合同</option>
              <option value="c1">示例合同 A-001</option>
            </Select>
          </Field>
          <Field span="full">
            <Checkbox label="无合同发货" />
          </Field>
          <Field label="说明" span="full">
            <Textarea rows={3} defaultValue="四季度集中备货,到期自动恢复原额度。" />
          </Field>
          <Field>
            <Checkbox label="设为常用" defaultChecked />
          </Field>
          <Field>
            <Checkbox label="通知相关人" />
          </Field>
        </FormGrid>
      </SlideOver>
    </>
  );
}
