import { Field } from "@easy-enterprise/ui";
import { FieldAutoComplete, type FieldAutoCompleteItem, type FieldAutoCompleteSuggest } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 自动补全:值是自由输入的字符串,建议只是帮忙填;区别于 EntityPicker(选 id)。 */

const CITIES: FieldAutoCompleteItem[] = [
  { value: "上海", namePinyin: "shanghai", namePinyinInitials: "sh" },
  { value: "深圳", namePinyin: "shenzhen", namePinyinInitials: "sz" },
  { value: "苏州", namePinyin: "suzhou", namePinyinInitials: "sz" },
  { value: "杭州", namePinyin: "hangzhou", namePinyinInitials: "hz" },
  { value: "南京", namePinyin: "nanjing", namePinyinInitials: "nj" },
];

/** 带说明的建议:主行客户型号,次行内部型号 · 单位。 */
const MODELS: FieldAutoCompleteItem[] = [
  { value: "KX-100", description: "PROD-100 · 千克" },
  { value: "KX-200", description: "PROD-200 · 吨" },
  { value: "KX-300", description: "PROD-300 · 千克" },
];

const DOMAINS = ["example.com", "example.org", "example.net"];

/** 演示用远程建议:200ms 后按「@ 前的文字 + 常见域名」给出邮箱;遵守 signal。 */
const suggestEmail: FieldAutoCompleteSuggest = (query, { signal }) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const name = query.split("@")[0] ?? "";
      resolve(name ? DOMAINS.map((domain) => `${name}@${domain}`) : []);
    }, 200);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

export function AutoCompleteDemo() {
  const [city, setCity] = useState("");
  const [email, setEmail] = useState("");
  const [model, setModel] = useState("");
  return (
    <Demo title="自动补全" description="FieldAutoComplete:可自由输入;静态建议按拼音 / 首字母过滤(试试「sz」「hangz」),远程建议防抖 + 中止旧请求。">
      <StateGrid columns={2}>
        <Variant label="静态建议(拼音过滤 + 高亮)">
          <Field label="城市">
            <FieldAutoComplete testId="demo-autocomplete-city" value={city} onChange={setCity} options={CITIES} placeholder="输入城市" />
          </Field>
        </Variant>
        <Variant label="带说明(description 次行,试试「prod-200」)">
          <Field label="客户型号">
            <FieldAutoComplete testId="demo-autocomplete-model" value={model} onChange={setModel} options={MODELS} placeholder="输入或选择客户型号" />
          </Field>
        </Variant>
        <Variant label="远程建议">
          <Field label="邮箱">
            <FieldAutoComplete testId="demo-autocomplete-email" value={email} onChange={setEmail} suggest={suggestEmail} placeholder="name@example.com" />
          </Field>
        </Variant>
      </StateGrid>
    </Demo>
  );
}
