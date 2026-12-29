"use client";

import { ActionRow, Button, Card, FormFooter, Input, type ButtonSize } from "@easy-enterprise/ui";
import { Icon } from "@easy-enterprise/ui/icons";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

const VARIANTS = ["primary", "secondary", "outline", "ghost", "link", "danger", "ghost-danger"] as const;
const SIZES: readonly ButtonSize[] = ["xs", "sm", "md", "lg"];

function VariantDemo() {
  return (
    <Demo title="变体" description="默认 outline;link 无盒、动作色字、悬停下划线。一个区域最多一个 primary、一个 secondary。">
      <div className="flex flex-wrap items-center gap-2">
        {VARIANTS.map((variant) => (
          <Button key={variant} variant={variant}>
            {variant}
          </Button>
        ))}
      </div>
    </Demo>
  );
}

function HierarchyDemo() {
  return (
    <Demo title="层级" description="primary > secondary > outline > ghost。secondary 是区域里第二重要的动作,其余用 outline / ghost。灰色工作区上浅底较弱,主要靠链接色文字区分。">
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
            {SIZES.map((size) => (
              <Button key={size} size={size}>
                {size}
              </Button>
            ))}
          </div>
        </Variant>
        <Variant label="图标按钮(iconOnly,默认 ghost)">
          <div className="flex flex-wrap items-center gap-2">
            {SIZES.map((size) => (
              <Button key={size} size={size} iconOnly aria-label="刷新">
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
        <Variant label="加载中(点击触发)">
          <LoadingButton />
        </Variant>
        <Variant label="禁用">
          <Button variant="primary" disabled>
            提交
          </Button>
        </Variant>
        <Variant label="受阻(blockedReason)">
          <Button variant="primary" blockedReason="请先填写客户名称">
            提交
          </Button>
        </Variant>
        <Variant label="长文本(容器压窄时文字省略,真省略才有 title)">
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
    <Demo
      title="链接按钮(href)"
      description="href 只把元素换成链接,外观与按钮相同(缺省 outline,文字链接显式 variant=link);经 EasyRouterProvider 注入的路由导航。禁用/加载时不导航。宿主自建链接用 buttonClasses() 取同款样式。"
    >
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
    <Demo title="ActionRow" description="操作行:默认右对齐;between 时左侧放次要操作。窄工作区自动换行。">
      <div className="flex flex-col gap-4">
        <Variant label="right(默认)">
          <ActionRow>
            <Button>取消</Button>
            <Button variant="primary">保存</Button>
          </ActionRow>
        </Variant>
        <Variant label="between + left">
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
    <Demo title="与输入框同行" description="输入框让出宽度,按钮文字始终完整;不用给按钮写 shrink-0。">
      <div className="flex w-52 items-center gap-2">
        <Input aria-label="快递单号" defaultValue="SF1000001" />
        <Button>查询</Button>
      </div>
    </Demo>
  );
}

function FormFooterDemo() {
  return (
    <Demo title="FormFooter" description="白底 + 顶部分隔;卡片内不换灰底,页级吸底加轻阴影。">
      <Card size="sm" overflow="visible">
        <p className="text-body text-ink-soft">卡片内底栏与卡片同表面。</p>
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
