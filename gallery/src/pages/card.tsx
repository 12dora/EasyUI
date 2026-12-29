import { Badge, Button, CaptionLink, Card, CardAction, CardBody, CardFooter, CardGrid, CardHeader, CardInset, CardTitleLink, DescriptionList, Section, SourceLine, StatCard, TabList, TabPanel, type CardSize } from "@easy-enterprise/ui";
import { useState, type ReactNode } from "react";

import { Demo, StateGrid, useGalleryParam, Variant } from "../demo";
import { HeaderDemo } from "./card-header-demo";

/*
 * Card 家族陈列页。`#/card?break=footer` 把「卡片行」换成手写页脚(没有 mt-auto)——
 * 几何回归的反例:对齐巡检必须在这一行报出 card-row-footer。
 */

const SIZES: readonly { value: CardSize; label: string }[] = [
  { value: "sm", label: "小号" },
  { value: "md", label: "中号" },
  { value: "lg", label: "大号" },
];

const ROW: ReadonlyArray<{ key: string; title: string; count: number; lines: readonly string[] }> = [
  { key: "pending", title: "待审批", count: 3, lines: ["差旅报销 · 王小明"] },
  { key: "contracts", title: "本周合同", count: 12, lines: ["新签 8 份", "续签 3 份", "变更 1 份"] },
  { key: "visits", title: "拜访计划", count: 5, lines: ["周二 华东客户", "周四 回访两家"] },
];

function DocIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M4 1.75h5.5L12 4.25v10H4z" />
      <path d="M6 7.5h4M6 10h4" />
    </svg>
  );
}

/** 反例页脚:与 CardFooter 同样的类名,唯独缺 mt-auto,所以不贴底。 */
function BrokenFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-8 shrink-0 items-center justify-end gap-2 pt-3" data-part="card-footer">
      {children}
    </div>
  );
}

function RowCard({ item, broken }: { item: (typeof ROW)[number]; broken: boolean }) {
  const Footer = broken ? BrokenFooter : CardFooter;
  return (
    <Card testId={`card-row-${item.key}`}>
      <CardHeader icon={<DocIcon />} title={item.title} count={item.count} />
      <ul className="flex flex-col gap-1 text-body text-ink-soft">
        {item.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <Footer>
        <Button variant="ghost" size="xs">
          查看全部
        </Button>
      </Footer>
    </Card>
  );
}

function CardRowDemo() {
  const broken = useGalleryParam("break") === "footer";
  return (
    <Demo
      title="卡片行"
      description={broken ? "反例：页脚未贴底，同行不齐。" : "同一行卡片等高，标题带与页脚各自对齐。"}
      testId="card-row"
    >
      <CardGrid columns={3}>
        {ROW.map((item) => (
          <RowCard key={item.key} item={item} broken={broken} />
        ))}
      </CardGrid>
    </Demo>
  );
}

function SizeDemo() {
  return (
    <Demo title="尺寸">
      <StateGrid columns={3}>
        {SIZES.map(({ value, label }) => (
          <Variant key={value} label={label}>
            <Card size={value}>
              <CardHeader title="回款进度" meta="数据截至 10:30" />
              <CardBody>
                <p className="text-body text-ink-soft">本月已回款 68%。</p>
              </CardBody>
              <CardFooter>
                <Button variant="ghost" size="xs">
                  详情
                </Button>
              </CardFooter>
            </Card>
          </Variant>
        ))}
      </StateGrid>
    </Demo>
  );
}

function VariantDemo() {
  return (
    <Demo title="变体">
      <StateGrid columns={3}>
        <Variant label="待处理强调">
          <Card tone="attention">
            <CardHeader title="逾期应收" count={4} />
            <CardBody>
              <p className="text-body text-ink-soft">4 笔超过 30 天。</p>
            </CardBody>
          </Card>
        </Variant>
        <Variant label="悬停上浮">
          <Card interactive>
            <CardHeader title="客户档案" actions={[{ key: "open", label: "打开" }]} />
            <CardBody>
              <p className="text-body text-ink-soft">共 1,284 家。</p>
            </CardBody>
          </Card>
        </Variant>
        <Variant label="贴边无内边距">
          <Card flush>
            <CardHeader title="最近更新" />
            <CardBody flush>
              <ul className="divide-y divide-hairline text-body text-ink-soft">
                <li className="px-4 py-2">合同 HT-2026-118</li>
                <li className="px-4 py-2">报价 BJ-2026-042</li>
              </ul>
            </CardBody>
          </Card>
        </Variant>
        <Variant label="多段正文">
          <div className="grid min-w-0">
            <Card testId="card-multiple-bodies">
              <CardBody><p>采购申请</p></CardBody>
              <CardBody>
                <p>提交前请核对物料、规格及数量，确认期望到货时间与交付地点。</p>
                <p>需要补充说明时，请在备注中填写。</p>
              </CardBody>
            </Card>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const INSET_TABS = [
  { key: "category", label: "业务分类" },
  { key: "port", label: "港口" },
];

/**
 * 贴边卡片里的页签:`TabList inset` / `TabPanel inset` 按卡片尺寸补回内边距(不手写 px-*),
 * 面板里的 Section 不再缩进第二次;页签条旁还有筛选时整行用 `CardInset`。
 */
function InsetDemo() {
  const [kind, setKind] = useState("category");
  return (
    <Demo title="贴边卡片页签">
      <StateGrid columns={2}>
        <Variant label="页签与内容缩进">
          <Card size="sm" flush testId="card-inset-tabs">
            <TabList idBase="gallery-inset" aria-label="字典类型" tabs={INSET_TABS} activeKey={kind} onSelect={setKind} inset testId="card-inset-strip" />
            <TabPanel idBase="gallery-inset" activeKey={kind} inset="xy" testId="card-inset-panel">
              <Section title={kind === "category" ? "业务分类" : "港口"} flush>
                <p className="text-body text-ink-soft">{kind === "category" ? "产品甲 · 通用辅料" : "上海港 · 宁波港"}</p>
              </Section>
            </TabPanel>
          </Card>
        </Variant>
        <Variant label="页签与筛选同行">
          <Card size="sm" flush>
            <CardInset className="flex items-center justify-between gap-3" testId="card-inset-row">
              <div className="min-w-0 flex-1">
                <TabList idBase="gallery-inset-row" aria-label="状态" tabs={[{ key: "open", label: "待处理" }, { key: "done", label: "已完成" }]} activeKey="open" onSelect={() => undefined} />
              </div>
              <Button variant="outline" size="sm">筛选</Button>
            </CardInset>
            <TabPanel idBase="gallery-inset-row" activeKey="open" inset="x">
              <p className="text-body text-ink-soft">3 条待处理。</p>
            </TabPanel>
          </Card>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/** 整卡可点:标题是拉伸链接 / 按钮,标题带操作、页脚内容、CardAction 在拉伸层之上,各自独立可点。 */
function ClickableDemo() {
  const opened = useGalleryParam("opened");
  const [started, setStarted] = useState(0);
  return (
    <Demo
      title="整卡可点"
      description={opened ? `已打开：${opened}` : "点空白处打开详情，内部操作独立响应。"}
      testId="card-clickable"
    >
      <CardGrid columns={2}>
        <Card href="#/card?opened=报销规则" interactive testId="card-clickable-rule">
          <CardHeader title="差旅报销规则" titleAs="h3" actions={[{ key: "copy", label: "复制" }]} />
          <CardBody>
            <p className="text-body text-ink-soft">适用于全部部门,超标需二级审批。</p>
          </CardBody>
          <CardFooter align="between">
            <span className="text-caption text-ink-faint">v3 · 已启用</span>
            <a href="#/card?opened=版本历史" className="text-caption text-action-ink hover:underline">
              版本历史
            </a>
          </CardFooter>
        </Card>
        <Card onClick={() => setStarted((n) => n + 1)} testId="card-clickable-course">
          <p className="m-0 text-caption text-ink-faint">必修 · 45 分钟</p>
          <h3 className="m-0 text-card-title font-semibold text-ink">
            <CardTitleLink truncate={false}>信息安全基础</CardTitleLink>
          </h3>
          <CardBody>
            <p className="text-body text-ink-soft">
              涵盖账号安全、数据分级与钓鱼邮件识别。
              <CardAction as="span">
                <a href="#/card?opened=大纲" className="ml-1 text-action-ink hover:underline">
                  查看大纲
                </a>
              </CardAction>
            </p>
          </CardBody>
          <CardFooter>
            <span className="text-caption text-ink-faint">已打开 {started} 次</span>
          </CardFooter>
        </Card>
      </CardGrid>
    </Demo>
  );
}

/** 对照:没有内部操作的指标卡用 StatCard href(整块包成链接),不用 Card href。 */
function WholeLinkDemo() {
  return (
    <Demo title="整块指标链接">
      <StateGrid columns={3}>
        <Variant label="整卡链接">
          <StatCard label="待审批" value={3} unit="条" href="#/card?opened=待审批" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function StateDemo() {
  const lines = Array.from({ length: 12 }, (_, index) => `操作记录 ${index + 1}`);
  return (
    <Demo title="状态">
      <StateGrid columns={3}>
        <Variant label="暂无数据">
          <Card>
            <CardHeader title="待办" count={0} empty="暂无待办" />
          </Card>
        </Variant>
        <Variant label="长文本">
          <Card>
            <CardHeader
              title="华东区域重点客户季度经营分析与回款风险跟踪汇总"
              meta="数据截至 2026-10-17 10:30"
              actions={[{ key: "export", label: "导出" }]}
            />
            <CardBody>
              <p className="break-words text-body text-ink-soft">
                本季度华东区整体回款进度良好，两家重点客户账期临近，需提前跟进。
              </p>
            </CardBody>
          </Card>
        </Variant>
        <Variant label="正文滚动">
          <div className="h-56">
            <Card>
              <CardHeader title="操作日志" />
              <CardBody scroll>
                <ul className="flex flex-col gap-1 text-body text-ink-soft">
                  {lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/**
 * 详情卡:贴边卡片里 Section 正文缺省缩进;表格 `bodyFlush` 出血;空卡一行;标题动作同一规格、超出进「⋯」。
 */
function DetailCardDemo() {
  return (
    <Demo title="详情卡" testId="card-detail">
      <StateGrid columns={2}>
        <Variant label="正文缩进">
          <Card flush testId="card-detail-inset">
            <Section title="概要" flush>
              <DescriptionList layout="inline" size="sm" items={[{ key: "code", label: "内部型号", value: "M-10" }, { key: "kind", label: "类别", value: "标准组件" }]} />
            </Section>
          </Card>
        </Variant>
        <Variant label="表格贴边">
          <Card flush testId="card-detail-bleed">
            <Section title="版本" bodyFlush flush>
              <table className="w-full text-body">
                <thead>
                  <tr className="border-b border-hairline text-left text-caption text-ink-soft">
                    <th className="px-[var(--ui-card-pad,16px)] py-2 font-medium">版本</th>
                    <th className="px-[var(--ui-card-pad,16px)] py-2 font-medium">启用日期</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-[var(--ui-card-pad,16px)] py-2">M-10 当前版本</td>
                    <td className="px-[var(--ui-card-pad,16px)] py-2">2026-01-15</td>
                  </tr>
                </tbody>
              </table>
            </Section>
          </Card>
        </Variant>
        <Variant label="空状态与溢出菜单">
          <Card testId="card-detail-empty">
            <CardHeader
              title="账期与额度"
              empty="暂无账期"
              actions={[
                { key: "adjust", label: "调整额度" },
                { key: "temp", label: "申请临时额度" },
                { key: "more", label: "申请说明" },
              ]}
            />
          </Card>
        </Variant>
        <Variant label="窄卡长动作">
          <div className="w-[320px]">
            <Card testId="card-detail-narrow">
              <CardHeader title="账期与额度" actions={[{ key: "temp", label: "申请临时额度" }, { key: "adjust", label: "调整额度" }]} />
            </Card>
          </div>
        </Variant>
        <Variant label="次要链接">
          <Card>
            <CardHeader title="审批记录" />
            <CardBody>
              <p className="text-body text-ink-soft">财务已同意。</p>
              <CaptionLink href="#/card">查看审批</CaptionLink>
            </CardBody>
          </Card>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function SourceLineDemo() {
  return (
    <Demo title="口径来源行">
      <StateGrid columns={2}>
        <Variant label="完整口径行">
          <Card>
            <CardHeader title="翻译正确率" />
            <CardBody>
              <p className="text-body text-ink-soft">三个候选模型的盲审结果。</p>
            </CardBody>
            <CardFooter>
              <SourceLine basis="盲审" sample={200} asOf="2026-11-05" source="评测平台" href="#/card?basis" testId="card-source-line" />
            </CardFooter>
          </Card>
        </Variant>
        <Variant label="窄卡自动换行">
          <div className="max-w-60">
            <Card>
              <CardBody>
                <p className="text-body text-ink-soft">本月实收 128.6 万元，较上月增长 8.4%。</p>
              </CardBody>
              <CardFooter>
                <SourceLine basis="按到账日期统计,不含退款与坏账冲回" asOf="2026-11-05" source="财务系统月度汇总" />
              </CardFooter>
            </Card>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function StatusAndCollapsibleDemo() {
  const [controlledOpen, setControlledOpen] = useState(false);
  return (
    <Demo
      title="状态与可折叠"
      description="点击标题栏展开或收起，右侧状态与按钮独立。"
      testId="card-collapsible-demo"
    >
      <div className="flex flex-col gap-4">
        <Card collapsible defaultOpen={false} testId="card-approval-applied">
          <CardHeader
            title="审批记录"
            status={<span className="text-caption text-ink-soft">已生效</span>}
            actions={[{ key: "view", label: "查看", variant: "outline", href: "#/card" }]}
          />
          <CardBody>
            <p className="m-0 text-body text-ink-soft">销售经理已同意 · 财务复核已通过 · 2026-10-16 14:20 生效。</p>
          </CardBody>
        </Card>
        <Card collapsible open={controlledOpen} onOpenChange={setControlledOpen} testId="card-approval-pending">
          <CardHeader
            title="出库审批记录"
            status={<Badge tone="warning">审批中</Badge>}
            actions={[
              { key: "view", label: "查看", variant: "outline", onSelect: () => undefined },
              { key: "remind", label: "催办", onSelect: () => undefined },
            ]}
          />
          <CardBody>
            <p className="m-0 text-body text-ink-soft">当前环节：仓库主管复核中。</p>
          </CardBody>
        </Card>
      </div>
    </Demo>
  );
}

export default function CardPage() {
  return (
    <>
      <CardRowDemo />
      <HeaderDemo />
      <StatusAndCollapsibleDemo />
      <SizeDemo />
      <VariantDemo />
      <InsetDemo />
      <DetailCardDemo />
      <ClickableDemo />
      <WholeLinkDemo />
      <StateDemo />
      <SourceLineDemo />
    </>
  );
}
