import { Field, FormGrid, Input } from "@easy-enterprise/ui";
import {
  FieldCheckboxGroup,
  FieldDatePicker,
  FieldInput,
  FieldInputNumber,
  FieldRangePicker,
  FieldSelect,
  FieldSwitch,
  FieldTextArea,
  FieldTimePicker,
  Form,
  FormField,
} from "@easy-enterprise/ui/antd";

import { Demo } from "../demo";

/*
 * 字段几何:
 * - 控件槽最小高 = 控件尺寸(32px),内容垂直居中 —— 小开关与同行输入框在同一条中线上,右侧跟「开启 / 关闭」;
 * - 数字的单位写进输入框后缀(unit),标签只留名称;
 * - 等宽列栅格(列最小 12rem):每个字段跨 1 / 2 列或整行,FormField 按控件类型给缺省跨度,格子不长过跨度、行尾空列留空;
 * - 必填星号在标签之前;栅格里每个字段留一行标签带,错误槽预留一行高,某个字段报错不会把整行撑开。
 */

const DIRECTIONS = [
  { value: "in", label: "进口" },
  { value: "out", label: "出口" },
  { value: "local", label: "内销" },
];

const REGIONS = [
  { value: "east", label: "华东区域重点客户" },
  { value: "north", label: "华北区域重点客户" },
];

const CHANNELS = [
  { value: "mail", label: "邮件" },
  { value: "sms", label: "短信" },
  { value: "im", label: "钉钉" },
];

export function FieldGeometryDemo() {
  return (
    <Demo
      title="保存型开关 · 单位后缀 · 必填星号"
      description="「仅工作日」是需要保存的是/否项:FormField 写标签,FieldSwitch 不带文字;开关在 32px 控件槽里垂直居中、右侧跟状态文字,和时间框同一条中线。数字的单位用 unit 放进后缀,不写进标签。"
      testId="field-geometry-demo"
    >
      <Form name="field-geometry" initialValues={{ start: "08:00", end: "16:30", weekday: true, gap: 600, jitter: 50, daily: 2000 }}>
        <FormGrid>
          <FormField name="start" label="开始" rules={[{ required: true }]} testId="geometry-start">
            <FieldTimePicker testId="geometry-start-input" />
          </FormField>
          <FormField name="end" label="结束" rules={[{ required: true }]} testId="geometry-end">
            <FieldTimePicker testId="geometry-end-input" />
          </FormField>
          <FormField name="weekday" label="仅工作日" testId="geometry-weekday">
            <FieldSwitch testId="geometry-weekday-input" />
          </FormField>
          <FormField name="gap" label="单次请求最短间隔" help="两次请求之间至少等待的时间。" testId="geometry-gap">
            <FieldInputNumber min={0} unit="毫秒" testId="geometry-gap-input" />
          </FormField>
          <FormField name="jitter" label="随机抖动" testId="geometry-jitter">
            <FieldInputNumber min={0} max={100} unit="%" testId="geometry-jitter-input" />
          </FormField>
          <FormField name="daily" label="日额度" hint="0 表示不限" testId="geometry-daily">
            <FieldInputNumber min={0} unit="次" testId="geometry-daily-input" />
          </FormField>
        </FormGrid>
      </Form>
    </Demo>
  );
}

export function FieldSpanTiersDemo() {
  return (
    <Demo
      title="缺省跨度 · 错误不撑破整行"
      description="1 列:时间 / 数字 / 开关 / 日期 / 选择 / 文本(带不带单位一样);2 列:日期区间(长名称由宿主写 span={2});整行:多行文本 / 勾选组。所有字段落在同一套等宽列上,行尾放不下的换行、剩下的列留空。第二行中间的字段出错,同行其他字段与下一行都不动。"
      testId="field-span-tiers-demo"
    >
      <div className="flex flex-col gap-6">
        <Form name="field-span-tiers" initialValues={{ qty: 12, channels: ["mail"] }}>
          <FormGrid>
            <FormField name="time" label="时间" testId="tier-time">
              <FieldTimePicker />
            </FormField>
            <FormField name="qty" label="数量" testId="tier-qty">
              <FieldInputNumber min={0} />
            </FormField>
            <FormField name="flag" label="启用" testId="tier-flag">
              <FieldSwitch />
            </FormField>
            <FormField name="weight" label="毛重" testId="tier-weight">
              <FieldInputNumber min={0} unit="kg" />
            </FormField>
            <FormField name="day" label="生效日期" testId="tier-day">
              <FieldDatePicker />
            </FormField>
            <FormField name="direction" label="方向" testId="tier-direction">
              <FieldSelect options={DIRECTIONS} placeholder="请选择" />
            </FormField>
            <FormField name="name" label="名称" testId="tier-name">
              <FieldInput />
            </FormField>
            <FormField name="region" label="区域" testId="tier-region">
              <FieldSelect options={REGIONS} placeholder="请选择" />
            </FormField>
            <FormField name="range" label="统计区间" testId="tier-range">
              <FieldRangePicker />
            </FormField>
            <FormField name="note" label="备注" testId="tier-note">
              <FieldTextArea autoSize={{ minRows: 2, maxRows: 4 }} />
            </FormField>
            <FormField name="channels" label="通知渠道" testId="tier-channels">
              <FieldCheckboxGroup layout="horizontal" options={CHANNELS} />
            </FormField>
          </FormGrid>
        </Form>
        <FieldErrorSlotDemo />
      </div>
    </Demo>
  );
}

/**
 * 弹性跨度:客户名称 `span={2} minSpan={1}`。四列时「客户 + 合同号 + 签订日 | 业务类型」会让业务类型独占一行,
 * 客户收成 1 列把它提上来;第二组多一个币种,下一行有两个字段,客户保持 2 列。拖窄窗口到两列 / 三列看规则重算。
 */
export function FieldFlexSpanDemo() {
  return (
    <Demo
      title="弹性跨度 · 长名称字段只在能省一行时收窄"
      description="客户写 span={2} minSpan={1}(宿主包装件用 withFormFieldDefaultSpan(CustomerPicker, 2, { minSpan: 1 }))。下一行只剩一个字段时客户收成 1 列、把它提上来(收窄后悬停看全文);下一行有两个及以上字段、整行项或没有下一行都不动,也从不拉长别的字段。"
      testId="field-flex-span-demo"
    >
      <div className="flex flex-col gap-6">
        <FormGrid testId="flex-span-lone">
          <Field label="客户" span={2} minSpan={1} testId="flex-customer">
            <Input defaultValue="上海某某国际贸易有限公司" title="上海某某国际贸易有限公司" />
          </Field>
          <Field label="合同号" testId="flex-no"><Input defaultValue="HT-2026-0118" /></Field>
          <Field label="签订日" testId="flex-signed"><Input defaultValue="2026-11-09" /></Field>
          <Field label="业务类型" testId="flex-type"><Input defaultValue="出口" /></Field>
        </FormGrid>
        <FormGrid testId="flex-span-two">
          <Field label="客户" span={2} minSpan={1} testId="flex-customer-kept">
            <Input defaultValue="上海某某国际贸易有限公司" />
          </Field>
          <Field label="合同号"><Input defaultValue="HT-2026-0119" /></Field>
          <Field label="签订日"><Input defaultValue="2026-11-09" /></Field>
          <Field label="业务类型"><Input defaultValue="出口" /></Field>
          <Field label="币种"><Input defaultValue="USD" /></Field>
        </FormGrid>
      </div>
    </Demo>
  );
}

/** 同一行的三个字段,中间一个出错:栅格里错误槽预留一行高,行高不变。 */
function FieldErrorSlotDemo() {
  return (
    <FormGrid>
      <Field label="批次号" required testId="slot-lot">
        <Input defaultValue="LOT-2026-118" />
      </Field>
      <Field label="编码" required error="编码已存在" testId="slot-code">
        <Input defaultValue="KH-0001" />
      </Field>
      <Field label="负责人" required testId="slot-owner">
        <Input defaultValue="王小明" />
      </Field>
    </FormGrid>
  );
}
