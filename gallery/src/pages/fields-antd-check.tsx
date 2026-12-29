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
      title="FormFieldGroup · columns / FieldFilePicker · size"
      description="columns={2|3|4} 让成员等分一行,宿主不必给控件写 className=w-1/2;缺省 compact 边框相接,compact={false} 带间距;FieldFilePicker 的 size 统一决定选择与移除按钮的高度,不合规文件的原因显示为字段错误(不在 FormField 里时就地显示在按钮下方)。"
      testId="antd-group-columns-demo"
    >
      <Form name="group-columns" layout="vertical" className="ui-stack max-w-md">
        <FormFieldGroup label="地区(compact · 2 列)" columns={2} testId="antd-group-columns-compact">
          <FormField name="gc-region">
            <FieldSelect options={REGIONS} placeholder="大区" testId="antd-group-columns-region" />
          </FormField>
          <FormField name="gc-street">
            <FieldInput placeholder="详细地址" testId="antd-group-columns-street" />
          </FormField>
        </FormFieldGroup>
        <FormFieldGroup label="日期(间距 · 3 列)" columns={3} compact={false} testId="antd-group-columns-spaced">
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
        {(["sm", "md", "lg"] as const).map((size) => (
          <FormField key={size} name={`gc-file-${size}`} label={`附件 · ${size}`}>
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
      title="FormField · 勾选 / 分组 / 文件 / 隐藏"
      description="FieldCheckbox 自动按 checked 取值;FieldCheckboxGroup 是 role=group;FormFieldGroup 一个标签管两个控件,错误显示在整组下面;FieldFilePicker 值是 File,超限在选择时拒绝;hidden 字段随表单提交但不渲染。"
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
    <Demo title="initialFocusRef · 字段句柄" description="打开后焦点直接落在 FieldTextArea(antd 句柄)上,关闭后回到触发按钮。" testId="initial-focus-handle-demo">
      <Button variant="outline" onClick={() => setOpen(true)} testId="initial-focus-handle-open">
        写备注
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="备注" size="sm" initialFocusRef={areaRef} testId="initial-focus-handle-dialog">
        <FieldTextArea ref={areaRef} rows={3} aria-label="备注" testId="initial-focus-handle-area" />
      </Dialog>
    </Demo>
  );
}
