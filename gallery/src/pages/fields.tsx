import { Button, Checkbox, ChoiceList, ControlSizeProvider, Field, FieldLabel, FieldStack, FieldStackRow, FormGrid, Input, Select, Switch, Textarea } from "@easy-enterprise/ui";
import { FieldDatePicker, FieldInput, FieldInputNumber, FieldRangePicker, FieldSelect, FieldTextArea } from "@easy-enterprise/ui/antd";
import { ClientTable, type MobileColumn } from "@easy-enterprise/ui/table";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";
import { AntdFormCheckDemo, InitialFocusHandleDemo } from "./fields-antd-check";
import { AntdFormChoiceDemo } from "./fields-antd-form";
import { AntdGapFieldsDemo } from "./fields-antd-gaps";
import { AntdMoreFieldsDemo } from "./fields-antd-more";
import { AutoCompleteDemo } from "./fields-autocomplete";
import { FieldBlockDemo } from "./fields-block";
import { ChoiceActionsDemo } from "./fields-choice-actions";
import { FieldFlexSpanDemo, FieldGeometryDemo, FieldSpanTiersDemo } from "./fields-geometry";
import { LabelPlacementDemo } from "./fields-label-placement";
import { SelectMetaDemo } from "./fields-select-meta";

/* 字段基础件:Field 负责标签 / 提示 / 错误与 aria 连线,控件本身保持原生语义。 */

function TextControlsDemo() {
  const [name, setName] = useState("王小明");
  const [note, setNote] = useState("");
  const [region, setRegion] = useState("east");
  return (
    <Demo title="文本与下拉" description="Field 自动把 label、提示、错误接到控件上。">
      <StateGrid columns={3}>
        <Variant label="输入框">
          <Field label="联系人" required help="与合同签字人一致；用于开票与对账通知。">
            <Input value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
        </Variant>
        <Variant label="下拉">
          <Field label="区域">
            <Select value={region} onChange={(event) => setRegion(event.target.value)}>
              <option value="east">华东</option>
              <option value="north">华北</option>
              <option value="south">华南</option>
            </Select>
          </Field>
        </Variant>
        <Variant label="多行文本">
          <Field label="备注" hint={`${note.length}/200`}>
            <Textarea rows={3} maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function FieldStateDemo() {
  return (
    <Demo title="状态">
      <StateGrid columns={3}>
        <Variant label="出错">
          <Field label="合同编号" required error="合同编号已存在">
            <Input defaultValue="HT-2026-118" />
          </Field>
        </Variant>
        <Variant label="禁用">
          <Field label="创建人">
            <Input value="张三" disabled readOnly />
          </Field>
        </Variant>
        <Variant label="空 · 占位">
          <Field label="客户名称">
            <Input placeholder="输入客户名称" />
          </Field>
        </Variant>
        <Variant label="超长标签(单行截断,悬停看全文)">
          {/* 故意演示标签截断:不让巡检把它当缺陷。值用短文字——演示的是标签,原生输入框的值截断没有悬停全文,别让它也截断。 */}
          <div data-align-ignore="field-label-truncated">
            <Field label="华东区域重点客户季度经营分析负责人及其下属全部联系人" help="标签始终单行,放不下时截断并带 title。">
              <Input defaultValue="王小明" />
            </Field>
          </div>
        </Variant>
        <Variant label="控件外有包裹层">
          <Field label="客户编码" help="label、说明与提示经上下文连到内层输入框。" hint="KH-四位数字">
            <div className="flex items-center gap-2">
              <Input defaultValue="KH-0001" />
              <span className="shrink-0 text-caption text-ink-faint">自动生成</span>
            </div>
          </Field>
        </Variant>
        <Variant label="标签在左(start)">
          <Field label="部门" labelPlacement="start">
            <Input defaultValue="销售一部" />
          </Field>
        </Variant>
        <Variant label="单独标签(FieldLabel)">
          <div className="flex flex-col gap-1">
            <FieldLabel required>审批人</FieldLabel>
            <p className="text-body text-ink-soft">王小明 · 张三</p>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/** 控件下方:hint = 格式 / 单位,description = 一句说明,更长的放 ?(help)。 */
function HelpDemo() {
  return (
    <Demo
      title="提示(hint)· 说明句(description)· 说明(help)"
      description="hint 只放格式 / 单位 / 计数(≤ 12 个汉字,单行,有错误时让位);description 是一句填写说明(≤ 40 个汉字,可折两行,始终可见,错误行在前);更长的背景解释放 help(标签后的 ?,悬停 / 聚焦打开,触屏点按切换)。"
      testId="field-help-demo"
    >
      <StateGrid columns={3}>
        <Variant label="help · 标签在上">
          <Field label="结算方式" help="月结客户按对账单开票；现结客户发货前付款。" testId="field-help-top">
            <Select defaultValue="monthly">
              <option value="monthly">月结</option>
              <option value="cash">现结</option>
            </Select>
          </Field>
        </Variant>
        <Variant label="help + hint">
          <Field label="毛重" help="含包装与托盘，按装箱单填写。" hint="单位：kg">
            <Input defaultValue="1280" inputMode="decimal" />
          </Field>
        </Variant>
        <Variant label="help · 标签在左">
          <Field label="信用额度" labelPlacement="start" help="超额后新订单需财务审批。">
            <Input defaultValue="500000" inputMode="decimal" />
          </Field>
        </Variant>
      </StateGrid>
      <StateGrid columns={2}>
        <Variant label="description · 同排字段顶对齐">
          <FormGrid>
            <Field label="发票金额" description="按整张发票填写；填 0 清除" testId="field-description-amount">
              <Input defaultValue="1280" inputMode="decimal" />
            </Field>
            <Field label="税额" hint="单位：元" testId="field-hint-tax">
              <Input defaultValue="166.4" inputMode="decimal" />
            </Field>
          </FormGrid>
        </Variant>
        <Variant label="description + 错误(错误在前,说明仍显示)">
          <Field label="发票金额" description="按整张发票填写；填 0 清除" error="金额须大于 0" testId="field-description-error">
            <Input defaultValue="-1" inputMode="decimal" />
          </Field>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function SizeDemo() {
  return (
    <Demo title="尺寸与宽度" description="size 缺省读 ControlSizeProvider(FilterBar 内为 sm),都没有时 md;width 缺省 full。半高 2xs(16)只用于 FieldStack。">
      <StateGrid columns={3}>
        <Variant label="sm 24 · md 32 · lg 40">
          <div className="flex flex-col gap-2">
            <Input size="sm" placeholder="sm" aria-label="sm" />
            <Input placeholder="md(缺省)" aria-label="md" />
            <Input size="lg" placeholder="lg" aria-label="lg" />
          </div>
        </Variant>
        <Variant label="width:auto / 数字">
          <div className="flex flex-wrap items-center gap-2">
            <Select width="auto" aria-label="区域">
              <option>全部区域</option>
              <option>华东</option>
            </Select>
            <Input width={120} placeholder="120px" aria-label="编码" />
          </div>
        </Variant>
        <Variant label="ControlSizeProvider size=sm">
          <ControlSizeProvider size="sm">
            <div className="flex flex-col gap-2">
              <Input placeholder="跟随上下文" aria-label="关键字" />
              <Textarea rows={2} placeholder="多行只换字号与内边距" aria-label="备注" />
            </div>
          </ControlSizeProvider>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

interface EngineRow {
  id: string;
  engine: string;
  concurrency: number;
  caps: { window: number; week: number } | null;
  usage: { window: string; week: string } | null;
}

const ENGINE_ROWS: readonly EngineRow[] = [
  { id: "gemini", engine: "Gemini", concurrency: 4, caps: { window: 80, week: 90 }, usage: { window: "42% · 15:11 重置", week: "2% · 11-21 重置" } },
  { id: "grok", engine: "Grok", concurrency: 2, caps: null, usage: null },
  { id: "proxy", engine: "代理", concurrency: 1, caps: null, usage: null },
];

/** 前后置标签、清除按钮、口令框同样是半高(带 addon 的输入框是 antd 的 display: table 组)。 */
function AddonCell() {
  return (
    <FieldStack aria-label="代理地址" testId="caps-proxy">
      <FieldStackRow label="域名" testId="caps-proxy-host">
        <FieldInput addonAfter=".com" allowClear defaultValue="example" />
      </FieldStackRow>
      <FieldStackRow label="口令" testId="caps-proxy-secret">
        <FieldInput.Password addonBefore="PIN" defaultValue="secret" />
      </FieldStackRow>
    </FieldStack>
  );
}

/** 用量上限:两个半高数字框叠放在一个单元格里,两行合计 = 一个 md 控件高。 */
function CapsCell({ row }: { row: EngineRow }) {
  const [caps, setCaps] = useState(row.caps);
  if (row.id === "proxy") return <AddonCell />;
  if (!caps) return <span className="text-ink-faint">—</span>;
  return (
    <FieldStack aria-label={`${row.engine} 用量上限`} testId={`caps-${row.id}`}>
      <FieldStackRow label="5 小时" unit="%" testId={`caps-${row.id}-window`}>
        <FieldInputNumber<number> min={1} max={100} value={caps.window} onChange={(value) => setCaps({ ...caps, window: value ?? caps.window })} />
      </FieldStackRow>
      <FieldStackRow label="每周" unit="%" testId={`caps-${row.id}-week`}>
        <FieldInputNumber<number> min={1} max={100} value={caps.week} onChange={(value) => setCaps({ ...caps, week: value ?? caps.week })} />
      </FieldStackRow>
    </FieldStack>
  );
}

/** 当前用量:同一半高节奏的两行只读文字。 */
function UsageCell({ row }: { row: EngineRow }) {
  if (!row.usage) return <span className="text-ink-faint">—</span>;
  return (
    <FieldStack aria-label={`${row.engine} 当前用量`} testId={`usage-${row.id}`}>
      <FieldStackRow label="5 小时">{row.usage.window}</FieldStackRow>
      <FieldStackRow label="每周">{row.usage.week}</FieldStackRow>
    </FieldStack>
  );
}

function ConcurrencyCell({ row }: { row: EngineRow }) {
  const [value, setValue] = useState<number | null>(row.concurrency);
  return (
    <Field label={`${row.engine} 并发`} labelPlacement="hidden">
      <FieldInputNumber<number> min={1} max={16} value={value} onChange={setValue} />
    </Field>
  );
}

const ENGINE_COLUMNS: MobileColumn<EngineRow>[] = [
  { title: "引擎", dataIndex: "engine", key: "engine", mobile: "title" as const, width: 120 },
  { title: "并发", key: "concurrency", width: 120, render: (_: unknown, row: EngineRow) => <ConcurrencyCell row={row} /> },
  { title: "用量上限", key: "caps", width: 160, render: (_: unknown, row: EngineRow) => <CapsCell row={row} /> },
  { title: "当前用量", key: "usage", render: (_: unknown, row: EngineRow) => <UsageCell row={row} /> },
];

/** 叠放字段:表格单元格里上下两个半高设置 / 两行只读值,该行与只放一个 md 控件的行同高。 */
function FieldStackDemo() {
  return (
    <Demo
      title="叠放字段 FieldStack"
      description="单元格里放两个小设置:每行半高 16px(md 的一半),标签 / 单位同列对齐,控件自动取 2xs;错误浮出,不新增一行。仅桌面细指针,触屏回到 sm。"
      testId="field-stack-demo"
    >
      <ClientTable<EngineRow> testId="field-stack-table" rowKey="id" columns={ENGINE_COLUMNS} rows={ENGINE_ROWS} labels={TABLE_LABELS} pagination={false} />
    </Demo>
  );
}

const REGION_OPTIONS = [
  { value: "east", label: "华东" },
  { value: "north", label: "华北" },
  { value: "south", label: "华南" },
];

/** antd 控件经 `@easy-enterprise/ui/antd` 适配件接入 Field:不再手写 aria-label 与 status。 */
function AntdFieldDemo() {
  return (
    <Demo title="antd 控件" description="FieldInput / FieldSelect / FieldDatePicker 等从 Field 取 id、提示 / 错误关联与错误态,铺满控件槽(不必再写 className=w-full);其他 antd 控件用 withField 包一次。">
      <StateGrid columns={3}>
        <Variant label="FieldInput · 出错">
          <Field label="版本名称" error="名称已存在" required>
            <FieldInput defaultValue="2026 秋季版" />
          </Field>
        </Variant>
        <Variant label="FieldSelect · 提示">
          <Field label="区域" hint="按销售大区">
            <FieldSelect defaultValue="east" options={REGION_OPTIONS} />
          </Field>
        </Variant>
        <Variant label="FieldDatePicker">
          <Field label="生效日期" required>
            <FieldDatePicker />
          </Field>
        </Variant>
        <Variant label="FieldRangePicker · 出错">
          <Field label="统计区间" error="请选择统计区间">
            <FieldRangePicker />
          </Field>
        </Variant>
        <Variant label="FieldInputNumber · Field size=sm">
          <Field label="数量" size="sm">
            <FieldInputNumber min={0} defaultValue={12} />
          </Field>
        </Variant>
        <Variant label="FieldInputNumber · 半分制定宽">
          <ScoreField />
        </Variant>
        <Variant label="FieldTextArea · 出错">
          <Field label="变更说明" error="请填写变更说明">
            <FieldTextArea autoSize={{ minRows: 2, maxRows: 4 }} />
          </Field>
        </Variant>
        <Variant label="FieldTextArea · 缺省撑高(2–8 行)">
          <Field label="处理意见">
            <FieldTextArea defaultValue={"第一行\n第二行\n第三行\n第四行"} />
          </Field>
        </Variant>
        <Variant label="FieldTextArea · autoSize={false} 固定行数">
          <Field label="备注">
            <FieldTextArea autoSize={false} defaultValue={"第一行\n第二行\n第三行\n第四行"} />
          </Field>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function ScoreField() {
  const [score, setScore] = useState<number | null>(4.5);
  return (
    <Field label="分值">
      <FieldInputNumber<number> value={score} onChange={setScore} min={0} max={10} step={0.5} precision={1} style={{ width: 96 }} testId="score-field" />
    </Field>
  );
}

/** 筛选行:按钮与 antd 输入框同排,任何视口(含触屏 16px 字号)下盒高都是 32px。 */
function AntdControlRowDemo() {
  return (
    <Demo title="控件同排" description="按钮与 antd 输入框同高 32px,触屏下同样对齐。" testId="antd-control-row-demo">
      <div data-control-row data-test-id="antd-md-control-row" className="flex flex-wrap items-center gap-2">
        <Button>筛选</Button>
        <FieldInput className="w-40" placeholder="客户名称" aria-label="客户名称" />
        <FieldInputNumber className="w-28" placeholder="数量" aria-label="数量" min={0} />
        <FieldDatePicker className="w-40" aria-label="生效日期" />
      </div>
    </Demo>
  );
}

function ToggleDemo() {
  const [notify, setNotify] = useState(true);
  const [archive, setArchive] = useState(false);
  const [agree, setAgree] = useState(false);
  return (
    <Demo title="勾选与开关">
      <StateGrid columns={3}>
        <Variant label="复选框">
          <div className="flex flex-col">
            <Checkbox label="同时抄送部门负责人" checked={agree} onChange={(event) => setAgree(event.target.checked)} />
            <Checkbox label="已归档(禁用)" checked disabled readOnly />
            <Checkbox label="自动续期" help="到期前 7 天自动续一年" descriptionId="demo-renew-desc" testId="demo-renew" />
          </div>
        </Variant>
        <Variant label="开关 · 文字在后">
          <Switch label="审批通知" help="审批状态变化时推送消息" descriptionId="demo-notify-desc" checked={notify} onChange={setNotify} testId="demo-notify" />
        </Variant>
        <Variant label="开关 · 文字在前 / 禁用">
          <div className="flex flex-col gap-2">
            <Switch label="自动归档" labelPlacement="start" help="结案 90 天后移入归档" checked={archive} onChange={setArchive} testId="demo-archive" />
            <Switch label="导出水印" checked disabled onChange={() => undefined} />
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const SHIP_OPTIONS = [
  { value: "express", title: "快递", description: "1–3 天送达，按重量计费" },
  { value: "freight", title: "物流专线", description: "3–7 天送达，适合大件" },
  { value: "pickup", title: "上门自提", description: "到仓库自提，不收运费", disabled: true, disabledReason: "当前仓库未开放自提" },
];

function ChoiceDemo() {
  const [ship, setShip] = useState<string | null>("express");
  return (
    <Demo title="单选行">
      <div className="max-w-md">
        <ChoiceList aria-label="发货方式" options={SHIP_OPTIONS} value={ship} onChange={setShip} testId="demo-ship" />
      </div>
    </Demo>
  );
}

const PLAN_OPTIONS = [
  { value: "basic", title: "基础版", description: "5 人以内，核心功能" },
  { value: "team", title: "团队版", description: "50 人以内，含审批流" },
  { value: "pro", title: "专业版", description: "不限人数，含开放接口" },
];

const PERIOD_OPTIONS = [
  { value: "month", title: "按月" },
  { value: "quarter", title: "按季" },
  { value: "year", title: "按年" },
  { value: "custom", title: "自定义" },
];

function ChoiceVariantsDemo() {
  const [plan, setPlan] = useState<string | null>("team");
  const [period, setPeriod] = useState<string | null>("month");
  return (
    <Demo title="单选网格 / 按钮式">
      <div className="flex flex-col gap-4">
        <ChoiceList aria-label="套餐" layout="grid" columns={3} options={PLAN_OPTIONS} value={plan} onChange={setPlan} testId="demo-plan" />
        <ChoiceList aria-label="结算周期" variant="button" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} testId="demo-period" />
        <div className="w-80 rounded-[var(--radius-control)] border border-hairline p-2" data-test-id="demo-plan-phone">
          <ChoiceList aria-label="套餐(手机宽度)" layout="grid" columns={3} options={PLAN_OPTIONS} value={plan} onChange={setPlan} testId="demo-plan-narrow" />
        </div>
      </div>
    </Demo>
  );
}

export default function FieldsPage() {
  return (
    <div data-gallery-page="fields" className="flex flex-col gap-8">
      <TextControlsDemo />
      <FieldStateDemo />
      <HelpDemo />
      <FieldGeometryDemo />
      <FieldSpanTiersDemo />
      <FieldFlexSpanDemo />
      <LabelPlacementDemo />
      <SizeDemo />
      <FieldStackDemo />
      <AntdFieldDemo />
      <AntdControlRowDemo />
      <AntdFormChoiceDemo />
      <AntdFormCheckDemo />
      <InitialFocusHandleDemo />
      <AntdMoreFieldsDemo />
      <AntdGapFieldsDemo />
      <AutoCompleteDemo />
      <FieldBlockDemo />
      <SelectMetaDemo />
      <ToggleDemo />
      <ChoiceDemo />
      <ChoiceVariantsDemo />
      <ChoiceActionsDemo />
    </div>
  );
}
