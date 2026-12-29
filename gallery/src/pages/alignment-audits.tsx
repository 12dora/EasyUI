import { ActionRow, Button, Card, CardBody, DialogFormActions, Field, Form, FormFooter, FormGrid, FormSection, Input, PageHeader, RepeatableRows, Section, Switch, ToggleGrid, type ToggleGridItem } from "@easy-enterprise/ui";
import { FormPageTemplate } from "@easy-enterprise/ui/templates";
import { useState, type CSSProperties, type ReactNode } from "react";

import { Demo, useGalleryParam } from "../demo";

/*
 * 0.34.0 表单 / 页面巡检的夹具页。缺省只放合规版式(库的 FormGrid / ToggleGrid),全站巡检矩阵照常量它;
 * `#/alignment-audits?break=<规则名>` 追加一个**绕过机制**的手写反例,alignment.spec 的反例用例断言巡检必须报出该规则:
 * form-grid-lines(两列 1fr,不按列最小宽取列数)/ field-row-align(布尔控件槽塌成 18px)/ field-label-truncated(定宽标签被截断)/
 * field-label-unit(单位写进标签)/ field-start-control(标签在左的字段被宿主手写 14rem 标签列,控件列不足 6.5rem)/ toggle-list-wide(整行开关列表)/ page-save-buttons(一页两个「保存」)/
 * card-in-card(卡里套卡)/ page-width(0.70:表单栏限宽不写理由 + 卡片停在半宽;取代 settings-width)/ card-stack-gap(两张卡片平铺在块容器里零间距)/
 * repeatable-row-align(明细行里一列控件上方多一条空标签带)/ section-title-redundant(分组标题与段内唯一字段的标签相同)/
 * field-action-gap(0.51.1:字段正下方的动作行被 `mt-0` 盖掉了库留的分组间距 --ui-gap-lg)/
 * block-title-gap(分区紧贴上一块、没有块间距:标题离自己的分隔线比离上一块还远)/
 * page-header-facts(0.76:页头事实行里手写的 `<dl>` 名 caption 12px、值 body 14px 并排,名值字号不一;库的 DescriptionList 缺省 inline + 同档 13px)。
 */

const SOURCES: readonly ToggleGridItem[] = [
  { key: "patents", label: "专利", checked: true },
  { key: "papers", label: "论文", checked: true },
  { key: "standards", label: "标准", checked: false },
  { key: "news", label: "行业资讯", description: "每日 08:00 汇总", checked: true },
  { key: "tenders", label: "招投标", checked: false },
];

/** 手写网格的列线变量:与库的 FormGrid / ToggleGrid 同一口径(C = 12rem,G = --ui-gap-md)。 */
const LINE_VARS = { "--form-col": "12rem", "--form-gap": "var(--ui-gap-md, 16px)" } as CSSProperties;

function CompliantForm() {
  const [enabled, setEnabled] = useState(true);
  return (
    <FormGrid>
      <Field label="任务名称" span={2}>
        <Input defaultValue="专利周报" />
      </Field>
      <Field label="请求间隔" hint="毫秒">
        <Input type="number" defaultValue="800" />
      </Field>
      <Field label="并发数">
        <Input type="number" defaultValue="4" />
      </Field>
      <Field label="启用">
        <Switch checked={enabled} onChange={setEnabled} aria-label="启用" />
      </Field>
    </FormGrid>
  );
}

interface Line {
  id: string;
  product: string;
  qty: string;
}

let lineSeq = 0;

/** 合规明细行:列标签在首行,数量列带提示(只撑高本列),控件顶边齐;直接放进 FormSection 也不带空标签带(行内重置栅格上下文)。 */
function CompliantLines() {
  const [lines, setLines] = useState<Line[]>([{ id: "a", product: "标准件 A-2", qty: "12" }, { id: "b", product: "", qty: "" }]);
  return (
    <FormSection title="产品">
      <RepeatableRows<Line>
        items={lines}
        getKey={(line) => line.id}
        onChange={setLines}
        createItem={() => ({ id: `n${++lineSeq}`, product: "", qty: "" })}
        columns="minmax(0,2fr) minmax(0,1fr)"
        columnLabels={["产品", "数量"]}
        requiredColumns={[0]}
        labelMode="first"
        renderRow={(row) => (
          <>
            <Input aria-labelledby={row.columnLabelId?.(0)} defaultValue={row.item.product} />
            <Field hint="吨">
              <Input aria-labelledby={row.columnLabelId?.(1)} defaultValue={row.item.qty} />
            </Field>
          </>
        )}
        testId="audit-lines"
      />
    </FormSection>
  );
}

function BrokenRepeatableRow() {
  // 手排的明细行:第二列控件上方多一条 24px 空标签带(旧版栅格上下文漏进行内的样子),同一行两个输入框高低不齐。
  return (
    <div data-part="repeatable-rows" data-test-id="break-repeatable-row-align">
      <div className="grid grid-cols-2 items-start gap-3" data-part="repeatable-rows-fields">
        <div className="flex min-w-0 flex-col gap-1" data-part="repeatable-rows-cell"><Input defaultValue="标准件 A-2" aria-label="产品" /></div>
        <div className="flex min-w-0 flex-col gap-1" data-part="repeatable-rows-cell"><div className="h-6" aria-hidden="true" /><Input defaultValue="12" aria-label="数量" /></div>
      </div>
    </div>
  );
}

function CompliantToggles() {
  const [items, setItems] = useState(SOURCES);
  const toggle = (key: string, next: boolean) => setItems((list) => list.map((item) => (item.key === key ? { ...item, checked: next } : item)));
  return <ToggleGrid items={items} onChange={toggle} aria-label="来源暂停" testId="audit-toggles" />;
}

/** 手写字段:标签带 + 控件槽,与库 Field 同一词表,用来做「绕过机制」的反例。 */
function RawField({ label, slotClass = "", style, children }: { label: string; slotClass?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2" data-part="field" style={style}>
      <div className="flex h-6 min-w-0 items-center" data-part="field-label" data-label-band="fixed">
        <label className="min-w-0 truncate text-body text-ink">{label}</label>
      </div>
      <div className={`min-w-0 ${slotClass}`.trim()} data-part="field-control">
        {children}
      </div>
    </div>
  );
}

function BrokenGridLines() {
  // 两列 1fr:40rem 按 12rem 列最小宽应有 3 列,这里写死 2 列各占一半 —— 与同宽的 FormGrid 列线对不齐。
  const style = { ...LINE_VARS, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: "var(--form-gap)", width: "40rem", maxWidth: "100%" } as CSSProperties;
  return (
    <div data-part="form-grid" data-test-id="break-form-grid-lines" style={style}>
      <RawField label="开始时间"><Input type="time" defaultValue="08:00" /></RawField>
      <RawField label="结束时间"><Input type="time" defaultValue="16:30" /></RawField>
    </div>
  );
}

function BrokenRowAlign() {
  const [on, setOn] = useState(true);
  const style = { ...LINE_VARS, display: "grid", gridTemplateColumns: "repeat(auto-fill, var(--form-col))", columnGap: "var(--form-gap)" } as CSSProperties;
  // 布尔字段的控件槽没有控件高的最小高度:18px 的开关槽与 32px 输入框槽上下边都对不齐。
  return (
    <div data-form-grid data-test-id="break-field-row-align" style={style}>
      <RawField label="并发数" style={{ gridColumn: "span 2" }}><Input type="number" defaultValue="4" /></RawField>
      <RawField label="启用" slotClass="flex" style={{ gridColumn: "span 2" }}><Switch checked={on} onChange={setOn} aria-label="启用" /></RawField>
    </div>
  );
}

function BrokenToggleList() {
  const [state, setState] = useState<Record<string, boolean>>({});
  return (
    <div className="flex flex-col divide-y divide-hairline" data-test-id="break-toggle-list-wide">
      {SOURCES.map((item) => (
        <div key={item.key} className="flex items-center justify-between py-2">
          <span className="text-body text-ink">{item.label}</span>
          <Switch checked={state[item.key] ?? item.checked} onChange={(next) => setState((s) => ({ ...s, [item.key]: next }))} aria-label={item.label} />
        </div>
      ))}
    </div>
  );
}

const noop = () => undefined;

/** 单字段就地编辑:表单不加 `ui-stack`,字段 → 动作行的分组间距(--ui-gap-lg)由动作行自己留(0.51.1)。 */
function CompliantInlineEdit() {
  return (
    <div style={{ width: "20rem" }}>
      <Form onSubmit={noop} testId="alignment-inline-edit">
        <Field label="备注" labelPlacement="hidden">
          <Input defaultValue="先发一半" />
        </Field>
        <DialogFormActions submitType="submit" cancelLabel="取消" submitLabel="确定" onCancel={noop} onSubmit={noop} testId="alignment-inline-edit-actions" />
      </Form>
    </div>
  );
}

const RAW_CARD = "paper-card p-4";

/** 规则名 → 反例。 */
const BREAKS: Record<string, () => ReactNode> = {
  "form-grid-lines": () => <BrokenGridLines />,
  "field-row-align": () => <BrokenRowAlign />,
  "field-label-truncated": () => (
    <RawField label="采集任务单次运行的最长允许时间上限" style={{ width: "6.5rem" }}>
      <Input defaultValue="30" />
    </RawField>
  ),
  "field-label-unit": () => (
    <Field label="单次请求最短间隔（毫秒）">
      <Input type="number" defaultValue="800" />
    </Field>
  ),
  "field-start-control": () => (
    // 字段太窄时库会把标签回落到上方(容器查询);宿主绕过标签列宽档(6 / 8 / 10rem),手写 14rem 的标签列塞进刚够并排的 18rem 盒子:
    // 并排后控件列只剩约 3.25rem(< 控件列最小宽 6.5rem)。
    <div style={{ width: "18rem", "--easy-form-label-width": "14rem" } as CSSProperties} data-test-id="break-field-start-control">
      <Field label="请求间隔" labelPlacement="start">
        <Input type="number" defaultValue="800" />
      </Field>
    </div>
  ),
  "field-action-gap": () => (
    // 宿主在动作行上写 mt-0,盖掉库留的分组间距:输入框与「取消 / 保存」贴在一起。
    <div style={{ width: "20rem" }} data-test-id="break-field-action-gap">
      <Form onSubmit={noop}>
        <Field label="备注" labelPlacement="hidden">
          <Input defaultValue="先发一半" />
        </Field>
        <ActionRow className="mt-0">
          <Button variant="ghost">取消</Button>
          <Button variant="primary" type="submit">确定</Button>
        </ActionRow>
      </Form>
    </div>
  ),
  "block-title-gap": () => (
    // 分区紧贴上一块(没有块间距):标题离上一块 ≈ 4px,离自己的分隔线 ≥ 8px,读起来属于上面那块。
    <div style={{ width: "24rem" }} data-test-id="break-block-title-gap">
      <p className="m-0 text-body text-ink-soft">上一块内容</p>
      <Section title="结算规则" flush>
        <p className="m-0 text-body text-ink-soft">按客户分组设置账期。</p>
      </Section>
    </div>
  ),
  "toggle-list-wide": () => <BrokenToggleList />,
  "page-header-facts": () => (
    <PageHeader
      title="HT-2026-118"
      testId="break-page-header-facts"
      facts={
        <dl data-layout="inline" className="flex flex-wrap gap-x-4">
          <div className="flex gap-1.5">
            <dt className="text-caption text-ink-soft">金额</dt>
            <dd className="text-body text-ink">12,000</dd>
          </div>
        </dl>
      }
    />
  ),
  "repeatable-row-align": () => <BrokenRepeatableRow />,
  "section-title-redundant": () => (
    <FormSection title="备注" testId="break-section-title-redundant">
      <Field label="备注" span="full"><Input defaultValue="按月结算" /></Field>
    </FormSection>
  ),
  "page-save-buttons": () => (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end"><Button variant="primary">保存</Button></div>
      <div className="flex justify-end"><Button variant="primary">保存</Button></div>
    </div>
  ),
  "card-in-card": () => (
    <div className={RAW_CARD} data-part="card" data-surface="card">
      <div className={RAW_CARD} data-part="card" data-surface="card" data-test-id="break-card-in-card">内层卡片</div>
    </div>
  ),
  "card-stack-gap": () => (
    <div data-test-id="break-card-stack-gap">
      <div className={RAW_CARD} data-part="card" data-surface="card">上一张卡片</div>
      <div className={RAW_CARD} data-part="card" data-surface="card">下一张卡片,与上一张零间距</div>
    </div>
  ),
  // 页头满宽、表单栏 48rem 的旧写法(constrain="body" 不写 narrowReason)+ 一张停在半宽的卡片。
  "page-width": () => (
    <main className="easy-workspace min-w-0 bg-paper-deep p-4" data-test-id="break-page-width">
      <FormPageTemplate header={<PageHeader title="编辑应用" />} width="md" constrain="body" footer={<FormFooter sticky={false}><Button>取消</Button></FormFooter>}>
        <Card>
          <CardBody>表单栏只有 48rem。</CardBody>
        </Card>
      </FormPageTemplate>
    </main>
  ),
};

/** 合规页宽:一个工作区里的表单页,页头、卡片与提交栏同一左右边(`page-width`,≥ 1024 才量)。 */
function CompliantPageWidth() {
  return (
    <main className="easy-workspace min-w-0 bg-paper-deep p-4" data-test-id="page-width-fixture">
      <FormPageTemplate header={<PageHeader title="编辑应用" />} footer={<FormFooter sticky={false}><Button>取消</Button></FormFooter>}>
        <Card>
          <CardBody>
            <FormGrid>
              <Field label="名称" htmlFor="pw-name">
                <Input id="pw-name" />
              </Field>
            </FormGrid>
          </CardBody>
        </Card>
      </FormPageTemplate>
    </main>
  );
}

function CompliantSections() {
  return (
    <div style={{ width: "24rem", maxWidth: "100%" }}>
      <Section title="结算规则">
        <p className="m-0 text-body text-ink-soft">按客户分组设置账期。</p>
      </Section>
      <Section title="对账日" flush>
        <p className="m-0 text-body text-ink-soft">每月固定日对账。</p>
      </Section>
    </div>
  );
}

export default function AlignmentAuditsPage() {
  const broken = useGalleryParam("break");
  const renderBreak = broken ? BREAKS[broken] : undefined;
  return (
    <>
      <Demo title="列线网格" description="字段宽度取档位(xs / sm / md / lg / full),左缘落在同一套列线上;单位放 hint / 后缀,不写进标签。">
        <CompliantForm />
      </Demo>
      <Demo title="明细行" description="RepeatableRows 列标签在首行、必填星号在标签前;行内控件顶边齐,提示只撑高本列。">
        <CompliantLines />
      </Demo>
      <Demo title="即时开关" description="即时生效的开关用 ToggleGrid:固定列宽、按宽度自动 2–4 栏,窄屏单栏。">
        <CompliantToggles />
      </Demo>
      <Demo title="单字段就地编辑" description="字段正下方的「取消 / 确定」用 DialogFormActions:分组间距(比字段行距大一档)由动作行自己留,表单不必加 ui-stack。">
        <CompliantInlineEdit />
      </Demo>
      <Demo title="分区标题带" description="标题离自己的分隔线比离上一块更近:标题带的线上距随行距(--ui-card-header-pb),块间距由 Section 自己留。">
        <CompliantSections />
      </Demo>
      <Demo title="页宽" description="页面占满工作区:页头、卡片与吸底提交栏同一左右边;可读宽度归表单栅格(巡检 page-width,桌面 ≥ 1024)。">
        <CompliantPageWidth />
      </Demo>
      {renderBreak ? (
        <Demo title={`反例:${broken}`} description="绕过机制的手写版式,几何巡检必须报出该规则。" testId="alignment-audits-break">
          {renderBreak()}
        </Demo>
      ) : null}
    </>
  );
}
