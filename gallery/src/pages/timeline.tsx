import { Timeline, type TimelineItem } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* Timeline 陈列页:动态流(按天分组,固定 now)、审批链 steps、空、超长文字。 */

const NOW = new Date("2026-10-17T10:30:00+08:00");
const LABELS = { today: "今天", yesterday: "昨天", current: "当前" };

const ACTIVITY: TimelineItem[] = [
  { key: "a1", at: "2026-10-17T09:12:00+08:00", title: "提交差旅报销", actor: "王小明", tone: "accent" },
  { key: "a2", at: "2026-10-17T08:40:00+08:00", title: "合同 HT-2026-118 已归档", actor: "张三", tone: "success" },
  { key: "a3", at: "2026-10-16T16:05:00+08:00", title: "付款申请被驳回", description: "附件缺少发票。", actor: "李四", tone: "danger" },
  { key: "a4", at: "2026-10-14T11:20:00+08:00", title: "新增客户 华东贸易", actor: "王小明" },
];

const STEPS: TimelineItem[] = [
  { key: "s1", title: "发起", actor: "王小明", state: "done", at: "2026-10-16T09:00:00+08:00" },
  { key: "s2", title: "部门审批", actor: "张三", state: "done", at: "2026-10-16T14:30:00+08:00" },
  { key: "s3", title: "财务审批", actor: "李四", state: "current" },
  { key: "s4", title: "总经理审批", state: "upcoming" },
  { key: "s5", title: "法务会签", state: "skipped", meta: "金额未达标准" },
];

const LONG: TimelineItem[] = [
  {
    key: "l1",
    at: "2026-10-17T10:00:00+08:00",
    title: "华东区域重点客户季度经营分析与回款风险跟踪汇总报告已更新",
    description: "长标题与说明自然换行,不撑破容器宽度。",
    actor: "王小明",
    tone: "warning",
  },
];

export default function TimelinePage() {
  return (
    <div data-gallery-page="timeline" className="flex flex-col gap-8">
      <Demo title="动态流" description="按天分组;今天 / 昨天由 labels 提供。">
        <Timeline items={ACTIVITY} groupByDay labels={LABELS} now={NOW} timeZone="Asia/Shanghai" testId="timeline-activity" />
      </Demo>
      <Demo title="审批链" description="已完成为中性标记;只有当前步用强调色,外沿一圈柔和光晕(缓慢呼吸,减少动态时静止)。">
        <Timeline items={STEPS} variant="steps" labels={LABELS} now={NOW} timeZone="Asia/Shanghai" testId="timeline-steps" />
      </Demo>
      <Demo title="状态">
        <StateGrid columns={2}>
          <Variant label="空">
            <Timeline items={[]} emptyText="暂无动态" />
          </Variant>
          <Variant label="超长文字">
            <Timeline items={LONG} now={NOW} timeZone="Asia/Shanghai" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
