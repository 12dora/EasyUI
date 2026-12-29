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
      <Demo title="横排详情">
        <DescriptionList items={BASIC} testId="description-list-horizontal" />
      </Demo>
      <Demo title="两列网格">
        <DescriptionList items={BASIC} layout="grid" testId="description-list-grid" />
      </Demo>
      <Demo title="单列堆叠">
        <DescriptionList items={BASIC} layout="stack" />
      </Demo>
      <Demo title="横向紧凑" description="名值同行排列，次要项可在手机端隐藏。">
        <DescriptionList items={FACTS} layout="inline" size="sm" testId="description-list-inline" />
      </Demo>
      <Demo title="关键合计">
        <DescriptionList items={TOTALS} layout="inline" />
      </Demo>
      <Demo title="次要链接">
        <DescriptionList items={[{ key: "approval", label: "审批", value: <CaptionLink href="#/description-list">查看审批</CaptionLink> }]} testId="description-list-caption-link" />
      </Demo>
      <Demo title="行间分隔线">
        <StateGrid columns={2}>
          <Variant label="横排">
            <DescriptionList items={BASIC} divided testId="description-list-divided" />
          </Variant>
          <Variant label="单列小号">
            <DescriptionList items={BASIC} layout="stack" size="sm" divided testId="description-list-divided-sm" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="名值对" description="标签自适应宽度，支持浅底内嵌面板。">
        <StateGrid columns={2}>
          <Variant label="默认">
            <DescriptionList items={PAIRS} layout="pairs" testId="description-list-pairs" />
          </Variant>
          <Variant label="浅底内嵌">
            <DescriptionList items={PAIRS} layout="pairs" surface="inset" size="sm" testId="description-list-inset" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="规格表">
        <DescriptionList items={SPEC} variant="bordered" title="规格参数" testId="description-list-bordered" />
      </Demo>
      <Demo title="分节展示">
        <DescriptionList sections={SECTIONS} testId="description-list-sections" />
      </Demo>
      <Demo title="标题层级">
        <StateGrid columns={2}>
          <Variant label="四级标题">
            <DescriptionList items={BASIC.slice(0, 2)} title="联系方式" headingLevel={4} testId="description-list-heading-level" />
          </Variant>
          <Variant label="无标题">
            <DescriptionList items={BASIC.slice(0, 2)} title={false} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="手机宽度">
        <StateGrid columns={3}>
          <Variant label="横排">
            <PhoneStage testId="description-list-phone-horizontal">
              <DescriptionList items={BASIC} />
            </PhoneStage>
          </Variant>
          <Variant label="网格">
            <PhoneStage testId="description-list-phone-grid">
              <DescriptionList items={BASIC} layout="grid" />
            </PhoneStage>
          </Variant>
          <Variant label="名值对">
            <PhoneStage testId="description-list-phone-pairs">
              <DescriptionList items={PAIRS} layout="pairs" />
            </PhoneStage>
          </Variant>
          <Variant label="规格表">
            <PhoneStage testId="description-list-phone-bordered">
              <DescriptionList items={SPEC} variant="bordered" />
            </PhoneStage>
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
