import {
  Field,
  FormGrid,
  FormLayout,
  FormSection,
  Input,
  Select,
  UnsavedChangesProvider,
  type FieldLabelPlacement,
} from "@easy-enterprise/ui";
import { FormulaRow } from "@easy-enterprise/ui/primitives/formula-row";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { SectionLinesDemo, TrackGridDemo } from "./form-auto-demo";
import { LeaveWithSaveDemo } from "./form-leave-demo";
import { LayoutFooterForm, PageFooterForm, ValidatedForm } from "./form-parts";

/* 表单骨架:FormGrid / FormLayout / FormSection 是同一套等宽列(字段按 span 跨 1 / 2 列或整行),FormLayout 决定标签位置,FormSection 组织分组,FormFooter 承载操作。 */

const LEAVE_LABELS = { title: "放弃未保存的修改？", description: "离开后本次修改将丢失。", stay: "继续编辑", leave: "放弃修改" };

const LAYOUTS: ReadonlyArray<{ label: string; placement: FieldLabelPlacement }> = [
  { label: "标签在上", placement: "top" },
  { label: "标签在左(右对齐,8rem 标签列)", placement: "start" },
];

function CustomerFields() {
  return (
    <>
      <Field label="客户名称" required span={2}>
        <Input defaultValue="华东精密制造" />
      </Field>
      <Field label="联系人">
        <Input defaultValue="张三" />
      </Field>
      <Field label="区域">
        <Select defaultValue="east">
          <option value="east">华东</option>
          <option value="north">华北</option>
        </Select>
      </Field>
      <Field label="地址" span="full">
        <Input defaultValue="上海市浦东新区示例路 88 号" />
      </Field>
    </>
  );
}

function LayoutDemo() {
  return (
    <Demo title="标签位置" description="FormLayout 只管标签位置;字段宽度同 FormGrid(span 跨 1 / 2 列或整行)。标签在左时字段宽包含标签列,库自动整行;窄于 30rem 回到标签在上。">
      <StateGrid columns={2}>
        {LAYOUTS.map((layout) => (
          <Variant key={layout.label} label={layout.label}>
            <FormLayout labelPlacement={layout.placement} testId={`form-layout-${layout.placement}`}>
              <CustomerFields />
            </FormLayout>
          </Variant>
        ))}
      </StateGrid>
    </Demo>
  );
}

function AdvancedSection() {
  const [open, setOpen] = useState(false);
  return (
    <FormSection collapsible open={open} onOpenChange={setOpen} description="协议端点等,一般无需修改。" testId="form-section-advanced">
      <Field label="授权地址" span={2}>
        <Input defaultValue="https://sso.example.com/authorize" />
      </Field>
      <Field label="令牌地址" span={2}>
        <Input defaultValue="https://sso.example.com/token" />
      </Field>
    </FormSection>
  );
}

function SectionDemo() {
  return (
    <Demo title="分组" description="FormSection 平铺(plain)或成卡(card),标题 16px、说明在分隔线之上;正文直接放字段,与 FormGrid 同一套等宽列。可折叠分组(collapsible)用于「高级设置」,标题行即披露按钮。">
      <StateGrid columns={2}>
        <Variant label="plain">
          <FormSection title="开票信息" description="与税务登记一致。" testId="form-section-plain">
            <Field label="税号" span={2}>
              <Input defaultValue="91310000MA1XXXXXXX" />
            </Field>
            <Field label="开户行">
              <Input defaultValue="华东分行" />
            </Field>
          </FormSection>
        </Variant>
        <Variant label="card">
          <FormSection title="交付信息" surface="card" testId="form-section-card">
            <Field label="交付日期">
              <Input type="date" defaultValue="2026-10-30" />
            </Field>
            <Field label="收货人">
              <Input defaultValue="王小明" />
            </Field>
          </FormSection>
        </Variant>
        <Variant label="collapsible(缺省收起)">
          <AdvancedSection />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/** 栅格里每个字段保留一行标签带:长标签单行截断(悬停看全文),无标签留出同高空位;提示 / 错误不顶歪同排控件。 */
function AlignmentDemo() {
  return (
    <Demo title="同行对齐" description="栅格里标签带固定一行高:长标签单行截断(悬停看全文),无标签留出同高空位;说明收进标签后的 ?,同排有无提示 / 错误,控件顶边都对齐。">
      <FormGrid testId="form-align-fixed">
        <Field label="华东区域重点客户季度经营分析负责人">
          <Input defaultValue="王小明" />
        </Field>
        <Field>
          <Input defaultValue="无标签字段" aria-label="备用联系人" />
        </Field>
        <Field label="区域" hint="按销售大区" help="客户注册地所在的销售大区，决定默认业务员。">
          <Select defaultValue="east">
            <option value="east">华东</option>
            <option value="north">华北</option>
          </Select>
        </Field>
        <Field label="联系人" error="请填写联系人">
          <Input defaultValue="" />
        </Field>
        <Field label="电话">
          <Input defaultValue="021-5555 0100" />
        </Field>
      </FormGrid>
    </Demo>
  );
}

/** 算式行:几项字段排一行、项间画算子;算子与输入框同一条控件轨道,某项报错不推动邻项与算子。 */
function FormulaDemo() {
  return (
    <Demo title="算式行(FormulaRow)" description="毛重 − 皮重 = 净重 这类算式排一行:各项标签在上,算子与输入框垂直居中;某项报错只撑高自己的消息行,手机宽度仍是一行。">
      <StateGrid columns={2}>
        <Variant label="常规">
          <FormSection title="过磅" testId="formula-section">
            <FormulaRow operators={["−", "="]} aria-label="毛重 − 皮重 = 净重" testId="formula-row">
              <Field label="毛重">
                <Input inputMode="decimal" defaultValue="41200" />
              </Field>
              <Field label="皮重">
                <Input inputMode="decimal" defaultValue="16200" />
              </Field>
              <Field label="净重">
                <Input inputMode="decimal" defaultValue="25000" disabled />
              </Field>
            </FormulaRow>
          </FormSection>
        </Variant>
        <Variant label="某项报错">
          <FormSection title="过磅" testId="formula-section-error">
            <FormulaRow operators={["−", "="]} aria-label="毛重 − 皮重 = 净重" testId="formula-row-error">
              <Field label="毛重">
                <Input inputMode="decimal" defaultValue="41200" />
              </Field>
              <Field label="皮重" required error="皮重不能大于毛重">
                <Input inputMode="decimal" defaultValue="52000" />
              </Field>
              <Field label="净重" help="毛重减皮重,自动计算。">
                <Input inputMode="decimal" defaultValue="" disabled />
              </Field>
            </FormulaRow>
          </FormSection>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function BehaviourDemo() {
  return (
    <Demo
      title="校验与离开确认"
      description="直接保存可看错误汇总;输入后点「返回列表」触发离开确认(UnsavedChangesProvider + useFormGuard)。"
    >
      <UnsavedChangesProvider labels={LEAVE_LABELS} testId="gallery-form-leave-confirm">
        <StateGrid columns={2}>
          <Variant label="卡片页脚(placement=card)">
            <ValidatedForm />
          </Variant>
          <Variant label="页面页脚(placement=page)">
            <PageFooterForm />
          </Variant>
          <Variant label="FormLayout footer 插槽">
            <LayoutFooterForm />
          </Variant>
        </StateGrid>
      </UnsavedChangesProvider>
    </Demo>
  );
}

export default function FormPage() {
  return (
    <div data-gallery-page="form" className="flex flex-col gap-8">
      <TrackGridDemo />
      <SectionLinesDemo />
      <LayoutDemo />
      <SectionDemo />
      <AlignmentDemo />
      <FormulaDemo />
      <BehaviourDemo />
      <LeaveWithSaveDemo />
    </div>
  );
}
