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
  { key: "export", label: "导出", action: null },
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
          <p className="text-body text-ink">按地区与状态筛选客户，点击外部关闭。</p>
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
          <span className="text-caption text-ink-soft">已挂载到上方容器</span>
        </Portal>
      </PortalContainerProvider>
    </div>
  );
}

export default function ActionMenuPage() {
  return (
    <div data-gallery-page="action-menu" className="flex flex-col gap-8">
      <Demo
        title="行尾菜单"
        description="支持键盘操作，无权限的项目自动禁用。"
      >
        <ClippedRow />
      </Demo>
      <Demo title="下拉菜单按钮">
        <StateGrid columns={3}>
          <Variant label="默认">
            <MenuButton items={BULK_ITEMS}>批量操作</MenuButton>
          </Variant>
          <Variant label="小号">
            <MenuButton items={BULK_ITEMS} size="sm">
              批量操作
            </MenuButton>
          </Variant>
          <Variant label="禁用">
            <MenuButton items={BULK_ITEMS} disabled>
              批量操作
            </MenuButton>
          </Variant>
          <Variant label="加载中">
            <MenuButton items={BULK_ITEMS} busy>
              正在处理
            </MenuButton>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="拆分按钮">
        <StateGrid columns={3}>
          <Variant label="主要按钮">
            <SplitButton items={BULK_ITEMS} onClick={() => toast.success("已新建")} menuLabel="批量操作">
              新建考试
            </SplitButton>
          </Variant>
          <Variant label="线框小号">
            <SplitButton items={BULK_ITEMS} variant="outline" size="sm" onClick={() => toast.success("已保存")}>
              保存
            </SplitButton>
          </Variant>
          <Variant label="主动作受限">
            <SplitButton items={BULK_ITEMS} action={{ allowed: false, reason: "本期已锁账" }}>
              新建凭证
            </SplitButton>
          </Variant>
          <Variant label="主动作链接">
            <SplitButton items={BULK_ITEMS} href="#action-menu" prefetch={false} testId="gallery-split-link">
              新建考试
            </SplitButton>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="跟随浮层">
        <StateGrid columns={2}>
          <Variant label="跟随按钮">
            <AnchoredDemo />
          </Variant>
          <Variant label="自定义挂载容器">
            <PortalTargetDemo />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
