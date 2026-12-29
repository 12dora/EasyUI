import { Button, Timeline, type TimelineItem } from "@easy-enterprise/ui";

import { Demo } from "../demo";

/*
 * 折叠步骤陈列页(`Timeline variant="steps" fold`):并行在办、受阻、按车明细、12 步长链;
 * 同一条链放进 400px(侧滑窄档,可见 5 步)与 640px(可见 7 步)两个容器,看按容器宽度换档。
 */

const PARALLEL: TimelineItem[] = [
  { key: "p1", title: "合同评审", state: "done", meta: "11-28" },
  { key: "p2", title: "录入 ERP 销售订单", state: "done", meta: "11-29" },
  {
    key: "p3",
    title: "发起发货申请",
    state: "current",
    actor: "销售内勤",
    status: "钉钉审批中 · 待销售经理审批",
    action: <Button size="xs" variant="link" testId="gallery-fold-approval">查看审批</Button>,
  },
  {
    key: "p4",
    title: "发货",
    state: "current",
    actor: "仓库",
    status: "发货单已录入，待审核",
    action: <Button size="xs" variant="link" testId="gallery-fold-review">去审核</Button>,
  },
  { key: "p5", title: "开票(含回签)" },
  { key: "p6", title: "核销回款" },
];

const PARTS: TimelineItem[] = [
  { key: "q1", title: "合同评审", state: "done", meta: "12-01" },
  { key: "q2", title: "录入 ERP 销售订单", state: "done", meta: "12-02" },
  { key: "q3", title: "发起发货申请", state: "done", meta: "12-05" },
  {
    key: "q4",
    title: "发货 · 已发 30/60 t",
    label: "发货",
    state: "current",
    actor: "仓库",
    partsSummary: "4 车：已发货 2 · 发货中 1 · 待审核 1",
    partsMore: <a href="#/timeline-fold" className="text-amber hover:underline">去履约页签</a>,
    parts: [
      { key: "t1", title: "第 1 车", state: "done", status: "已发货", meta: "12-08" },
      { key: "t2", title: "第 2 车", state: "done", status: "已发货", meta: "12-09" },
      { key: "t3", title: "第 3 车", state: "current", status: "发货中" },
      { key: "t4", title: "第 4 车", state: "upcoming", status: "发货单待审核" },
    ],
  },
  { key: "q5", title: "开票(含回签)", state: "current", actor: "内勤", status: "第 1 车待开票 · 回签未录入" },
  { key: "q6", title: "核销回款" },
];

const LONG: TimelineItem[] = [
  ...["合同评审", "录入订单", "发货申请", "备货", "装车", "质检放行"].map((title, i) => ({ key: `l${i + 1}`, title, state: "done" as const, meta: `12-0${i + 1}` })),
  {
    key: "l7",
    title: "装车确认",
    state: "blocked",
    actor: "仓库",
    status: "箱单数量与出库差 2 件，待复核",
    action: <Button size="xs" variant="link" testId="gallery-fold-handle">处理</Button>,
  },
  { key: "l8", title: "开票", state: "current", actor: "内勤", status: "待开票" },
  ...["回签", "核销回款", "单据归档", "归档"].map((title, i) => ({ key: `l${i + 9}`, title, state: "upcoming" as const })),
];

export default function TimelineFoldPage() {
  return (
    <div data-gallery-page="timeline-fold" className="flex flex-col gap-8">
      <Demo title="并行在办" description="两个当前步各占一行,顶部提示「当前 2 个环节在办理」;子状态行带动作。6 步 ≤ 预算 5 + 1,不折。">
        <div className="max-w-[25rem]">
          <Timeline variant="steps" items={PARALLEL} fold testId="timeline-fold-parallel" />
        </div>
      </Demo>
      <Demo title="按车明细" description="步骤下一行汇总,点开至多列 3 车(在办在前),其余写「还有 N 项」+ 宿主链接;有受阻的车时步骤标成受阻并自动展开。">
        <div className="max-w-[25rem]">
          <Timeline variant="steps" items={PARTS} fold testId="timeline-fold-parts" />
        </div>
      </Demo>
      <Demo title="12 步长链 · 400px 容器" description="可见 5 步:受阻与当前永不折叠,先折最早完成的,再折远处未开始的;每段折叠行可单独展开。">
        <div className="w-[25rem] max-w-full">
          <Timeline variant="steps" items={LONG} fold testId="timeline-fold-sm" />
        </div>
      </Demo>
      <Demo title="12 步长链 · 640px 容器" description="同一条链,容器宽于 30rem 时可见 7 步。">
        <div className="w-[40rem] max-w-full">
          <Timeline variant="steps" items={LONG} fold testId="timeline-fold-md" />
        </div>
      </Demo>
      <Demo title="英文" description="locale=en:折叠行、展开全部与在办提示取英文目录。">
        <div className="max-w-[25rem]">
          <Timeline variant="steps" items={LONG.map((item) => ({ ...item, label: item.key }))} fold={{ budget: 5 }} locale="en" testId="timeline-fold-en" />
        </div>
      </Demo>
    </div>
  );
}
