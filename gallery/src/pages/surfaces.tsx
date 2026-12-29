import { Button, Card, CardBody, EmptyState, GatedBody, Input, PanelSurface, Section, Switch } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 面板与分区:PanelSurface 内边距、Section 标题区、GatedBody 开关控制整块启停。 */

const PADDINGS = ["none", "sm", "md", "lg"] as const;

function PanelDemo() {
  return (
    <Demo title="面板内边距">
      <StateGrid columns={4}>
        {PADDINGS.map((padding) => (
          <Variant key={padding} label={padding}>
            <PanelSurface padding={padding}>
              <p className="text-body text-ink-soft">本月已回款 68%。</p>
            </PanelSurface>
          </Variant>
        ))}
      </StateGrid>
    </Demo>
  );
}

function SectionDemo() {
  return (
    <Demo title="分区">
      <PanelSurface padding="lg">
        <Section index="01" title="基本信息" description="客户名称与归属区域。">
          <p className="text-body text-ink-soft">华东贸易 · 华东</p>
        </Section>
        <Section
          index="02"
          title="华东区域重点客户季度经营分析与回款跟进"
          actions={[
            { key: "export", label: "导出" },
            { key: "create", label: "新建跟进" },
            { key: "archive", label: "归档" },
          ]}
          testId="section-long-title"
        >
          <p className="text-body text-ink-soft">标题动作同一规格;超过 2 个收进「⋯」。</p>
        </Section>
        <Section title="最近拜访" empty="暂无拜访记录" testId="section-empty" />
        <Section title="联系人" testId="section-empty-actions">
          <EmptyState title="暂无联系人" actions={<Button variant="link" size="xs">新增联系人</Button>} />
        </Section>
        <Section index="03" title="联系人" badge="2" flush>
          <p className="break-words text-body text-ink-soft">
            王小明 · 采购经理;张三 · 财务主管。超长内容自然换行,不撑破面板宽度。
          </p>
        </Section>
      </PanelSurface>
    </Demo>
  );
}

function GatedDemo() {
  const [on, setOn] = useState(true);
  return (
    <Demo title="开关控制正文" description="关闭后正文变灰且不可操作,开关本身仍可用。">
      <StateGrid columns={2}>
        <Variant label={on ? "开启" : "关闭"}>
          <Card>
            <CardBody>
              <Section title="逾期提醒" actions={<Switch checked={on} onChange={setOn} label="启用" />} flush>
                <GatedBody off={!on}>
                  <label className="flex flex-col gap-1 text-caption text-ink-soft">
                    提前天数
                    <Input defaultValue="3" disabled={!on} />
                  </label>
                </GatedBody>
              </Section>
            </CardBody>
          </Card>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function SurfacesPage() {
  return (
    <div data-gallery-page="surfaces" className="flex flex-col gap-8">
      <PanelDemo />
      <SectionDemo />
      <GatedDemo />
    </div>
  );
}
