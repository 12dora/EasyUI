import { Button, Field, FormGrid, UrlText } from "@easy-enterprise/ui";
import { Form, FormField, UrlField } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo, StateGrid, useGalleryParam, Variant } from "../demo";

/*
 * 地址显示陈列页:UrlText(只读)/ UrlField(可编辑)的长 / 短 / 相对 / 认不出的地址,桌面与手机宽度都不撑出容器。
 * 「尺寸档」一节:2xs / sm / md / lg 的 UrlField(可编辑 + 只读),显示态地址与同档输入框文字同字号、同基线(聚焦不跳;巡检 url-truncated 核对)。
 * `#/url-field?break=url-truncated` 加一个反例:原生地址输入框 + 同排按钮,巡检应报 `url-truncated`。
 */

const LONG = "https://app-a.example.com/api/v1/easyauth/lifecycle/handover";
const QUERY = "https://connect.example.com/api/v1/hooks/easyauth/dingtalk-events?tenant=example-org&retry=3&trace=on";
const SHORT = "https://app-a.example.com";
const HTTP = "http://intranet.example.com:8080/api/v1/token";
const RELATIVE = "/api/v1/apps/example-app/permissions/query";
const INVALID = "请在部署时填写回调地址(不含空格)";

const LIST = [
  "https://app-a.example.com/api/v1/easyauth/events",
  "https://app-a.example.com/api/v1/easyauth/lifecycle/handover",
  "https://app-b.example.com/api/v1/easyauth/events",
];

function ReadOnlyDemo() {
  return (
    <Demo title="UrlText" description="只读地址:来源淡色、https:// 缺省隐去;放不下时省略路径中段,最后一段保留,悬停 / 聚焦看全文。">
      <StateGrid columns={2}>
        <Variant label="长地址 · 可复制">
          <UrlText value={LONG} copyable testId="gallery-url-long" />
        </Variant>
        <Variant label="长查询串(查询串先收)">
          <UrlText value={QUERY} testId="gallery-url-query" />
        </Variant>
        <Variant label="短地址">
          <UrlText value={SHORT} testId="gallery-url-short" />
        </Variant>
        <Variant label="http(协议照显)">
          <UrlText value={HTTP} testId="gallery-url-http" />
        </Variant>
        <Variant label="相对路径">
          <UrlText value={RELATIVE} testId="gallery-url-relative" />
        </Variant>
        <Variant label="认不出的串(末尾省略)">
          <UrlText value={INVALID} testId="gallery-url-invalid" />
        </Variant>
        <Variant label="窄容器(12rem)">
          <div className="w-48 max-w-full">
            <UrlText value={LONG} testId="gallery-url-narrow" />
          </div>
        </Variant>
        <Variant label="同一应用的一串地址 · base 只显示路径">
          <ul className="flex min-w-0 flex-col gap-1">
            {LIST.map((url, index) => (
              <li key={url} className="flex min-w-0">
                <UrlText value={url} base="https://app-a.example.com" testId={`gallery-url-base-${index}`} />
              </li>
            ))}
          </ul>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function EditableDemo() {
  const [form] = Form.useForm();
  const [sent, setSent] = useState(0);
  return (
    <Demo title="UrlField" description="地址输入:未聚焦显示来源 + 路径(值不变),聚焦编辑原串;「发送测试」放在 actions,排在控件下方。">
      <Form form={form} initialValues={{ handover: LONG, events: QUERY, entry: "" }}>
        <FormGrid>
          <FormField name="handover" label="交接回调地址" rules={[{ type: "url", message: "请输入完整地址" }]}>
            <UrlField
              testId="gallery-url-field-handover"
              actions={
                <Button variant="outline" onClick={() => setSent((count) => count + 1)} testId="gallery-url-field-send">
                  {sent ? `发送测试(已发 ${sent} 次)` : "发送测试"}
                </Button>
              }
            />
          </FormField>
          <FormField name="events" label="事件推送地址">
            <UrlField testId="gallery-url-field-events" />
          </FormField>
          <FormField name="entry" label="入口地址">
            <UrlField placeholder="https://" testId="gallery-url-field-empty" />
          </FormField>
        </FormGrid>
      </Form>
      <StateGrid columns={2}>
        <Variant label="只读">
          <Field label="审批事件地址">
            <UrlField value={HTTP} readOnly testId="gallery-url-field-readonly" />
          </Field>
        </Variant>
        <Variant label="禁用">
          <Field label="签发者">
            <UrlField value={SHORT} disabled testId="gallery-url-field-disabled" />
          </Field>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const SIZES = ["2xs", "sm", "md", "lg"] as const;

/** 各尺寸档:显示态叠层与同档输入框同字号 / 行高 / 文字起点(0.72.1 修正前叠层继承外层 16px,比旁边大一号)。 */
function SizeDemo() {
  return (
    <Demo title="尺寸档" description="显示态地址与同档输入框文字同字号、同基线;聚焦切回原串时文字不跳。">
      <StateGrid columns={4}>
        {SIZES.map((size) => (
          <Variant key={size} label={size}>
            <Field label="回调地址" size={size}>
              <UrlField value={LONG} testId={`gallery-url-field-size-${size}`} />
            </Field>
            <Field label="只读" size={size}>
              <UrlField value={LONG} readOnly testId={`gallery-url-field-size-${size}-readonly`} />
            </Field>
          </Variant>
        ))}
      </StateGrid>
    </Demo>
  );
}

/** 反例:原生地址框 + 同排按钮,长地址被裁掉最后一段。 */
function BrokenDemo() {
  return (
    <Demo title="反例:地址框与按钮同排" description="巡检 url-truncated 应报这里。" testId="gallery-url-break">
      <Field label="交接回调地址">
        <div className="flex w-80 max-w-full items-center gap-2">
          <input type="url" readOnly value={LONG} className="min-w-0 flex-1 rounded-[var(--radius-control)] border border-hairline px-3 py-1 text-body" data-test-id="gallery-url-break-input" />
          <Button size="sm" variant="outline" testId="gallery-url-break-send">
            发送测试
          </Button>
        </div>
      </Field>
    </Demo>
  );
}

export default function UrlFieldPage() {
  const broken = useGalleryParam("break") === "url-truncated";
  return (
    <div data-gallery-page="url-field" className="flex flex-col gap-8">
      <ReadOnlyDemo />
      <EditableDemo />
      <SizeDemo />
      {broken ? <BrokenDemo /> : null}
    </div>
  );
}
