import { AnimatedNumber, Button, Card, CardBody, CardGrid, CardHeader, Delta, FactGrid, formatMoney, Money, Quantity, Sparkline, StatCard, StatGrid, type FactGridItem, type SparklineTone } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 指标卡家族:StatGrid 一行(几何测试据此量对齐)、数据范围说明(标题行右侧)与页脚带、色调、状态、Delta / Sparkline / AnimatedNumber;卡片里的事实网格 FactGrid。 */

const TREND = [12, 18, 15, 22, 26, 24, 31];
const money = (n: number) => formatMoney(n, { currency: "CNY", decimals: 0 });

function GridDemo() {
  return (
    <Demo title="指标行" description="同一行卡片等高,数值基线对齐。" testId="stat-row">
      <StatGrid columns={4} testId="stat-grid">
        <StatCard label="本月回款" value={1286000} format={money} delta={<Delta value={0.052} caption="较上月" />} trend={TREND} testId="stat-row-1" />
        <StatCard label="新签合同" value={18} unit="份" delta={<Delta value={-0.08} caption="较上月" />} testId="stat-row-2" />
        <StatCard label="逾期应收" value={4} unit="笔" tone="attention" hint="超过 30 天" testId="stat-row-3" />
        <StatCard label="退货率" value="1.2%" delta={<Delta value={-0.003} invert caption="较上月" />} tone="positive" testId="stat-row-4" />
      </StatGrid>
    </Demo>
  );
}

/** 数据范围说明在标题行右侧;页脚带只装涨跌 / 对比文字 / 趋势。同一组里有一张卡带页脚,其余卡留同高空带;整组都没有就不留。 */
function FooterDemo() {
  return (
    <Demo title="数据范围与页脚带" description="数据范围 / 期间说明在标题行右侧(放不下先省略说明);对比文字写 footnote,跟在涨跌后面。同一组卡等高。" testId="stat-footer">
      <div className="ui-stack-lg">
        <StatGrid columns={4} stagger={false} testId="stat-footer-mixed">
          <StatCard label="合同超发" value={3} unit="条" tone="attention" hint="近 30 天" testId="stat-footer-1" />
          <StatCard label="本月发货" value={2386000} format={money} footnote="本年 ¥1.2亿 · 同比 +10.0%" testId="stat-footer-2" />
          <StatCard label="本季预估提成" value={126800} format={money} delta={<Delta value={0.05} caption="较上季同期" />} hint="2026年第3季度" testId="stat-footer-3" />
          <StatCard label="待录入单据" value={4} unit="条" testId="stat-footer-4" />
        </StatGrid>
        <StatGrid columns={4} stagger={false} testId="stat-footer-none">
          <StatCard label="周报条数" value={5} unit="条" hint="本周" testId="stat-footer-5" />
          <StatCard label="坏账候选" value={8} unit="条" hint="8 条" testId="stat-footer-6" />
          <StatCard label="客户数" value={128} unit="家" testId="stat-footer-7" />
          <StatCard label="在途发货" value={12} unit="单" hint="近 7 天" testId="stat-footer-8" />
        </StatGrid>
      </div>
    </Demo>
  );
}

const SEGMENT_FACTS: readonly FactGridItem[] = [
  { key: "shipped", label: "本月发货", value: "¥1,286,000", span: "full", emphasize: true },
  { key: "invoiced", label: "开票", value: "¥1,120,000" },
  { key: "received", label: "回款", value: "¥986,000" },
  { key: "receivable", label: "应收", value: "¥2,310,000" },
  { key: "overdue", label: "逾期", value: null },
];

/** 事实网格:小卡里的「名上值下」事实,行缝 / 列缝取描述列表那组密度变量(比卡片列缝紧)。 */
function FactGridDemo() {
  return (
    <Demo title="事实网格" description="卡片里的小事实用 FactGrid(固定多列,行缝随「行距」);不要用 StatGrid 排卡片里的事实。" testId="fact-grid-demo">
      <CardGrid columns={3}>
        <Card size="sm">
          <CardHeader title="产品线 A" />
          <CardBody>
            <FactGrid items={SEGMENT_FACTS} testId="fact-grid-2" />
          </CardBody>
        </Card>
        <Card size="sm">
          <CardHeader title="产品线 B" />
          <CardBody>
            <FactGrid items={SEGMENT_FACTS} testId="fact-grid-2b" />
          </CardBody>
        </Card>
        <Card size="sm">
          <CardHeader title="贸易" />
          <CardBody>
            <FactGrid items={SEGMENT_FACTS.filter((item) => item.span !== "full")} columns={4} testId="fact-grid-4" />
          </CardBody>
        </Card>
      </CardGrid>
    </Demo>
  );
}

function StateDemo() {
  return (
    <Demo title="状态">
      <StateGrid columns={3}>
        <Variant label="加载中">
          <StatCard label="本月回款" value={0} loading />
        </Variant>
        <Variant label="可点击">
          <StatCard label="待审批" value={3} unit="项" onClick={() => undefined} aria-label="查看待审批" />
        </Variant>
        <Variant label="超长文字">
          <StatCard label="华东区域重点客户季度累计回款金额" value={98765432} format={money} hint="数据截至 2026-10-17 10:30" />
        </Variant>
        <Variant label="文本值">
          <StatCard label="所属部门" value="华东区重点客户与渠道运营部" valueVariant="text" testId="stat-text-value" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/** 加载骨架与数值同高(32px):同一行一张在加载、一张已到数,数值线仍对齐。 */
function LoadingParityDemo() {
  return (
    <Demo title="加载前后同高" description="骨架高度 = 数值行高 32px;标签超长单行省略,悬停看全文。" testId="stat-loading-parity">
      <StatGrid columns={2} stagger={false}>
        <StatCard label="本月回款" value={0} loading testId="stat-loading" />
        <StatCard label="华东区域重点客户季度累计回款金额(含预收)" value={1286000} format={money} testId="stat-loaded" />
      </StatGrid>
    </Demo>
  );
}

/** 进度行:数值与页脚之间的整宽 4px 轨道;同一行没有进度的卡,数值与页脚仍对齐。 */
function ProgressDemo() {
  return (
    <Demo title="进度" description="对象写法渲染 4px 轨道，百分比写在 footnote 里；不给进度的卡不占位。" testId="stat-progress">
      <StatGrid columns={3} stagger={false}>
        <StatCard label="已修学分" value={36} unit="分" footnote="完成 60%" progress={{ value: 60, "aria-label": "学分完成率" }} testId="stat-progress-1" />
        <StatCard label="学习时长" value={42} unit="小时" footnote="目标 70 小时" testId="stat-progress-2" />
        <StatCard label="必修课" value={8} unit="门" delta={<Delta value={0.12} caption="较上月" />} testId="stat-progress-3" />
      </StatGrid>
    </Demo>
  );
}

const TONES: readonly SparklineTone[] = ["neutral", "success", "danger", "accent"];

function PartsDemo() {
  const [value, setValue] = useState(1286000);
  return (
    <Demo title="组成件">
      <StateGrid columns={3}>
        <Variant label="Delta">
          <div className="flex flex-col gap-2">
            <Delta value={0.052} labels={{ up: "上升" }} caption="较上月" />
            <Delta value={-0.031} labels={{ down: "下降" }} caption="较上月" />
            <Delta value={0} caption="较上月" />
            <Delta value={0.12} invert caption="较上月" />
          </div>
        </Variant>
        <Variant label="Sparkline">
          <div className="flex flex-col gap-2">
            {TONES.map((tone) => (
              <Sparkline key={tone} values={TREND} tone={tone} area={tone === "accent"} aria-label={`近 7 日趋势 ${tone}`} />
            ))}
          </div>
        </Variant>
        <Variant label="Sparkline 缺口 / 孤点 / 空 / 范围">
          <div className="flex flex-col gap-2 text-caption text-ink-faint">
            {/* null 是缺口:横坐标保留,前后都缺的孤立点画成圆点。 */}
            <Sparkline values={[5, 8, null, 9, 12, null, 7, null]} aria-label="含缺失数据" testId="spark-gaps" />
            <Sparkline values={[null, null, 6, null]} aria-label="只有一期数据" testId="spark-single" />
            <Sparkline values={[null, null]} empty="暂无趋势" testId="spark-empty" />
            {/* domain 固定 0–100:完成率 40–60% 落在中段,而不是撑满整个高度。 */}
            <Sparkline values={[40, 48, 52, 60]} domain={[0, 100]} tone="accent" aria-label="完成率" testId="spark-domain" />
          </div>
        </Variant>
        <Variant label="AnimatedNumber">
          <div className="flex flex-col gap-2">
            {/* 默认只在首次出现时滚,刷新直接显示新值;animateUpdates 每次变化都滚。 */}
            <AnimatedNumber value={value} format={money} className="text-stat text-ink" />
            <AnimatedNumber value={value} format={money} animateUpdates className="text-stat text-ink" testId="stat-animate-updates" />
            <div>
              <Button size="xs" variant="ghost" onClick={() => setValue((n) => n + 52000)}>
                刷新
              </Button>
            </div>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/** 大额指标卡:value 放 primary="readable" readable="title",标题行右侧 hint 放精确值,不撑高 StatCard。 */
function ReadableValueDemo() {
  return (
    <Demo title="主单位换算数值" description="value 放 Money / Quantity(primary=readable, readable=title 保留悬停),精确值放标题行右侧 hint,等宽数字不撑高卡片。" testId="stat-readable">
      <StatGrid columns={4} stagger={false}>
        <StatCard label="累计营收" hint="123,456,789.50" value={<Money value={123456789.5} currency="CNY" primary="readable" readable="title" />} delta={<Delta value={0.082} caption="较去年同期" />} testId="stat-readable-1" />
        <StatCard label="净现金流" hint={<Money value={-12500000} />} value={<Money value={-12500000} currency="CNY" primary="readable" readable="title" />} delta={<Delta value={-0.052} caption="较上月" />} testId="stat-readable-2" />
        <StatCard label="累计发货" hint="1,250,000.50 kg" value={<Quantity value={1250000.5} unit="kg" weight="kg" decimals={2} primary="readable" readable="title" />} testId="stat-readable-3" />
        <StatCard label="合同数" value={128} unit="份" testId="stat-readable-4" />
      </StatGrid>
    </Demo>
  );
}

export default function StatPage() {
  return (
    <div data-gallery-page="stat" className="flex flex-col gap-8">
      <GridDemo />
      <ReadableValueDemo />
      <FooterDemo />
      <FactGridDemo />
      <StateDemo />
      <LoadingParityDemo />
      <ProgressDemo />
      <PartsDemo />
    </div>
  );
}
