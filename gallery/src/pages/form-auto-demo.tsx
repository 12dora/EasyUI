import { Field, FormGrid, FormGridItem, FormSection, InlineNotice, Input, Select, Switch, Textarea } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, Variant } from "../demo";

/*
 * 列线对齐(等宽列栅格,同 Ant Design Form 栅格 / ProForm grid / SAP Fiori 表单):FormGrid / FormLayout / FormSection 的正文
 * 都是同一种等宽列栅格 —— 列最小 12rem(--form-col)、按容器宽取整后等分拉伸,间距 = 「行距」偏好(--form-gap)。
 * 字段跨 1 / 2 列或整行,按源码顺序排、放不下换行;格子不长过跨度,行尾剩下的列留空。所以上下两行、上下两组字段的边缘落在同一套列线上。
 * 栅格自身窄于 30rem(手机、窄抽屉)时每个字段整行。
 */

const TRACK_WIDTHS = [
  { label: "28rem · 窄于 30rem:每个字段整行", width: "max-w-[28rem]", id: "28" },
  { label: "36rem(md 侧滑)· 2 列", width: "max-w-[36rem]", id: "36" },
  { label: "57rem(2xl 侧滑正文)· 4 列", width: "max-w-[57rem]", id: "57" },
  { label: "不限宽 · 列数随宽度,行尾空列留空", width: "", id: "full" },
];

function TrackFields() {
  const [taxIncluded, setTaxIncluded] = useState(true);
  return (
    <>
      <Field label="客户名称" required span={2}>
        <Input defaultValue="华东精密制造有限公司" />
      </Field>
      <Field label="联系人">
        <Input defaultValue="王小明" />
      </Field>
      <Field label="数量">
        <Input type="number" defaultValue="120" className="tabular-nums" />
      </Field>
      <Field label="含税">
        <Switch checked={taxIncluded} onChange={setTaxIncluded} />
      </Field>
      <Field label="签订日期">
        <Input type="date" defaultValue="2026-10-28" />
      </Field>
      <Field label="交货时间">
        <Input type="time" defaultValue="09:30" />
      </Field>
      <Field label="运输方式">
        <Select defaultValue="road">
          <option value="road">公路整车</option>
          <option value="less">公路零担</option>
          <option value="rail">铁路</option>
        </Select>
      </Field>
      <FormGridItem>
        <InlineNotice tone="info" message="栅格里不是字段的内容(提示、小标题、明细表)用 FormGridItem,缺省占整行。" />
      </FormGridItem>
      <Field label="收货地址" span="full">
        <Input defaultValue="上海市浦东新区示例路 88 号 3 号仓" />
      </Field>
      <Field label="备注" span="full">
        <Textarea rows={2} defaultValue="周一至周五 9:00–17:00 收货。" />
      </Field>
    </>
  );
}

export function TrackGridDemo() {
  return (
    <Demo
      title="列线对齐"
      description="字段宽度 = 跨几列(1 / 2 / full),不看同行邻居、不按内容;列最小 12rem、等分拉伸铺满,格子不长过跨度,上下行的边缘落在同一套列线上。"
    >
      <div className="flex flex-col gap-4">
        {TRACK_WIDTHS.map((variant) => (
          <Variant key={variant.id} label={variant.label} className={variant.width}>
            <FormGrid testId={`form-grid-tracks-${variant.id}`}>
              <TrackFields />
            </FormGrid>
          </Variant>
        ))}
      </div>
    </Demo>
  );
}

/** 两组字段数不同的分组:列位置一致(8 项与 3 项的分组同一套列线)。 */
export function SectionLinesDemo() {
  return (
    <Demo title="分组之间对齐" description="FormSection 正文与 FormGrid 同一套等宽列:字段多的分组与字段少的分组,字段的左右边缘上下对齐。">
      <Variant label="两组短字段" className="flex flex-col gap-6">
        <FormSection title="采集时段" testId="form-lines-schedule">
          <Field label="开始" hint="HH:mm">
            <Input type="time" defaultValue="08:00" />
          </Field>
          <Field label="结束" hint="HH:mm">
            <Input type="time" defaultValue="16:30" />
          </Field>
          <Field label="仅工作日">
            <Switch checked onChange={() => undefined} />
          </Field>
        </FormSection>
        <FormSection title="额度与节奏" testId="form-lines-quota">
          <Field label="每日上限" hint="次">
            <Input type="number" defaultValue="600" className="tabular-nums" />
          </Field>
          <Field label="单次间隔" hint="毫秒">
            <Input type="number" defaultValue="2500" className="tabular-nums" />
          </Field>
          <Field label="并发数">
            <Input type="number" defaultValue="2" className="tabular-nums" />
          </Field>
          <Field label="重试次数">
            <Input type="number" defaultValue="3" className="tabular-nums" />
          </Field>
          <Field label="夜间比例" hint="%">
            <Input type="number" defaultValue="90" className="tabular-nums" />
          </Field>
          <Field label="代理地址" span={2}>
            <Input defaultValue="http://198.51.100.8:3128" />
          </Field>
        </FormSection>
      </Variant>
    </Demo>
  );
}
