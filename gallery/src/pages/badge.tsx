"use client";

import { ActiveBadge, Badge, Delta, EnabledBadge, type BadgeTone } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 色调只表达状态,只有语义名(success / warning …)。 */
const TONES: ReadonlyArray<{ tone: BadgeTone; text: string }> = [
  { tone: "success", text: "已通过" },
  { tone: "warning", text: "待审批" },
  { tone: "danger", text: "已驳回" },
  { tone: "info", text: "已同步" },
  { tone: "progress", text: "进行中" },
  { tone: "neutral", text: "未分配" },
  { tone: "muted", text: "已归档" },
  { tone: "action", text: "置顶" },
];

function ToneDemo() {
  return (
    <Demo title="色调" description="徽标只表达状态、计数或异常，与文字同行出现。">
      <div className="flex flex-wrap items-center gap-2">
        {TONES.map((item) => (
          <Badge key={item.tone} tone={item.tone}>
            {item.text}
          </Badge>
        ))}
      </div>
    </Demo>
  );
}

/* 「什么时候用标签」的正反例;反例只为演示,行内关掉 easy-ui/badge-usage。 */
function UsageDemo() {
  return (
    <Demo title="什么时候用" description="状态 / 计数 / 异常才用徽标；跟在文字旁；长说明用普通文字；一行最多 3 枚。">
      <StateGrid columns={2}>
        <Variant label="✓ 状态跟在文字旁">
          <p className="text-body text-ink">
            合同 HT-2026-118 <Badge tone="warning">待审批</Badge>
          </p>
        </Variant>
        <Variant label="✗ 单独占一行当装饰">
          <div>
            {/* eslint-disable-next-line easy-ui/badge-usage -- 反例演示 */}
            <Badge tone="info">重点</Badge>
          </div>
        </Variant>
        <Variant label="✓ 异常用短词，说明用文字">
          <p className="text-body text-ink">
            <Badge tone="danger">逾期</Badge> <span className="text-caption text-ink-soft">超过 30 天未回款</span>
          </p>
        </Variant>
        <Variant label="✗ 长句塞进徽标">
          <p className="text-body text-ink">
            {/* eslint-disable-next-line easy-ui/badge-usage -- 反例演示 */}
            回款 <Badge tone="danger">超过三十天未回款请尽快跟进</Badge>
          </p>
        </Variant>
        <Variant label="✓ 计数带基准">
          <p className="text-body text-ink">
            待办 <Badge tone="neutral">3 / 12</Badge>
          </p>
        </Variant>
        <Variant label="✓ 来源 / 类型 / 角色 / 范围 / 题型都是属性，用文字，不堆成一排标签">
          <p className="text-body text-ink">
            华东 · 重点客户 · 制造业 · 年框 · <span className="text-ink-soft">单选题</span>
          </p>
        </Variant>
        <Variant label="✓ 涨跌带基准">
          <p className="text-body text-ink">
            回款 <Delta value={0.052} caption="较上月" />
          </p>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function InlineDemo() {
  return (
    <Demo title="行内用法">
      <StateGrid columns={2}>
        <Variant label="标题旁">
          <p className="text-body text-ink">
            合同审批 HT-2026-118 <Badge tone="warning">待审批</Badge>
          </p>
        </Variant>
        <Variant label="长文本">
          <p className="break-words text-body text-ink">
            华东区域重点客户季度回款风险跟踪 <Badge tone="danger">逾期 30 天以上</Badge>
          </p>
        </Variant>
        <Variant label="日期放文字里，徽标只留状态词">
          <p className="text-body text-ink">
            价格规则 2026-10-13 <Badge tone="muted">草稿</Badge>
          </p>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/** 徽标盒高 20px = 13px 正文的行高:同一行有无徽标,行高一致(几何测试据此量)。 */
function RowHeightDemo() {
  return (
    <Demo title="行高" description="徽标高 20px,与正文行高相同,放进一行文字不把行撑高。" testId="badge-row-height">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-body text-ink" data-test-id="badge-row-with">
          客户回访 <Badge tone="success">已完成</Badge>
        </div>
        <div className="flex items-center gap-2 text-body text-ink" data-test-id="badge-row-without">
          客户回访
        </div>
      </div>
    </Demo>
  );
}

function ToggleBadgeDemo() {
  const [active, setActive] = useState(true);
  const [enabled, setEnabled] = useState(false);
  return (
    <Demo title="ActiveBadge / EnabledBadge" description="启用 / 停用是正常态，只显示文字：开 = 淡色文字，关 = 更淡的文字，不画徽标。点击切换状态。">
      <StateGrid columns={2}>
        <Variant label="ActiveBadge">
          <button type="button" onClick={() => setActive((value) => !value)}>
            <ActiveBadge active={active} activeLabel="在职" inactiveLabel="离职" />
          </button>
        </Variant>
        <Variant label="EnabledBadge">
          <button type="button" onClick={() => setEnabled((value) => !value)}>
            <EnabledBadge enabled={enabled} enabledLabel="已启用" disabledLabel="已停用" />
          </button>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function BadgePage() {
  return (
    <div data-gallery-page="badge" className="flex flex-col gap-8">
      <ToneDemo />
      <UsageDemo />
      <InlineDemo />
      <RowHeightDemo />
      <ToggleBadgeDemo />
    </div>
  );
}
