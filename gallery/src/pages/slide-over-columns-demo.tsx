import { ActionRow, Button, FormSection, SlideOver } from "@easy-enterprise/ui";
import { FieldSegmented, FieldSelect, Form, FormField, withFormFieldDefaultSpan } from "@easy-enterprise/ui/antd";
import { useState } from "react";

/*
 * 2xl 侧滑的等宽列:正文 ≈ 57rem,列最小 12rem → 两档行距都是 4 列。字段跨 1 / 2 列,不随同行邻居变宽:
 * - 新建发货申请:客户(2)+ 收货地点(1)+ 发货公司(1)排满一行;
 * - 发起价格审批:审批类型(分段,按选项宽度估成 2)+ 客户(2)一行,发货公司(1)+ 业务类型(1)一行,行尾两列留空。
 * 客户选择器是宿主包装件:用 `withFormFieldDefaultSpan(CustomerPicker, 2)` 声明缺省 2 列(法定名称长),各处不再写 span。
 */

const CUSTOMERS = [
  { value: "c1", label: "示例精密机械设备股份有限公司" },
  { value: "c2", label: "示例新材料科技有限公司" },
];
const SITES = [
  { value: "s1", label: "上海三号仓" },
  { value: "s2", label: "苏州工厂" },
];
const COMPANIES = [
  { value: "a", label: "示例科技" },
  { value: "b", label: "示例贸易" },
];
const BUSINESS = [
  { value: "domestic", label: "内贸" },
  { value: "export", label: "外贸" },
];
const REQUEST_KINDS = ["新客户首次", "新产品首次", "老产品调价"].map((label) => ({ value: label, label }));

interface CustomerPickerProps {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
  testId?: string;
}

/** 宿主的客户选择器:包一层库的选择,声明缺省跨 2 列。 */
const CustomerPicker = withFormFieldDefaultSpan(function CustomerPicker({ id, value, onChange, testId }: CustomerPickerProps) {
  return <FieldSelect<string> id={id} value={value} onChange={onChange} options={CUSTOMERS} showSearch placeholder="搜索客户" testId={testId} />;
}, 2);

export function SlideOverColumnFields({ testId }: { testId: string }) {
  return (
    <Form name={`${testId}-form`} initialValues={{ customer: "c1", kind: "新客户首次" }}>
      <FormSection title="新建发货申请" testId={`${testId}-dispatch`}>
        <FormField name="customer" label="客户" rules={[{ required: true }]} testId={`${testId}-dispatch-customer`}>
          <CustomerPicker />
        </FormField>
        <FormField name="site" label="收货地点" testId={`${testId}-dispatch-site`}>
          <FieldSelect options={SITES} placeholder="请选择" />
        </FormField>
        <FormField name="company" label="发货公司" testId={`${testId}-dispatch-company`}>
          <FieldSelect options={COMPANIES} placeholder="请选择" />
        </FormField>
      </FormSection>
      <FormSection title="发起价格审批" testId={`${testId}-price`}>
        <FormField name="kind" label="审批类型" testId={`${testId}-price-kind`}>
          <FieldSegmented aria-label="审批类型" options={REQUEST_KINDS} block />
        </FormField>
        <FormField name="priceCustomer" label="客户" testId={`${testId}-price-customer`}>
          <CustomerPicker />
        </FormField>
        <FormField name="priceCompany" label="发货公司" testId={`${testId}-price-company`}>
          <FieldSelect options={COMPANIES} placeholder="请选择" />
        </FormField>
        <FormField name="business" label="业务类型" testId={`${testId}-price-business`}>
          <FieldSelect options={BUSINESS} placeholder="请选择" />
        </FormField>
      </FormSection>
    </Form>
  );
}

export function SlideOverColumnsDemo() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>2xl 单据表单</Button>
      <SlideOver
        open={open}
        onClose={close}
        size="2xl"
        title="新建单据"
        footer={
          <ActionRow>
            <Button onClick={close}>取消</Button>
            <Button variant="primary" onClick={close}>
              提交
            </Button>
          </ActionRow>
        }
        testId="gallery-slide-over-columns"
      >
        <SlideOverColumnFields testId="gallery-slide-over-columns" />
      </SlideOver>
    </>
  );
}
