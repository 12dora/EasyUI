import { Button, Dialog } from "@easy-enterprise/ui";
import {
  FieldCheckbox,
  FieldCheckboxGroup,
  FieldFilePicker,
  FieldInput,
  FieldSelect,
  FieldSwitch,
  FieldTextArea,
  Form,
  FormField,
  FormFieldGroup,
  type FormInstance,
} from "@easy-enterprise/ui/antd";
import type { TextAreaRef } from "antd/es/input/TextArea";
import { useRef, useState } from "react";

import { Demo } from "../demo";

/*
 * 勾选 / 文件 / 分组 / 隐藏字段:都是 FormField 的子节点,取值与校验归 antd Form。
 * FieldCheckbox 不必写 valuePropName;FormFieldGroup 一个标签多个控件;hidden 只登记不渲染。
 */

const CHANNELS = [
  { value: "mail", label: "邮件" },
  { value: "sms", label: "短信" },
  { value: "push", label: "应用内推送", disabled: true },
];

const REGIONS = [
  { value: "east", label: "华东" },
  { value: "north", label: "华北" },
];

const MAX_FILE_BYTES = 2 * 1024 * 1024;

interface CheckValues {
  agree?: boolean;
  channels?: string[];
  region?: string;
  street?: string;
  file?: File | null;
  source: string;
}

/** 必须勾选:布尔值 false 与未取值都算未通过。 */
function mustBeChecked(message: string) {
  return { validator: (_: unknown, checked?: boolean) => (checked ? Promise.resolve() : Promise.reject(new Error(message))) };
}

/** FormFieldGroup `columns`(成员等分一行,控件不写 w-1/2)与 FieldFilePicker 的 `size`(选择 / 移除按钮同档)。 */
function GroupColumnsDemo() {
  return (
    <Demo
      title="多列组合与文件尺寸"
      testId="antd-group-columns-demo"
    >
      <Form name="group-columns" layout="vertical" className="ui-stack max-w-md">
        <FormFieldGroup label="收货地区" columns={2} testId="antd-group-columns-compact">
          <FormField name="gc-region">
            <FieldSelect options={REGIONS} placeholder="大区" testId="antd-group-columns-region" />
          </FormField>
          <FormField name="gc-street">
            <FieldInput placeholder="详细地址" testId="antd-group-columns-street" />
          </FormField>
        </FormFieldGroup>
        <FormFieldGroup label="签发日期" columns={3} compact={false} testId="antd-group-columns-spaced">
          <FormField name="gc-year">
            <FieldInput placeholder="年" testId="antd-group-columns-year" />
          </FormField>
          <FormField name="gc-month">
            <FieldInput placeholder="月" testId="antd-group-columns-month" />
          </FormField>
          <FormField name="gc-day">
            <FieldInput placeholder="日" testId="antd-group-columns-day" />
          </FormField>
        </FormFieldGroup>
        {(
          [
            { size: "sm", label: "小号附件" },
            { size: "md", label: "中号附件" },
            { size: "lg", label: "大号附件" },
          ] as const
        ).map(({ size, label }) => (
          <FormField key={size} name={`gc-file-${size}`} label={label}>
            <FieldFilePicker size={size} accept=".pdf" maxBytes={MAX_FILE_BYTES} clearable testId={`antd-group-columns-file-${size}`} />
          </FormField>
        ))}
      </Form>
      {/* 裸用(不在 FormField 里):没有字段可挂错误,拒绝原因就地显示在按钮下方。 */}
      <FieldFilePicker accept=".pdf" maxBytes={MAX_FILE_BYTES} testId="antd-group-columns-file-bare" />
    </Demo>
  );
}

export function AntdFormCheckDemo() {
  const [form] = Form.useForm<CheckValues>();
  const [disabled, setDisabled] = useState(false);
  const [saved, setSaved] = useState<CheckValues | null>(null);
  return (
    <>
      <CheckFormDemo form={form} disabled={disabled} setDisabled={setDisabled} saved={saved} setSaved={setSaved} />
      <GroupColumnsDemo />
    </>
  );
}

function CheckFormDemo({ form, disabled, setDisabled, saved, setSaved }: {
  form: FormInstance<CheckValues>;
  disabled: boolean;
  setDisabled: (value: boolean) => void;
  saved: CheckValues | null;
  setSaved: (values: CheckValues) => void;
}) {
  return (
    <Demo
      title="勾选、分组与附件"
      testId="antd-check-demo"
    >
      <div className="ui-stack max-w-md">
        <FieldSwitch label="禁用整个表单" checked={disabled} onChange={setDisabled} testId="antd-check-disabled" />
        <Form<CheckValues> form={form} name="notify-check" disabled={disabled} initialValues={{ source: "gallery", channels: ["mail"] }} onFinish={setSaved} className="ui-stack">
          <FormField hidden name="source" />
          <FormField name="channels" label="通知渠道" rules={[{ required: true, message: "至少选一个渠道" }]} testId="antd-check-channels-field">
            <FieldCheckboxGroup options={CHANNELS} testId="antd-check-channels" />
          </FormField>
          <FormFieldGroup label="地区" help="先选大区,再填详细地址" columns={2} testId="antd-check-region-field">
            <FormField name="region" rules={[{ required: true, message: "请选择大区" }]}>
              <FieldSelect options={REGIONS} placeholder="大区" testId="antd-check-region" />
            </FormField>
            <FormField name="street" rules={[{ required: true, message: "请填写详细地址" }]}>
              <FieldInput placeholder="详细地址" testId="antd-check-street" />
            </FormField>
          </FormFieldGroup>
          <FormField name="file" label="附件" rules={[{ required: true, message: "请选择文件" }]} testId="antd-check-file-field">
            <FieldFilePicker accept=".pdf,.png" maxBytes={MAX_FILE_BYTES} clearable testId="antd-check-file" />
          </FormField>
          <FormField name="agree" rules={[mustBeChecked("请先同意")]} testId="antd-check-agree-field">
            <FieldCheckbox label="我已阅读并同意" testId="antd-check-agree" />
          </FormField>
          <div className="flex gap-2">
            <Button type="submit" testId="antd-check-submit">
              保存
            </Button>
          </div>
        </Form>
        {saved ? (
          <p className="text-caption text-ink-faint" data-test-id="antd-check-saved">
            已保存:{saved.source} · {saved.channels?.join("/")} · {saved.region} · {saved.file?.name}
          </p>
        ) : null}
      </div>
    </Demo>
  );
}

/** Dialog / SlideOver 的 `initialFocusRef` 直接收 `Field*` 的 ref(句柄),不必自己取内部元素。 */
export function InitialFocusHandleDemo() {
  const [open, setOpen] = useState(false);
  const areaRef = useRef<TextAreaRef>(null);
  return (
    <Demo title="弹窗初始聚焦" description="打开弹窗后自动聚焦文本框，关闭后焦点返回。" testId="initial-focus-handle-demo">
      <Button variant="outline" onClick={() => setOpen(true)} testId="initial-focus-handle-open">
        写备注
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="备注" size="sm" initialFocusRef={areaRef} testId="initial-focus-handle-dialog">
        <FieldTextArea ref={areaRef} rows={3} aria-label="备注" testId="initial-focus-handle-area" />
      </Dialog>
    </Demo>
  );
}
