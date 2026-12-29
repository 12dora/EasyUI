"use client";

import {
  ActionMenu,
  AnchoredPopover,
  Button,
  Card,
  Icon,
  MenuButton,
  Portal,
  PortalContainerProvider,
  SplitButton,
  toast,
  type ActionMenuItem,
} from "@easy-enterprise/ui";
import { useRef, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

const ROW_ITEMS: ActionMenuItem[] = [
  { key: "edit", label: "编辑", icon: <Icon glyph="file" size={14} />, onSelect: () => toast.success("已打开编辑") },
  { key: "copy", label: "复制链接", icon: <Icon glyph="copy" size={14} />, onSelect: () => toast.success("已复制") },
  { key: "open", label: "新窗口查看", icon: <Icon glyph="externalLink" size={14} />, href: "#/action-menu" },
  { key: "archive", label: "归档", action: { allowed: false, reason: "已结案的客户不能归档" } },
  { key: "export", label: "导出(无此动作,隐藏)", action: null },
  { key: "delete", label: "删除", danger: true, onSelect: () => toast.warning("已删除 1 条记录") },
];

const BULK_ITEMS: ActionMenuItem[] = [
  { key: "publish", label: "批量上架", hint: 12 },
  { key: "unpublish", label: "批量下架", hint: "Ctrl+D" },
  { key: "delete", label: "批量删除", danger: true },
];

/** 卡片 overflow-hidden + 工作区容器:菜单 portal 到 body,不被裁剪。 */
function ClippedRow() {
  return (
    <Card size="sm" className="easy-workspace overflow-hidden">
      <div className="flex items-center justify-between gap-4">
        <span className="text-body text-ink">华东区 · 上海某某贸易有限公司</span>
        <ActionMenu items={ROW_ITEMS} testId="gallery-row-menu" />
      </div>
    </Card>
  );
}

function AnchoredDemo() {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button ref={anchorRef} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        筛选
      </Button>
      <AnchoredPopover
        open={open}
        anchorRef={anchorRef}
        onDismiss={() => setOpen(false)}
        className="w-56"
      >
        <Card size="sm">
          <p className="text-body text-ink">锚定浮层:翻转、夹边、跟随滚动;点外面或 Esc 关闭,焦点回到触发器。</p>
        </Card>
      </AnchoredPopover>
    </>
  );
}

function PortalTargetDemo() {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <div ref={setTarget} className="min-h-10 rounded-[var(--radius-control,2px)] border border-dashed border-ink/20 p-2 text-caption text-ink-faint">
        指定容器
      </div>
      <PortalContainerProvider container={target}>
        <Portal>
          <span className="text-caption text-ink-soft">由 Portal 渲染到上面的容器</span>
        </Portal>
      </PortalContainerProvider>
    </div>
  );
}

export default function ActionMenuPage() {
  return (
    <div data-gallery-page="action-menu" className="flex flex-col gap-8">
      <Demo
        title="ActionMenu"
        description="行尾「更多」:portal 到 body,不被卡片 / 表格 / 工作区裁剪。↑↓ / Home / End / 首字母跳转,Esc 与点外面关闭。服务端拒绝 → 置灰并说明原因;缺 key → 隐藏。"
      >
        <ClippedRow />
      </Demo>
      <Demo title="MenuButton" description="文字按钮 + 下拉箭头。默认 outline / md,菜单左对齐。">
        <StateGrid columns={3}>
          <Variant label="默认">
            <MenuButton items={BULK_ITEMS}>批量操作</MenuButton>
          </Variant>
          <Variant label="sm">
            <MenuButton items={BULK_ITEMS} size="sm">
              批量操作
            </MenuButton>
          </Variant>
          <Variant label="禁用">
            <MenuButton items={BULK_ITEMS} disabled>
              批量操作
            </MenuButton>
          </Variant>
          <Variant label="进行中 busy">
            <MenuButton items={BULK_ITEMS} busy>
              正在处理
            </MenuButton>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="SplitButton" description="主动作 + 贴合的下拉半边;两半同一尺寸。主动作无权限时只剩下拉半边;给 href 时主动作是链接(可新标签页打开)。">
        <StateGrid columns={3}>
          <Variant label="primary / md">
            <SplitButton items={BULK_ITEMS} onClick={() => toast.success("已新建")} menuLabel="批量操作">
              新建考试
            </SplitButton>
          </Variant>
          <Variant label="outline / sm">
            <SplitButton items={BULK_ITEMS} variant="outline" size="sm" onClick={() => toast.success("已保存")}>
              保存
            </SplitButton>
          </Variant>
          <Variant label="主动作被拒(有原因)">
            <SplitButton items={BULK_ITEMS} action={{ allowed: false, reason: "本期已锁账" }}>
              新建凭证
            </SplitButton>
          </Variant>
          <Variant label="主动作为链接(href)">
            <SplitButton items={BULK_ITEMS} href="#action-menu" prefetch={false} testId="gallery-split-link">
              新建考试
            </SplitButton>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="AnchoredPopover 与 Portal" description="自定义浮层的底座;宿主可用 PortalContainerProvider 统一指定挂载容器。">
        <StateGrid columns={2}>
          <Variant label="AnchoredPopover">
            <AnchoredDemo />
          </Variant>
          <Variant label="PortalContainerProvider">
            <PortalTargetDemo />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
