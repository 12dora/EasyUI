import { Card, CardBody, CardHeader, DescriptionList, PageHeader, SectionNav, SplitPane, type DescriptionItem, type SectionNavItem } from "@easy-enterprise/ui";
import { useMemo } from "react";

import { Demo } from "../demo";

/* SectionNav 陈列页:长设置页的页内目录 —— 宽版粘性目录(SplitPane 侧栏)、窄版胶囊条;末节很短也点得亮。 */

interface SettingsSection {
  key: string;
  title: string;
  rows: DescriptionItem[];
}

const SECTIONS: readonly SettingsSection[] = [
  {
    key: "basic",
    title: "基本信息",
    rows: [
      { key: "name", label: "名称", value: "华东区域季度盘点" },
      { key: "owner", label: "负责人", value: "王小明" },
      { key: "period", label: "周期", value: "2026-10-01 至 2026-12-31" },
      { key: "desc", label: "说明", value: "按仓库分批执行，每批结束后复核差异。", span: 2 },
    ],
  },
  {
    key: "members",
    title: "参与人员",
    rows: [
      { key: "leader", label: "组长", value: "张三" },
      { key: "members", label: "组员", value: "alice、bob、王小明" },
      { key: "reviewer", label: "复核人", value: "李四" },
    ],
  },
  {
    key: "schedule",
    title: "时间安排",
    rows: [
      { key: "start", label: "开始", value: "每批次周一 09:00" },
      { key: "end", label: "截止", value: "每批次周五 18:00" },
      { key: "reminder", label: "提醒", value: "截止前 1 天" },
    ],
  },
  {
    key: "rules",
    title: "差异规则",
    rows: [
      { key: "threshold", label: "差异阈值", value: "±0.5%" },
      { key: "recount", label: "超阈值", value: "自动发起复盘" },
      { key: "approval", label: "审批", value: "财务确认后入账" },
      { key: "note", label: "备注", value: "贵重物料按件核对，不按重量折算。", span: 2 },
    ],
  },
  {
    key: "notify",
    title: "通知",
    rows: [
      { key: "channel", label: "渠道", value: "站内信、邮件" },
      { key: "digest", label: "汇总", value: "每日 18:30" },
    ],
  },
  { key: "publish", title: "发布", rows: [{ key: "visible", label: "可见范围", value: "参与人员" }] },
];

function useItems(prefix: string): readonly SectionNavItem[] {
  return useMemo(() => SECTIONS.map((section) => ({ id: `${prefix}-${section.key}`, key: section.key, label: section.title })), [prefix]);
}

/** 分节列:每节一个带 id 的卡片,列尾放 `SectionNav.Tail`(短的「发布」也能滚到判定线上)。 */
function SettingsColumn({ prefix }: { prefix: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {SECTIONS.map((section) => (
        <Card key={section.key} id={`${prefix}-${section.key}`}>
          <CardHeader title={section.title} />
          <CardBody>
            <DescriptionList items={section.rows} />
          </CardBody>
        </Card>
      ))}
      <SectionNav.Tail />
    </div>
  );
}

function RailDemo() {
  const items = useItems("rail");
  return (
    <div data-scroll-root className="flex h-[32rem] flex-col gap-4 overflow-y-auto rounded-md border border-hairline bg-paper-deep px-6 pb-6">
      <PageHeader sticky title="盘点设置" subtitle="页眉吸顶;目录让开页眉,当前节随滚动高亮" />
      <SplitPane
        mode="document"
        stackBelow="ws-md"
        sideWidth="10rem"
        sideStickyTop="var(--easy-section-nav-top, 0px)"
        side={<SectionNav items={items} layout="rail" testId="section-nav-rail" />}
        main={<SettingsColumn prefix="rail" />}
      />
    </div>
  );
}

function PillsDemo() {
  const items = useItems("pills");
  return (
    <div data-scroll-root className="mx-auto flex h-[32rem] w-full max-w-sm flex-col gap-4 overflow-y-auto rounded-md border border-hairline bg-paper-deep px-4 pb-4">
      <PageHeader sticky title="盘点设置" />
      <div className="flex flex-col gap-3">
        <SectionNav items={items} layout="pills" testId="section-nav-pills" />
        <SettingsColumn prefix="pills" />
      </div>
    </div>
  );
}

export default function SectionNavPage() {
  return (
    <div data-gallery-page="section-nav" className="flex flex-col gap-8">
      <Demo
        title="宽版:粘性目录"
        description="放在 SplitPane 文档模式侧栏里,sideStickyTop 读 --easy-section-nav-top。点目录平滑跳转,滚动时高亮跨过页眉下沿的最下一节。"
        testId="section-nav-default"
      >
        <RailDemo />
      </Demo>
      <Demo title="窄版:胶囊条" description="紧凑版式(layout 缺省 auto)换成正文上方的横向胶囊条,当前项自动滚进条内视野。" testId="section-nav-pills-demo">
        <PillsDemo />
      </Demo>
    </div>
  );
}
