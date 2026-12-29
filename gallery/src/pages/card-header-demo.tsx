import { BlockHeader, Button, Card, CardBody, CardHeader, FilterToggleChip, SearchInput, Section, SegmentedToggle } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

const LONG_TITLE = "华东区域重点客户季度经营分析与回款风险跟踪汇总清单";
const LONG_ACTIONS = [
  { key: "check", label: "核对" },
  { key: "export", label: "导出" },
];

function RefreshIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.7" />
      <path d="M13.5 2.75v2.75h-2.75" />
    </svg>
  );
}

/**
 * 一套标题带:CardHeader / Section / FormSection 共用 BlockHeader —— 16px semibold 标题,说明在发丝线之上,操作靠右。
 * 小卡(sm)标题 14px、不画线。卡片里不要再放卡片:分组用 Section(或 BlockHeader + 分隔线),并列用 CardGrid。
 */
export function HeaderDemo() {
  const [currency, setCurrency] = useState("cny");
  const [phase, setPhase] = useState<string | null>("unbilled");
  const togglePhase = (next: string) => setPhase(phase === next ? null : next);
  return (
    <Demo title="标题带(统一规格)" description="Card 标题带 = Section 标题带 = FormSection 标题带:标题 16px semibold,说明在线上方,filters 放左侧(紧跟标题 / 计数之后),toolbar / actions 放右侧(搜索、切换、动作);发丝线按 blockHeaderHasDivider 唯一规则判定。" testId="card-header-spec">
      <StateGrid columns={2}>
        <Variant label="Card:filters 在左(筛选芯片)+ toolbar / actions 在右">
          <div data-test-id="card-header-filters-frame" className="min-w-0">
            <Card testId="card-header-filters">
              <CardHeader
                title="开票中"
                count={21}
                filters={
                  <>
                    <FilterToggleChip label="未开票 15" pressed={phase === "unbilled"} onToggle={() => togglePhase("unbilled")} />
                    <FilterToggleChip label="申请中 4" pressed={phase === "applying"} onToggle={() => togglePhase("applying")} />
                    <FilterToggleChip label="待审核 2" pressed={phase === "pending"} onToggle={() => togglePhase("pending")} />
                  </>
                }
                toolbar={<SearchInput width={160} placeholder="搜索单号" />}
                actions={[{ key: "check", label: "核对", variant: "outline" }]}
              />
              <CardBody>
                <p className="text-body text-ink-soft">筛选芯片紧跟标题在左侧,搜索与动作留在右侧,窄宽时筛选与工具各自换行。</p>
              </CardBody>
            </Card>
          </div>
        </Variant>
        <Variant label="Card:长标题 + filters + actions(16rem 上限省略)">
          <div data-test-id="card-header-long-filters-frame" className="min-w-0">
            <Card testId="card-header-long-filters">
              <CardHeader
                title={LONG_TITLE}
                filters={<FilterToggleChip label="未开票 15" pressed={phase === "unbilled"} onToggle={() => togglePhase("unbilled")} />}
                actions={LONG_ACTIONS}
              />
              <CardBody>
                <p className="text-body text-ink-soft">长标题按 16rem 上限省略,筛选与动作留在同行。</p>
              </CardBody>
            </Card>
          </div>
        </Variant>
        <Variant label="Card:长标题无 filters + actions">
          <div data-test-id="card-header-long-plain-frame" className="min-w-0">
            <Card testId="card-header-long-plain">
              <CardHeader title={LONG_TITLE} actions={LONG_ACTIONS} />
              <CardBody>
                <p className="text-body text-ink-soft">无筛选槽时标题占满剩余宽度并单行省略。</p>
              </CardBody>
            </Card>
          </div>
        </Variant>
        <Variant label="Card:CardHeader + toolbar + actions">
          <Card testId="card-header-full">
            <CardHeader
              title="结算规则"
              description="按客户分组设置账期与对账日,保存后下个周期生效。"
              toolbar={<SegmentedToggle aria-label="币种" value={currency} onChange={setCurrency} options={[{ value: "cny", label: "人民币" }, { value: "orig", label: "原币" }]} />}
              actions={[{ key: "edit", label: "编辑" }]}
            />
            <CardBody>
              <p className="text-body text-ink-soft">账期 30 天,每月 25 日对账。</p>
            </CardBody>
          </Card>
        </Variant>
        <Variant label="Card:带说明 + 常规图标操作(标题自然高,图标居中)">
          <div data-test-id="card-header-desc-icon-frame" className="min-w-0">
            <Card testId="card-header-desc-icon">
              <CardHeader
                title="结算规则"
                description="按客户分组设置账期与对账日，保存后下个周期生效。"
                toolbar={
                  <Button variant="ghost" iconOnly size="md" aria-label="刷新" testId="card-header-desc-icon-btn">
                    <RefreshIcon />
                  </Button>
                }
              />
              <CardBody>
                <p className="text-body text-ink-soft">账期 30 天,每月 25 日对账。</p>
              </CardBody>
            </Card>
          </div>
        </Variant>
        <Variant label="actions:variant=outline(白底描边,与链接同高)">
          <Card testId="card-header-outline-action">
            <CardHeader title="合同" count={3} actions={[{ key: "new", label: "新建", variant: "outline" }, { key: "all", label: "全部" }]} />
            <CardBody>
              <p className="text-body text-ink-soft">「新建」这类主入口用 outline;其余仍是文字链接。</p>
            </CardBody>
          </Card>
        </Variant>
        <Variant label="Section:同一规格,不在卡里">
          <Section title="结算规则" description="按客户分组设置账期与对账日,保存后下个周期生效。" actions={[{ key: "edit", label: "编辑" }]} flush testId="section-header-desc">
            <p className="text-body text-ink-soft">账期 30 天,每月 25 日对账。</p>
          </Section>
        </Variant>
        <Variant label="BlockHeader size=sm(无线)">
          <BlockHeader title="近期动态" size="sm" count={6} />
        </Variant>
        <Variant label="BlockHeader 徽标 + 序号">
          <BlockHeader title="资质审核" index="02" badge={<span className="text-caption text-ink-faint">进行中</span>} description="材料齐全后进入复核。" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}
