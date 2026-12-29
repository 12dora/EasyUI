"use client";

import {
  Button,
  Card,
  EmptyIllustration,
  EmptyState,
  PageLoadingSkeleton,
  SuccessCheck,
  type EmptyIllustrationKind,
  type EmptyStateKind,
  type EmptyStateSize,
} from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { AppErrorDemo, PageStateDemo } from "./empty-state-parts";

const KINDS: ReadonlyArray<{ kind: EmptyStateKind; title: string; description: string }> = [
  { kind: "empty", title: "暂无合同", description: "新建后显示在这里。" },
  { kind: "noResults", title: "无匹配结果", description: "调整筛选条件后重试。" },
  { kind: "notFound", title: "客户不存在", description: "可能已被合并或删除。" },
  { kind: "prerequisite", title: "尚未绑定 ERP 账号", description: "绑定后可查看应收数据。" },
];
const SIZES: readonly EmptyStateSize[] = ["compact", "section", "page"];
const ILLUSTRATIONS: readonly EmptyIllustrationKind[] = [
  "inbox",
  "search",
  "done",
  "locked",
  "error",
  "customers",
  "chart",
  "calendar",
];

function EmptyStateDemo() {
  return (
    <Demo title="EmptyState">
      <StateGrid columns={2}>
        {KINDS.map((item) => (
          <Variant key={item.kind} label={item.kind}>
            <EmptyState
              kind={item.kind}
              size="section"
              title={item.title}
              description={item.description}
              actions={item.kind === "empty" ? <Button variant="primary">新建合同</Button> : undefined}
            />
          </Variant>
        ))}
        <Variant label="自定义插画 + 长文本">
          <EmptyState
            size="section"
            illustration={<EmptyIllustration kind="calendar" size={96} />}
            title="本周暂无拜访计划"
            description="华东区域重点客户的季度拜访计划尚未排期,销售负责人排期后会自动出现在本列表中。"
          />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function SizeDemo() {
  return (
    <Demo title="EmptyState 尺寸" description="列表、表格、卡片、页签正文里的空态(含配图 / 操作)一律居中,不随所在容器切换。page 尺寸未给 illustration 时按 kind 配图。section / page:标题 16 semibold + 说明 14;compact:标题 14 medium + 说明 12。字段 / 标题行级的一行空文案用 align=start,或 Section empty / CardHeader empty。">
      <StateGrid columns={3}>
        {SIZES.map((size) => (
          <Variant key={size} label={size}>
            <EmptyState size={size} title="暂无待办" description="新建后显示在这里。" />
          </Variant>
        ))}
        <Variant label="page + illustration={null}(不配图)">
          <EmptyState size="page" illustration={null} title="暂无待办" description="page 尺寸缺省按 kind 配图;给 null 则不显示。" />
        </Variant>
        <Variant label='section + surface="card"'>
          <EmptyState surface="card" title="暂无待办" description="周围没有卡片时自带表面;page 尺寸缺省即为 card。" />
        </Variant>
        <Variant label="卡片里(同样居中)">
          <Card>
            <EmptyState illustration={<EmptyIllustration kind="inbox" />} title="没有未完成的对账函" actions={<Button variant="link" size="xs">查看全部</Button>} />
          </Card>
        </Variant>
        <Variant label='align="start"(一行内联空文案)'>
          <Card>
            <EmptyState align="start" size="compact" title="暂无拜访记录" />
          </Card>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function IllustrationDemo() {
  return (
    <Demo title="EmptyIllustration" description="描边 55% 墨色 + 16% 链接档填充,宽页面上不再像水印。">
      <StateGrid columns={4}>
        {ILLUSTRATIONS.map((kind) => (
          <Variant key={kind} label={kind}>
            <EmptyIllustration kind={kind} size={96} testId={`illustration-${kind}`} />
          </Variant>
        ))}
      </StateGrid>
    </Demo>
  );
}

function SuccessCheckDemo() {
  const [round, setRound] = useState(0);
  return (
    <Demo title="SuccessCheck" description="点击重播动画。">
      <StateGrid columns={3}>
        <Variant label="positive(默认)">
          <SuccessCheck key={`p-${round}`} label="已提交" />
        </Variant>
        <Variant label="accent / 40px">
          <SuccessCheck key={`a-${round}`} tone="accent" size={40} label="已保存" />
        </Variant>
        <Variant label="重播">
          <Button onClick={() => setRound((value) => value + 1)}>重播</Button>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function SkeletonDemo() {
  return (
    <Demo title="PageLoadingSkeleton">
      <StateGrid columns={2}>
        <Variant label="默认 6 行">
          <PageLoadingSkeleton />
        </Variant>
        <Variant label="rowCount=3">
          <PageLoadingSkeleton rowCount={3} />
        </Variant>
        <Variant label='variant="detail"'>
          <PageLoadingSkeleton variant="detail" />
        </Variant>
        <Variant label='variant="form"'>
          <PageLoadingSkeleton variant="form" />
        </Variant>
      </StateGrid>
      <div className="mt-4">
        <Variant label='variant="split"(整行宽)'>
          <PageLoadingSkeleton variant="split" />
        </Variant>
      </div>
    </Demo>
  );
}

export default function EmptyStatePage() {
  return (
    <div data-gallery-page="empty-state" className="flex flex-col gap-8">
      <EmptyStateDemo />
      <SizeDemo />
      <IllustrationDemo />
      <AppErrorDemo />
      <PageStateDemo />
      <SkeletonDemo />
      <SuccessCheckDemo />
    </div>
  );
}
