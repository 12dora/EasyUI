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

const KINDS: ReadonlyArray<{ kind: EmptyStateKind; label: string; title: string; description: string }> = [
  { kind: "empty", label: "暂无数据", title: "暂无合同", description: "新建后显示在这里。" },
  { kind: "noResults", label: "无匹配结果", title: "无匹配结果", description: "调整筛选条件后重试。" },
  { kind: "notFound", label: "对象不存在", title: "客户不存在", description: "可能已被合并或删除。" },
  { kind: "prerequisite", label: "前置未满足", title: "尚未绑定 ERP 账号", description: "绑定后可查看应收数据。" },
];
const SIZES: ReadonlyArray<{ size: EmptyStateSize; label: string }> = [
  { size: "compact", label: "紧凑" },
  { size: "section", label: "区块" },
  { size: "page", label: "整页" },
];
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
    <Demo title="空状态">
      <StateGrid columns={2}>
        {KINDS.map((item) => (
          <Variant key={item.kind} label={item.label}>
            <EmptyState
              kind={item.kind}
              size="section"
              title={item.title}
              description={item.description}
              actions={item.kind === "empty" ? <Button variant="primary">新建合同</Button> : undefined}
            />
          </Variant>
        ))}
        <Variant label="自定义插画">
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
    <Demo title="空状态尺寸">
      <StateGrid columns={3}>
        {SIZES.map(({ size, label }) => (
          <Variant key={size} label={label}>
            <EmptyState size={size} title="暂无待办" description="新建后显示在这里。" />
          </Variant>
        ))}
        <Variant label="整页无插画">
          <EmptyState size="page" illustration={null} title="暂无待办" description="新的待办会显示在这里。" />
        </Variant>
        <Variant label="卡片表面">
          <EmptyState surface="card" title="暂无待办" description="新的待办会显示在这里。" />
        </Variant>
        <Variant label="卡片内居中">
          <Card>
            <EmptyState illustration={<EmptyIllustration kind="inbox" />} title="没有未完成的对账函" actions={<Button variant="link" size="xs">查看全部</Button>} />
          </Card>
        </Variant>
        <Variant label="左对齐内联">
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
    <Demo title="空态插画">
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
    <Demo title="成功勾选动效">
      <StateGrid columns={3}>
        <Variant label="成功绿">
          <SuccessCheck key={`p-${round}`} label="已提交" />
        </Variant>
        <Variant label="强调色大号">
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
    <Demo title="页面加载占位">
      <StateGrid columns={2}>
        <Variant label="默认六行">
          <PageLoadingSkeleton />
        </Variant>
        <Variant label="三行">
          <PageLoadingSkeleton rowCount={3} />
        </Variant>
        <Variant label="详情页">
          <PageLoadingSkeleton variant="detail" />
        </Variant>
        <Variant label="表单页">
          <PageLoadingSkeleton variant="form" />
        </Variant>
      </StateGrid>
      <div className="mt-4">
        <Variant label="双栏布局">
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
