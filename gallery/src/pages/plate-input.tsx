import { Field, FieldStack, FieldStackRow, FormGrid } from "@easy-enterprise/ui";
import { FieldInput, FieldInputNumber, FieldPlate, Form, FormField, PlateInput } from "@easy-enterprise/ui/antd";
import { PLATE_INVALID_MESSAGE, plateRule } from "@easy-enterprise/ui/plate";
import { ClientTable, type MobileColumn } from "@easy-enterprise/ui/table";
import { useState, type CSSProperties } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * 车牌输入陈列页:编辑态尾字格(挂 / 超)与「+挂车」→ 挂车一段;FieldPlate 在 1 列表单栅格、7.5rem 窄列栅格(发货单表头的密度)、表格单元格(sm)与 FieldStack(半高 2xs)里,
 * 宽高与同列普通输入框一致;每个窄处各有一条「牵引车 + 挂车」(显示态挂车收成「+挂」,聚焦浮起加宽、排版不动)。几何由 tests/plate-input-alignment.spec.ts 与整站巡检(form-grid-lines / field-row-align /
 * control-text-truncated / table-cell-clipped-control)锁住。
 */

const RECENT = ["京A12345", "京AD12345", "苏E10001", "京A10001/京A1001挂"];
const NARROW_GRID = { "--form-col": "7.5rem" } as CSSProperties;
/** 组合车牌示例:牵引车 + 挂车。 */
const PAIR = "京A00001/京A0001挂";
const PAIR_SPACED = "京A00002京A0002挂";

function FormDemo() {
  return (
    <Demo
      title="表单栅格 · 1 列"
      description="省份在框内左侧,其余同框输入,粘贴整串也行。聚焦后右端出现尾字格(选 挂 / 超,不用输入法);车牌填完出现「+挂车」,点开填挂车车牌(省份同牵引车,尾字 挂 / 超 可切换,× 删除)。"
    >
      <Form initialValues={{ driver: "张三", plate: "京A12345", pair: "京A10001/京A1001挂", suffixed: "京A1234挂", empty: "" }}>
        <FormGrid testId="plate-form-grid">
          <FormField name="driver" label="司机">
            <FieldInput testId="plate-form-driver" />
          </FormField>
          <FormField name="plate" label="车牌" rules={[plateRule()]}>
            <FieldPlate options={RECENT} placeholder="车牌号" testId="plate-form-plate" />
          </FormField>
          <FormField name="pair" label="车牌(含挂车)" rules={[plateRule()]}>
            <FieldPlate options={RECENT} placeholder="车牌号" testId="plate-form-pair" />
          </FormField>
          <FormField name="suffixed" label="车牌(尾字)" rules={[plateRule()]}>
            <FieldPlate placeholder="车牌号" testId="plate-form-suffix" />
          </FormField>
          <FormField name="empty" label="车牌(空)" rules={[plateRule()]}>
            <FieldPlate options={RECENT} placeholder="车牌号" testId="plate-form-empty" />
          </FormField>
        </FormGrid>
      </Form>
    </Demo>
  );
}

function NarrowGridDemo() {
  return (
    <Demo
      title="窄列栅格 · 7.5rem"
      description="发货单表头的密度(一行 5–6 个控件):车牌占 1 列,与司机、运费同宽。牵引车 + 挂车放不下时挂车收成「+挂」(悬停看完整车牌);聚焦后控件浮起加宽,牵引车与挂车各一段可改、尾字格与「+挂车」在右端,失焦收回;只读 / 禁用同样收起、没有尾字格与「+挂车」。"
    >
      <Form initialValues={{ driver: "张三", carrier: "示例物流有限公司", plate: "京AD12345", pair: PAIR, freight: 1200, escort: "李四", pairReadOnly: PAIR, pairDisabled: PAIR }}>
        <FormGrid style={NARROW_GRID} testId="plate-narrow-grid">
          <FormField name="carrier" label="承运单位" span={2}>
            <FieldInput testId="plate-narrow-carrier" />
          </FormField>
          <FormField name="driver" label="司机">
            <FieldInput testId="plate-narrow-driver" />
          </FormField>
          <FormField name="plate" label="车牌" rules={[plateRule()]}>
            <FieldPlate options={RECENT} testId="plate-narrow-plate" />
          </FormField>
          <FormField name="freight" label="运费">
            <FieldInputNumber testId="plate-narrow-freight" />
          </FormField>
          <FormField name="pair" label="车牌(挂车)" rules={[plateRule()]}>
            <FieldPlate options={RECENT} testId="plate-narrow-pair" />
          </FormField>
          <FormField name="escort" label="随车人">
            <FieldInput testId="plate-narrow-escort" />
          </FormField>
          <FormField name="pairReadOnly" label="车牌(只读)">
            <FieldPlate readOnly testId="plate-state-pair-readonly" />
          </FormField>
          <FormField name="pairDisabled" label="车牌(禁用)">
            <FieldPlate disabled testId="plate-state-pair-disabled" />
          </FormField>
        </FormGrid>
      </Form>
    </Demo>
  );
}

interface TruckRow {
  id: string;
  order: string;
  plate: string;
  freight: number;
}

const ROWS: readonly TruckRow[] = [
  { id: "a", order: "XS-0001", plate: "京A12345", freight: 800 },
  { id: "b", order: "XS-0002", plate: "", freight: 0 },
  { id: "c", order: "XS-0003", plate: PAIR_SPACED, freight: 1500 },
];

function PlateCell({ row }: { row: TruckRow }) {
  const [value, setValue] = useState(row.plate);
  return (
    <Field label={`${row.order} 车牌`} labelPlacement="hidden">
      <PlateInput size="sm" value={value} onChange={setValue} options={RECENT} testId={`plate-cell-${row.id}`} />
    </Field>
  );
}

function StackCell({ row }: { row: TruckRow }) {
  const [plate, setPlate] = useState(row.plate);
  const [freight, setFreight] = useState<number | null>(row.freight);
  return (
    <FieldStack aria-label={`${row.order} 承运`} testId={`plate-stack-${row.id}`}>
      <FieldStackRow label="车牌" testId={`plate-stack-${row.id}-plate`}>
        <PlateInput value={plate} onChange={setPlate} options={RECENT} />
      </FieldStackRow>
      <FieldStackRow label="运费" unit="元" testId={`plate-stack-${row.id}-freight`}>
        <FieldInputNumber<number> min={0} value={freight} onChange={setFreight} />
      </FieldStackRow>
    </FieldStack>
  );
}

const COLUMNS: MobileColumn<TruckRow>[] = [
  { title: "发货单", dataIndex: "order", key: "order", mobile: "title" as const, width: 120 },
  { title: "车牌", key: "plate", width: 140, render: (_: unknown, row: TruckRow) => <PlateCell row={row} /> },
  { title: "车牌 · 运费", key: "stack", width: 170, render: (_: unknown, row: TruckRow) => <StackCell row={row} /> },
];

/** 列宽合计(120 + 140 + 170):格子按给定宽排,不被整页宽拉开(半高叠放列放得下「牵引车 + 挂」)。 */
const TABLE_BOX: CSSProperties = { maxWidth: "26.875rem" };

function TableDemo() {
  return (
    <Demo title="表格单元格 · sm 与半高叠放" description="单元格里用 sm;两项叠放用 FieldStack,车牌自动取半高 2xs,与数字框同盒。第 3 行是牵引车 + 挂车。">
      <div style={TABLE_BOX}>
        <ClientTable<TruckRow> testId="plate-table" rowKey="id" columns={COLUMNS} rows={ROWS} labels={TABLE_LABELS} pagination={false} />
      </div>
    </Demo>
  );
}

function StatesDemo() {
  return (
    <Demo title="状态" description="只读无边框;禁用;历史写法(没有省份)整串留在输入框。">
      <StateGrid columns={3}>
        <Variant label="只读">
          <Field label="车牌">
            <FieldPlate value="京A12345" readOnly />
          </Field>
        </Variant>
        <Variant label="禁用">
          <Field label="车牌">
            <FieldPlate value="苏E10001" disabled />
          </Field>
        </Variant>
        <Variant label="出错">
          <Field label="车牌" error={PLATE_INVALID_MESSAGE}>
            <FieldPlate value="京A1234" />
          </Field>
        </Variant>

      </StateGrid>
    </Demo>
  );
}

export default function PlateInputPage() {
  return (
    <>
      <FormDemo />
      <NarrowGridDemo />
      <TableDemo />
      <StatesDemo />
    </>
  );
}
