"use client";

import type { ReactNode } from "react";
import { CaptionLink, DescriptionList, type DescriptionItem, type DescriptionSection } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* DescriptionList 陈列页:详情页基本信息、页头事实行、合计、名值对、规格表、分节、390 手机宽。 */

const BASIC: DescriptionItem[] = [
  { key: "owner", label: "负责人", value: "王小明" },
  { key: "region", label: "区域", value: "华东" },
  { key: "contact", label: "联系人", value: "alice" },
  { key: "phone", label: "电话", value: null },
  { key: "address", label: "地址", value: "上海市示例路 100 号", span: 2 },
];

const FACTS: DescriptionItem[] = [
  { key: "customer", label: "客户", value: "示例科技" },
  { key: "amount", label: "金额", value: <span className="tabular-nums">¥350,000.00</span> },
  { key: "signed", label: "签订日期", value: "2026-10-12", hideOnPhone: true },
  { key: "owner", label: "负责人", value: "张三", hideOnPhone: true },
];

const TOTALS: DescriptionItem[] = [
  { key: "count", label: "订单数", value: "128", emphasize: true },
  { key: "amount", label: "合计金额", value: "¥1,286,400.00", emphasize: true },
  { key: "pending", label: "待回款", value: "¥82,000.00", emphasize: true },
];

const PAIRS: DescriptionItem[] = [
  { key: "no", label: "单号", value: <span className="tabular-nums">SO-2026-000128</span> },
  { key: "applicant", label: "申请人", value: "王小明" },
  { key: "reason", label: "申请原因", value: "季度备货，补足华东仓安全库存，预计两周内到货。" },
  { key: "approvedBy", label: "最终审批人(财务)", value: "张三" },
];

const SPEC: DescriptionItem[] = [
  { key: "model", label: "型号", value: "EX-200" },
  { key: "size", label: "外形尺寸", value: "420 × 300 × 120 mm" },
  { key: "weight", label: "重量", value: "6.5 kg" },
  { key: "power", label: "额定功率", value: "350 W" },
  { key: "warranty", label: "质保", value: "3 年" },
];

const SECTIONS: DescriptionSection[] = [
  { key: "base", title: "基本信息", items: BASIC.slice(0, 4) },
  { key: "spec", title: "规格参数", items: SPEC.slice(0, 3) },
];

/** 390 宽手机舞台:工作区容器,ws-* 变体按 390 计算(视口断点 hideOnPhone 不受舞台影响)。 */
function PhoneStage({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <div className="easy-workspace w-full max-w-[390px] rounded-lg border border-hairline p-3" data-test-id={testId}>
      {children}
    </div>
  );
}

export default function DescriptionListPage() {
  return (
    <div data-gallery-page="description-list" className="flex flex-col gap-8">
      <Demo title="横排详情(缺省)" description="Ant Descriptions 式:名左值右,名列 8rem;清单窄于 18rem 时名上值下。宽了两列;地址跨整行;空值「—」。">
        <DescriptionList items={BASIC} testId="description-list-horizontal" />
      </Demo>
      <Demo title="两列网格" description="layout=grid:名上值下,留给卡片 KPI / 营销块。">
        <DescriptionList items={BASIC} layout="grid" testId="description-list-grid" />
      </Demo>
      <Demo title="单列" description="侧栏、抽屉里的窄详情。">
        <DescriptionList items={BASIC} layout="stack" />
      </Demo>
      <Demo title="横向紧凑" description="页头 facts:名值同一基线,放不下换行;签订日期、负责人手机上隐藏(hideOnPhone)。">
        <DescriptionList items={FACTS} layout="inline" size="sm" testId="description-list-inline" />
      </Demo>
      <Demo title="合计" description="关键数加大加粗、等宽数字。">
        <DescriptionList items={TOTALS} layout="inline" />
      </Demo>
      <Demo title="次要链接" description="卡片里的「查看审批」用 CaptionLink(caption),不超过旁边的值。">
        <DescriptionList items={[{ key: "approval", label: "审批", value: <CaptionLink href="#/description-list">查看审批</CaptionLink> }]} testId="description-list-caption-link" />
      </Demo>
      <Demo title="行间分隔线" description="divided:plain 清单行与行之间画发丝线(多列时每一行、跨列项同理),首行之上、末行之下不画;bordered / inline / pairs 忽略。">
        <StateGrid columns={2}>
          <Variant label="horizontal + divided">
            <DescriptionList items={BASIC} divided testId="description-list-divided" />
          </Variant>
          <Variant label="stack + divided + size=sm">
            <DescriptionList items={BASIC} layout="stack" size="sm" divided testId="description-list-divided-sm" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="名值对" description="layout=pairs:名列按最长标签自适应(上限 10rem,超出折行),值占满余宽;surface=inset 嵌进浅底面板。">
        <StateGrid columns={2}>
          <Variant label="pairs">
            <DescriptionList items={PAIRS} layout="pairs" testId="description-list-pairs" />
          </Variant>
          <Variant label="pairs + inset">
            <DescriptionList items={PAIRS} layout="pairs" surface="inset" size="sm" testId="description-list-inset" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="规格表" description="variant=bordered:带边框网格、名格浅底;落单的最后一格补满一行;窄于 sm 名上值下。">
        <DescriptionList items={SPEC} variant="bordered" title="规格参数" testId="description-list-bordered" />
      </Demo>
      <Demo title="分节" description="sections:每节一个标题 + 一张清单。">
        <DescriptionList sections={SECTIONS} testId="description-list-sections" />
      </Demo>
      <Demo title="标题层级" description="headingLevel 按页面大纲选(缺省 h3;放在 h3 卡片标题下用 4);title={false} 不出标题。">
        <StateGrid columns={2}>
          <Variant label="headingLevel=4">
            <DescriptionList items={BASIC.slice(0, 2)} title="联系方式" headingLevel={4} testId="description-list-heading-level" />
          </Variant>
          <Variant label="title={false}">
            <DescriptionList items={BASIC.slice(0, 2)} title={false} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="手机宽(390)" description="缺省横排在 390 仍是名左值右单列(清单窄于 18rem 才上下堆);pairs 仍左右排;规格表每格名在上、值在下。">
        <StateGrid columns={3}>
          <Variant label="horizontal">
            <PhoneStage testId="description-list-phone-horizontal">
              <DescriptionList items={BASIC} />
            </PhoneStage>
          </Variant>
          <Variant label="grid">
            <PhoneStage testId="description-list-phone-grid">
              <DescriptionList items={BASIC} layout="grid" />
            </PhoneStage>
          </Variant>
          <Variant label="pairs">
            <PhoneStage testId="description-list-phone-pairs">
              <DescriptionList items={PAIRS} layout="pairs" />
            </PhoneStage>
          </Variant>
          <Variant label="bordered">
            <PhoneStage testId="description-list-phone-bordered">
              <DescriptionList items={SPEC} variant="bordered" />
            </PhoneStage>
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
