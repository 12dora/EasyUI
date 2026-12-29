import {
  DEFAULT_ROW_SPACING,
  Field,
  FormLayout,
  Input,
  RowSpacingProvider,
  SegmentedToggle,
  Select,
  useRowSpacing,
  type RowSpacing,
  type SegmentedToggleOption,
} from "@easy-enterprise/ui";
import { useEffect, useState } from "react";

import { Demo } from "../demo";

/*
 * 行距:RowSpacingProvider 把档位写到 <html data-ui-density>,全站表单纵向节奏随之切换。
 * 陈列站只在本页挂它,离开时把属性还原成缺省档,免得影响其他页面。
 */

const OPTIONS: readonly SegmentedToggleOption<RowSpacing>[] = [
  { value: "compact", label: "紧凑" },
  { value: "cozy", label: "适中" },
  { value: "comfortable", label: "宽松" },
];

function SpacingToggle() {
  const { rowSpacing, setRowSpacing, saving } = useRowSpacing();
  return (
    <div className="flex items-center gap-3">
      <SegmentedToggle value={rowSpacing} options={OPTIONS} onChange={(next) => void setRowSpacing(next)} aria-label="行距" testId="row-spacing-toggle" />
      {saving ? <span className="text-caption text-ink-faint">保存中</span> : null}
    </div>
  );
}

function SampleForm() {
  return (
    <FormLayout>
      <Field label="客户名称" required>
        <Input defaultValue="华东精密制造" />
      </Field>
      <Field label="联系人">
        <Input defaultValue="张三" />
      </Field>
      <Field label="区域" hint="按注册地选择">
        <Select defaultValue="east">
          <option value="east">华东</option>
          <option value="north">华北</option>
        </Select>
      </Field>
      <Field label="电话" error="号码格式不正确">
        <Input defaultValue="021-0000" />
      </Field>
    </FormLayout>
  );
}

export default function RowSpacingPage() {
  const [spacing, setSpacing] = useState<RowSpacing>(DEFAULT_ROW_SPACING);
  const [saving, setSaving] = useState(false);

  // 模拟宿主把偏好写回服务端:300ms 后落定。
  function change(next: RowSpacing) {
    setSaving(true);
    setSpacing(next);
    window.setTimeout(() => setSaving(false), 300);
  }

  useEffect(() => () => document.documentElement.setAttribute("data-ui-density", DEFAULT_ROW_SPACING), []);

  return (
    <div data-gallery-page="row-spacing" className="flex flex-col gap-8">
      <RowSpacingProvider value={spacing} onChange={change} saving={saving}>
        <Demo title="行距" description="切换后字段标签与控件、字段之间的间距整体变化。">
          <div className="flex flex-col gap-4">
            <SpacingToggle />
            <SampleForm />
          </div>
        </Demo>
      </RowSpacingProvider>
    </div>
  );
}
