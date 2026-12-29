"use client";

import { ActionRow, Button, Card, FormFooter, Input, type ButtonSize } from "@easy-enterprise/ui";
import { Icon } from "@easy-enterprise/ui/icons";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

const VARIANTS = [
  { value: "primary", label: "主要按钮" },
  { value: "secondary", label: "次要按钮" },
  { value: "outline", label: "线框按钮" },
  { value: "ghost", label: "幽灵按钮" },
  { value: "link", label: "链接按钮" },
  { value: "danger", label: "危险按钮" },
  { value: "ghost-danger", label: "轻量危险" },
] as const;

const SIZES: readonly { value: ButtonSize; label: string }[] = [
  { value: "xs", label: "超小" },
  { value: "sm", label: "小号" },
  { value: "md", label: "中号" },
  { value: "lg", label: "大号" },
];

function VariantDemo() {
  return (
    <Demo title="按钮变体">
      <div className="flex flex-wrap items-center gap-2">
        {VARIANTS.map(({ value, label }) => (
          <Button key={value} variant={value}>
            {label}
          </Button>
        ))}
      </div>
    </Demo>
  );
}

function HierarchyDemo() {
  return (
    <Demo title="视觉层级">
      <StateGrid columns={2}>
        <Variant label="灰色工作区">
          <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-paper-deep p-3">
            <Button variant="primary">提交审批</Button>
            <Button variant="secondary">保存草稿</Button>
            <Button>导出</Button>
            <Button variant="ghost">取消</Button>
          </div>
        </Variant>
        <Variant label="白色卡片">
          <Card size="sm">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary">提交审批</Button>
              <Button variant="secondary">保存草稿</Button>
              <Button>导出</Button>
              <Button variant="ghost">取消</Button>
            </div>
          </Card>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function SizeDemo() {
  return (
    <Demo title="尺寸">
      <StateGrid columns={2}>
        <Variant label="文字按钮">
          <div className="flex flex-wrap items-center gap-2">
            {SIZES.map(({ value, label }) => (
              <Button key={value} size={value}>
                {label}
              </Button>
            ))}
          </div>
        </Variant>
        <Variant label="图标按钮">
          <div className="flex flex-wrap items-center gap-2">
            {SIZES.map(({ value }) => (
              <Button key={value} size={value} iconOnly aria-label="刷新">
                <Icon glyph="refresh" />
              </Button>
            ))}
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function LoadingButton() {
  const [loading, setLoading] = useState(false);
  const run = () => {
    setLoading(true);
    window.setTimeout(() => setLoading(false), 1500);
  };
  return (
    <Button variant="primary" busy={loading} onClick={run}>
      保存
    </Button>
  );
}

function StateDemo() {
  return (
    <Demo title="状态">
      <StateGrid columns={4}>
        <Variant label="加载中">
          <LoadingButton />
        </Variant>
        <Variant label="禁用">
          <Button variant="primary" disabled>
            提交
          </Button>
        </Variant>
        <Variant label="受阻提示">
          <Button variant="primary" blockedReason="请先填写客户名称">
            提交
          </Button>
        </Variant>
        <Variant label="长文本省略">
          <div className="w-40">
            <Button className="w-full">导出华东区域本季度全部合同明细</Button>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function LinkDemo() {
  return (
    <Demo title="链接按钮">
      <div className="flex flex-wrap items-center gap-2">
        <Button href="#button" variant="primary">
          <Icon glyph="refresh" />
          查看订单
        </Button>
        <Button href="#button" target="_blank" rel="noopener noreferrer">新窗口打开</Button>
        <Button href="#button" variant="link">详情</Button>
        <Button href="#button" disabled>
          禁用链接
        </Button>
        <Button href="#button" busy>
          <Icon glyph="refresh" />
          加载中
        </Button>
      </div>
    </Demo>
  );
}

function ActionRowDemo() {
  return (
    <Demo title="操作行">
      <div className="flex flex-col gap-4">
        <Variant label="右对齐">
          <ActionRow>
            <Button>取消</Button>
            <Button variant="primary">保存</Button>
          </ActionRow>
        </Variant>
        <Variant label="左右分散">
          <ActionRow align="between" left={<Button variant="ghost-danger">删除</Button>}>
            <Button>取消</Button>
            <Button variant="primary">保存并提交审批</Button>
          </ActionRow>
        </Variant>
      </div>
    </Demo>
  );
}

function BesideInputDemo() {
  return (
    <Demo title="与输入框同行">
      <div className="flex w-52 items-center gap-2">
        <Input aria-label="快递单号" defaultValue="SF1000001" />
        <Button>查询</Button>
      </div>
    </Demo>
  );
}

function FormFooterDemo() {
  return (
    <Demo title="表单底栏">
      <Card size="sm" overflow="visible">
        <p className="text-body text-ink-soft">修改客户基础信息后点击保存生效。</p>
        <FormFooter placement="card" sticky={false}>
          <Button variant="ghost">取消</Button>
          <Button variant="primary">保存</Button>
        </FormFooter>
      </Card>
    </Demo>
  );
}

export default function ButtonPage() {
  return (
    <div data-gallery-page="button" className="flex flex-col gap-8">
      <VariantDemo />
      <HierarchyDemo />
      <SizeDemo />
      <StateDemo />
      <LinkDemo />
      <ActionRowDemo />
      <BesideInputDemo />
      <FormFooterDemo />
    </div>
  );
}
